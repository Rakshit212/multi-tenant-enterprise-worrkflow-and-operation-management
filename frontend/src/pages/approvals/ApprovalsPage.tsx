import React, { useCallback, useEffect, useState } from "react";
import { Check, ClipboardCheck, Plus, X } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import { api, getApiErrorMessage } from "../../services/api";
import { ApprovalRequest, PaginatedResponse } from "../../types";
import { Badge } from "../../components/ui/Badge";
import { EmptyState } from "../../components/ui/EmptyState";
import { LoadingState } from "../../components/ui/LoadingState";
import { Modal } from "../../components/ui/Modal";
import { Pagination } from "../../components/ui/Pagination";
import { formatDate, formatDateTime } from "../../utils/formatters";

export const ApprovalsPage: React.FC = () => {
  const { user, can } = useAuth();
  const { pushToast } = useToast();

  const [items, setItems] = useState<ApprovalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [requestType, setRequestType] = useState<"leave" | "expense">("leave");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [saving, setSaving] = useState(false);

  // Reject modal
  const [rejectTarget, setRejectTarget] = useState<ApprovalRequest | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<PaginatedResponse<ApprovalRequest>>("/approvals", {
        params: {
          status: statusFilter || undefined,
          request_type: typeFilter || undefined,
          page,
          page_size: 15,
        },
      });
      setItems(res.data.items);
      setTotalPages(res.data.total_pages);
      setTotal(res.data.total);
    } catch (err) {
      pushToast("Failed to load approvals", "error", getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, typeFilter, page, pushToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post("/approvals", {
        request_type: requestType,
        title,
        description: description || null,
        amount: requestType === "expense" ? Number(amount) : null,
        currency: requestType === "expense" ? currency : null,
        start_date: requestType === "leave" ? startDate : null,
        end_date: requestType === "leave" ? endDate : null,
      });
      pushToast("Approval request submitted", "success");
      setCreateOpen(false);
      setTitle("");
      setDescription("");
      setAmount("");
      setStartDate("");
      setEndDate("");
      loadData();
    } catch (err) {
      pushToast("Submission failed", "error", getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async (item: ApprovalRequest) => {
    try {
      await api.post(`/approvals/${item.id}/decide`, { decision: "approved" });
      pushToast("Request approved", "success");
      loadData();
    } catch (err) {
      pushToast("Approval failed", "error", getApiErrorMessage(err));
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    try {
      await api.post(`/approvals/${rejectTarget.id}/decide`, {
        decision: "rejected",
        rejection_reason: rejectionReason.trim(),
      });
      pushToast("Request rejected", "info");
      setRejectTarget(null);
      setRejectionReason("");
      loadData();
    } catch (err) {
      pushToast("Rejection failed", "error", getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Approval Workflows
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Submit and review employee leave and expense reimbursement requests.
          </p>
        </div>
        <button
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
        >
          <Plus className="h-4 w-4" /> New Request
        </button>
      </div>

      <div className="flex flex-wrap gap-3">
        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <option value="">All Types</option>
          <option value="leave">Leave</option>
          <option value="expense">Expense</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <option value="">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="h-6 w-6" />}
          title="No approval requests"
          description="Submit a leave request or expense claim to start the approval workflow."
        />
      ) : (
        <>
          <div className="space-y-3">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge value={item.request_type} />
                    <Badge value={item.status} />
                    <span className="text-xs text-slate-400">
                      {formatDateTime(item.created_at)}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Requested by <strong>{item.requester_name}</strong>
                    {item.request_type === "expense" && item.amount != null && (
                      <> · Amount: {item.currency} {item.amount.toFixed(2)}</>
                    )}
                    {item.request_type === "leave" && (
                      <>
                        {" "}
                        · {formatDate(item.start_date)} to {formatDate(item.end_date)}
                      </>
                    )}
                  </p>
                  {item.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {item.description}
                    </p>
                  )}
                  {item.rejection_reason && (
                    <p className="mt-1 rounded-lg bg-rose-50 px-2.5 py-1 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                      Rejection reason: {item.rejection_reason}
                    </p>
                  )}
                  {item.approver_name && (
                    <p className="text-[11px] text-slate-400">
                      Reviewed by {item.approver_name} on {formatDateTime(item.decided_at)}
                    </p>
                  )}
                </div>

                {item.status === "pending" && can("approval:decide") && (
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      onClick={() => handleApprove(item)}
                      disabled={item.requester_id === user?.id && false}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      <Check className="h-3.5 w-3.5" /> Approve
                    </button>
                    <button
                      onClick={() => {
                        setRejectTarget(item);
                        setRejectionReason("");
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300"
                    >
                      <X className="h-3.5 w-3.5" /> Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
          <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
        </>
      )}

      {/* Create Request Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Submit Approval Request"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium">Request Type</label>
            <select
              value={requestType}
              onChange={(e) => setRequestType(e.target.value as "leave" | "expense")}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="leave">Leave Request</option>
              <option value="expense">Expense Claim</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Title *</label>
            <input
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                requestType === "leave" ? "Annual Leave" : "Cloud Sandbox Reimbursement"
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          {requestType === "leave" ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Start Date *</label>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">End Date *</label>
                <input
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-medium">Amount *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Currency</label>
                <input
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                  maxLength={5}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium">Notes / Justification</label>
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
              {saving ? "Submitting..." : "Submit Request"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reject Reason Modal */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`Reject "${rejectTarget?.title || ""}"`}
        subtitle="A clear reason is recorded in the approval history and sent to the requester."
      >
        <form onSubmit={handleRejectSubmit} className="space-y-4">
          <textarea
            required
            rows={3}
            value={rejectionReason}
            onChange={(e) => setRejectionReason(e.target.value)}
            placeholder="Provide reason for rejection..."
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500"
            >
              Confirm Rejection
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
