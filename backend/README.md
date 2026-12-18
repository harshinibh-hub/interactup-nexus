# InteractUp Nexus Backend

FastAPI + SQLAlchemy 2.x + Alembic + MySQL 8.x backend for InteractUp Nexus.

## Quick Start

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
# Edit backend/.env with your MySQL credentials and generated secrets
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m app.scripts.seed_catalog
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

## Speaker Booth Local Transcription (Faster-Whisper)

Speaker Booth audio transcription (`POST /api/v1/speaker-booth/transcribe`) runs locally on CPU using `faster-whisper` (`base.en`, `device="cpu"`, `compute_type="int8"`) and `av` (PyAV bundled FFmpeg codecs — no system `ffmpeg` binary or GPU/CUDA toolkit is required).

### Install Dependencies (CPU-only)

```powershell
# From the repository root (or using backend\.venv\Scripts\python.exe)
python -m pip install -r backend/requirements.txt
# Or install just the transcription packages into an existing backend environment:
python -m pip install faster-whisper python-multipart
```

### Pre-download / Verify the Faster-Whisper Model (Optional)

On first transcription, `faster-whisper` automatically downloads `Systran/faster-whisper-base.en` (~145 MB) into your local Hugging Face cache. You can pre-download and verify it upfront:

```powershell
python -c "from faster_whisper import WhisperModel; WhisperModel('base.en', device='cpu', compute_type='int8')"
```

Optional environment overrides in `backend/.env`:
- `SPEAKER_BOOTH_WHISPER_MODEL="base.en"` (`tiny.en` for even lower memory/latency, `base.en` default)
- `SPEAKER_BOOTH_WHISPER_COMPUTE_TYPE="int8"` (`int8`, `float32`, or `int8_float32`)
- `SPEAKER_BOOTH_WHISPER_CPU_THREADS=4`
- `SPEAKER_BOOTH_MAX_AUDIO_BYTES=10485760` (10 MB upload cap)

## Running Tests

```powershell
# SQLite isolated mode
.\.venv\Scripts\python.exe -m pytest -v

# Against dedicated MySQL 8.x test database
$env:TEST_DATABASE_URL="mysql+pymysql://interactup_test:PASSWORD@127.0.0.1:3306/interactup_nexus_test?charset=utf8mb4"
.\.venv\Scripts\python.exe -m pytest -v
```

See `../docs/` for full architecture, schema, ER diagram, API, security, setup, testing, and deployment documentation.
