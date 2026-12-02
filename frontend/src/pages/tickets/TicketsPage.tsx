import React, { useCallback, useEffect, useState } from "react";
import { LifeBuoy, Plus, Search } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import { api, getApiErrorMessage } from "../../services/api";
import { Employee, PaginatedResponse, Ticket, TicketDetail } from "../../types";
import { Badge } from "../../components/ui/Badge";
import { EmptyState } from "../../components/ui/EmptyState";
import { LoadingState } from "../../components/ui/LoadingState";
import { Modal } from "../../components/ui/Modal";
import { Pagination } from "../../components/ui/Pagination";
import { formatDateTime } from "../../utils/formatters";

export const TicketsPage: React.FC = () => {
  const { can } = useAuth();
  const { pushToast } = useToast();

  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("it");
  const [priority, setPriority] = useState("medium");
  const [saving, setSaving] = useState(false);

  const [detail, setDetail] = useState<TicketDetail | null>(null);
  const [commentText, setCommentText] = useState("");
  const [isInternal, setIsInternal] = useState(false);
  const [resolutionNotes, setResolutionNotes] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, eRes] = await Promise.all([
        api.get<PaginatedResponse<Ticket>>("/tickets", {
          params: {
            search: search || undefined,
            status: statusFilter || undefined,
            page,
            page_size: 15,
          },
        }),
        api.get<PaginatedResponse<Employee>>("/employees", {
          params: { status: "active", page_size: 100 },
        }),
      ]);
      setTickets(tRes.data.items);
      setTotalPages(tRes.data.total_pages);
      setTotal(tRes.data.total);
      setEmployees(eRes.data.items);
    } catch (err) {
      pushToast("Failed to load tickets", "error", getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, page, pushToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openTicket = async (id: string) => {
    try {
      const res = await api.get<TicketDetail>(`/tickets/${id}`);
      setDetail(res.data);
      setResolutionNotes(res.data.resolution_notes || "");
    } catch (err) {
      pushToast("Failed to open ticket", "error", getApiErrorMessage(err));
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post("/tickets", {
        title,
        description: description || null,
        category,
        priority,
      });
      pushToast("Support ticket created", "success");
      setCreateOpen(false);
      setTitle("");
      setDescription("");
      loadData();
    } catch (err) {
      pushToast("Could not create ticket", "error", getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateTicket = async (patch: Record<string, unknown>) => {
    if (!detail) return;
    try {
      const res = await api.patch<TicketDetail>(`/tickets/${detail.id}`, patch);
      setDetail(res.data);
      pushToast("Ticket updated", "success");
      loadData();
    } catch (err) {
      pushToast("Update failed", "error", getApiErrorMessage(err));
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !commentText.trim()) return;
    try {
      await api.post(`/tickets/${detail.id}/comments`, {
        content: commentText.trim(),
        is_internal: isInternal,
      });
      setCommentText("");
      await openTicket(detail.id);
      pushToast("Comment added", "success");
    } catch (err) {
      pushToast("Failed to post comment", "error", getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Support Tickets
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Track IT, access, HR, and operational support requests with full resolution history.
          </p>
        </div>
        <button
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
        >
          <Plus className="h-4 w-4" /> New Ticket
        </button>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by ticket # or title..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none dark:border-slate-800 dark:bg-slate-900"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <option value="">All Statuses</option>
          <option value="open">Open</option>
          <option value="in_progress">In Progress</option>
          <option value="waiting">Waiting</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
        </select>
      </div>

      {loading ? (
        <LoadingState />
      ) : tickets.length === 0 ? (
        <EmptyState
          icon={<LifeBuoy className="h-6 w-6" />}
          title="No support tickets"
          description="Need IT access, hardware, or operational support? Raise a ticket."
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900/80">
                <tr>
                  <th className="px-4 py-3">Ticket</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Requester</th>
                  <th className="px-4 py-3">Assignee</th>
                  <th className="px-4 py-3">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {tickets.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => openTicket(t.id)}
                    className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <td className="px-4 py-3">
                      <span className="mr-2 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                        {t.ticket_number}
                      </span>
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {t.title}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs uppercase">{t.category}</td>
                    <td className="px-4 py-3">
                      <Badge value={t.priority} />
                    </td>
                    <td className="px-4 py-3">
                      <Badge value={t.status} />
                    </td>
                    <td className="px-4 py-3 text-xs">{t.requester_name}</td>
                    <td className="px-4 py-3 text-xs">{t.assignee_name || "Unassigned"}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDateTime(t.updated_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
        </>
      )}

      {/* Create Ticket Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Raise Support Ticket"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium">Subject *</label>
            <input
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="it">IT</option>
                <option value="access">Access</option>
                <option value="hr">HR</option>
                <option value="facilities">Facilities</option>
                <option value="billing">Billing</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
            >
              {saving ? "Submitting..." : "Submit Ticket"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Ticket Detail Modal */}
      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `${detail.ticket_number} – ${detail.title}` : ""}
        subtitle={detail ? `Requested by ${detail.requester_name}` : undefined}
        maxWidth="max-w-2xl"
      >
        {detail && (
          <div className="space-y-4 text-sm">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {detail.description || "No description provided."}
            </p>

            {can("ticket:manage") && (
              <div className="space-y-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/70">
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">
                      Status
                    </label>
                    <select
                      value={detail.status}
                      onChange={(e) => handleUpdateTicket({ status: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="open">Open</option>
                      <option value="in_progress">In Progress</option>
                      <option value="waiting">Waiting</option>
                      <option value="resolved">Resolved</option>
                      <option value="closed">Closed</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">
                      Priority
                    </label>
                    <select
                      value={detail.priority}
                      onChange={(e) => handleUpdateTicket({ priority: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="critical">Critical</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">
                      Assignee
                    </label>
                    <select
                      value={detail.assignee_id || ""}
                      onChange={(e) =>
                        handleUpdateTicket({ assignee_id: e.target.value || null })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="">Unassigned</option>
                      {employees.map((emp) => (
                        <option key={emp.user_id} value={emp.user_id}>
                          {emp.full_name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="flex gap-2">
                  <input
                    value={resolutionNotes}
                    onChange={(e) => setResolutionNotes(e.target.value)}
                    placeholder="Resolution notes..."
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                  <button
                    onClick={() =>
                      handleUpdateTicket({ resolution_notes: resolutionNotes })
                    }
                    className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-white dark:bg-indigo-600"
                  >
                    Save Notes
                  </button>
                </div>
              </div>
            )}

            {/* Comments */}
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase text-slate-500">
                Conversation ({detail.comments.length})
              </h4>
              <div className="max-h-40 space-y-2 overflow-y-auto">
                {detail.comments.map((c) => (
                  <div
                    key={c.id}
                    className={`rounded-xl p-2.5 text-xs ${
                      c.is_internal
                        ? "border border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/40"
                        : "bg-slate-50 dark:bg-slate-800"
                    }`}
                  >
                    <div className="flex justify-between text-[11px] text-slate-500">
                      <strong className="text-slate-800 dark:text-slate-200">
                        {c.author_name} {c.is_internal ? "(Internal Note)" : ""}
                      </strong>
                      <span>{formatDateTime(c.created_at)}</span>
                    </div>
                    <p className="mt-1">{c.content}</p>
                  </div>
                ))}
              </div>
              <form onSubmit={handleAddComment} className="mt-2 space-y-2">
                <div className="flex gap-2">
                  <input
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Reply to ticket..."
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Send
                  </button>
                </div>
                {can("ticket:manage") && (
                  <label className="flex items-center gap-1.5 text-xs text-slate-500">
                    <input
                      type="checkbox"
                      checked={isInternal}
                      onChange={(e) => setIsInternal(e.target.checked)}
                    />
                    Mark as internal support note
                  </label>
                )}
              </form>
            </div>

            {/* Ticket History */}
            <div>
              <h4 className="mb-1 text-xs font-semibold uppercase text-slate-500">
                History
              </h4>
              <div className="max-h-28 space-y-1 overflow-y-auto text-[11px] text-slate-500">
                {detail.history.map((h) => (
                  <div key={h.id} className="flex justify-between">
                    <span>
                      <strong>{h.actor_name}</strong> updated <code>{h.field_name}</code>:{" "}
                      {h.old_value || "—"} → <strong>{h.new_value || "—"}</strong>
                    </span>
                    <span>{formatDateTime(h.created_at)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
