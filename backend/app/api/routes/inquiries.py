"""Public inquiry submission endpoint."""

from typing import Annotated

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

from app.api.dependencies.auth import get_client_ip_hash
from app.api.dependencies.database import get_app_settings, get_db
from app.api.dependencies.rate_limit import limit_public_inquiry_submissions
from app.core.config import Settings
from app.schemas.inquiry import InquiryCreateRequest, InquirySubmissionResponse
from app.services.inquiry_service import InquiryService

router = APIRouter(prefix="/inquiries", tags=["Public Inquiries"])


@router.post(
    "",
    response_model=InquirySubmissionResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(limit_public_inquiry_submissions)],
    summary="Submit a public inquiry, collaboration, live project, or immersion request",
)
def submit_inquiry(
    request: Request,
    payload: InquiryCreateRequest,
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_app_settings)],
    client_ip_hash: Annotated[str | None, Depends(get_client_ip_hash)],
) -> InquirySubmissionResponse:
    return InquiryService(db, settings).submit_inquiry(
        payload=payload,
        request_id=getattr(request.state, "request_id", None),
        client_ip_hash=client_ip_hash,
    )
