import json
import uuid
from collections import defaultdict
from typing import Any, Dict, Set

from fastapi import WebSocket


class NotificationWebSocketManager:
    """Manages active WebSocket connections keyed by (organization_id, user_id)."""

    def __init__(self) -> None:
        self._connections: Dict[tuple[str, str], Set[WebSocket]] = defaultdict(set)

    async def connect(
        self, websocket: WebSocket, organization_id: uuid.UUID, user_id: uuid.UUID
    ) -> None:
        await websocket.accept()
        key = (str(organization_id), str(user_id))
        self._connections[key].add(websocket)

    def disconnect(
        self, websocket: WebSocket, organization_id: uuid.UUID, user_id: uuid.UUID
    ) -> None:
        key = (str(organization_id), str(user_id))
        sockets = self._connections.get(key)
        if not sockets:
            return
        sockets.discard(websocket)
        if not sockets:
            self._connections.pop(key, None)

    async def send_to_user(
        self, organization_id: uuid.UUID, user_id: uuid.UUID, payload: Dict[str, Any]
    ) -> None:
        key = (str(organization_id), str(user_id))
        sockets = list(self._connections.get(key, set()))
        if not sockets:
            return
        message = json.dumps(payload, default=str)
        dead: list[WebSocket] = []
        for ws in sockets:
            try:
                await ws.send_text(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws, organization_id, user_id)


ws_manager = NotificationWebSocketManager()
