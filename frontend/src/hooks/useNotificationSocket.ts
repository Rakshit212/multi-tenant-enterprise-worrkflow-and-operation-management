import { useEffect } from "react";
import { TOKEN_STORAGE_KEY } from "../services/api";
import { NotificationItem } from "../types";

export function useNotificationSocket(
  organizationId: string | undefined,
  onNotification: (notification: NotificationItem) => void
) {
  useEffect(() => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token || !organizationId) return;

    const protocol = window.location.protocol === "https:" ? "wss" : "ws";
    const wsBase = import.meta.env.VITE_WS_URL || `${protocol}://${window.location.host}/api/v1`;
    const url = `${wsBase}/ws/notifications?token=${encodeURIComponent(
      token
    )}&organization_id=${encodeURIComponent(organizationId)}`;

    let ws: WebSocket | null = null;
    let heartbeat: number | undefined;
    try {
      ws = new WebSocket(url);
      ws.onopen = () => {
        heartbeat = window.setInterval(() => {
          if (ws?.readyState === WebSocket.OPEN) {
            ws.send("ping");
          }
        }, 25000);
      };
      ws.onmessage = (event) => {
        if (event.data === "pong") return;
        try {
          const parsed = JSON.parse(event.data);
          if (parsed?.event === "notification.created" && parsed.notification) {
            onNotification(parsed.notification as NotificationItem);
          }
        } catch {
          // ignore non-json
        }
      };
    } catch {
      // ignore if ws unsupported in test env
    }

    return () => {
      if (heartbeat) window.clearInterval(heartbeat);
      ws?.close();
    };
  }, [organizationId, onNotification]);
}
