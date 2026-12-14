"""Unit tests for Pydantic v2 inquiry validation and mass-assignment rejection."""

from pydantic import ValidationError
import pytest

from app.schemas.inquiry import InquiryCreateRequest


def _base_payload(**overrides: object) -> dict[str, object]:
    payload: dict[str, object] = {
        "inquiry_type": "general",
        "audience_role": "student",
        "full_name": "Aarav Mehta",
        "email": "Aarav@Example.com",
        "phone": "+91 98765 43210",
        "subject": "Question about weekend sessions",
        "message": "I would like to know when the next fluency cohort opens.",
        "source_section": "contact",
        "consent_accepted": True,
    }
    payload.update(overrides)
    return payload


def test_valid_general_inquiry_normalizes_email() -> None:
    model = InquiryCreateRequest.model_validate(_base_payload())
    assert model.email == "aarav@example.com"


def test_honeypot_filled_is_rejected() -> None:
    with pytest.raises(ValidationError):
        InquiryCreateRequest.model_validate(
            _base_payload(website="https://spam.example")
        )


def test_consent_false_is_rejected() -> None:
    with pytest.raises(ValidationError):
        InquiryCreateRequest.model_validate(_base_payload(consent_accepted=False))


def test_mass_assignment_extra_fields_rejected() -> None:
    with pytest.raises(ValidationError):
        InquiryCreateRequest.model_validate(
            _base_payload(status="qualified", reference_code="FAKE-123")
        )


def test_invalid_phone_is_rejected() -> None:
    with pytest.raises(ValidationError):
        InquiryCreateRequest.model_validate(_base_payload(phone="abc-not-a-phone"))


def test_immersion_requires_valid_bounds_and_rejects_client_price() -> None:
    with pytest.raises(ValidationError):
        InquiryCreateRequest.model_validate(
            _base_payload(
                inquiry_type="immersion",
                organization_name="Delhi College",
                immersion_details={
                    "institution_name": "Delhi College",
                    "cohort_students": 15,  # below 20
                    "programme_days": 3,
                },
            )
        )

    with pytest.raises(ValidationError):
        InquiryCreateRequest.model_validate(
            _base_payload(
                inquiry_type="immersion",
                organization_name="Delhi College",
                immersion_details={
                    "institution_name": "Delhi College",
                    "cohort_students": 40,
                    "programme_days": 3,
                    "indicative_estimate_inr": 1,  # extra forbidden
                },
            )
        )


def test_live_project_requires_track_and_organization() -> None:
    with pytest.raises(ValidationError):
        InquiryCreateRequest.model_validate(
            _base_payload(
                inquiry_type="live_project",
                organization_name=None,
                project_details={"track_slug": "mystery-audit"},
            )
        )

    with pytest.raises(ValidationError):
        InquiryCreateRequest.model_validate(
            _base_payload(
                inquiry_type="live_project",
                organization_name="Acme Retail",
                project_details={"organization_type": "brand"},
            )
        )
