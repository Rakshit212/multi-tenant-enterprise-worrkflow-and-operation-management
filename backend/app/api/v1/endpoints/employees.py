import uuid
from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import TenantContext, require_permission
from app.core.exceptions import ConflictError, ForbiddenError, NotFoundError
from app.core.security import generate_secure_token, hash_password
from app.database.session import get_db
from app.models.organization import OrganizationMember, Role
from app.models.user import User
from app.permissions.rbac import ensure_roles_and_permissions
from app.schemas.common import PaginatedResponse
from app.schemas.employee import EmployeeInviteRequest, EmployeeOut, EmployeeUpdateRequest
from app.services.analytics_service import invalidate_org_analytics_cache
from app.services.audit_service import record_audit_log
from app.services.notification_service import create_notification
from app.tasks.email_tasks import enqueue_email
from app.utils.pagination import paginate_query

router = APIRouter(prefix="/employees", tags=["Employees"])


def _to_employee_out(
    member: OrganizationMember, temp_password: Optional[str] = None
) -> EmployeeOut:
    return EmployeeOut(
        id=member.id,
        user_id=member.user_id,
        organization_id=member.organization_id,
        email=member.user.email,
        full_name=member.user.full_name,
        phone=member.user.phone,
        department=member.department,
        job_title=member.job_title or member.user.job_title,
        role_name=member.role.name,
        role_display_name=member.role.display_name,
        status=member.status,
        is_verified=member.user.is_verified,
        joined_at=member.joined_at,
        temporary_password=temp_password,
    )


@router.get("", response_model=PaginatedResponse[EmployeeOut])
def list_employees(
    search: Optional[str] = Query(default=None),
    role: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    department: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    ctx: TenantContext = Depends(require_permission("employee:read")),
    db: Session = Depends(get_db),
):
    stmt = (
        select(OrganizationMember)
        .join(OrganizationMember.user)
        .join(OrganizationMember.role)
        .options(joinedload(OrganizationMember.user), joinedload(OrganizationMember.role))
        .where(OrganizationMember.organization_id == ctx.organization_id)
    )

    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                User.full_name.ilike(term),
                User.email.ilike(term),
                OrganizationMember.department.ilike(term),
                OrganizationMember.job_title.ilike(term),
            )
        )
    if role:
        stmt = stmt.where(Role.name == role)
    if status_filter:
        stmt = stmt.where(OrganizationMember.status == status_filter)
    if department:
        stmt = stmt.where(OrganizationMember.department.ilike(f"%{department.strip()}%"))

    stmt = stmt.order_by(OrganizationMember.joined_at.desc())
    return paginate_query(db, stmt, page=page, page_size=page_size, mapper=_to_employee_out)


@router.post("/invite", response_model=EmployeeOut, status_code=status.HTTP_201_CREATED)
def invite_employee(
    payload: EmployeeInviteRequest,
    ctx: TenantContext = Depends(require_permission("employee:manage")),
    db: Session = Depends(get_db),
):
    roles = ensure_roles_and_permissions(db)
    target_role = roles.get(payload.role_name)
    if not target_role:
        raise NotFoundError(f"Role '{payload.role_name}' does not exist")
    if target_role.name == "super_admin" and not ctx.user.is_super_admin:
        raise ForbiddenError("Only platform Super Admins can assign the super_admin role")

    email = payload.email.lower()
    user = db.scalar(select(User).where(User.email == email))
    temp_password: Optional[str] = None

    if not user:
        temp_password = payload.password or f"Ef!{generate_secure_token(8)}"
        user = User(
            email=email,
            full_name=payload.full_name.strip(),
            hashed_password=hash_password(temp_password),
            job_title=payload.job_title,
            is_active=True,
            is_verified=True,
        )
        db.add(user)
        db.flush()
    else:
        existing_membership = db.scalar(
            select(OrganizationMember).where(
                OrganizationMember.organization_id == ctx.organization_id,
                OrganizationMember.user_id == user.id,
            )
        )
        if existing_membership:
            raise ConflictError("User is already a member of this organization")

    member = OrganizationMember(
        organization_id=ctx.organization_id,
        user_id=user.id,
        role_id=target_role.id,
        department=payload.department,
        job_title=payload.job_title,
        status="active",
        invited_by=ctx.user.id,
    )
    db.add(member)
    db.flush()

    record_audit_log(
        db,
        action="employee.invited",
        resource_type="organization_member",
        resource_id=str(member.id),
        organization_id=ctx.organization_id,
        actor_id=ctx.user.id,
        details={"email": email, "role": target_role.name},
        ip_address=ctx.ip_address,
        user_agent=ctx.user_agent,
    )
    create_notification(
        db,
        organization_id=ctx.organization_id,
        user_id=user.id,
        notif_type="system",
        title=f"Welcome to {ctx.organization.name}",
        message=f"You have been added to {ctx.organization.name} as {target_role.display_name}.",
        link="/dashboard",
    )
    db.commit()
    invalidate_org_analytics_cache(ctx.organization_id)

    enqueue_email(
        email,
        f"You were invited to {ctx.organization.name} on EnterpriseFlow",
        f"Hello {user.full_name},\nYou have been added to {ctx.organization.name} as {target_role.display_name}.",
    )

    loaded = db.scalar(
        select(OrganizationMember)
        .options(joinedload(OrganizationMember.user), joinedload(OrganizationMember.role))
        .where(OrganizationMember.id == member.id)
    )
    return _to_employee_out(loaded, temp_password=temp_password)


@router.patch("/{member_id}", response_model=EmployeeOut)
def update_employee(
    member_id: uuid.UUID,
    payload: EmployeeUpdateRequest,
    ctx: TenantContext = Depends(require_permission("employee:manage")),
    db: Session = Depends(get_db),
):
    member = db.scalar(
        select(OrganizationMember)
        .options(joinedload(OrganizationMember.user), joinedload(OrganizationMember.role))
        .where(
            OrganizationMember.id == member_id,
            OrganizationMember.organization_id == ctx.organization_id,
        )
    )
    if not member:
        raise NotFoundError("Employee not found in this organization")

    if payload.full_name is not None:
        member.user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        member.user.phone = payload.phone.strip() or None
    if payload.department is not None:
        member.department = payload.department.strip() or None
    if payload.job_title is not None:
        member.job_title = payload.job_title.strip() or None

    if payload.role_name is not None:
        roles = ensure_roles_and_permissions(db)
        new_role = roles.get(payload.role_name)
        if not new_role:
            raise NotFoundError(f"Role '{payload.role_name}' not found")
        if new_role.name == "super_admin" and not ctx.user.is_super_admin:
            raise ForbiddenError("Cannot elevate to super_admin")
        member.role_id = new_role.id

    if payload.status is not None:
        if member.user_id == ctx.user.id and payload.status != "active":
            raise ForbiddenError("You cannot deactivate your own membership")
        member.status = payload.status

    record_audit_log(
        db,
        action="employee.updated",
        resource_type="organization_member",
        resource_id=str(member.id),
        organization_id=ctx.organization_id,
        actor_id=ctx.user.id,
        details=payload.model_dump(exclude_none=True),
        ip_address=ctx.ip_address,
        user_agent=ctx.user_agent,
    )
    db.commit()
    invalidate_org_analytics_cache(ctx.organization_id)

    db.refresh(member)
    loaded = db.scalar(
        select(OrganizationMember)
        .options(joinedload(OrganizationMember.user), joinedload(OrganizationMember.role))
        .where(OrganizationMember.id == member.id)
    )
    return _to_employee_out(loaded)
