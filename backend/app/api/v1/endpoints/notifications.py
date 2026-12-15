import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.api.deps import TenantContext, get_tenant_context
from app.database.session import get_db
from app.models.notification import Notification
from app.repositories.tenant_repository import get_org_scoped_or_404
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.notification import NotificationOut, UnreadCountResponse
from app.utils.pagination import paginate_query

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("", response_model=PaginatedResponse[NotificationOut])
def list_notifications(
    unread_only: bool = Query(default=False),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
):
    stmt = select(Notification).where(
        Notification.organization_id == ctx.organization_id,
        Notification.user_id == ctx.user.id,
    )
    if unread_only:
        stmt = stmt.where(Notification.is_read.is_(False))
    stmt = stmt.order_by(Notification.created_at.desc())
    return paginate_query(
        db,
        stmt,
        page=page,
        page_size=page_size,
        mapper=NotificationOut.model_validate,
    )


@router.get("/unread-count", response_model=UnreadCountResponse)
def get_unread_count(
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
):
    count = (
        db.scalar(
            select(func.count(Notification.id)).where(
                Notification.organization_id == ctx.organization_id,
                Notification.user_id == ctx.user.id,
                Notification.is_read.is_(False),
            )
        )
        or 0
    )
    return UnreadCountResponse(unread_count=count)


@router.patch("/{notification_id}/read", response_model=NotificationOut)
def mark_notification_read(
    notification_id: uuid.UUID,
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
):
    notif = get_org_scoped_or_404(
        db, Notification, notification_id, ctx.organization_id, label="Notification"
    )
    if notif.user_id != ctx.user.id:
        from app.core.exceptions import ForbiddenError

        raise ForbiddenError("Cannot modify another user's notification")
    notif.is_read = True
    db.commit()
    db.refresh(notif)
    return NotificationOut.model_validate(notif)


@router.post("/read-all", response_model=MessageResponse)
def mark_all_notifications_read(
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
):
    db.execute(
        update(Notification)
        .where(
            Notification.organization_id == ctx.organization_id,
            Notification.user_id == ctx.user.id,
            Notification.is_read.is_(False),
        )
        .values(is_read=True)
    )
    db.commit()
    return MessageResponse(message="All notifications marked as read")
