import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.api.deps import TenantContext, require_permission
from app.core.exceptions import ForbiddenError, NotFoundError
from app.database.session import get_db
from app.models.ticket import Ticket, TicketComment, TicketHistory
from app.repositories.tenant_repository import (
    ensure_user_in_organization,
    get_org_scoped_or_404,
)
from app.schemas.common import PaginatedResponse
from app.schemas.ticket import (
    TicketCommentCreate,
    TicketCommentOut,
    TicketCreate,
    TicketDetailOut,
    TicketHistoryOut,
    TicketOut,
    TicketUpdate,
)
from app.services.analytics_service import invalidate_org_analytics_cache
from app.services.audit_service import record_audit_log
from app.services.notification_service import create_notification
from app.utils.pagination import paginate_query

router = APIRouter(prefix="/tickets", tags=["Support Tickets"])


def _to_ticket_out(ticket: Ticket) -> TicketOut:
    return TicketOut(
        id=ticket.id,
        organization_id=ticket.organization_id,
        ticket_number=ticket.ticket_number,
        title=ticket.title,
        description=ticket.description,
        category=ticket.category,
        priority=ticket.priority,
        status=ticket.status,
        requester_id=ticket.requester_id,
        requester_name=ticket.requester.full_name if ticket.requester else None,
        assignee_id=ticket.assignee_id,
        assignee_name=ticket.assignee.full_name if ticket.assignee else None,
        resolution_notes=ticket.resolution_notes,
        resolved_at=ticket.resolved_at,
        comment_count=len(ticket.comments or []),
        created_at=ticket.created_at,
        updated_at=ticket.updated_at,
    )


def _to_ticket_detail(ticket: Ticket, can_see_internal: bool) -> TicketDetailOut:
    base = _to_ticket_out(ticket)
    comments = [
        TicketCommentOut(
            id=c.id,
            ticket_id=c.ticket_id,
            author_id=c.author_id,
            author_name=c.author.full_name if c.author else "Unknown",
            content=c.content,
            is_internal=c.is_internal,
            created_at=c.created_at,
        )
        for c in (ticket.comments or [])
        if can_see_internal or not c.is_internal
    ]
    history = [
        TicketHistoryOut(
            id=h.id,
            ticket_id=h.ticket_id,
            changed_by=h.changed_by,
            actor_name=h.actor.full_name if h.actor else "System",
            field_name=h.field_name,
            old_value=h.old_value,
            new_value=h.new_value,
            created_at=h.created_at,
        )
        for h in (ticket.history or [])
    ]
    return TicketDetailOut(**base.model_dump(), comments=comments, history=history)


def _load_ticket(db: Session, ticket_id: uuid.UUID, org_id: uuid.UUID) -> Ticket:
    ticket = db.scalar(
        select(Ticket)
        .options(
            joinedload(Ticket.requester),
            joinedload(Ticket.assignee),
            joinedload(Ticket.comments).joinedload(TicketComment.author),
            joinedload(Ticket.history).joinedload(TicketHistory.actor),
        )
        .where(Ticket.id == ticket_id, Ticket.organization_id == org_id)
    )
    if not ticket:
        raise NotFoundError("Support ticket not found")
    return ticket


@router.get("", response_model=PaginatedResponse[TicketOut])
def list_tickets(
    search: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    priority: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    ctx: TenantContext = Depends(require_permission("ticket:read")),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Ticket)
        .options(
            joinedload(Ticket.requester),
            joinedload(Ticket.assignee),
            selectinload(Ticket.comments),
        )
        .where(Ticket.organization_id == ctx.organization_id)
    )
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Ticket.title.ilike(term),
                Ticket.ticket_number.ilike(term),
                Ticket.description.ilike(term),
            )
        )
    if status_filter:
        stmt = stmt.where(Ticket.status == status_filter)
    if priority:
        stmt = stmt.where(Ticket.priority == priority)
    if category:
        stmt = stmt.where(Ticket.category == category)

    stmt = stmt.order_by(Ticket.created_at.desc())
    return paginate_query(db, stmt, page=page, page_size=page_size, mapper=_to_ticket_out)


@router.post("", response_model=TicketDetailOut, status_code=status.HTTP_201_CREATED)
def create_ticket(
    payload: TicketCreate,
    ctx: TenantContext = Depends(require_permission("ticket:create")),
    db: Session = Depends(get_db),
):
    if payload.assignee_id is not None:
        ensure_user_in_organization(db, payload.assignee_id, ctx.organization_id)

    count = db.scalar(
        select(func.count(Ticket.id)).where(
            Ticket.organization_id == ctx.organization_id
        )
    ) or 0
    ticket_number = f"TKT-{count + 1:04d}"

    ticket = Ticket(
        organization_id=ctx.organization_id,
        ticket_number=ticket_number,
        title=payload.title.strip(),
        description=payload.description,
        category=payload.category,
        priority=payload.priority,
        status="open",
        requester_id=ctx.user.id,
        assignee_id=payload.assignee_id,
    )
    db.add(ticket)
    db.flush()

    db.add(
        TicketHistory(
            organization_id=ctx.organization_id,
            ticket_id=ticket.id,
            changed_by=ctx.user.id,
            field_name="created",
            old_value=None,
            new_value="open",
        )
    )
    record_audit_log(
        db,
        action="ticket.created",
        resource_type="ticket",
        resource_id=str(ticket.id),
        organization_id=ctx.organization_id,
        actor_id=ctx.user.id,
        details={"ticket_number": ticket.ticket_number, "priority": ticket.priority},
        ip_address=ctx.ip_address,
        user_agent=ctx.user_agent,
    )
    if ticket.assignee_id and ticket.assignee_id != ctx.user.id:
        create_notification(
            db,
            organization_id=ctx.organization_id,
            user_id=ticket.assignee_id,
            notif_type="ticket_update",
            title=f"Ticket Assigned: {ticket.ticket_number}",
            message=f"{ctx.user.full_name} assigned ticket '{ticket.title}' to you.",
            link=f"/tickets?ticketId={ticket.id}",
        )

    db.commit()
    invalidate_org_analytics_cache(ctx.organization_id)
    return _to_ticket_detail(
        _load_ticket(db, ticket.id, ctx.organization_id),
        ctx.has_permission("ticket:manage"),
    )


@router.get("/{ticket_id}", response_model=TicketDetailOut)
def get_ticket(
    ticket_id: uuid.UUID,
    ctx: TenantContext = Depends(require_permission("ticket:read")),
    db: Session = Depends(get_db),
):
    return _to_ticket_detail(
        _load_ticket(db, ticket_id, ctx.organization_id),
        ctx.has_permission("ticket:manage"),
    )


@router.patch("/{ticket_id}", response_model=TicketDetailOut)
def update_ticket(
    ticket_id: uuid.UUID,
    payload: TicketUpdate,
    ctx: TenantContext = Depends(require_permission("ticket:manage")),
    db: Session = Depends(get_db),
):
    ticket = get_org_scoped_or_404(
        db, Ticket, ticket_id, ctx.organization_id, label="Support ticket"
    )
    updates = payload.model_dump(exclude_unset=True)
    if "assignee_id" in updates and updates["assignee_id"] is not None:
        ensure_user_in_organization(db, updates["assignee_id"], ctx.organization_id)

    previous_status = ticket.status
    previous_assignee = ticket.assignee_id
    for field, new_val in updates.items():
        old_val = getattr(ticket, field)
        if old_val != new_val:
            db.add(
                TicketHistory(
                    organization_id=ctx.organization_id,
                    ticket_id=ticket.id,
                    changed_by=ctx.user.id,
                    field_name=field,
                    old_value=str(old_val) if old_val is not None else None,
                    new_value=str(new_val) if new_val is not None else None,
                )
            )
            setattr(ticket, field, new_val)

    if "status" in updates:
        if ticket.status in ("resolved", "closed") and ticket.resolved_at is None:
            ticket.resolved_at = datetime.now(timezone.utc)
        elif ticket.status not in ("resolved", "closed"):
            ticket.resolved_at = None

    record_audit_log(
        db,
        action="ticket.updated",
        resource_type="ticket",
        resource_id=str(ticket.id),
        organization_id=ctx.organization_id,
        actor_id=ctx.user.id,
        details=updates,
        ip_address=ctx.ip_address,
        user_agent=ctx.user_agent,
    )

    if ticket.status != previous_status and ticket.requester_id != ctx.user.id:
        create_notification(
            db,
            organization_id=ctx.organization_id,
            user_id=ticket.requester_id,
            notif_type="ticket_update",
            title=f"Ticket {ticket.ticket_number} {ticket.status.replace('_', ' ').title()}",
            message=f"Your ticket '{ticket.title}' is now {ticket.status.replace('_', ' ')}.",
            link=f"/tickets?ticketId={ticket.id}",
        )
    if (
        ticket.assignee_id
        and ticket.assignee_id != previous_assignee
        and ticket.assignee_id != ctx.user.id
    ):
        create_notification(
            db,
            organization_id=ctx.organization_id,
            user_id=ticket.assignee_id,
            notif_type="ticket_update",
            title=f"Ticket Assigned: {ticket.ticket_number}",
            message=f"{ctx.user.full_name} assigned '{ticket.title}' to you.",
            link=f"/tickets?ticketId={ticket.id}",
        )

    db.commit()
    invalidate_org_analytics_cache(ctx.organization_id)
    return _to_ticket_detail(
        _load_ticket(db, ticket.id, ctx.organization_id),
        ctx.has_permission("ticket:manage"),
    )


@router.post("/{ticket_id}/comments", response_model=TicketCommentOut, status_code=status.HTTP_201_CREATED)
def add_ticket_comment(
    ticket_id: uuid.UUID,
    payload: TicketCommentCreate,
    ctx: TenantContext = Depends(require_permission("ticket:read")),
    db: Session = Depends(get_db),
):
    ticket = get_org_scoped_or_404(
        db, Ticket, ticket_id, ctx.organization_id, label="Support ticket"
    )
    if payload.is_internal and not ctx.has_permission("ticket:manage"):
        raise ForbiddenError("Only support managers can post internal notes")

    comment = TicketComment(
        organization_id=ctx.organization_id,
        ticket_id=ticket.id,
        author_id=ctx.user.id,
        content=payload.content.strip(),
        is_internal=payload.is_internal,
    )
    db.add(comment)
    db.flush()

    if not payload.is_internal and ticket.requester_id != ctx.user.id:
        create_notification(
            db,
            organization_id=ctx.organization_id,
            user_id=ticket.requester_id,
            notif_type="ticket_update",
            title=f"Reply on {ticket.ticket_number}",
            message=f"{ctx.user.full_name} replied to your support ticket '{ticket.title}'.",
            link=f"/tickets?ticketId={ticket.id}",
        )

    db.commit()
    return TicketCommentOut(
        id=comment.id,
        ticket_id=comment.ticket_id,
        author_id=comment.author_id,
        author_name=ctx.user.full_name,
        content=comment.content,
        is_internal=comment.is_internal,
        created_at=comment.created_at,
    )
