import uuid
from collections.abc import Callable
from dataclasses import dataclass

import jwt
from fastapi import Depends, Header, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import ForbiddenError, NotFoundError, UnauthorizedError
from app.core.security import decode_token
from app.database.session import get_db
from app.models.organization import Organization, OrganizationMember, Role
from app.models.user import User
from app.permissions.rbac import get_permissions_for_role

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass
class TenantContext:
    """Verified multi-tenant request context."""

    user: User
    organization: Organization
    membership: OrganizationMember
    role: Role
    permissions: set[str]
    ip_address: str | None = None
    user_agent: str | None = None

    @property
    def organization_id(self) -> uuid.UUID:
        return self.organization.id

    def has_permission(self, permission_code: str) -> bool:
        if self.user.is_super_admin or self.role.name == "super_admin":
            return True
        return permission_code in self.permissions


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if not credentials or not credentials.credentials:
        raise UnauthorizedError("Missing authentication token")

    try:
        payload = decode_token(credentials.credentials)
    except jwt.ExpiredSignatureError as exc:
        raise UnauthorizedError("Access token has expired") from exc
    except jwt.PyJWTError as exc:
        raise UnauthorizedError("Invalid authentication token") from exc

    if payload.get("type") != "access":
        raise UnauthorizedError("Invalid token type")

    try:
        user_id = uuid.UUID(str(payload.get("sub")))
    except ValueError as exc:
        raise UnauthorizedError("Malformed token subject") from exc

    user = db.get(User, user_id)
    if not user or not user.is_active:
        raise UnauthorizedError("User account is inactive or not found")

    return user


def get_tenant_context(
    request: Request,
    x_organization_id: str | None = Header(default=None, alias="X-Organization-ID"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TenantContext:
    stmt = (
        select(OrganizationMember)
        .options(
            joinedload(OrganizationMember.organization),
            joinedload(OrganizationMember.role),
        )
        .where(
            OrganizationMember.user_id == current_user.id,
            OrganizationMember.status == "active",
        )
    )

    if x_organization_id:
        try:
            org_uuid = uuid.UUID(x_organization_id.strip())
        except ValueError as exc:
            raise ForbiddenError("Invalid X-Organization-ID header") from exc
        membership = db.scalar(stmt.where(OrganizationMember.organization_id == org_uuid))
        if not membership:
            raise ForbiddenError("You do not belong to the requested organization")
    else:
        membership = db.scalar(stmt.order_by(OrganizationMember.joined_at.asc()))
        if not membership:
            raise NotFoundError("No active organization membership found for user")

    if not membership.organization.is_active:
        raise ForbiddenError("Organization is currently inactive")

    permissions = get_permissions_for_role(membership.role.name)
    ip_address = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")

    return TenantContext(
        user=current_user,
        organization=membership.organization,
        membership=membership,
        role=membership.role,
        permissions=permissions,
        ip_address=ip_address,
        user_agent=user_agent,
    )


def require_permission(permission_code: str) -> Callable[[TenantContext], TenantContext]:
    """Dependency factory enforcing RBAC permission checks inside the active organization."""

    def _checker(ctx: TenantContext = Depends(get_tenant_context)) -> TenantContext:
        if not ctx.has_permission(permission_code):
            raise ForbiddenError(f"Permission '{permission_code}' is required for this action")
        return ctx

    return _checker
