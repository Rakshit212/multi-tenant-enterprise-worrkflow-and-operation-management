import re
import uuid
from typing import List

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import TenantContext, get_current_user, require_permission
from app.database.session import get_db
from app.models.organization import Organization, OrganizationMember, Role
from app.models.user import User
from app.permissions.rbac import ensure_roles_and_permissions
from app.schemas.auth import OrgMembershipSummary
from app.schemas.organization import (
    OrganizationCreate,
    OrganizationOut,
    OrganizationUpdate,
    RoleOut,
)
from app.services.audit_service import record_audit_log
from app.services.auth_service import build_org_summaries

router = APIRouter(prefix="/organizations", tags=["Organizations"])


@router.get("", response_model=List[OrgMembershipSummary])
def list_my_organizations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return build_org_summaries(db, current_user.id)


@router.post("", response_model=OrganizationOut, status_code=status.HTTP_201_CREATED)
def create_organization(
    payload: OrganizationCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    roles = ensure_roles_and_permissions(db)
    base_slug = re.sub(r"[^a-z0-9]+", "-", payload.name.lower()).strip("-") or "org"
    slug = f"{base_slug}-{uuid.uuid4().hex[:6]}"

    org = Organization(
        name=payload.name.strip(),
        slug=slug,
        industry=payload.industry,
        size=payload.size,
        website=payload.website,
        timezone=payload.timezone,
        owner_id=current_user.id,
    )
    db.add(org)
    db.flush()

    db.add(
        OrganizationMember(
            organization_id=org.id,
            user_id=current_user.id,
            role_id=roles["org_admin"].id,
            job_title="Organization Admin",
            status="active",
        )
    )
    record_audit_log(
        db,
        action="organization.created",
        resource_type="organization",
        resource_id=str(org.id),
        organization_id=org.id,
        actor_id=current_user.id,
        details={"name": org.name},
    )
    db.commit()
    db.refresh(org)
    return OrganizationOut.model_validate(org)


@router.get("/current", response_model=OrganizationOut)
def get_current_organization(
    ctx: TenantContext = Depends(require_permission("org:read")),
):
    return OrganizationOut.model_validate(ctx.organization)


@router.patch("/current", response_model=OrganizationOut)
def update_current_organization(
    payload: OrganizationUpdate,
    ctx: TenantContext = Depends(require_permission("org:update")),
    db: Session = Depends(get_db),
):
    org = ctx.organization
    if payload.name is not None:
        org.name = payload.name.strip()
    if payload.industry is not None:
        org.industry = payload.industry.strip() or None
    if payload.size is not None:
        org.size = payload.size.strip() or None
    if payload.website is not None:
        org.website = payload.website.strip() or None
    if payload.timezone is not None:
        org.timezone = payload.timezone.strip()
    if payload.settings_json is not None:
        org.settings_json = {**(org.settings_json or {}), **payload.settings_json}

    record_audit_log(
        db,
        action="organization.updated",
        resource_type="organization",
        resource_id=str(org.id),
        organization_id=org.id,
        actor_id=ctx.user.id,
        details=payload.model_dump(exclude_none=True),
        ip_address=ctx.ip_address,
        user_agent=ctx.user_agent,
    )
    db.commit()
    db.refresh(org)
    return OrganizationOut.model_validate(org)


@router.get("/roles", response_model=List[RoleOut])
def list_roles(
    ctx: TenantContext = Depends(require_permission("employee:read")),
    db: Session = Depends(get_db),
):
    ensure_roles_and_permissions(db)
    roles = db.scalars(select(Role).order_by(Role.hierarchy_level.desc())).all()
    return [RoleOut.model_validate(r) for r in roles]
