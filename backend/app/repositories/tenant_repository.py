import uuid
from typing import Optional, Type, TypeVar

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import ForbiddenError, NotFoundError
from app.models.organization import OrganizationMember

ModelT = TypeVar("ModelT")


def get_org_scoped_or_404(
    db: Session,
    model: Type[ModelT],
    record_id: uuid.UUID,
    organization_id: uuid.UUID,
    label: str = "Resource",
) -> ModelT:
    """Fetch a tenant-owned entity strictly scoped by organization_id."""
    obj = db.scalar(
        select(model).where(
            model.id == record_id,
            model.organization_id == organization_id,
        )
    )
    if not obj:
        raise NotFoundError(f"{label} not found")
    return obj


def ensure_user_in_organization(
    db: Session,
    user_id: Optional[uuid.UUID],
    organization_id: uuid.UUID,
) -> Optional[OrganizationMember]:
    """Ensure a referenced user (e.g. assignee or manager) is an active member of the organization."""
    if user_id is None:
        return None
    member = db.scalar(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == organization_id,
            OrganizationMember.user_id == user_id,
            OrganizationMember.status == "active",
        )
    )
    if not member:
        raise ForbiddenError(
            "Target user does not belong to the active organization"
        )
    return member
