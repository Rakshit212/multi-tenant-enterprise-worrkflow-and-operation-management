import uuid
from typing import Optional

import jwt
from fastapi import APIRouter, Depends, Query, WebSocket, WebSocketDisconnect, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import decode_token
from app.database.session import get_db
from app.models.organization import OrganizationMember
from app.models.user import User
from app.services.websocket_manager import ws_manager

router = APIRouter(tags=["WebSockets"])


@router.websocket("/ws/notifications")
async def notifications_websocket(
    websocket: WebSocket,
    token: str = Query(...),
    organization_id: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    try:
        payload = decode_token(token)
        if payload.get("type") != "access":
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return
        user_id = uuid.UUID(str(payload.get("sub")))
    except (jwt.PyJWTError, ValueError):
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    org_uuid: Optional[uuid.UUID] = None
    try:
        user = db.get(User, user_id)
        if not user or not user.is_active:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return

        stmt = select(OrganizationMember).where(
            OrganizationMember.user_id == user_id,
            OrganizationMember.status == "active",
        )
        if organization_id:
            try:
                requested_org = uuid.UUID(organization_id)
            except ValueError:
                await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
                return
            membership = db.scalar(
                stmt.where(OrganizationMember.organization_id == requested_org)
            )
        else:
            membership = db.scalar(stmt.order_by(OrganizationMember.joined_at.asc()))

        if not membership:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return
        org_uuid = membership.organization_id
    finally:
        db.close()

    await ws_manager.connect(websocket, org_uuid, user_id)
    try:
        await websocket.send_json({"event": "connected", "organization_id": str(org_uuid)})
        while True:
            text = await websocket.receive_text()
            if text == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket, org_uuid, user_id)
    except Exception:
        ws_manager.disconnect(websocket, org_uuid, user_id)
