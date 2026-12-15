"""Business logic for validating and persisting public inquiries."""

from datetime import timedelta
from decimal import Decimal
import secrets

from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.exceptions import DuplicateSubmissionError, ValidationFailedError
from app.core.security import compute_submission_fingerprint, utcnow
from app.models.audit import AuditOutcome, InquiryStatusHistory
from app.models.inquiry import (
    ImmersionInquiryDetail,
    Inquiry,
    InquiryStatus,
    InquiryType,
    ProjectInquiryDetail,
)
from app.repositories.audit_repo import AuditRepository
from app.repositories.ecosystem_repo import EcosystemRepository
from app.repositories.inquiry_repo import InquiryRepository
from app.schemas.inquiry import InquiryCreateRequest, InquirySubmissionResponse

_REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


class InquiryService:
    def __init__(self, session: Session, settings: Settings) -> None:
        self.session = session
        self.settings = settings
        self.inquiries = InquiryRepository(session)
        self.ecosystem = EcosystemRepository(session)
        self.audits = AuditRepository(session)

    def _generate_reference_code(self, year: int) -> str:
        for _ in range(10):
            suffix = "".join(secrets.choice(_REF_ALPHABET) for _ in range(6))
            candidate = f"IU-{year}-{suffix}"
            if not self.inquiries.reference_code_exists(candidate):
                return candidate
        raise RuntimeError("Unable to generate a unique inquiry reference code.")

    def submit_inquiry(
        self,
        *,
        payload: InquiryCreateRequest,
        request_id: str | None,
        client_ip_hash: str | None,
    ) -> InquirySubmissionResponse:
        now = utcnow()

        initiative_id: int | None = None
        if payload.initiative_slug is not None:
            initiative = self.ecosystem.get_active_initiative_by_slug(
                payload.initiative_slug
            )
            if initiative is None:
                raise ValidationFailedError(
                    "Selected ecosystem initiative could not be found.",
                    details=[
                        {
                            "field": "initiative_slug",
                            "message": "Unknown or inactive ecosystem initiative.",
                        }
                    ],
                )
            initiative_id = initiative.id

        track_id: int | None = None
        if payload.project_details and payload.project_details.track_slug:
            track = self.ecosystem.get_active_track_by_slug(
                payload.project_details.track_slug
            )
            if track is None:
                raise ValidationFailedError(
                    "Selected Live Project track could not be found.",
                    details=[
                        {
                            "field": "project_details.track_slug",
                            "message": "Unknown or inactive Live Project track.",
                        }
                    ],
                )
            track_id = track.id

        fingerprint = compute_submission_fingerprint(
            inquiry_type=payload.inquiry_type.value,
            email=payload.email,
            subject=payload.subject,
            message=payload.message,
        )
        since_utc = now - timedelta(minutes=self.settings.inquiry_duplicate_window_minutes)
        existing = self.inquiries.find_recent_duplicate(
            fingerprint=fingerprint,
            since_utc=since_utc,
        )
        if existing is not None:
            self.audits.record(
                actor_user_id=None,
                event_type="inquiry.duplicate_blocked",
                resource_type="inquiry",
                resource_public_id=existing.public_id,
                request_id=request_id,
                client_ip_hash=client_ip_hash,
                outcome=AuditOutcome.DENIED,
                detail="Duplicate submission blocked within window.",
            )
            self.session.commit()
            raise DuplicateSubmissionError(
                f"A matching inquiry was already received recently (Reference {existing.reference_code})."
            )

        reference_code = self._generate_reference_code(now.year)
        inquiry = Inquiry(
            reference_code=reference_code,
            inquiry_type=payload.inquiry_type,
            audience_role=payload.audience_role,
            full_name=payload.full_name,
            email=payload.email,
            phone=payload.phone,
            organization_name=payload.organization_name,
            city=payload.city,
            subject=payload.subject,
            message=payload.message,
            initiative_id=initiative_id,
            status=InquiryStatus.NEW,
            source_section=payload.source_section,
            consent_accepted=payload.consent_accepted,
            submission_fingerprint=fingerprint,
            client_ip_hash=client_ip_hash,
            created_at_utc=now,
            updated_at_utc=now,
        )

        indicative_estimate_inr: Decimal | None = None
        estimate_disclaimer: str | None = None

        if payload.inquiry_type == InquiryType.IMMERSION and payload.immersion_details:
            rate = Decimal(self.settings.immersion_rate_per_student_day_inr).quantize(
                Decimal("0.01")
            )
            indicative_estimate_inr = (
                Decimal(payload.immersion_details.cohort_students)
                * Decimal(payload.immersion_details.programme_days)
                * rate
            ).quantize(Decimal("0.01"))
            estimate_disclaimer = (
                "Indicative starting estimate only (₹500/student/day). "
                "Final programme scope, inclusions and pricing require confirmation by InteractUp."
            )
            inquiry.immersion_detail = ImmersionInquiryDetail(
                institution_name=payload.immersion_details.institution_name,
                cohort_students=payload.immersion_details.cohort_students,
                programme_days=payload.immersion_details.programme_days,
                rate_per_student_day_inr=rate,
                indicative_estimate_inr=indicative_estimate_inr,
                preferred_start_month=payload.immersion_details.preferred_start_month,
            )

        if payload.inquiry_type in (
            InquiryType.LIVE_PROJECT,
            InquiryType.BRAND_COLLABORATION,
        ):
            project_details = payload.project_details
            inquiry.project_detail = ProjectInquiryDetail(
                track_id=track_id,
                organization_type=(
                    project_details.organization_type
                    if project_details is not None
                    else "brand"
                ),
                target_locations=(
                    project_details.target_locations if project_details is not None else None
                ),
                estimated_timeline=(
                    project_details.estimated_timeline if project_details is not None else None
                ),
            )

        inquiry.status_history.append(
            InquiryStatusHistory(
                changed_by_user_id=None,
                previous_status=None,
                new_status=InquiryStatus.NEW,
                internal_note="Inquiry submitted via public web endpoint.",
                created_at_utc=now,
            )
        )

        self.inquiries.create(inquiry)
        self.audits.record(
            actor_user_id=None,
            event_type="inquiry.submitted",
            resource_type="inquiry",
            resource_public_id=inquiry.public_id,
            request_id=request_id,
            client_ip_hash=client_ip_hash,
            outcome=AuditOutcome.SUCCESS,
            detail=f"Submitted {inquiry.inquiry_type.value} inquiry {inquiry.reference_code}.",
        )

        return InquirySubmissionResponse(
            public_id=inquiry.public_id,
            reference_code=inquiry.reference_code,
            inquiry_type=inquiry.inquiry_type,
            status=inquiry.status,
            created_at_utc=inquiry.created_at_utc,
            indicative_estimate_inr=indicative_estimate_inr,
            estimate_disclaimer=estimate_disclaimer,
            message=(
                f"Thank you, {inquiry.full_name}. Your inquiry has been recorded "
                f"under reference {inquiry.reference_code}."
            ),
        )
