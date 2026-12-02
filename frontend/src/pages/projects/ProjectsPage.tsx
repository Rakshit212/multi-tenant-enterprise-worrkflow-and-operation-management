import React, { useCallback, useEffect, useState } from "react";
import {
  BarChart2,
  FolderKanban,
  Plus,
  Search,
  Trash2,
  UserPlus,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import { api, getApiErrorMessage } from "../../services/api";
import { Employee, PaginatedResponse, Project } from "../../types";
import { Badge } from "../../components/ui/Badge";
import { EmptyState } from "../../components/ui/EmptyState";
import { LoadingState } from "../../components/ui/LoadingState";
import { Modal } from "../../components/ui/Modal";
import { Pagination } from "../../components/ui/Pagination";
import { formatDate } from "../../utils/formatters";

interface ProjectAnalytics {
  project_id: string;
  project_name: string;
  total_tasks: number;
  completed_tasks: number;
  overdue_tasks: number;
  completion_rate: number;
  tasks_by_status: Record<string, number>;
  tasks_by_priority: Record<string, number>;
}

export const ProjectsPage: React.FC = () => {
  const { can } = useAuth();
  const { pushToast } = useToast();

  const [projects, setProjects] = useState<Project[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [memberProject, setMemberProject] = useState<Project | null>(null);
  const [analyticsData, setAnalyticsData] = useState<ProjectAnalytics | null>(null);
  const [selectedUserId, setSelectedUserId] = useState("");

  // Form state
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("medium");
  const [status, setStatus] = useState("active");
  const [managerId, setManagerId] = useState("");
  const [deadline, setDeadline] = useState("");
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [projRes, empRes] = await Promise.all([
        api.get<PaginatedResponse<Project>>("/projects", {
          params: {
            search: search || undefined,
            status: statusFilter || undefined,
            page,
            page_size: 12,
          },
        }),
        api.get<PaginatedResponse<Employee>>("/employees", {
          params: { status: "active", page_size: 100 },
        }),
      ]);
      setProjects(projRes.data.items);
      setTotalPages(projRes.data.total_pages);
      setTotal(projRes.data.total);
      setEmployees(empRes.data.items);
    } catch (err) {
      pushToast("Failed to load projects", "error", getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, page, pushToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setKey("");
    setDescription("");
    setPriority("medium");
    setStatus("active");
    setManagerId("");
    setDeadline("");
    setCreateOpen(true);
  };

  const openEdit = (p: Project) => {
    setEditing(p);
    setName(p.name);
    setKey(p.key);
    setDescription(p.description || "");
    setPriority(p.priority);
    setStatus(p.status);
    setManagerId(p.manager_id || "");
    setDeadline(p.deadline || "");
    setCreateOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.patch(`/projects/${editing.id}`, {
          name,
          description: description || null,
          priority,
          status,
          manager_id: managerId || null,
          deadline: deadline || null,
        });
        pushToast("Project updated", "success");
      } else {
        await api.post("/projects", {
          name,
          key,
          description: description || null,
          priority,
          status,
          manager_id: managerId || null,
          deadline: deadline || null,
        });
        pushToast("Project created", "success");
      }
      setCreateOpen(false);
      loadData();
    } catch (err) {
      pushToast("Could not save project", "error", getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p: Project) => {
    if (!window.confirm(`Delete project "${p.name}" and all its tasks?`)) return;
    try {
      await api.delete(`/projects/${p.id}`);
      pushToast("Project deleted", "success");
      loadData();
    } catch (err) {
      pushToast("Delete failed", "error", getApiErrorMessage(err));
    }
  };

  const handleAddMember = async () => {
    if (!memberProject || !selectedUserId) return;
    try {
      const res = await api.post<Project>(`/projects/${memberProject.id}/members`, {
        user_id: selectedUserId,
        role_in_project: "member",
      });
      setMemberProject(res.data);
      setSelectedUserId("");
      pushToast("Member added to project", "success");
      loadData();
    } catch (err) {
      pushToast("Failed to add member", "error", getApiErrorMessage(err));
    }
  };

  const handleRemoveMember = async (userId: string) => {
    if (!memberProject) return;
    try {
      const res = await api.delete<Project>(
        `/projects/${memberProject.id}/members/${userId}`
      );
      setMemberProject(res.data);
      pushToast("Member removed", "info");
      loadData();
    } catch (err) {
      pushToast("Failed to remove member", "error", getApiErrorMessage(err));
    }
  };

  const openAnalytics = async (p: Project) => {
    try {
      const res = await api.get<ProjectAnalytics>(`/projects/${p.id}/analytics`);
      setAnalyticsData(res.data);
    } catch (err) {
      pushToast("Failed to load project analytics", "error", getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Projects
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Track milestones, assign managers & team members, and monitor completion.
          </p>
        </div>
        {can("project:create") && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" /> New Project
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search projects by name or key..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 dark:border-slate-800 dark:bg-slate-900"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none dark:border-slate-800 dark:bg-slate-900"
        >
          <option value="">All Statuses</option>
          <option value="planning">Planning</option>
          <option value="active">Active</option>
          <option value="on_hold">On Hold</option>
          <option value="completed">Completed</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {loading ? (
        <LoadingState />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="h-6 w-6" />}
          title="No projects found"
          description="Create your first project to organize tasks, deadlines, and team delivery."
          action={
            can("project:create") ? (
              <button
                onClick={openCreate}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
              >
                Create Project
              </button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {projects.map((p) => (
              <div
                key={p.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {p.key}
                    </span>
                    <div className="flex gap-1.5">
                      <Badge value={p.priority} />
                      <Badge value={p.status} />
                    </div>
                  </div>
                  <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
                    {p.name}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                    {p.description || "No description provided."}
                  </p>

                  {/* Progress bar */}
                  <div className="mt-4">
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="text-slate-500">
                        Progress ({p.completed_task_count}/{p.task_count} tasks)
                      </span>
                      <span className="font-semibold">{p.progress}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-indigo-600 transition-all"
                        style={{ width: `${p.progress}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Manager: {p.manager_name || "Unassigned"}</span>
                    <span>Due: {formatDate(p.deadline)}</span>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                  <div className="flex gap-1">
                    <button
                      onClick={() => openAnalytics(p)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <BarChart2 className="h-3.5 w-3.5" /> Analytics
                    </button>
                    {can("project:update") && (
                      <button
                        onClick={() => setMemberProject(p)}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <UserPlus className="h-3.5 w-3.5" /> Team ({p.members.length})
                      </button>
                    )}
                  </div>
                  <div className="flex gap-1">
                    {can("project:update") && (
                      <button
                        onClick={() => openEdit(p)}
                        className="rounded-lg px-2.5 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/60"
                      >
                        Edit
                      </button>
                    )}
                    {can("project:delete") && (
                      <button
                        onClick={() => handleDelete(p)}
                        className="rounded-lg p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/60"
                        title="Delete project"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <Pagination
            page={page}
            totalPages={totalPages}
            total={total}
            onPageChange={setPage}
          />
        </>
      )}

      {/* Create / Edit Project Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={editing ? `Edit Project (${editing.key})` : "Create Project"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="mb-1 block text-xs font-medium">Project Name *</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Key *</label>
              <input
                required
                disabled={Boolean(editing)}
                value={key}
                onChange={(e) => setKey(e.target.value.toUpperCase())}
                placeholder="CORE"
                maxLength={12}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm uppercase disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800"
              />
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="planning">Planning</option>
                <option value="active">Active</option>
                <option value="on_hold">On Hold</option>
                <option value="completed">Completed</option>
                <option value="archived">Archived</option>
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Project Manager</label>
              <select
                value={managerId}
                onChange={(e) => setManagerId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">Default (Me)</option>
                {employees.map((emp) => (
                  <option key={emp.user_id} value={emp.user_id}>
                    {emp.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Deadline</label>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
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
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {saving ? "Saving..." : editing ? "Save Changes" : "Create Project"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Project Team Modal */}
      <Modal
        open={Boolean(memberProject)}
        onClose={() => setMemberProject(null)}
        title={`Project Team – ${memberProject?.name || ""}`}
      >
        {memberProject && (
          <div className="space-y-4">
            <div className="flex gap-2">
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">Select employee to add...</option>
                {employees.map((emp) => (
                  <option key={emp.user_id} value={emp.user_id}>
                    {emp.full_name} ({emp.role_display_name})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAddMember}
                disabled={!selectedUserId}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
              >
                Add
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {memberProject.members.map((m) => (
                <div key={m.user_id} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {m.full_name}
                    </p>
                    <p className="text-slate-500">
                      {m.email} · {m.role_in_project}
                    </p>
                  </div>
                  <button
                    onClick={() => handleRemoveMember(m.user_id)}
                    className="text-rose-500 hover:underline"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      {/* Project Analytics Modal */}
      <Modal
        open={Boolean(analyticsData)}
        onClose={() => setAnalyticsData(null)}
        title={`Project Analytics – ${analyticsData?.project_name || ""}`}
      >
        {analyticsData && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                <p className="text-xs text-slate-500">Completion Rate</p>
                <p className="text-xl font-bold">{analyticsData.completion_rate}%</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                <p className="text-xs text-slate-500">Overdue Tasks</p>
                <p className="text-xl font-bold text-rose-600">
                  {analyticsData.overdue_tasks}
                </p>
              </div>
            </div>
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase text-slate-500">
                Tasks by Status
              </h4>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {Object.entries(analyticsData.tasks_by_status).map(([k, v]) => (
                  <div
                    key={k}
                    className="flex justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
                  >
                    <span className="capitalize">{k.replace("_", " ")}</span>
                    <strong>{v}</strong>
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
