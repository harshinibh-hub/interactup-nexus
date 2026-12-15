"""Integration & security tests for Uppy AI chat and Speaker Booth AI review."""

from types import SimpleNamespace
import json

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.logging import sanitize_log_data


class _FakeInteractionsClient:
    """Minimal fake Gemini Interactions client capturing request arguments."""

    def __init__(self, handler):
        self._handler = handler
        self.calls: list[dict] = []
        self.interactions = self

    def create(self, **kwargs):
        self.calls.append(kwargs)
        return self._handler(kwargs)


def test_assistant_status_and_missing_api_key_return_honest_503(client: TestClient) -> None:
    status_resp = client.get("/api/v1/assistant/status")
    assert status_resp.status_code == 200
    body = status_resp.json()
    assert body["configured"] is False
    dest_ids = {d["id"] for d in body["destinations"]}
    hrefs = [d["href"] for d in body["destinations"]]
    assert "booth" in dest_ids
    assert "home" in dest_ids
    assert all("/admin" not in h and "/team" not in h for h in hrefs)

    chat_resp = client.post(
        "/api/v1/assistant/chat",
        json={"message": "What is InteractUp?", "history": [], "current_page": "/#home"},
    )
    assert chat_resp.status_code == 503
    assert chat_resp.json()["error"]["code"] == "AI_NOT_CONFIGURED"

    booth_resp = client.post(
        "/api/v1/speaker-booth/review",
        json={
            "topic": "How impromptu public speaking conquered my stage fear",
            "transcript": "Public speaking used to scare me, but daily 30 second drills helped me slow down.",
            "duration_seconds": 28,
            "metrics": {
                "word_count": 15,
                "estimated_wpm": 32,
                "filler_count": 0,
                "filler_words": [],
                "pause_count": 1,
                "transcript_completeness": "complete",
            },
        },
    )
    assert booth_resp.status_code == 503
    assert booth_resp.json()["error"]["code"] == "AI_NOT_CONFIGURED"


def test_placeholder_gemini_key_is_rejected_as_unconfigured() -> None:
    s1 = Settings(_env_file=None, app_env="test", gemini_api_key="YOUR_KEY_HERE")
    s2 = Settings(_env_file=None, app_env="test", gemini_api_key="CHANGE_ME_GEMINI")
    s3 = Settings(_env_file=None, app_env="test", gemini_api_key="  ")
    assert s1.has_valid_gemini_key is False
    assert s2.has_valid_gemini_key is False
    assert s3.has_valid_gemini_key is False


def test_uppy_chat_multiturn_navigation_and_private_data_isolation(
    app: FastAPI, client: TestClient, staff_users: dict
) -> None:
    # Create a private inquiry that Uppy must NEVER see or leak
    inq_resp = client.post(
        "/api/v1/inquiries",
        json={
            "inquiry_type": "general",
            "audience_role": "student",
            "full_name": "Confidential Student SecretName",
            "email": "secret-student@example.com",
            "subject": "Private inquiry subject",
            "message": "Please do not expose this private inquiry to the public chatbot.",
            "source_section": "contact",
            "consent_accepted": True,
        },
    )
    assert inq_resp.status_code == 201

    fake_client = _FakeInteractionsClient(
        lambda kwargs: SimpleNamespace(
            output_text=json.dumps(
                {
                    "answer": "Opening the 30-Second Speaker Booth for you now.",
                    "navigation_destination": "booth",
                    "suggested_followups": ["How do the metrics work?"],
                    "grounding_note": "verified_website_info",
                }
            )
        )
    )
    app.state.ai_client_factory = lambda: fake_client

    resp = client.post(
        "/api/v1/assistant/chat",
        json={
            "message": "Take me there",
            "current_page": "/#home",
            "history": [
                {"role": "user", "content": "What is the Speaker Booth?"},
                {
                    "role": "assistant",
                    "content": "It is InteractUp's free 30-second impromptu speaking practice booth.",
                },
            ],
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["navigation"] == {
        "action": "navigate",
        "destination": "booth",
        "label": "30-Second Speaker Booth",
        "href": "/booth#booth",
    }
    assert data["grounding_note"] == "verified_website_info"

    # Verify Gemini received multi-turn history, verified public catalog, store=False, and ZERO private PII
    assert len(fake_client.calls) == 1
    call = fake_client.calls[0]
    assert call["store"] is False
    assert call["model"] == "gemini-4-hydrogen"
    assert len(call["input"]) == 3
    assert call["input"][0]["type"] == "user_input"
    assert call["input"][1]["type"] == "model_output"
    assert call["input"][2]["content"][0]["text"] == "Take me there"

    sys_prompt = call["system_instruction"]
    assert "6,000+" in sys_prompt
    assert "University Immersion" in sys_prompt
    assert "Core Student Community" in sys_prompt
    assert "Confidential Student SecretName" not in sys_prompt
    assert "secret-student@example.com" not in sys_prompt
    assert staff_users["admin"]["email"] not in sys_prompt


def test_speaker_booth_review_validation_and_structured_output(
    app: FastAPI, client: TestClient
) -> None:
    # Reject unusable short transcript (< 5 words)
    short_resp = client.post(
        "/api/v1/speaker-booth/review",
        json={
            "topic": "Why soft skills matter",
            "transcript": "Hello there",
            "duration_seconds": 10,
            "metrics": {
                "word_count": 2,
                "estimated_wpm": 12,
                "filler_count": 0,
                "filler_words": [],
                "pause_count": 0,
                "transcript_completeness": "partial",
            },
        },
    )
    assert short_resp.status_code == 422

    # Valid review request returns structured feedback
    fake_client = _FakeInteractionsClient(
        lambda _kwargs: SimpleNamespace(
            output_text=json.dumps(
                {
                    "overall_feedback": "Clear, focused 30-second argument with a practical example.",
                    "topic_relevance": "Directly addressed soft skills in modern teams.",
                    "clarity": "Easy to follow from opening claim to conclusion.",
                    "structure": "Good opening hook; could tighten the final wrap-up sentence.",
                    "reasoning": "Supported the claim with a concrete peer collaboration example.",
                    "vocabulary": "Clear everyday phrasing with minimal hedging.",
                    "strengths": ["Direct opening claim", "Concrete team example"],
                    "improvements": ["Add a crisp closing takeaway line"],
                    "better_answer_suggestion": "Start with one clear thesis, illustrate it in one sentence, and end with a memorable action step.",
                    "next_practice": "Try delivering a 1-sentence conclusion before the final 5 seconds.",
                }
            )
        )
    )
    app.state.ai_client_factory = lambda: fake_client

    ok_resp = client.post(
        "/api/v1/speaker-booth/review",
        json={
            "topic": "Why soft skills and emotional wellness are the ultimate modern hard skills",
            "transcript": "Soft skills help teams collaborate clearly during tough deadlines and keep everyone aligned under pressure.",
            "duration_seconds": 30,
            "metrics": {
                "word_count": 16,
                "estimated_wpm": 32,
                "filler_count": 0,
                "filler_words": [],
                "pause_count": 1,
                "transcript_completeness": "complete",
            },
        },
    )
    assert ok_resp.status_code == 200
    body = ok_resp.json()
    assert body["metrics_context"] == {
        "word_count": 16,
        "duration_seconds": 30,
        "estimated_wpm": 32,
    }
    assert "does not evaluate voice tone" in body["disclaimer"]
    assert len(body["strengths"]) == 2


def test_ai_error_handling_invalid_schema_timeout_quota_and_rate_limit(
    app: FastAPI, client: TestClient
) -> None:
    # 1. Invalid navigation destination / malformed model response -> 502 AI_INVALID_RESPONSE
    app.state.ai_client_factory = lambda: _FakeInteractionsClient(
        lambda _k: SimpleNamespace(
            output_text=json.dumps(
                {
                    "answer": "Trying invalid route",
                    "navigation_destination": "/admin",
                    "suggested_followups": [],
                    "grounding_note": "mixed",
                }
            )
        )
    )
    bad_nav = client.post("/api/v1/assistant/chat", json={"message": "Open admin"})
    assert bad_nav.status_code == 502
    assert bad_nav.json()["error"]["code"] == "AI_INVALID_RESPONSE"

    # 2. Timeout -> 504 AI_TIMEOUT
    def _raise_timeout(_k):
        raise TimeoutError("Timed out")

    app.state.ai_client_factory = lambda: _FakeInteractionsClient(_raise_timeout)
    timeout_resp = client.post("/api/v1/assistant/chat", json={"message": "Hello"})
    assert timeout_resp.status_code == 504
    assert timeout_resp.json()["error"]["code"] == "AI_TIMEOUT"

    # 3. Quota 429 from provider -> 503 AI_QUOTA_EXCEEDED
    class _QuotaErr(Exception):
        status_code = 429

    def _raise_quota(_k):
        raise _QuotaErr("Resource exhausted")

    app.state.ai_client_factory = lambda: _FakeInteractionsClient(_raise_quota)
    quota_resp = client.post("/api/v1/assistant/chat", json={"message": "Hello"})
    assert quota_resp.status_code == 503
    assert quota_resp.json()["error"]["code"] == "AI_QUOTA_EXCEEDED"

    # 4. Rate limit on AI endpoints (test_settings max=20 per window)
    app.state.ai_client_factory = lambda: _FakeInteractionsClient(
        lambda _k: SimpleNamespace(
            output_text=json.dumps(
                {
                    "answer": "Ok",
                    "navigation_destination": "none",
                    "suggested_followups": [],
                    "grounding_note": "general_ai_response",
                }
            )
        )
    )
    hit_429 = False
    for _ in range(25):
        r = client.post("/api/v1/assistant/chat", json={"message": "Ping"})
        if r.status_code == 429:
            hit_429 = True
            break
    assert hit_429 is True


def test_logging_redacts_gemini_api_key() -> None:
    cleaned = sanitize_log_data(
        {"gemini_api_key": "AIzaSecret123", "x-goog-api-key": "AIzaSecret456", "ok": "val"}
    )
    assert cleaned["gemini_api_key"] == "[REDACTED]"
    assert cleaned["x-goog-api-key"] == "[REDACTED]"
    assert cleaned["ok"] == "val"
