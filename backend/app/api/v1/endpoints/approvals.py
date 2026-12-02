import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import TenantContext, require_permission
from app.core.exceptions import ConflictError, ForbiddenError
from app.database.session import get_db
from app.models.approval import ApprovalRequest
from app.models.organization import OrganizationMember, Role
from app.repositories.tenant_repository import get_org_scoped_or_404
from app.schemas.approval import (
    ApprovalCreate,
    ApprovalDecisionRequest,
    ApprovalOut,
)
from app.schemas.common import PaginatedResponse
from app.services.analytics_service import invalidate_org_analytics_cache
from app.services.audit_service import record_audit_log
from app.services.notification_service import create_notification
from app.utils.pagination import paginate_query

router = APIRouter(prefix="/approvals", tags=["Approvals"])


def _to_approval_out(item: ApprovalRequest) -> ApprovalOut:
    return ApprovalOut(
        id=item.id,
        organization_id=item.organization_id,
        request_type=item.request_type,
        title=item.title,
        description=item.description,
        requester_id=item.requester_id,
        requester_name=item.requester.full_name if item.requester else None,
        approver_id=item.approver_id,
        approver_name=item.approver.full_name if item.approver else None,
        status=item.status,
        amount=float(item.amount) if item.amount is not None else None,
        currency=item.currency,
        start_date=item.start_date,
        end_date=item.end_date,
        rejection_reason=item.rejection_reason,
        decided_at=item.decided_at,
        created_at=item.created_at,
        updated_at=item.updated_at,
    )


@router.get("", response_model=PaginatedResponse[ApprovalOut])
def list_approvals(
    request_type: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    mine_only: bool = Query(default=False),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    ctx: TenantContext = Depends(require_permission("approval:read")),
    db: Session = Depends(get_db),
):
    stmt = (
        select(ApprovalRequest)
        .options(
            joinedload(ApprovalRequest.requester),
            joinedload(ApprovalRequest.approver),
        )
        .where(ApprovalRequest.organization_id == ctx.organization_id)
    )
    if mine_only or not ctx.has_permission("approval:decide"):
        stmt = stmt.where(ApprovalRequest.requester_id == ctx.user.id)
    if request_type:
        stmt = stmt.where(ApprovalRequest.request_type == request_type)
    if status_filter:
        stmt = stmt.where(ApprovalRequest.status == status_filter)

    stmt = stmt.order_by(ApprovalRequest.created_at.desc())
    return paginate_query(db, stmt, page=page, page_size=page_size, mapper=_to_approval_out)


@router.post("", response_model=ApprovalOut, status_code=status.HTTP_201_CREATED)
def create_approval_request(
    payload: ApprovalCreate,
    ctx: TenantContext = Depends(require_permission("approval:create")),
    db: Session = Depends(get_db),
):
    req = ApprovalRequest(
        organization_id=ctx.organization_id,
        request_type=payload.request_type,
        title=payload.title.strip(),
        description=payload.description,
        requester_id=ctx.user.id,
        status="pending",
        amount=payload.amount,
        currency=payload.currency if payload.request_type == "expense" else None,
        start_date=payload.start_date,
        end_date=payload.end_date,
    )
    db.add(req)
    db.flush()

    record_audit_log(
        db,
        action="approval.requested",
        resource_type="approval_request",
        resource_id=str(req.id),
        organization_id=ctx.organization_id,
        actor_id=ctx.user.id,
        details={"request_type": req.request_type, "title": req.title},
        ip_address=ctx.ip_address,
        user_agent=ctx.user_agent,
    )

    # Notify organization admins and managers
    approver_members = db.scalars(
        select(OrganizationMember)
        .join(OrganizationMember.role)
        .where(
            OrganizationMember.organization_id == ctx.organization_id,
            OrganizationMember.status == "active",
            Role.name.in_(["org_admin", "project_manager"]),
        )
    ).all()
    for m in approver_members:
        if m.user_id != ctx.user.id:
            create_notification(
                db,
                organization_id=ctx.organization_id,
                user_id=m.user_id,
                notif_type="approval_update",
                title=f"New {req.request_type.title()} Approval Request",
                message=f"{ctx.user.full_name} submitted '{req.title}' for review.",
                link="/approvals",
            )

    db.commit()
    invalidate_org_analytics_cache(ctx.organization_id)

    loaded = db.scalar(
        select(ApprovalRequest)
        .options(
            joinedload(ApprovalRequest.requester),
            joinedload(ApprovalRequest.approver),
        )
        .where(ApprovalRequest.id == req.id)
    )
    return _to_approval_out(loaded)


@router.post("/{approval_id}/decide", response_model=ApprovalOut)
def decide_approval_request(
    approval_id: uuid.UUID,
    payload: ApprovalDecisionRequest,
    ctx: TenantContext = Depends(require_permission("approval:decide")),
    db: Session = Depends(get_db),
):
    req = get_org_scoped_or_404(
        db,
        ApprovalRequest,
        approval_id,
        ctx.organization_id,
        label="Approval request",
    )
    if req.status != "pending":
        raise ConflictError(f"Approval request has already been {req.status}")
    if req.requester_id == ctx.user.id and ctx.role.name not in ("org_admin", "super_admin"):
        raise ForbiddenError("You cannot approve or reject your own request")

    req.status = payload.decision
    req.approver_id = ctx.user.id
    req.rejection_reason = (
        payload.rejection_reason.strip() if payload.decision == "rejected" and payload.rejection_reason else None
    )
    req.decided_at = datetime.now(timezone.utc)

    record_audit_log(
        db,
        action=f"approval.{payload.decision}",
        resource_type="approval_request",
        resource_id=str(req.id),
        organization_id=ctx.organization_id,
        actor_id=ctx.user.id,
        details={
            "decision": payload.decision,
            "rejection_reason": req.rejection_reason,
        },
        ip_address=ctx.ip_address,
        user_agent=ctx.user_agent,
    )

    if req.requester_id != ctx.user.id:
        create_notification(
            db,
            organization_id=ctx.organization_id,
            user_id=req.requester_id,
            notif_type="approval_update",
            title=f"Request {payload.decision.title()}: {req.title}",
            message=(
                f"{ctx.user.full_name} {payload.decision} your {req.request_type} request."
                + (f" Reason: {req.rejection_reason}" if req.rejection_reason else "")
            ),
            link="/approvals",
            send_email=True,
        )

    db.commit()
    invalidate_org_analytics_cache(ctx.organization_id)

    loaded = db.scalar(
        select(ApprovalRequest)
        .options(
            joinedload(ApprovalRequest.requester),
            joinedload(ApprovalRequest.approver),
        )
        .where(ApprovalRequest.id == req.id)
    )
    return _to_approval_out(loaded)
