"""Integration tests for local Faster-Whisper Speaker Booth transcription."""

import io
from pathlib import Path
from types import SimpleNamespace
import wave

from fastapi import FastAPI
from fastapi.testclient import TestClient
import pytest

from app.core.config import Settings

_FIXTURE_WEBM = Path(__file__).resolve().parents[1] / "fixtures" / "speaker_booth_sample.webm"


def _make_silence_wav_bytes(duration_seconds: float = 1.5, sample_rate: int = 16000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(b"\x00" * int(sample_rate * duration_seconds) * 2)
    return buf.getvalue()


def _make_empty_wav_header_bytes(sample_rate: int = 16000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(b"")
    return buf.getvalue()


def test_transcribe_valid_webm_audio_with_real_faster_whisper(
    app: FastAPI, client: TestClient
) -> None:
    if not _FIXTURE_WEBM.exists():
        pytest.skip("Sample WebM audio fixture missing.")

    app.state.settings = app.state.settings.model_copy(
        update={
            "speaker_booth_whisper_model": "base.en",
            "speaker_booth_whisper_device": "cpu",
            "speaker_booth_whisper_compute_type": "int8",
            "speaker_booth_whisper_local_files_only": True,
        }
    )

    resp = client.post(
        "/api/v1/speaker-booth/transcribe",
        files={
            "audio": (
                "speaker-booth-recording.webm",
                _FIXTURE_WEBM.read_bytes(),
                "audio/webm;codecs=opus",
            )
        },
    )

    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["status"] == "completed"
    assert body["model"] == "base.en"
    assert body["language"] == "en"
    assert body["duration_seconds"] > 1.0
    assert body["word_count"] >= 4
    lowered = body["transcript"].lower()
    assert "public" in lowered
    assert "speaking" in lowered
    assert "clarity" in lowered
    assert body["message"] is None


def test_transcribe_silent_audio_returns_no_speech_without_fabrication(
    app: FastAPI, client: TestClient
) -> None:
    app.state.settings = app.state.settings.model_copy(
        update={"speaker_booth_whisper_local_files_only": True}
    )

    resp = client.post(
        "/api/v1/speaker-booth/transcribe",
        files={"audio": ("silence.wav", _make_silence_wav_bytes(), "audio/wav")},
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["status"] == "no_speech"
    assert body["transcript"] == ""
    assert body["word_count"] == 0
    assert body["message"]


def test_transcribe_rejects_empty_and_missing_audio(client: TestClient) -> None:
    missing = client.post("/api/v1/speaker-booth/transcribe")
    assert missing.status_code == 422
    assert missing.json()["error"]["code"] == "VALIDATION_ERROR"

    empty_bytes = client.post(
        "/api/v1/speaker-booth/transcribe",
        files={"audio": ("empty.webm", b"", "audio/webm")},
    )
    assert empty_bytes.status_code == 400
    assert empty_bytes.json()["error"]["code"] == "EMPTY_AUDIO"

    empty_samples = client.post(
        "/api/v1/speaker-booth/transcribe",
        files={"audio": ("empty.wav", _make_empty_wav_header_bytes(), "audio/wav")},
    )
    assert empty_samples.status_code == 400
    assert empty_samples.json()["error"]["code"] == "EMPTY_AUDIO"


def test_transcribe_rejects_invalid_and_corrupted_audio(client: TestClient) -> None:
    bad_mime = client.post(
        "/api/v1/speaker-booth/transcribe",
        files={"audio": ("notes.txt", b"hello world", "text/plain")},
    )
    assert bad_mime.status_code == 400
    assert bad_mime.json()["error"]["code"] == "INVALID_AUDIO"

    bad_ext = client.post(
        "/api/v1/speaker-booth/transcribe",
        files={"audio": ("payload.json", b'{"fake": true}', "application/octet-stream")},
    )
    assert bad_ext.status_code == 400
    assert bad_ext.json()["error"]["code"] == "INVALID_AUDIO"

    corrupt_webm = client.post(
        "/api/v1/speaker-booth/transcribe",
        files={"audio": ("corrupt.webm", b"not-a-valid-webm-container-payload", "audio/webm")},
    )
    assert corrupt_webm.status_code == 400
    assert corrupt_webm.json()["error"]["code"] == "INVALID_AUDIO"


def test_transcribe_rejects_oversized_audio_upload(tmp_path: Path) -> None:
    from app.main import create_app

    small_limit_settings = Settings(
        _env_file=None,
        app_env="test",
        database_url=f"sqlite:///{(tmp_path / 'limit_test.db').as_posix()}",
        jwt_secret_key="test-jwt-secret-key-at-least-32-chars-long-2026",
        ip_hash_pepper="test-ip-hash-pepper-secret-2026",
        speaker_booth_max_audio_bytes=2048,
    )
    limited_app = create_app(small_limit_settings)
    with TestClient(limited_app) as limited_client:
        too_big = b"0" * 4096
        resp = limited_client.post(
            "/api/v1/speaker-booth/transcribe",
            files={"audio": ("large.webm", too_big, "audio/webm")},
        )
    limited_app.state.db_manager.dispose()
    assert resp.status_code == 413
    assert resp.json()["error"]["code"] == "PAYLOAD_TOO_LARGE"


def test_transcribe_handles_model_load_and_runtime_failures_without_fabrication(
    app: FastAPI, client: TestClient
) -> None:
    wav_bytes = _make_silence_wav_bytes(0.5)

    def _failing_model_loader(_settings: Settings):
        raise OSError("Simulated offline HuggingFace model download error")

    app.state.speaker_booth_model_factory = _failing_model_loader
    model_err = client.post(
        "/api/v1/speaker-booth/transcribe",
        files={"audio": ("clip.wav", wav_bytes, "audio/wav")},
    )
    assert model_err.status_code == 503
    assert model_err.json()["error"]["code"] == "TRANSCRIPTION_MODEL_UNAVAILABLE"
    assert "transcript" not in model_err.json()

    class _CrashingWhisperModel:
        def transcribe(self, *_args, **_kwargs):
            raise RuntimeError("Simulated CTranslate2 inference crash")

    app.state.speaker_booth_model_factory = lambda _s: _CrashingWhisperModel()
    runtime_err = client.post(
        "/api/v1/speaker-booth/transcribe",
        files={"audio": ("clip.wav", wav_bytes, "audio/wav")},
    )
    assert runtime_err.status_code == 500
    assert runtime_err.json()["error"]["code"] == "TRANSCRIPTION_FAILED"
    assert "transcript" not in runtime_err.json()

    class _SuccessfulWhisperModel:
        def transcribe(self, *_args, **_kwargs):
            return (
                iter([SimpleNamespace(text="  Real backend transcript from model  ")]),
                SimpleNamespace(language="en", duration=1.5),
            )

    app.state.speaker_booth_model_factory = lambda _s: _SuccessfulWhisperModel()
    ok = client.post(
        "/api/v1/speaker-booth/transcribe",
        files={"audio": ("clip.wav", wav_bytes, "audio/wav")},
    )
    assert ok.status_code == 200
    assert ok.json() == {
        "transcript": "Real backend transcript from model",
        "status": "completed",
        "language": "en",
        "duration_seconds": 1.5,
        "model": "base.en",
        "word_count": 5,
        "message": None,
    }


def test_transcribe_rate_limit_is_isolated_from_ai_endpoints(
    app: FastAPI, client: TestClient
) -> None:
    app.state.settings = app.state.settings.model_copy(
        update={"rate_limit_transcription_max": 2, "rate_limit_transcription_window_seconds": 300}
    )

    class _OkModel:
        def transcribe(self, *_args, **_kwargs):
            return (
                iter([SimpleNamespace(text="Hello booth")]),
                SimpleNamespace(language="en", duration=0.5),
            )

    app.state.speaker_booth_model_factory = lambda _s: _OkModel()
    wav_bytes = _make_silence_wav_bytes(0.5)

    r1 = client.post("/api/v1/speaker-booth/transcribe", files={"audio": ("a.wav", wav_bytes, "audio/wav")})
    r2 = client.post("/api/v1/speaker-booth/transcribe", files={"audio": ("a.wav", wav_bytes, "audio/wav")})
    r3 = client.post("/api/v1/speaker-booth/transcribe", files={"audio": ("a.wav", wav_bytes, "audio/wav")})
    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r3.status_code == 429
    assert r3.json()["error"]["code"] == "RATE_LIMIT_EXCEEDED"

    # Assistant status remains unaffected
    status_resp = client.get("/api/v1/assistant/status")
    assert status_resp.status_code == 200
