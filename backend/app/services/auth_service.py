import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import List, Optional

import jwt
from sqlalchemy import select, update
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.core.exceptions import ConflictError, NotFoundError, UnauthorizedError
from app.core.security import (
    create_access_token,
    create_refresh_token_jwt,
    decode_token,
    generate_secure_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.models.organization import Organization, OrganizationMember
from app.models.user import RefreshToken, User
from app.permissions.rbac import ensure_roles_and_permissions, get_permissions_for_role
from app.schemas.auth import (
    AuthTokenResponse,
    OrgMembershipSummary,
    RegisterRequest,
    UserPublic,
)
from app.services.audit_service import record_audit_log
from app.tasks.email_tasks import enqueue_email


def _slugify(value: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-") or "org"
    return f"{base}-{uuid.uuid4().hex[:6]}"


def build_org_summaries(db: Session, user_id: uuid.UUID) -> List[OrgMembershipSummary]:
    memberships = db.scalars(
        select(OrganizationMember)
        .options(
            joinedload(OrganizationMember.organization),
            joinedload(OrganizationMember.role),
        )
        .where(
            OrganizationMember.user_id == user_id,
            OrganizationMember.status == "active",
        )
        .order_by(OrganizationMember.joined_at.asc())
    ).all()

    return [
        OrgMembershipSummary(
            organization_id=m.organization.id,
            organization_name=m.organization.name,
            organization_slug=m.organization.slug,
            role_name=m.role.name,
            role_display_name=m.role.display_name,
            permissions=sorted(get_permissions_for_role(m.role.name)),
            department=m.department,
            job_title=m.job_title,
            status=m.status,
        )
        for m in memberships
        if m.organization.is_active
    ]


def _issue_tokens(
    db: Session,
    user: User,
    *,
    family_id: Optional[str] = None,
    verification_token: Optional[str] = None,
) -> AuthTokenResponse:
    orgs = build_org_summaries(db, user.id)
    active_org_id = orgs[0].organization_id if orgs else None

    access_token = create_access_token(
        subject=str(user.id),
        extra_claims={
            "email": user.email,
            "is_super_admin": user.is_super_admin,
        },
    )

    jti = uuid.uuid4().hex
    fam = family_id or uuid.uuid4().hex
    refresh_jwt, expires_at = create_refresh_token_jwt(
        subject=str(user.id),
        jti=jti,
        family_id=fam,
    )
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=hash_token(refresh_jwt),
            jti=jti,
            family_id=fam,
            expires_at=expires_at,
        )
    )
    db.commit()

    return AuthTokenResponse(
        access_token=access_token,
        refresh_token=refresh_jwt,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=UserPublic.model_validate(user),
        organizations=orgs,
        active_organization_id=active_org_id,
        verification_token=verification_token,
    )


def register_user_and_org(
    db: Session,
    payload: RegisterRequest,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
) -> AuthTokenResponse:
    existing = db.scalar(select(User).where(User.email == payload.email.lower()))
    if existing:
        raise ConflictError("An account with this email already exists")

    roles = ensure_roles_and_permissions(db)
    raw_verify_token = generate_secure_token()

    user = User(
        email=payload.email.lower(),
        full_name=payload.full_name.strip(),
        hashed_password=hash_password(payload.password),
        job_title="Organization Admin",
        is_active=True,
        is_verified=False,
        email_verification_token_hash=hash_token(raw_verify_token),
    )
    db.add(user)
    db.flush()

    org = Organization(
        name=payload.organization_name.strip(),
        slug=_slugify(payload.organization_name),
        industry=payload.industry,
        owner_id=user.id,
    )
    db.add(org)
    db.flush()

    membership = OrganizationMember(
        organization_id=org.id,
        user_id=user.id,
        role_id=roles["org_admin"].id,
        job_title="Organization Admin",
        status="active",
    )
    db.add(membership)
    record_audit_log(
        db,
        action="user.registered",
        resource_type="user",
        resource_id=str(user.id),
        organization_id=org.id,
        actor_id=user.id,
        details={"email": user.email, "organization_name": org.name},
        ip_address=ip_address,
        user_agent=user_agent,
    )
    db.commit()
    db.refresh(user)

    verify_url = f"{settings.FRONTEND_URL}/verify-email?token={raw_verify_token}"
    enqueue_email(
        user.email,
        "Verify your EnterpriseFlow account",
        f"Welcome to EnterpriseFlow!\nVerify your email using this link: {verify_url}",
    )

    return _issue_tokens(
        db,
        user,
        verification_token=raw_verify_token if settings.APP_ENV != "production" else None,
    )


def authenticate_user(
    db: Session,
    email: str,
    password: str,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
) -> AuthTokenResponse:
    user = db.scalar(select(User).where(User.email == email.lower()))
    if not user or not verify_password(password, user.hashed_password):
        raise UnauthorizedError("Invalid email or password")
    if not user.is_active:
        raise UnauthorizedError("User account is deactivated")

    user.last_login_at = datetime.now(timezone.utc)
    orgs = build_org_summaries(db, user.id)
    primary_org_id = orgs[0].organization_id if orgs else None

    record_audit_log(
        db,
        action="user.login",
        resource_type="user",
        resource_id=str(user.id),
        organization_id=primary_org_id,
        actor_id=user.id,
        details={"email": user.email},
        ip_address=ip_address,
        user_agent=user_agent,
    )
    return _issue_tokens(db, user)


def rotate_refresh_token(db: Session, raw_refresh_token: str) -> AuthTokenResponse:
    try:
        payload = decode_token(raw_refresh_token)
    except jwt.ExpiredSignatureError:
        raise UnauthorizedError("Refresh token has expired")
    except jwt.PyJWTError:
        raise UnauthorizedError("Invalid refresh token")

    if payload.get("type") != "refresh":
        raise UnauthorizedError("Invalid token type")

    token_hash_val = hash_token(raw_refresh_token)
    stored = db.scalar(
        select(RefreshToken).where(RefreshToken.token_hash == token_hash_val)
    )
    if not stored:
        raise UnauthorizedError("Refresh token not recognized")

    # Token reuse detection: revoke entire token family if an already-revoked token is replayed
    if stored.is_revoked:
        db.execute(
            update(RefreshToken)
            .where(RefreshToken.family_id == stored.family_id)
            .values(is_revoked=True)
        )
        db.commit()
        raise UnauthorizedError("Refresh token reuse detected; session revoked")

    expires_at = stored.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < datetime.now(timezone.utc):
        stored.is_revoked = True
        db.commit()
        raise UnauthorizedError("Refresh token expired")

    user = db.get(User, stored.user_id)
    if not user or not user.is_active:
        raise UnauthorizedError("User account is inactive")

    stored.is_revoked = True
    response = _issue_tokens(db, user, family_id=stored.family_id)
    # Link replaced_by_jti for auditability
    latest = db.scalar(
        select(RefreshToken)
        .where(
            RefreshToken.family_id == stored.family_id,
            RefreshToken.is_revoked.is_(False),
        )
        .order_by(RefreshToken.created_at.desc())
    )
    if latest:
        stored.replaced_by_jti = latest.jti
        db.commit()

    return response


def logout_user(db: Session, user: User, raw_refresh_token: Optional[str]) -> None:
    if raw_refresh_token:
        token_hash_val = hash_token(raw_refresh_token)
        stored = db.scalar(
            select(RefreshToken).where(
                RefreshToken.token_hash == token_hash_val,
                RefreshToken.user_id == user.id,
            )
        )
        if stored:
            db.execute(
                update(RefreshToken)
                .where(RefreshToken.family_id == stored.family_id)
                .values(is_revoked=True)
            )
            db.commit()
    else:
        db.execute(
            update(RefreshToken)
            .where(RefreshToken.user_id == user.id)
            .values(is_revoked=True)
        )
        db.commit()


def verify_user_email(db: Session, raw_token: str) -> User:
    token_hash_val = hash_token(raw_token)
    user = db.scalar(
        select(User).where(User.email_verification_token_hash == token_hash_val)
    )
    if not user:
        raise NotFoundError("Invalid or expired verification token")
    user.is_verified = True
    user.email_verification_token_hash = None
    db.commit()
    db.refresh(user)
    return user


def request_password_reset(db: Session, email: str) -> Optional[str]:
    user = db.scalar(select(User).where(User.email == email.lower()))
    if not user:
        return None
    raw_token = generate_secure_token()
    user.password_reset_token_hash = hash_token(raw_token)
    user.password_reset_expires_at = datetime.now(timezone.utc) + timedelta(hours=1)
    db.commit()

    reset_url = f"{settings.FRONTEND_URL}/reset-password?token={raw_token}"
    enqueue_email(
        user.email,
        "EnterpriseFlow Password Reset",
        f"Reset your password using this link (valid for 1 hour): {reset_url}",
    )
    return raw_token if settings.APP_ENV != "production" else None


def reset_password_with_token(db: Session, raw_token: str, new_password: str) -> None:
    token_hash_val = hash_token(raw_token)
    user = db.scalar(
        select(User).where(User.password_reset_token_hash == token_hash_val)
    )
    if not user or not user.password_reset_expires_at:
        raise UnauthorizedError("Invalid or expired password reset token")

    expires_at = user.password_reset_expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < datetime.now(timezone.utc):
        raise UnauthorizedError("Password reset token has expired")

    user.hashed_password = hash_password(new_password)
    user.password_reset_token_hash = None
    user.password_reset_expires_at = None
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user.id)
        .values(is_revoked=True)
    )
    db.commit()
