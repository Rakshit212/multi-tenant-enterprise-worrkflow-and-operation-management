import React, { useCallback, useEffect, useState } from "react";
import {
  CheckSquare,
  Download,
  History,
  Kanban,
  List,
  MessageSquare,
  Paperclip,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import { api, getApiErrorMessage } from "../../services/api";
import { Employee, PaginatedResponse, Project, Task, TaskDetail } from "../../types";
import { Badge } from "../../components/ui/Badge";
import { EmptyState } from "../../components/ui/EmptyState";
import { LoadingState } from "../../components/ui/LoadingState";
import { Modal } from "../../components/ui/Modal";
import { formatBytes, formatDate, formatDateTime } from "../../utils/formatters";

const COLUMNS: { key: Task["status"]; label: string }[] = [
  { key: "todo", label: "To Do" },
  { key: "in_progress", label: "In Progress" },
  { key: "in_review", label: "In Review" },
  { key: "done", label: "Done" },
];

export const TasksPage: React.FC = () => {
  const { can } = useAuth();
  const { pushToast } = useToast();

  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"kanban" | "list">("kanban");

  const [search, setSearch] = useState("");
  const [projectFilter, setProjectFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState("");
  const [priority, setPriority] = useState<Task["priority"]>("medium");
  const [assigneeId, setAssigneeId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [saving, setSaving] = useState(false);

  // Detail modal
  const [detailTask, setDetailTask] = useState<TaskDetail | null>(null);
  const [commentText, setCommentText] = useState("");
  const [uploading, setUploading] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [tasksRes, projRes, empRes] = await Promise.all([
        api.get<PaginatedResponse<Task>>("/tasks", {
          params: {
            search: search || undefined,
            project_id: projectFilter || undefined,
            priority: priorityFilter || undefined,
            page_size: 100,
          },
        }),
        api.get<PaginatedResponse<Project>>("/projects", { params: { page_size: 100 } }),
        api.get<PaginatedResponse<Employee>>("/employees", {
          params: { status: "active", page_size: 100 },
        }),
      ]);
      setTasks(tasksRes.data.items);
      setProjects(projRes.data.items);
      setEmployees(empRes.data.items);
      if (!projectId && projRes.data.items.length > 0) {
        setProjectId(projRes.data.items[0].id);
      }
    } catch (err) {
      pushToast("Failed to load tasks", "error", getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, projectFilter, priorityFilter, pushToast, projectId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openTaskDetail = async (taskId: string) => {
    try {
      const res = await api.get<TaskDetail>(`/tasks/${taskId}`);
      setDetailTask(res.data);
    } catch (err) {
      pushToast("Could not load task details", "error", getApiErrorMessage(err));
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) {
      pushToast("Create a project first", "error");
      return;
    }
    setSaving(true);
    try {
      await api.post("/tasks", {
        project_id: projectId,
        title,
        description: description || null,
        priority,
        assignee_id: assigneeId || null,
        due_date: dueDate ? new Date(dueDate).toISOString() : null,
      });
      pushToast("Task created", "success");
      setCreateOpen(false);
      setTitle("");
      setDescription("");
      setAssigneeId("");
      setDueDate("");
      loadAll();
    } catch (err) {
      pushToast("Could not create task", "error", getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (taskId: string, nextStatus: Task["status"]) => {
    try {
      const res = await api.patch<TaskDetail>(`/tasks/${taskId}`, { status: nextStatus });
      setTasks((prev) => prev.map((t) => (t.id === taskId ? res.data : t)));
      if (detailTask?.id === taskId) setDetailTask(res.data);
      pushToast("Task status updated", "success");
    } catch (err) {
      pushToast("Update failed", "error", getApiErrorMessage(err));
    }
  };

  const handleDetailUpdate = async (patch: Partial<Task>) => {
    if (!detailTask) return;
    try {
      const res = await api.patch<TaskDetail>(`/tasks/${detailTask.id}`, patch);
      setDetailTask(res.data);
      setTasks((prev) => prev.map((t) => (t.id === res.data.id ? res.data : t)));
      pushToast("Task updated", "success");
    } catch (err) {
      pushToast("Update failed", "error", getApiErrorMessage(err));
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailTask || !commentText.trim()) return;
    try {
      await api.post(`/tasks/${detailTask.id}/comments`, { content: commentText.trim() });
      setCommentText("");
      await openTaskDetail(detailTask.id);
      pushToast("Comment added", "success");
    } catch (err) {
      pushToast("Failed to post comment", "error", getApiErrorMessage(err));
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !detailTask) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      await api.post(`/tasks/${detailTask.id}/attachments`, form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      await openTaskDetail(detailTask.id);
      pushToast("Attachment uploaded", "success");
    } catch (err) {
      pushToast("Upload failed", "error", getApiErrorMessage(err));
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleDownloadAttachment = async (taskId: string, attId: string, filename: string) => {
    try {
      const res = await api.get(`/tasks/${taskId}/attachments/${attId}/download`, {
        responseType: "blob",
      });
      const url = window.URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      pushToast("Download failed", "error", getApiErrorMessage(err));
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!window.confirm("Delete this task permanently?")) return;
    try {
      await api.delete(`/tasks/${taskId}`);
      setDetailTask(null);
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      pushToast("Task deleted", "info");
    } catch (err) {
      pushToast("Delete failed", "error", getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Tasks & Kanban Board
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Track execution across stages, collaborate via comments & files, and inspect history.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
            <button
              onClick={() => setViewMode("kanban")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${
                viewMode === "kanban"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <Kanban className="h-3.5 w-3.5" /> Board
            </button>
            <button
              onClick={() => setViewMode("list")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${
                viewMode === "list"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <List className="h-3.5 w-3.5" /> List
            </button>
          </div>
          {can("task:create") && (
            <button
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
            >
              <Plus className="h-4 w-4" /> New Task
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 dark:border-slate-800 dark:bg-slate-900"
          />
        </div>
        <select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none dark:border-slate-800 dark:bg-slate-900"
        >
          <option value="">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              [{p.key}] {p.name}
            </option>
          ))}
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none dark:border-slate-800 dark:bg-slate-900"
        >
          <option value="">All Priorities</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="urgent">Urgent</option>
        </select>
      </div>

      {loading ? (
        <LoadingState />
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="h-6 w-6" />}
          title="No tasks yet"
          description="Create a task inside a project to populate your Kanban workflow."
        />
      ) : viewMode === "kanban" ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {COLUMNS.map((col) => {
            const colTasks = tasks.filter((t) => t.status === col.key);
            return (
              <div
                key={col.key}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  const droppedId = e.dataTransfer.getData("text/plain");
                  if (droppedId) handleStatusChange(droppedId, col.key);
                }}
                className="flex min-h-[380px] flex-col rounded-2xl border border-slate-200 bg-slate-100/70 p-3 dark:border-slate-800 dark:bg-slate-900/60"
              >
                <div className="mb-3 flex items-center justify-between px-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    {col.label}
                  </span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-slate-600 shadow-sm dark:bg-slate-800 dark:text-slate-300">
                    {colTasks.length}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {colTasks.map((t) => (
                    <div
                      key={t.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData("text/plain", t.id)}
                      onClick={() => openTaskDetail(t.id)}
                      className="cursor-pointer rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition hover:border-indigo-400 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                          {t.project_key || "TASK"}
                        </span>
                        <Badge value={t.priority} />
                      </div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {t.title}
                      </p>
                      <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span>{t.assignee_name || "Unassigned"}</span>
                        <span className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-0.5">
                            <MessageSquare className="h-3 w-3" /> {t.comment_count}
                          </span>
                          <span className="inline-flex items-center gap-0.5">
                            <Paperclip className="h-3 w-3" /> {t.attachment_count}
                          </span>
                        </span>
                      </div>
                      {t.due_date && (
                        <p className="mt-1.5 text-[11px] text-slate-400">
                          Due {formatDate(t.due_date)}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900/80">
              <tr>
                <th className="px-4 py-3">Task</th>
                <th className="px-4 py-3">Project</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Assignee</th>
                <th className="px-4 py-3">Due</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {tasks.map((t) => (
                <tr
                  key={t.id}
                  onClick={() => openTaskDetail(t.id)}
                  className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
                >
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                    {t.title}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{t.project_name}</td>
                  <td className="px-4 py-3">
                    <Badge value={t.status} />
                  </td>
                  <td className="px-4 py-3">
                    <Badge value={t.priority} />
                  </td>
                  <td className="px-4 py-3 text-xs">{t.assignee_name || "Unassigned"}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {formatDate(t.due_date)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Task Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Task"
      >
        <form onSubmit={handleCreateTask} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium">Project *</label>
            <select
              required
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.key}] {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Title *</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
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
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as Task["priority"])}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Assignee</label>
              <select
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">Unassigned</option>
                {employees.map((emp) => (
                  <option key={emp.user_id} value={emp.user_id}>
                    {emp.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Due Date</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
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
              {saving ? "Creating..." : "Create Task"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Task Detail Modal */}
      <Modal
        open={Boolean(detailTask)}
        onClose={() => setDetailTask(null)}
        title={detailTask?.title || "Task Detail"}
        subtitle={detailTask ? `${detailTask.project_name || ""} · Reported by ${detailTask.reporter_name || "System"}` : undefined}
        maxWidth="max-w-2xl"
      >
        {detailTask && (
          <div className="space-y-5 text-sm">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {detailTask.description || "No description provided."}
            </p>

            {/* Controls */}
            <div className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-3 dark:bg-slate-800/70">
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">
                  Status
                </label>
                <select
                  value={detailTask.status}
                  onChange={(e) =>
                    handleDetailUpdate({ status: e.target.value as Task["status"] })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  {COLUMNS.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">
                  Priority
                </label>
                <select
                  value={detailTask.priority}
                  onChange={(e) =>
                    handleDetailUpdate({ priority: e.target.value as Task["priority"] })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">
                  Assignee
                </label>
                <select
                  value={detailTask.assignee_id || ""}
                  onChange={(e) =>
                    handleDetailUpdate({ assignee_id: e.target.value || null })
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

            {/* Attachments */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                  <Paperclip className="h-3.5 w-3.5" /> Attachments (
                  {detailTask.attachments.length})
                </h4>
                <label className="cursor-pointer rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-50 dark:border-slate-700">
                  {uploading ? "Uploading..." : "+ Upload File"}
                  <input type="file" className="hidden" onChange={handleFileUpload} />
                </label>
              </div>
              {detailTask.attachments.length > 0 && (
                <div className="space-y-1.5">
                  {detailTask.attachments.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                    >
                      <span>
                        {att.filename}{" "}
                        <span className="text-slate-400">({formatBytes(att.file_size)})</span>
                      </span>
                      <button
                        onClick={() =>
                          handleDownloadAttachment(detailTask.id, att.id, att.filename)
                        }
                        className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline"
                      >
                        <Download className="h-3.5 w-3.5" /> Download
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Comments */}
            <div>
              <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                <MessageSquare className="h-3.5 w-3.5" /> Comments (
                {detailTask.comments.length})
              </h4>
              <div className="max-h-40 space-y-2 overflow-y-auto">
                {detailTask.comments.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl bg-slate-50 p-2.5 text-xs dark:bg-slate-800"
                  >
                    <div className="flex justify-between text-[11px] text-slate-500">
                      <strong className="text-slate-800 dark:text-slate-200">
                        {c.author_name}
                      </strong>
                      <span>{formatDateTime(c.created_at)}</span>
                    </div>
                    <p className="mt-1 text-slate-700 dark:text-slate-300">{c.content}</p>
                  </div>
                ))}
              </div>
              <form onSubmit={handleAddComment} className="mt-2 flex gap-2">
                <input
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Write a comment..."
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Post
                </button>
              </form>
            </div>

            {/* Task History */}
            <div>
              <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                <History className="h-3.5 w-3.5" /> Activity History
              </h4>
              <div className="max-h-32 space-y-1 overflow-y-auto text-[11px] text-slate-500">
                {detailTask.history.map((h) => (
                  <div key={h.id} className="flex justify-between">
                    <span>
                      <strong>{h.actor_name}</strong> changed <code>{h.field_name}</code>:{" "}
                      {h.old_value || "—"} → <strong>{h.new_value || "—"}</strong>
                    </span>
                    <span>{formatDateTime(h.created_at)}</span>
                  </div>
                ))}
              </div>
            </div>

            {can("task:delete") && (
              <div className="flex justify-end border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  onClick={() => handleDeleteTask(detailTask.id)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete Task
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
