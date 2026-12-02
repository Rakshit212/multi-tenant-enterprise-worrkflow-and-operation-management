import React, { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { api, getApiErrorMessage } from "../../services/api";
import { NotificationItem, PaginatedResponse } from "../../types";
import { Badge } from "../../components/ui/Badge";
import { EmptyState } from "../../components/ui/EmptyState";
import { LoadingState } from "../../components/ui/LoadingState";
import { Pagination } from "../../components/ui/Pagination";
import { useToast } from "../../contexts/ToastContext";
import { formatDateTime } from "../../utils/formatters";

export const NotificationsPage: React.FC = () => {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const { pushToast } = useToast();

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<PaginatedResponse<NotificationItem>>("/notifications", {
        params: { unread_only: unreadOnly, page, page_size: 20 },
      });
      setItems(res.data.items);
      setTotalPages(res.data.total_pages);
      setTotal(res.data.total);
    } catch (err) {
      pushToast("Failed to load notifications", "error", getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [unreadOnly, page, pushToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const markOneRead = async (id: string) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    } catch (err) {
      pushToast("Action failed", "error", getApiErrorMessage(err));
    }
  };

  const markAllRead = async () => {
    try {
      await api.post("/notifications/read-all");
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
      pushToast("All notifications marked as read", "success");
    } catch (err) {
      pushToast("Action failed", "error", getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Notification Center
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Real-time task assignments, deadline reminders, ticket replies, and approvals.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={unreadOnly}
              onChange={(e) => {
                setUnreadOnly(e.target.checked);
                setPage(1);
              }}
            />
            Unread only
          </label>
          <button
            onClick={markAllRead}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900"
          >
            <CheckCheck className="h-4 w-4 text-indigo-600" /> Mark all read
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title="All caught up"
          description="You have no notifications matching the selected filter."
        />
      ) : (
        <>
          <div className="space-y-2.5">
            {items.map((n) => (
              <div
                key={n.id}
                className={`flex items-start justify-between gap-4 rounded-2xl border p-4 ${
                  n.is_read
                    ? "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                    : "border-indigo-200 bg-indigo-50/50 dark:border-indigo-900 dark:bg-indigo-950/30"
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <Badge value={n.type} />
                    <span className="text-[11px] text-slate-400">
                      {formatDateTime(n.created_at)}
                    </span>
                  </div>
                  <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                    {n.title}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                    {n.message}
                  </p>
                </div>
                {!n.is_read && (
                  <button
                    onClick={() => markOneRead(n.id)}
                    className="shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-100 dark:text-indigo-400 dark:hover:bg-indigo-950"
                  >
                    Mark read
                  </button>
                )}
              </div>
            ))}
          </div>
          <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
        </>
      )}
    </div>
  );
};
