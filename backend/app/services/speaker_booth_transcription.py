"""Local CPU audio transcription service using Faster-Whisper and PyAV."""

from collections.abc import Callable
import gc
import io
import os
from pathlib import Path
import re
import tempfile
import threading
from typing import Any

import av
from fastapi import UploadFile, status
import numpy as np

from app.core.config import Settings
from app.core.exceptions import AppError, PayloadTooLargeError
from app.core.logging import get_logger
from app.schemas.speaker_booth import SpeakerBoothTranscribeResponse

logger = get_logger("app.speaker_booth_transcription")

_WHISPER_SAMPLE_RATE = 16000
_MIN_AUDIO_DURATION_SECONDS = 0.05
_READ_CHUNK_SIZE = 65536

_ALLOWED_CONTENT_TYPES = frozenset(
    {
        "audio/webm",
        "video/webm",
        "audio/ogg",
        "application/ogg",
        "audio/opus",
        "audio/mp4",
        "video/mp4",
        "audio/x-m4a",
        "audio/m4a",
        "audio/mpeg",
        "audio/mp3",
        "audio/wav",
        "audio/x-wav",
        "audio/wave",
        "audio/vnd.wave",
        "audio/flac",
        "audio/x-flac",
        "audio/aac",
        "application/octet-stream",
    }
)

_CONTENT_TYPE_EXT_MAP = {
    "audio/webm": ".webm",
    "video/webm": ".webm",
    "audio/ogg": ".ogg",
    "application/ogg": ".ogg",
    "audio/opus": ".opus",
    "audio/mp4": ".mp4",
    "video/mp4": ".mp4",
    "audio/x-m4a": ".m4a",
    "audio/m4a": ".m4a",
    "audio/mpeg": ".mp3",
    "audio/mp3": ".mp3",
    "audio/wav": ".wav",
    "audio/x-wav": ".wav",
    "audio/wave": ".wav",
    "audio/vnd.wave": ".wav",
    "audio/flac": ".flac",
    "audio/x-flac": ".flac",
    "audio/aac": ".aac",
}

_ALLOWED_EXTENSIONS = frozenset(_CONTENT_TYPE_EXT_MAP.values()) | {".oga"}

_MODEL_LOCK = threading.Lock()
_MODEL_CACHE: dict[tuple[str, str, str, int, bool], Any] = {}


class EmptyAudioError(AppError):
    status_code = status.HTTP_400_BAD_REQUEST
    code = "EMPTY_AUDIO"


class InvalidAudioError(AppError):
    status_code = status.HTTP_400_BAD_REQUEST
    code = "INVALID_AUDIO"


class TranscriptionModelUnavailableError(AppError):
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    code = "TRANSCRIPTION_MODEL_UNAVAILABLE"


class TranscriptionFailedError(AppError):
    status_code = status.HTTP_500_INTERNAL_SERVER_ERROR
    code = "TRANSCRIPTION_FAILED"


def _normalize_content_type(content_type: str | None) -> str:
    if not content_type:
        return ""
    return content_type.split(";", 1)[0].strip().lower()


def _resolve_temp_extension(filename: str | None, base_content_type: str) -> str:
    if filename:
        ext = Path(filename).suffix.lower()
        if ext:
            if ext not in _ALLOWED_EXTENSIONS:
                raise InvalidAudioError(
                    f"Unsupported audio file extension '{ext}'. Please upload a recorded browser audio file (WebM, Ogg, MP4, WAV, MP3, or FLAC)."
                )
            return ext
    return _CONTENT_TYPE_EXT_MAP.get(base_content_type, ".webm")


def _read_bounded_upload(upload: UploadFile, max_bytes: int) -> bytes:
    """Read uploaded audio safely up to max_bytes + 1 without unbounded memory usage."""
    file_obj = upload.file
    try:
        file_obj.seek(0)
    except (OSError, AttributeError):
        pass

    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = file_obj.read(_READ_CHUNK_SIZE)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise PayloadTooLargeError(
                "Recorded audio exceeds the maximum allowed upload size."
            )
        chunks.append(chunk)
    return b"".join(chunks)


def decode_audio_to_pcm16k(audio_path: Path) -> tuple[np.ndarray, float]:
    """Decode any browser-recorded audio container via PyAV to 16 kHz mono float32 PCM."""
    resampler = av.audio.resampler.AudioResampler(
        format="s16",
        layout="mono",
        rate=_WHISPER_SAMPLE_RATE,
    )
    raw_buffer = io.BytesIO()
    dtype: np.dtype | None = None
    decoded_frames = 0

    try:
        with av.open(str(audio_path), mode="r") as container:
            if not container.streams.audio:
                raise InvalidAudioError(
                    "The uploaded file does not contain an audio stream."
                )

            frame_iterator = iter(container.decode(audio=0))
            while True:
                try:
                    frame = next(frame_iterator)
                except StopIteration:
                    break
                except av.error.InvalidDataError:
                    # Skip isolated corrupt packets, matching Faster-Whisper's decoder behavior.
                    continue

                decoded_frames += 1
                for resampled in resampler.resample(frame):
                    arr = resampled.to_ndarray()
                    dtype = arr.dtype
                    raw_buffer.write(arr.tobytes())

            if decoded_frames > 0:
                for resampled in resampler.resample(None):
                    arr = resampled.to_ndarray()
                    dtype = arr.dtype
                    raw_buffer.write(arr.tobytes())
    except InvalidAudioError:
        raise
    except (av.error.FFmpegError, OSError, ValueError) as exc:
        logger.warning(
            "Failed to decode uploaded audio file",
            extra={"extra_fields": {"exc_type": type(exc).__name__}},
        )
        raise InvalidAudioError(
            "The uploaded audio recording is invalid, corrupted, or in an unsupported format."
        ) from exc
    finally:
        del resampler
        gc.collect()

    if decoded_frames == 0 or dtype is None:
        raise EmptyAudioError(
            "The uploaded recording contains no decodable audio frames. Please check your microphone and record again."
        )

    pcm_int16 = np.frombuffer(raw_buffer.getbuffer(), dtype=dtype)
    if pcm_int16.size == 0:
        raise EmptyAudioError(
            "The uploaded recording contains zero audio samples. Please try recording again."
        )

    audio_f32 = pcm_int16.astype(np.float32) / 32768.0
    duration_seconds = audio_f32.shape[0] / float(_WHISPER_SAMPLE_RATE)
    if duration_seconds < _MIN_AUDIO_DURATION_SECONDS:
        raise EmptyAudioError(
            "The recorded audio is too short to transcribe. Please speak for at least one second."
        )

    return audio_f32, duration_seconds


def _get_or_load_whisper_model(
    settings: Settings,
    model_factory: Callable[..., Any] | None = None,
) -> Any:
    """Load and cache the CPU-configured Faster-Whisper model instance."""
    if model_factory is not None:
        try:
            return model_factory(settings)
        except Exception as exc:
            logger.error(
                "Custom Faster-Whisper model factory failed",
                extra={"extra_fields": {"exc_type": type(exc).__name__}},
            )
            raise TranscriptionModelUnavailableError(
                "The local Faster-Whisper transcription model could not be loaded. Check your local model setup or enter your transcript manually below."
            ) from exc

    cache_key = (
        settings.speaker_booth_whisper_model,
        settings.speaker_booth_whisper_device,
        settings.speaker_booth_whisper_compute_type,
        settings.speaker_booth_whisper_cpu_threads,
        settings.speaker_booth_whisper_local_files_only,
    )

    with _MODEL_LOCK:
        cached = _MODEL_CACHE.get(cache_key)
        if cached is not None:
            return cached

        os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
        try:
            from faster_whisper import WhisperModel
        except ImportError as exc:
            logger.error("faster-whisper package is not installed")
            raise TranscriptionModelUnavailableError(
                "Local transcription dependency (faster-whisper) is not installed on the backend. Run `pip install -r backend/requirements.txt` and restart the server, or enter your transcript manually below."
            ) from exc

        try:
            model = WhisperModel(
                settings.speaker_booth_whisper_model,
                device=settings.speaker_booth_whisper_device,
                compute_type=settings.speaker_booth_whisper_compute_type,
                cpu_threads=settings.speaker_booth_whisper_cpu_threads,
                local_files_only=settings.speaker_booth_whisper_local_files_only,
            )
        except Exception as exc:
            logger.error(
                "Failed to load or download Faster-Whisper model",
                extra={
                    "extra_fields": {
                        "model": settings.speaker_booth_whisper_model,
                        "exc_type": type(exc).__name__,
                    }
                },
            )
            raise TranscriptionModelUnavailableError(
                f"Unable to load or download the local Faster-Whisper '{settings.speaker_booth_whisper_model}' model. "
                "Verify network access on first run for model download (or pre-cache it locally), or enter your transcript manually below."
            ) from exc

        _MODEL_CACHE[cache_key] = model
        return model


class SpeakerBoothTranscriptionService:
    """Validates recorded microphone audio and transcribes it locally using Faster-Whisper."""

    def __init__(
        self,
        *,
        settings: Settings,
        model_factory: Callable[..., Any] | None = None,
    ) -> None:
        self.settings = settings
        self.model_factory = model_factory

    def transcribe_upload(self, upload: UploadFile) -> SpeakerBoothTranscribeResponse:
        base_content_type = _normalize_content_type(upload.content_type)
        if base_content_type and base_content_type not in _ALLOWED_CONTENT_TYPES:
            raise InvalidAudioError(
                f"Unsupported audio format '{base_content_type}'. Please upload a browser-recorded audio clip (WebM, Ogg, MP4, WAV, MP3, or FLAC)."
            )

        suffix = _resolve_temp_extension(upload.filename, base_content_type)
        audio_bytes = _read_bounded_upload(upload, self.settings.speaker_booth_max_audio_bytes)
        if not audio_bytes:
            raise EmptyAudioError(
                "The uploaded audio recording is empty. Please record audio before transcribing."
            )

        temp_path: Path | None = None
        try:
            with tempfile.NamedTemporaryFile(
                prefix="speaker_booth_",
                suffix=suffix,
                delete=False,
            ) as tmp:
                tmp.write(audio_bytes)
                temp_path = Path(tmp.name)

            audio_pcm, decoded_duration = decode_audio_to_pcm16k(temp_path)
        finally:
            if temp_path is not None:
                try:
                    temp_path.unlink(missing_ok=True)
                except OSError:
                    pass

        model = _get_or_load_whisper_model(self.settings, self.model_factory)

        try:
            transcribe_kwargs: dict[str, Any] = {
                "language": "en",
                "beam_size": self.settings.speaker_booth_whisper_beam_size,
                "condition_on_previous_text": False,
                "repetition_penalty": 1.1,
                "vad_filter": self.settings.speaker_booth_whisper_vad_filter,
            }
            if self.settings.speaker_booth_whisper_vad_filter:
                transcribe_kwargs["vad_parameters"] = {
                    "threshold": 0.35,
                    "min_silence_duration_ms": 500,
                }

            segments_iter, info = model.transcribe(audio_pcm, **transcribe_kwargs)
            parts = [
                seg.text.strip()
                for seg in segments_iter
                if getattr(seg, "text", None) and seg.text.strip()
            ]
        except Exception as exc:
            logger.error(
                "Faster-Whisper transcription failed",
                extra={"extra_fields": {"exc_type": type(exc).__name__}},
            )
            raise TranscriptionFailedError(
                "Local audio transcription failed while processing your recording. Your session metrics are preserved—you can retry or enter your transcript manually below."
            ) from exc

        cleaned_transcript = re.sub(r"\s+", " ", " ".join(parts)).strip()
        duration_out = round(float(getattr(info, "duration", decoded_duration) or decoded_duration), 2)
        detected_language = getattr(info, "language", "en") or "en"

        if not cleaned_transcript:
            return SpeakerBoothTranscribeResponse(
                transcript="",
                status="no_speech",
                language=detected_language,
                duration_seconds=duration_out,
                model=self.settings.speaker_booth_whisper_model,
                word_count=0,
                message=(
                    "No recognizable speech was detected in the recorded audio. "
                    "Check your microphone volume or enter your spoken transcript manually below."
                ),
            )

        word_count = len(re.findall(r"[A-Za-z0-9']+", cleaned_transcript))
        return SpeakerBoothTranscribeResponse(
            transcript=cleaned_transcript,
            status="completed",
            language=detected_language,
            duration_seconds=duration_out,
            model=self.settings.speaker_booth_whisper_model,
            word_count=word_count,
            message=None,
        )
