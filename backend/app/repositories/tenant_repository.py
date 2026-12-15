import uuid
from typing import Any, Protocol, TypeVar

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import ForbiddenError, NotFoundError
from app.models.organization import OrganizationMember


class TenantOwnedModel(Protocol):
    id: Any
    organization_id: Any


ModelT = TypeVar("ModelT", bound=TenantOwnedModel)


def get_org_scoped_or_404(
    db: Session,
    model: type[ModelT],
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
    user_id: uuid.UUID | None,
    organization_id: uuid.UUID,
) -> OrganizationMember | None:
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
        raise ForbiddenError("Target user does not belong to the active organization")
    return member
