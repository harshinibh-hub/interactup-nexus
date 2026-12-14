"""Admin-only management services: overview metrics, catalog CRUD, and staff accounts."""

from sqlalchemy.orm import Session

from app.core.exceptions import (
    ConflictError,
    NotFoundError,
    ValidationFailedError,
)
from app.core.security import hash_password, utcnow, validate_password_strength
from app.models.audit import AuditOutcome
from app.models.ecosystem import (
    EcosystemInitiative,
    InitiativeAudience,
    LiveProjectTrack,
)
from app.models.inquiry import InquiryStatus
from app.models.user import User, UserRole
from app.repositories.audit_repo import AuditRepository
from app.repositories.ecosystem_repo import EcosystemRepository
from app.repositories.inquiry_repo import InquiryRepository
from app.repositories.user_repo import UserRepository
from app.schemas.management import (
    AdminInitiativeResponse,
    AdminOverviewResponse,
    AdminTrackResponse,
    InitiativeCreateRequest,
    InitiativeUpdateRequest,
    StaffAccountResponse,
    StaffCreateRequest,
    StaffUpdateRequest,
    TrackCreateRequest,
    TrackUpdateRequest,
)
from app.services.admin_inquiry_service import to_inquiry_summary


def _to_initiative_response(
    item: EcosystemInitiative, ref_counts: dict[int, int]
) -> AdminInitiativeResponse:
    return AdminInitiativeResponse(
        slug=item.slug,
        name=item.name,
        pillar=item.pillar,
        description=item.description,
        access_note=item.access_note,
        audiences=[aud.audience for aud in item.audiences],
        is_active=item.is_active,
        sort_order=item.sort_order,
        inquiry_count=ref_counts.get(item.id, 0),
        created_at_utc=item.created_at_utc,
        updated_at_utc=item.updated_at_utc,
    )


def _to_track_response(
    item: LiveProjectTrack, ref_counts: dict[int, int]
) -> AdminTrackResponse:
    return AdminTrackResponse(
        slug=item.slug,
        category_tag=item.category_tag,
        title=item.title,
        summary=item.summary,
        detail_description=item.detail_description,
        is_featured=item.is_featured,
        is_active=item.is_active,
        sort_order=item.sort_order,
        inquiry_count=ref_counts.get(item.id, 0),
        created_at_utc=item.created_at_utc,
        updated_at_utc=item.updated_at_utc,
    )


def _to_staff_response(user: User) -> StaffAccountResponse:
    return StaffAccountResponse(
        public_id=user.public_id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        is_active=user.is_active,
        failed_login_attempts=user.failed_login_attempts,
        locked_until_utc=user.locked_until_utc,
        last_login_at_utc=user.last_login_at_utc,
        created_at_utc=user.created_at_utc,
        updated_at_utc=user.updated_at_utc,
    )


class AdminManagementService:
    def __init__(self, session: Session) -> None:
        self.session = session
        self.inquiries = InquiryRepository(session)
        self.ecosystem = EcosystemRepository(session)
        self.users = UserRepository(session)
        self.audits = AuditRepository(session)

    def get_overview(self) -> AdminOverviewResponse:
        status_counts = self.inquiries.get_status_counts()
        total_inquiries = sum(status_counts.values())
        new_inquiries = status_counts.get(InquiryStatus.NEW.value, 0)
        in_progress_inquiries = (
            status_counts.get(InquiryStatus.IN_REVIEW.value, 0)
            + status_counts.get(InquiryStatus.CONTACTED.value, 0)
            + status_counts.get(InquiryStatus.QUALIFIED.value, 0)
        )
        resolved_inquiries = status_counts.get(InquiryStatus.CLOSED.value, 0)
        archived_inquiries = status_counts.get(InquiryStatus.ARCHIVED.value, 0)

        initiatives = self.ecosystem.list_all_initiatives()
        tracks = self.ecosystem.list_all_project_tracks()
        total_staff, active_staff = self.users.count_users()
        recent = self.inquiries.list_recent(limit=6)

        return AdminOverviewResponse(
            total_inquiries=total_inquiries,
            new_inquiries=new_inquiries,
            in_progress_inquiries=in_progress_inquiries,
            resolved_inquiries=resolved_inquiries,
            archived_inquiries=archived_inquiries,
            status_breakdown=status_counts,
            total_initiatives=len(initiatives),
            active_initiatives=sum(1 for i in initiatives if i.is_active),
            total_tracks=len(tracks),
            active_tracks=sum(1 for t in tracks if t.is_active),
            total_staff=total_staff,
            active_staff=active_staff,
            recent_inquiries=[to_inquiry_summary(row) for row in recent],
        )

    # ── Ecosystem Initiatives Management ───────────────────────────────────────

    def list_initiatives(self) -> list[AdminInitiativeResponse]:
        items = self.ecosystem.list_all_initiatives()
        ref_counts = self.ecosystem.count_initiative_references()
        return [_to_initiative_response(item, ref_counts) for item in items]

    def create_initiative(
        self,
        *,
        payload: InitiativeCreateRequest,
        actor: User,
        request_id: str | None,
        client_ip_hash: str | None,
    ) -> AdminInitiativeResponse:
        if self.ecosystem.get_initiative_by_slug(payload.slug) is not None:
            raise ConflictError(
                f"An ecosystem initiative with slug '{payload.slug}' already exists."
            )

        now = utcnow()
        unique_audiences = list(dict.fromkeys(payload.audiences))
        item = EcosystemInitiative(
            slug=payload.slug,
            name=payload.name,
            pillar=payload.pillar,
            description=payload.description,
            access_note=payload.access_note,
            is_active=payload.is_active,
            sort_order=payload.sort_order,
            created_at_utc=now,
            updated_at_utc=now,
        )
        for tag in unique_audiences:
            item.audiences.append(InitiativeAudience(audience=tag))

        self.session.add(item)
        self.session.flush()
        self.audits.record(
            actor_user_id=actor.id,
            event_type="admin.initiatives.created",
            resource_type="ecosystem_initiative",
            resource_public_id=item.slug,
            request_id=request_id,
            client_ip_hash=client_ip_hash,
            outcome=AuditOutcome.SUCCESS,
            detail=f"Created initiative '{item.name}'.",
        )
        return _to_initiative_response(item, {})

    def update_initiative(
        self,
        *,
        slug: str,
        payload: InitiativeUpdateRequest,
        actor: User,
        request_id: str | None,
        client_ip_hash: str | None,
    ) -> AdminInitiativeResponse:
        if not payload.model_fields_set:
            raise ValidationFailedError("At least one field must be provided for update.")

        item = self.ecosystem.get_initiative_by_slug(slug)
        if item is None:
            raise NotFoundError("Ecosystem initiative was not found.")

        if payload.name is not None:
            item.name = payload.name
        if payload.pillar is not None:
            item.pillar = payload.pillar
        if payload.description is not None:
            item.description = payload.description
        if payload.access_note is not None:
            item.access_note = payload.access_note
        if payload.is_active is not None:
            item.is_active = payload.is_active
        if payload.sort_order is not None:
            item.sort_order = payload.sort_order
        if payload.audiences is not None:
            target_tags = list(dict.fromkeys(payload.audiences))
            target_set = set(target_tags)
            existing_set = {row.audience for row in item.audiences}
            item.audiences = [
                row for row in item.audiences if row.audience in target_set
            ]
            for missing in target_tags:
                if missing not in existing_set:
                    item.audiences.append(InitiativeAudience(audience=missing))

        item.updated_at_utc = utcnow()
        self.session.flush()
        self.audits.record(
            actor_user_id=actor.id,
            event_type="admin.initiatives.updated",
            resource_type="ecosystem_initiative",
            resource_public_id=item.slug,
            request_id=request_id,
            client_ip_hash=client_ip_hash,
            outcome=AuditOutcome.SUCCESS,
            detail=f"Updated initiative '{item.name}' (active={item.is_active}).",
        )
        ref_counts = self.ecosystem.count_initiative_references()
        return _to_initiative_response(item, ref_counts)

    def delete_initiative(
        self,
        *,
        slug: str,
        actor: User,
        request_id: str | None,
        client_ip_hash: str | None,
    ) -> None:
        item = self.ecosystem.get_initiative_by_slug(slug)
        if item is None:
            raise NotFoundError("Ecosystem initiative was not found.")

        ref_counts = self.ecosystem.count_initiative_references()
        if ref_counts.get(item.id, 0) > 0:
            raise ConflictError(
                "Cannot delete an initiative referenced by existing inquiries. Deactivate it instead."
            )

        name = item.name
        self.session.delete(item)
        self.session.flush()
        self.audits.record(
            actor_user_id=actor.id,
            event_type="admin.initiatives.deleted",
            resource_type="ecosystem_initiative",
            resource_public_id=slug,
            request_id=request_id,
            client_ip_hash=client_ip_hash,
            outcome=AuditOutcome.SUCCESS,
            detail=f"Deleted unreferenced initiative '{name}'.",
        )

    # ── Live Project Tracks Management ─────────────────────────────────────────

    def list_tracks(self) -> list[AdminTrackResponse]:
        items = self.ecosystem.list_all_project_tracks()
        ref_counts = self.ecosystem.count_track_references()
        return [_to_track_response(item, ref_counts) for item in items]

    def create_track(
        self,
        *,
        payload: TrackCreateRequest,
        actor: User,
        request_id: str | None,
        client_ip_hash: str | None,
    ) -> AdminTrackResponse:
        if self.ecosystem.get_track_by_slug(payload.slug) is not None:
            raise ConflictError(
                f"A Live Project track with slug '{payload.slug}' already exists."
            )

        now = utcnow()
        track = LiveProjectTrack(
            slug=payload.slug,
            category_tag=payload.category_tag,
            title=payload.title,
            summary=payload.summary,
            detail_description=payload.detail_description,
            is_featured=payload.is_featured,
            is_active=payload.is_active,
            sort_order=payload.sort_order,
            created_at_utc=now,
            updated_at_utc=now,
        )
        self.session.add(track)
        self.session.flush()
        self.audits.record(
            actor_user_id=actor.id,
            event_type="admin.tracks.created",
            resource_type="live_project_track",
            resource_public_id=track.slug,
            request_id=request_id,
            client_ip_hash=client_ip_hash,
            outcome=AuditOutcome.SUCCESS,
            detail=f"Created Live Project track '{track.title}'.",
        )
        return _to_track_response(track, {})

    def update_track(
        self,
        *,
        slug: str,
        payload: TrackUpdateRequest,
        actor: User,
        request_id: str | None,
        client_ip_hash: str | None,
    ) -> AdminTrackResponse:
        if not payload.model_fields_set:
            raise ValidationFailedError("At least one field must be provided for update.")

        track = self.ecosystem.get_track_by_slug(slug)
        if track is None:
            raise NotFoundError("Live Project track was not found.")

        if payload.category_tag is not None:
            track.category_tag = payload.category_tag
        if payload.title is not None:
            track.title = payload.title
        if payload.summary is not None:
            track.summary = payload.summary
        if payload.detail_description is not None:
            track.detail_description = payload.detail_description
        if payload.is_featured is not None:
            track.is_featured = payload.is_featured
        if payload.is_active is not None:
            track.is_active = payload.is_active
        if payload.sort_order is not None:
            track.sort_order = payload.sort_order

        track.updated_at_utc = utcnow()
        self.session.flush()
        self.audits.record(
            actor_user_id=actor.id,
            event_type="admin.tracks.updated",
            resource_type="live_project_track",
            resource_public_id=track.slug,
            request_id=request_id,
            client_ip_hash=client_ip_hash,
            outcome=AuditOutcome.SUCCESS,
            detail=f"Updated Live Project track '{track.title}' (active={track.is_active}).",
        )
        ref_counts = self.ecosystem.count_track_references()
        return _to_track_response(track, ref_counts)

    def delete_track(
        self,
        *,
        slug: str,
        actor: User,
        request_id: str | None,
        client_ip_hash: str | None,
    ) -> None:
        track = self.ecosystem.get_track_by_slug(slug)
        if track is None:
            raise NotFoundError("Live Project track was not found.")

        ref_counts = self.ecosystem.count_track_references()
        if ref_counts.get(track.id, 0) > 0:
            raise ConflictError(
                "Cannot delete a Live Project track referenced by existing inquiries. Deactivate it instead."
            )

        title = track.title
        self.session.delete(track)
        self.session.flush()
        self.audits.record(
            actor_user_id=actor.id,
            event_type="admin.tracks.deleted",
            resource_type="live_project_track",
            resource_public_id=slug,
            request_id=request_id,
            client_ip_hash=client_ip_hash,
            outcome=AuditOutcome.SUCCESS,
            detail=f"Deleted unreferenced Live Project track '{title}'.",
        )

    # ── Staff Management ───────────────────────────────────────────────────────

    def list_staff(
        self,
        *,
        role: UserRole | None = None,
        is_active: bool | None = None,
        search: str | None = None,
    ) -> list[StaffAccountResponse]:
        users = self.users.list_users(role=role, is_active=is_active, search=search)
        return [_to_staff_response(u) for u in users]

    def create_staff(
        self,
        *,
        payload: StaffCreateRequest,
        actor: User,
        request_id: str | None,
        client_ip_hash: str | None,
    ) -> StaffAccountResponse:
        if self.users.get_by_email(payload.email) is not None:
            raise ConflictError(f"A staff account already exists for {payload.email}.")

        try:
            validate_password_strength(payload.password)
        except ValueError as exc:
            raise ValidationFailedError(
                str(exc),
                details=[{"field": "password", "message": str(exc)}],
            ) from exc

        now = utcnow()
        user = User(
            email=payload.email,
            full_name=payload.full_name,
            password_hash=hash_password(payload.password),
            role=payload.role,
            is_active=payload.is_active,
            created_at_utc=now,
            updated_at_utc=now,
        )
        self.users.create_user(user)
        self.audits.record(
            actor_user_id=actor.id,
            event_type="admin.staff.created",
            resource_type="user",
            resource_public_id=user.public_id,
            request_id=request_id,
            client_ip_hash=client_ip_hash,
            outcome=AuditOutcome.SUCCESS,
            detail=f"Created {user.role.value} account for {user.email}.",
        )
        return _to_staff_response(user)

    def update_staff(
        self,
        *,
        public_id: str,
        payload: StaffUpdateRequest,
        actor: User,
        request_id: str | None,
        client_ip_hash: str | None,
    ) -> StaffAccountResponse:
        if not payload.model_fields_set:
            raise ValidationFailedError("At least one field must be provided for update.")

        target = self.users.get_by_public_id(public_id)
        if target is None:
            raise NotFoundError("Staff account was not found.")

        is_self = target.id == actor.id

        if payload.is_active is False and is_self:
            raise ConflictError("You cannot deactivate your own active administrator account.")

        if (
            (payload.is_active is False or payload.role == UserRole.COORDINATOR)
            and target.role == UserRole.ADMIN
            and target.is_active
        ):
            if self.users.count_active_admins() <= 1:
                raise ConflictError("At least one active administrator account must remain.")

        if payload.new_password is not None:
            try:
                validate_password_strength(payload.new_password)
            except ValueError as exc:
                raise ValidationFailedError(
                    str(exc),
                    details=[{"field": "new_password", "message": str(exc)}],
                ) from exc

        now = utcnow()
        events: list[str] = []
        revoke_sessions = False

        if payload.full_name is not None and payload.full_name != target.full_name:
            target.full_name = payload.full_name
            events.append("name updated")

        if payload.role is not None and payload.role != target.role:
            target.role = payload.role
            events.append(f"role -> {payload.role.value}")
            revoke_sessions = True

        if payload.is_active is not None and payload.is_active != target.is_active:
            target.is_active = payload.is_active
            events.append("activated" if payload.is_active else "deactivated")
            if not payload.is_active:
                revoke_sessions = True

        if payload.unlock_account:
            target.failed_login_attempts = 0
            target.locked_until_utc = None
            events.append("account unlocked")

        if payload.new_password is not None:
            target.password_hash = hash_password(payload.new_password)
            events.append("password reset")
            revoke_sessions = True

        target.updated_at_utc = now

        if revoke_sessions:
            self.users.revoke_all_user_tokens(target.id, revoked_at=now)

        self.session.flush()
        self.audits.record(
            actor_user_id=actor.id,
            event_type="admin.staff.updated",
            resource_type="user",
            resource_public_id=target.public_id,
            request_id=request_id,
            client_ip_hash=client_ip_hash,
            outcome=AuditOutcome.SUCCESS,
            detail=f"Updated {target.email}: {', '.join(events) if events else 'no-op'}.",
        )
        return _to_staff_response(target)
