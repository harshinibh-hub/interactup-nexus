"""Live Gemini API integration tests (run explicitly with RUN_LIVE_GEMINI_TESTS=1)."""

import os
import time

from fastapi import FastAPI
from fastapi.testclient import TestClient
from google import genai
import pytest

from app.core.config import get_settings

_RUN_LIVE = os.getenv("RUN_LIVE_GEMINI_TESTS") == "1"


@pytest.mark.skipif(not _RUN_LIVE, reason="Set RUN_LIVE_GEMINI_TESTS=1 to run live Gemini API checks.")
def test_live_gemini_minimal_ok() -> None:
    settings = get_settings()
    assert settings.has_valid_gemini_key, "Valid GEMINI_API_KEY must be configured."

    client = genai.Client(
        api_key=settings.gemini_api_key,
        http_options={"retry_options": {"attempts": 1}},
    )
    started = time.perf_counter()
    interaction = client.interactions.create(
        model=settings.gemini_model,
        input="Reply with exactly: OK",
        generation_config={"thinking_level": "low"},
        store=False,
        timeout=settings.gemini_timeout_seconds,
    )
    elapsed_ms = round((time.perf_counter() - started) * 1000.0, 2)
    text = (getattr(interaction, "output_text", None) or "").strip()
    print(
        f"\n[LIVE GEMINI OK] model={settings.gemini_model} status=200 "
        f"elapsed_ms={elapsed_ms} retries=0 output={text!r}"
    )
    assert text == "OK"


@pytest.mark.skipif(not _RUN_LIVE, reason="Set RUN_LIVE_GEMINI_TESTS=1 to run live Gemini API checks.")
def test_live_uppy_chat_and_speaker_booth_endpoints(
    app: FastAPI, client: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    live_settings = get_settings()
    assert live_settings.has_valid_gemini_key
    app.state.settings = app.state.settings.model_copy(
        update={
            "gemini_api_key": live_settings.gemini_api_key,
            "gemini_model": live_settings.gemini_model,
            "gemini_fallback_model": live_settings.gemini_fallback_model,
            "gemini_max_retries": live_settings.gemini_max_retries,
            "gemini_connect_timeout_seconds": live_settings.gemini_connect_timeout_seconds,
            "gemini_response_timeout_seconds": live_settings.gemini_response_timeout_seconds,
            "gemini_timeout_seconds": live_settings.gemini_timeout_seconds,
        }
    )

    def _retry_stats() -> tuple[int, str]:
        retries = [
            rec
            for rec in caplog.records
            if rec.name == "app.ai" and "Retrying transient Gemini failure" in rec.getMessage()
        ]
        used_model = live_settings.gemini_model
        for rec in retries:
            extra = getattr(rec, "extra_fields", {})
            if isinstance(extra, dict) and extra.get("next_model"):
                used_model = str(extra["next_model"])
        caplog.clear()
        return len(retries), used_model

    caplog.set_level("WARNING", logger="app.ai")

    # 1. Greeting
    t0 = time.perf_counter()
    greet = client.post(
        "/api/v1/assistant/chat",
        json={"message": "Hello Uppy!", "history": [], "current_page": "/#home"},
    )
    retries_0, model_0 = _retry_stats()
    elapsed_0 = round((time.perf_counter() - t0) * 1000, 2)
    print(
        f"\n[LIVE UPPY GREETING] configured_model={live_settings.gemini_model} "
        f"final_model={model_0} status={greet.status_code} "
        f"elapsed_ms={elapsed_0} retries={retries_0}"
    )
    assert greet.status_code == 200, greet.text
    greet_body = greet.json()
    assert len(greet_body["answer"]) > 5

    # 2. InteractUp question with conversation history
    t1 = time.perf_counter()
    info_resp = client.post(
        "/api/v1/assistant/chat",
        json={
            "message": "What is University Immersion?",
            "current_page": "/#home",
            "history": [
                {"role": "user", "content": "Hello Uppy!"},
                {"role": "assistant", "content": greet_body["answer"]},
            ],
        },
    )
    retries_1, model_1 = _retry_stats()
    elapsed_1 = round((time.perf_counter() - t1) * 1000, 2)
    print(
        f"[LIVE UPPY QUESTION] configured_model={live_settings.gemini_model} "
        f"final_model={model_1} status={info_resp.status_code} "
        f"elapsed_ms={elapsed_1} retries={retries_1}"
    )
    assert info_resp.status_code == 200, info_resp.text
    info_body = info_resp.json()
    assert len(info_body["answer"]) > 10

    # 3. Third consecutive message: follow-up navigation with accumulated history
    t2 = time.perf_counter()
    follow = client.post(
        "/api/v1/assistant/chat",
        json={
            "message": "Take me to the Speaker Booth",
            "current_page": "/immersion#immersion",
            "history": [
                {"role": "user", "content": "Hello Uppy!"},
                {"role": "assistant", "content": greet_body["answer"]},
                {"role": "user", "content": "What is University Immersion?"},
                {"role": "assistant", "content": info_body["answer"]},
            ],
        },
    )
    retries_2, model_2 = _retry_stats()
    elapsed_2 = round((time.perf_counter() - t2) * 1000, 2)
    print(
        f"[LIVE UPPY FOLLOWUP] configured_model={live_settings.gemini_model} "
        f"final_model={model_2} status={follow.status_code} "
        f"elapsed_ms={elapsed_2} retries={retries_2}"
    )
    assert follow.status_code == 200, follow.text
    follow_body = follow.json()
    assert follow_body["navigation"] is not None
    assert follow_body["navigation"]["destination"] == "booth"

    # 4. Speaker Booth AI review
    t3 = time.perf_counter()
    booth = client.post(
        "/api/v1/speaker-booth/review",
        json={
            "topic": "Why clarity matters more than speed in impromptu speaking",
            "transcript": (
                "When you only have thirty seconds to speak, rushing through five ideas "
                "usually confuses listeners. Instead, stating one clear takeaway first "
                "and backing it with a brief real-world example makes your point memorable."
            ),
            "duration_seconds": 29,
            "metrics": {
                "word_count": 35,
                "estimated_wpm": 72,
                "filler_count": 0,
                "filler_words": [],
                "pause_count": 1,
                "transcript_completeness": "complete",
            },
        },
    )
    retries_3, model_3 = _retry_stats()
    elapsed_3 = round((time.perf_counter() - t3) * 1000, 2)
    print(
        f"[LIVE BOOTH REVIEW] configured_model={live_settings.gemini_model} "
        f"final_model={model_3} status={booth.status_code} "
        f"elapsed_ms={elapsed_3} retries={retries_3}"
    )
    assert booth.status_code == 200, booth.text
    booth_body = booth.json()
    assert booth_body["overall_feedback"]
    assert booth_body["topic_relevance"]
    assert len(booth_body["strengths"]) >= 1
    assert len(booth_body["improvements"]) >= 1
    assert "does not evaluate voice tone" in booth_body["disclaimer"]
