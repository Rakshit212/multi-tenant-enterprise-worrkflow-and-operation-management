import asyncio
import uuid
from typing import Optional

from sqlalchemy.orm import Session

from app.models.notification import Notification
from app.models.user import User
from app.services.websocket_manager import ws_manager
from app.tasks.email_tasks import enqueue_email


def create_notification(
    db: Session,
    *,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    notif_type: str,
    title: str,
    message: str,
    link: Optional[str] = None,
    send_email: bool = False,
) -> Notification:
    """Create a persistent notification and dispatch real-time WebSocket & optional email."""
    notif = Notification(
        organization_id=organization_id,
        user_id=user_id,
        type=notif_type,
        title=title,
        message=message,
        link=link,
    )
    db.add(notif)
    db.flush()

    payload = {
        "event": "notification.created",
        "notification": {
            "id": str(notif.id),
            "organization_id": str(notif.organization_id),
            "user_id": str(notif.user_id),
            "type": notif.type,
            "title": notif.title,
            "message": notif.message,
            "link": notif.link,
            "is_read": notif.is_read,
            "created_at": notif.created_at.isoformat(),
        },
    }
    try:
        loop = asyncio.get_running_loop()
        loop.create_task(ws_manager.send_to_user(organization_id, user_id, payload))
    except RuntimeError:
        pass

    if send_email:
        user = db.get(User, user_id)
        if user and user.email:
            enqueue_email(
                user.email,
                f"[EnterpriseFlow] {title}",
                f"{message}\n\nOpen in EnterpriseFlow: {link or '/notifications'}",
            )

    return notif
