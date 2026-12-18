"""Integration & security tests for Uppy AI chat, Speaker Booth AI review, and bounded retries."""

from types import SimpleNamespace
import json
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
import httpx

from app.core.config import Settings
from app.core.logging import sanitize_log_data
from app.services.ai_service import GeminiAIService


class _FakeInteractionsClient:
    """Minimal fake Gemini Interactions client capturing request arguments."""

    def __init__(self, handler):
        self._handler = handler
        self.calls: list[dict] = []
        self.interactions = self

    def create(self, **kwargs):
        self.calls.append(kwargs)
        return self._handler(kwargs)


def test_assistant_status_and_missing_api_key_return_honest_503(
    app: FastAPI, client: TestClient
) -> None:
    app.state.settings = Settings(
        _env_file=None,
        app_env="test",
        database_url=app.state.settings.database_url,
        jwt_secret_key="test-jwt-secret-key-at-least-32-chars-long-2026",
        ip_hash_pepper="test-ip-hash-pepper-secret-2026",
        gemini_api_key=None,
    )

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
    s4 = Settings(_env_file=None, app_env="test", gemini_api_key="YOUR_NEW_GEMINI_API_KEY")
    assert s1.has_valid_gemini_key is False
    assert s2.has_valid_gemini_key is False
    assert s3.has_valid_gemini_key is False
    assert s4.has_valid_gemini_key is False


def test_sdk_client_disables_hidden_internal_retries_and_sets_separate_timeouts() -> None:
    settings = Settings(
        _env_file=None,
        app_env="test",
        gemini_api_key="valid-test-key-1234567890",
        gemini_connect_timeout_seconds=4.5,
        gemini_response_timeout_seconds=14.0,
    )
    service = GeminiAIService(settings=settings)
    with patch("app.services.ai_service.genai.Client") as mock_client_cls:
        service._require_configured_client()
        mock_client_cls.assert_called_once()
        kwargs = mock_client_cls.call_args.kwargs
        assert kwargs["api_key"] == "valid-test-key-1234567890"
        http_opts = kwargs["http_options"]
        assert http_opts["retry_options"] == {"attempts": 1}
        timeout_cfg = http_opts["client_args"]["timeout"]
        assert timeout_cfg.connect == 4.5
        assert timeout_cfg.read == 14.0


def test_uppy_chat_greeting_and_retry_recovery_preserve_context(
    app: FastAPI, client: TestClient
) -> None:
    attempts = {"n": 0}

    def _handler(kwargs):
        attempts["n"] += 1
        if attempts["n"] == 1:
            err = Exception("Service Unavailable")
            err.status_code = 503
            raise err
        return SimpleNamespace(
            output_text=json.dumps(
                {
                    "answer": "Hi! I am Uppy, ready to help you explore InteractUp.",
                    "navigation_destination": "none",
                    "suggested_followups": ["What is InteractUp?"],
                    "grounding_note": "verified_website_info",
                }
            )
        )

    fake_client = _FakeInteractionsClient(_handler)
    app.state.ai_client_factory = lambda: fake_client

    with patch("app.services.ai_service.time.sleep"):
        resp = client.post(
            "/api/v1/assistant/chat",
            json={"message": "Hello Uppy!", "history": [], "current_page": "/#home"},
        )

    assert resp.status_code == 200
    body = resp.json()
    assert set(body.keys()) == {
        "answer",
        "navigation",
        "suggested_followups",
        "grounding_note",
    }
    assert "Uppy" in body["answer"]
    assert body["navigation"] is None
    assert body["grounding_note"] == "verified_website_info"
    assert len(fake_client.calls) == 2
    assert fake_client.calls[1]["input"][-1]["content"][0]["text"] == "Hello Uppy!"
    assert "/#home" in fake_client.calls[1]["system_instruction"]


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
    assert call["model"] == app.state.settings.gemini_model
    assert call["generation_config"] == {"thinking_level": "low"}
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


def test_uppy_chat_consecutive_messages_and_history_normalization(
    app: FastAPI, client: TestClient
) -> None:
    fake_client = _FakeInteractionsClient(
        lambda kwargs: SimpleNamespace(
            output_text=json.dumps(
                {
                    "answer": f"Turn acknowledged ({len(kwargs['input'])} steps).",
                    "navigation_destination": "none",
                    "suggested_followups": ["Tell me about Live Projects"],
                    "grounding_note": "verified_website_info",
                }
            )
        )
    )
    app.state.ai_client_factory = lambda: fake_client

    # Three consecutive simulated turns from client
    history: list[dict[str, str]] = []
    for idx, user_msg in enumerate(
        [
            "Hello Uppy!",
            "What is University Immersion?",
            "How many students can join?",
        ],
        start=1,
    ):
        resp = client.post(
            "/api/v1/assistant/chat",
            json={"message": user_msg, "history": history, "current_page": "/immersion"},
        )
        assert resp.status_code == 200
        answer = resp.json()["answer"]
        history.append({"role": "user", "content": user_msg})
        history.append({"role": "assistant", "content": answer})
        assert len(fake_client.calls[idx - 1]["input"]) == (2 * idx - 1)

    # Leading assistant turn and consecutive same-role turns normalize cleanly into alternating steps
    norm_resp = client.post(
        "/api/v1/assistant/chat",
        json={
            "message": "Latest follow-up",
            "history": [
                {"role": "assistant", "content": "Welcome placeholder"},
                {"role": "user", "content": "First user text"},
                {"role": "user", "content": "Second user text"},
            ],
        },
    )
    assert norm_resp.status_code == 200
    last_steps = fake_client.calls[-1]["input"]
    assert [step["type"] for step in last_steps] == ["user_input"]
    assert "First user text" in last_steps[0]["content"][0]["text"]
    assert "Second user text" in last_steps[0]["content"][0]["text"]
    assert "Latest follow-up" in last_steps[0]["content"][0]["text"]
    assert "Welcome placeholder" not in last_steps[0]["content"][0]["text"]


def test_speaker_booth_review_validation_and_structured_output(
    app: FastAPI, client: TestClient
) -> None:
    # Reject empty / whitespace-only transcripts and short transcripts (< 5 words)
    for bad_transcript in ["", "   ", "Hello there"]:
        short_resp = client.post(
            "/api/v1/speaker-booth/review",
            json={
                "topic": "Why soft skills matter",
                "transcript": bad_transcript,
                "duration_seconds": 10,
                "metrics": {
                    "word_count": 0 if not bad_transcript.strip() else 2,
                    "estimated_wpm": 0 if not bad_transcript.strip() else 12,
                    "filler_count": 0,
                    "filler_words": [],
                    "pause_count": 0,
                    "transcript_completeness": "empty" if not bad_transcript.strip() else "partial",
                },
            },
        )
        assert short_resp.status_code == 422
        assert short_resp.json()["error"]["code"] == "VALIDATION_ERROR"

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


def test_non_retryable_errors_fail_immediately_without_retries(
    app: FastAPI, client: TestClient
) -> None:
    for status_code, body, expected_http, expected_code in [
        (401, None, 503, "AI_UNAVAILABLE"),
        (403, None, 503, "AI_UNAVAILABLE"),
        (
            400,
            {"error": {"status": "INVALID_ARGUMENT", "message": "API key not valid. Please pass a valid API key."}},
            503,
            "AI_UNAVAILABLE",
        ),
        (
            400,
            {"error": {"status": "INVALID_ARGUMENT", "message": "Model gemini-unknown is not supported for interactions."}},
            503,
            "AI_MODEL_NOT_FOUND",
        ),
        (400, {"error": {"status": "INVALID_ARGUMENT", "message": "Bad JSON schema."}}, 502, "AI_INVALID_REQUEST"),
        (422, None, 502, "AI_INVALID_REQUEST"),
        (404, None, 503, "AI_MODEL_NOT_FOUND"),
    ]:
        class _ImmediateErr(Exception):
            pass

        err = _ImmediateErr("Provider error")
        err.status_code = status_code
        if body is not None:
            err.body = body

        fake_client = _FakeInteractionsClient(lambda _k, e=err: (_ for _ in ()).throw(e))
        app.state.ai_client_factory = lambda fc=fake_client: fc

        resp = client.post("/api/v1/assistant/chat", json={"message": "Hello"})
        assert resp.status_code == expected_http
        assert resp.json()["error"]["code"] == expected_code
        assert len(fake_client.calls) == 1, f"Status {status_code} ({body}) must not be retried"


def test_503_high_demand_retry_after_triggers_configured_fallback_model(
    app: FastAPI, client: TestClient
) -> None:
    app.state.settings = app.state.settings.model_copy(
        update={
            "gemini_model": "gemini-3.5-flash-lite",
            "gemini_fallback_model": "gemini-3.1-flash-lite",
            "gemini_timeout_seconds": 25.0,
        }
    )

    class _HighDemand503(Exception):
        status_code = 503
        headers = {"Retry-After": "30"}
        body = {
            "error": {
                "code": "service_unavailable",
                "message": "gemini-3.5-flash-lite is currently experiencing high demand.",
            }
        }

    def _handler(kwargs):
        if kwargs["model"] == "gemini-3.5-flash-lite":
            raise _HighDemand503("503 high demand")
        return SimpleNamespace(
            output_text=json.dumps(
                {
                    "answer": "Recovered cleanly via fallback model.",
                    "navigation_destination": "none",
                    "suggested_followups": ["Tell me more"],
                    "grounding_note": "verified_website_info",
                }
            )
        )

    fake_client = _FakeInteractionsClient(_handler)
    app.state.ai_client_factory = lambda: fake_client

    with patch("app.services.ai_service.time.sleep") as mock_sleep:
        resp = client.post("/api/v1/assistant/chat", json={"message": "What is InteractUp?"})

    assert resp.status_code == 200
    assert resp.json()["answer"] == "Recovered cleanly via fallback model."
    assert [c["model"] for c in fake_client.calls] == [
        "gemini-3.5-flash-lite",
        "gemini-3.1-flash-lite",
    ]
    assert mock_sleep.call_count == 0


def test_transient_500_502_504_and_timeouts_retry_and_exhaust_cleanly(
    app: FastAPI, client: TestClient
) -> None:
    app.state.settings = app.state.settings.model_copy(
        update={
            "gemini_model": "gemini-3.5-flash-lite",
            "gemini_fallback_model": "gemini-3.1-flash-lite",
            "gemini_max_retries": 2,
        }
    )

    # 1. Transient 502 then 504 recovered by retry
    seq = {"n": 0}

    def _recover_502_504(_kwargs):
        seq["n"] += 1
        if seq["n"] == 1:
            e = Exception("Bad Gateway")
            e.status_code = 502
            raise e
        if seq["n"] == 2:
            e = Exception("Gateway Timeout")
            e.status_code = 504
            raise e
        return SimpleNamespace(
            output_text=json.dumps(
                {
                    "answer": "Recovered after 502 and 504.",
                    "navigation_destination": "none",
                    "suggested_followups": [],
                    "grounding_note": "general_ai_response",
                }
            )
        )

    fake_client = _FakeInteractionsClient(_recover_502_504)
    app.state.ai_client_factory = lambda: fake_client
    with patch("app.services.ai_service.time.sleep"):
        ok_resp = client.post("/api/v1/assistant/chat", json={"message": "Hello"})
    assert ok_resp.status_code == 200
    assert len(fake_client.calls) == 3

    # 2. Exhausted 502 / 500 -> 503 AI_PROVIDER_UNAVAILABLE bounded by gemini_max_retries
    for code in (500, 502):
        err = Exception(f"HTTP {code}")
        err.status_code = code
        fc = _FakeInteractionsClient(lambda _k, e=err: (_ for _ in ()).throw(e))
        app.state.ai_client_factory = lambda c=fc: c
        with patch("app.services.ai_service.time.sleep"):
            r = client.post("/api/v1/assistant/chat", json={"message": "Hello"})
        assert r.status_code == 503
        assert r.json()["error"]["code"] == "AI_PROVIDER_UNAVAILABLE"
        assert len(fc.calls) == 3  # 1 + gemini_max_retries(2)

    # 3. Connection timeout (httpx.ConnectTimeout) & response timeout (httpx.ReadTimeout) -> 504 AI_TIMEOUT
    for timeout_exc in (
        httpx.ConnectTimeout("connect timed out"),
        httpx.ReadTimeout("read timed out"),
    ):
        tc = _FakeInteractionsClient(lambda _k, e=timeout_exc: (_ for _ in ()).throw(e))
        app.state.ai_client_factory = lambda c=tc: c
        with patch("app.services.ai_service.time.sleep"):
            tr = client.post("/api/v1/assistant/chat", json={"message": "Hello"})
        assert tr.status_code == 504
        assert tr.json()["error"]["code"] == "AI_TIMEOUT"
        assert len(tc.calls) == 3

    # 4. Connection error (httpx.ConnectError) -> retried then 503 AI_PROVIDER_UNAVAILABLE
    conn_client = _FakeInteractionsClient(
        lambda _k: (_ for _ in ()).throw(httpx.ConnectError("DNS/socket unreachable"))
    )
    app.state.ai_client_factory = lambda: conn_client
    with patch("app.services.ai_service.time.sleep"):
        cr = client.post("/api/v1/assistant/chat", json={"message": "Hello"})
    assert cr.status_code == 503
    assert cr.json()["error"]["code"] == "AI_PROVIDER_UNAVAILABLE"
    assert len(conn_client.calls) == 3

    # 5. Permanent zero-quota 429 ("limit: 0") -> immediate 503 AI_QUOTA_EXCEEDED without retry
    zero_err = Exception("429 Resource exhausted; quota limit: 0")
    zero_err.status_code = 429
    zc = _FakeInteractionsClient(lambda _k: (_ for _ in ()).throw(zero_err))
    app.state.ai_client_factory = lambda: zc
    zr = client.post("/api/v1/assistant/chat", json={"message": "Hello"})
    assert zr.status_code == 503
    assert zr.json()["error"]["code"] == "AI_QUOTA_EXCEEDED"
    assert len(zc.calls) == 1


def test_speaker_booth_handles_503_retry_recovery_and_exhaustion(
    app: FastAPI, client: TestClient
) -> None:
    booth_payload = {
        "topic": "Why clarity matters in impromptu speaking",
        "transcript": "Starting with one clear takeaway makes a thirty second answer immediately memorable.",
        "duration_seconds": 28,
        "metrics": {
            "word_count": 12,
            "estimated_wpm": 26,
            "filler_count": 0,
            "filler_words": [],
            "pause_count": 1,
            "transcript_completeness": "complete",
        },
    }

    # 1. Transient 503 recovers cleanly without losing transcript context
    attempts = {"n": 0}

    def _booth_retry_handler(_kwargs):
        attempts["n"] += 1
        if attempts["n"] == 1:
            e = Exception("Temporary 503")
            e.status_code = 503
            raise e
        return SimpleNamespace(
            output_text=json.dumps(
                {
                    "overall_feedback": "Strong opening takeaway.",
                    "topic_relevance": "Directly on topic.",
                    "clarity": "Crisp and readable.",
                    "structure": "Good thesis-first structure.",
                    "reasoning": "Clear cause and effect.",
                    "vocabulary": "Concise word choice.",
                    "strengths": ["Clear main takeaway"],
                    "improvements": ["Add a concrete example"],
                    "better_answer_suggestion": "Lead with your thesis and follow with one short example.",
                    "next_practice": "Try a 20-second example drill.",
                }
            )
        )

    fc = _FakeInteractionsClient(_booth_retry_handler)
    app.state.ai_client_factory = lambda: fc
    with patch("app.services.ai_service.time.sleep"):
        ok = client.post("/api/v1/speaker-booth/review", json=booth_payload)
    assert ok.status_code == 200
    assert ok.json()["overall_feedback"] == "Strong opening takeaway."
    assert len(fc.calls) == 2

    # 2. Retry exhaustion returns honest 503 AI_PROVIDER_UNAVAILABLE
    exhausted_err = Exception("Service Unavailable")
    exhausted_err.status_code = 503
    fc_fail = _FakeInteractionsClient(
        lambda _k: (_ for _ in ()).throw(exhausted_err)
    )
    app.state.ai_client_factory = lambda: fc_fail
    with patch("app.services.ai_service.time.sleep"):
        fail = client.post("/api/v1/speaker-booth/review", json=booth_payload)
    assert fail.status_code == 503
    assert fail.json()["error"]["code"] == "AI_PROVIDER_UNAVAILABLE"
    assert len(fc_fail.calls) == 4


def test_bounded_retries_recover_transient_503_and_respect_retry_after() -> None:
    settings = Settings(
        _env_file=None,
        app_env="test",
        gemini_api_key="valid-test-key-1234567890",
        gemini_timeout_seconds=25.0,
    )
    sleep_calls: list[float] = []

    class _Transient503(Exception):
        status_code = 503

    class _RateLimit429(Exception):
        status_code = 429
        headers = {"Retry-After": "2"}

    attempts = {"n": 0}

    def _handler(_kwargs):
        attempts["n"] += 1
        if attempts["n"] == 1:
            raise _Transient503("Service temporarily unavailable")
        if attempts["n"] == 2:
            raise _RateLimit429("Slow down")
        return SimpleNamespace(
            output_text=json.dumps(
                {
                    "overall_feedback": "Recovered cleanly.",
                    "topic_relevance": "On topic.",
                    "clarity": "Clear.",
                    "structure": "Structured.",
                    "reasoning": "Good.",
                    "vocabulary": "Clear.",
                    "strengths": ["Clear opening"],
                    "improvements": ["Add example"],
                    "better_answer_suggestion": "Lead with thesis.",
                    "next_practice": "Time 10s intro.",
                }
            )
        )

    fake_client = _FakeInteractionsClient(_handler)
    service = GeminiAIService(
        settings=settings,
        client_factory=lambda: fake_client,
        max_retries=2,
        base_backoff_seconds=0.5,
        sleep_fn=sleep_calls.append,
    )
    from app.schemas.ai import SpeakerBoothMetricsInput, SpeakerBoothReviewRequest

    res = service.review_speaker_booth(
        SpeakerBoothReviewRequest(
            topic="Why clarity matters",
            transcript="Clarity helps every listener follow your main takeaway immediately.",
            duration_seconds=25,
            metrics=SpeakerBoothMetricsInput(word_count=9, estimated_wpm=22),
        )
    )
    assert res.overall_feedback == "Recovered cleanly."
    assert len(fake_client.calls) == 3
    assert len(sleep_calls) == 2
    assert 0.5 <= sleep_calls[0] <= 0.7
    assert sleep_calls[1] == 2.0


def test_503_exhaustion_is_bounded_and_large_retry_after_stops_immediately(
    app: FastAPI, client: TestClient
) -> None:
    class _Exhausted503(Exception):
        status_code = 503

    fake_client = _FakeInteractionsClient(
        lambda _k: (_ for _ in ()).throw(_Exhausted503("503 Service Unavailable"))
    )
    app.state.ai_client_factory = lambda: fake_client

    with patch("app.services.ai_service.time.sleep") as mock_sleep:
        resp = client.post("/api/v1/assistant/chat", json={"message": "Hello"})

    assert resp.status_code == 503
    assert resp.json()["error"]["code"] == "AI_PROVIDER_UNAVAILABLE"
    assert len(fake_client.calls) == 4
    assert mock_sleep.call_count == 3

    # A 503 containing words like "generate" must stay AI_PROVIDER_UNAVAILABLE (not misclassified as quota)
    class _GenerateWord503(Exception):
        status_code = 503
        body = {"error": {"code": "service_unavailable", "message": "Unable to generate response right now."}}

    gen_client = _FakeInteractionsClient(
        lambda _k: (_ for _ in ()).throw(_GenerateWord503("Unable to generate response right now."))
    )
    app.state.ai_client_factory = lambda: gen_client
    with patch("app.services.ai_service.time.sleep"):
        gen_resp = client.post("/api/v1/assistant/chat", json={"message": "Hello"})
    assert gen_resp.status_code == 503
    assert gen_resp.json()["error"]["code"] == "AI_PROVIDER_UNAVAILABLE"

    # Retry-After exceeding remaining budget must fail immediately without sleeping
    class _HugeRetryAfter429(Exception):
        status_code = 429
        headers = {"Retry-After": "120"}

    huge_client = _FakeInteractionsClient(
        lambda _k: (_ for _ in ()).throw(_HugeRetryAfter429("Rate limit"))
    )
    app.state.ai_client_factory = lambda: huge_client
    with patch("app.services.ai_service.time.sleep") as mock_sleep2:
        resp2 = client.post("/api/v1/assistant/chat", json={"message": "Hello"})
    assert resp2.status_code == 503
    assert resp2.json()["error"]["code"] == "AI_QUOTA_EXCEEDED"
    assert resp2.headers.get("Retry-After") == "120"
    assert len(huge_client.calls) == 1
    assert mock_sleep2.call_count == 0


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

    # 1b. Empty output_text, malformed non-JSON output, or SDK response validation error -> 502 AI_INVALID_RESPONSE
    app.state.ai_client_factory = lambda: _FakeInteractionsClient(
        lambda _k: SimpleNamespace(output_text="   ")
    )
    empty_resp = client.post("/api/v1/assistant/chat", json={"message": "Hello"})
    assert empty_resp.status_code == 502
    assert empty_resp.json()["error"]["code"] == "AI_INVALID_RESPONSE"

    app.state.ai_client_factory = lambda: _FakeInteractionsClient(
        lambda _k: SimpleNamespace(output_text="not valid json at all")
    )
    malformed_json = client.post("/api/v1/assistant/chat", json={"message": "Hello"})
    assert malformed_json.status_code == 502
    assert malformed_json.json()["error"]["code"] == "AI_INVALID_RESPONSE"

    class _APIResponseValidationError(Exception):
        status_code = 200

    sdk_val_client = _FakeInteractionsClient(
        lambda _k: (_ for _ in ()).throw(_APIResponseValidationError("Invalid interaction schema"))
    )
    app.state.ai_client_factory = lambda: sdk_val_client
    sdk_val_resp = client.post("/api/v1/assistant/chat", json={"message": "Hello"})
    assert sdk_val_resp.status_code == 502
    assert sdk_val_resp.json()["error"]["code"] == "AI_INVALID_RESPONSE"
    assert len(sdk_val_client.calls) == 1

    # 2. Timeout -> 504 AI_TIMEOUT (bounded retries, mocked sleep)
    def _raise_timeout(_k):
        raise TimeoutError("Timed out")

    timeout_client = _FakeInteractionsClient(_raise_timeout)
    app.state.ai_client_factory = lambda: timeout_client
    with patch("app.services.ai_service.time.sleep"):
        timeout_resp = client.post("/api/v1/assistant/chat", json={"message": "Hello"})
    assert timeout_resp.status_code == 504
    assert timeout_resp.json()["error"]["code"] == "AI_TIMEOUT"
    assert len(timeout_client.calls) == 4

    # 3. Quota 429 from provider -> 503 AI_QUOTA_EXCEEDED
    class _QuotaErr(Exception):
        status_code = 429

    def _raise_quota(_k):
        raise _QuotaErr("Resource exhausted")

    app.state.ai_client_factory = lambda: _FakeInteractionsClient(_raise_quota)
    with patch("app.services.ai_service.time.sleep"):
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


def test_logging_redacts_gemini_api_key_and_error_secrets() -> None:
    cleaned = sanitize_log_data(
        {"gemini_api_key": "AIzaSecret123", "x-goog-api-key": "AIzaSecret456", "ok": "val"}
    )
    assert cleaned["gemini_api_key"] == "[REDACTED]"
    assert cleaned["x-goog-api-key"] == "[REDACTED]"
    assert cleaned["ok"] == "val"

    from app.services.ai_service import _extract_provider_error_details

    class _LeakErr(Exception):
        body = {
            "error": {
                "code": "service_unavailable",
                "message": "Failed with key AIzaSecretKey1234567890abcdef and AQ.Ab8RN6SecretToken1234567890",
            }
        }

    p_code, p_detail = _extract_provider_error_details(_LeakErr())
    assert p_code == "service_unavailable"
    assert p_detail is not None
    assert "AIzaSecret" not in p_detail
    assert "AQ.Ab8RN6" not in p_detail
    assert "[REDACTED]" in p_detail
