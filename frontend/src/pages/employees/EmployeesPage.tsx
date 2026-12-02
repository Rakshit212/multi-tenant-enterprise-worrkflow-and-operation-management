import React, { useCallback, useEffect, useState } from "react";
import { Search, UserPlus, Users } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import { api, getApiErrorMessage } from "../../services/api";
import { Employee, PaginatedResponse, RoleItem } from "../../types";
import { Badge } from "../../components/ui/Badge";
import { EmptyState } from "../../components/ui/EmptyState";
import { LoadingState } from "../../components/ui/LoadingState";
import { Modal } from "../../components/ui/Modal";
import { Pagination } from "../../components/ui/Pagination";
import { formatDate } from "../../utils/formatters";

export const EmployeesPage: React.FC = () => {
  const { user, can } = useAuth();
  const { pushToast } = useToast();

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  // Invite modal
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invEmail, setInvEmail] = useState("");
  const [invName, setInvName] = useState("");
  const [invRole, setInvRole] = useState("employee");
  const [invDept, setInvDept] = useState("");
  const [invTitle, setInvTitle] = useState("");
  const [invPassword, setInvPassword] = useState("");
  const [createdTempPass, setCreatedTempPass] = useState<string | null>(null);

  // Edit modal
  const [editing, setEditing] = useState<Employee | null>(null);
  const [editName, setEditName] = useState("");
  const [editDept, setEditDept] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editRole, setEditRole] = useState("");
  const [editStatus, setEditStatus] = useState<"active" | "inactive" | "invited">("active");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [empRes, roleRes] = await Promise.all([
        api.get<PaginatedResponse<Employee>>("/employees", {
          params: {
            search: search || undefined,
            role: roleFilter || undefined,
            status: statusFilter || undefined,
            page,
            page_size: 15,
          },
        }),
        api.get<RoleItem[]>("/organizations/roles"),
      ]);
      setEmployees(empRes.data.items);
      setTotalPages(empRes.data.total_pages);
      setTotal(empRes.data.total);
      setRoles(roleRes.data);
    } catch (err) {
      pushToast("Failed to load directory", "error", getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter, statusFilter, page, pushToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post<Employee>("/employees/invite", {
        email: invEmail,
        full_name: invName,
        role_name: invRole,
        department: invDept || null,
        job_title: invTitle || null,
        password: invPassword || null,
      });
      pushToast("Employee added to organization", "success");
      if (res.data.temporary_password) {
        setCreatedTempPass(res.data.temporary_password);
      } else {
        setInviteOpen(false);
      }
      setInvEmail("");
      setInvName("");
      setInvDept("");
      setInvTitle("");
      setInvPassword("");
      loadData();
    } catch (err) {
      pushToast("Invite failed", "error", getApiErrorMessage(err));
    }
  };

  const openEdit = (emp: Employee) => {
    setEditing(emp);
    setEditName(emp.full_name);
    setEditDept(emp.department || "");
    setEditTitle(emp.job_title || "");
    setEditRole(emp.role_name);
    setEditStatus(emp.status);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      await api.patch(`/employees/${editing.id}`, {
        full_name: editName,
        department: editDept || null,
        job_title: editTitle || null,
        role_name: editRole,
        status: editStatus,
      });
      pushToast("Employee updated", "success");
      setEditing(null);
      loadData();
    } catch (err) {
      pushToast("Update failed", "error", getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Employee Directory
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage team members, departments, RBAC roles, and account status.
          </p>
        </div>
        {can("employee:manage") && (
          <button
            onClick={() => {
              setCreatedTempPass(null);
              setInviteOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            <UserPlus className="h-4 w-4" /> Invite Employee
          </button>
        )}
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
            placeholder="Search by name, email, department..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none dark:border-slate-800 dark:bg-slate-900"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <option value="">All Roles</option>
          {roles.map((r) => (
            <option key={r.id} value={r.name}>
              {r.display_name}
            </option>
          ))}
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
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      {loading ? (
        <LoadingState />
      ) : employees.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="No employees match"
          description="Try clearing your search filters or invite a new team member."
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900/80">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Joined</th>
                  {can("employee:manage") && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {employees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {emp.full_name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {emp.email} {emp.job_title ? `· ${emp.job_title}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium">
                      {emp.role_display_name}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {emp.department || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <Badge value={emp.status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDate(emp.joined_at)}
                    </td>
                    {can("employee:manage") && (
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => openEdit(emp)}
                          className="rounded-lg px-2.5 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/60"
                        >
                          Manage
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
        </>
      )}

      {/* Invite Modal */}
      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Employee"
      >
        <form onSubmit={handleInvite} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Full Name *</label>
              <input
                required
                value={invName}
                onChange={(e) => setInvName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Work Email *</label>
              <input
                type="email"
                required
                value={invEmail}
                onChange={(e) => setInvEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Role</label>
              <select
                value={invRole}
                onChange={(e) => setInvRole(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                {roles
                  .filter((r) => r.name !== "super_admin" || user?.is_super_admin)
                  .map((r) => (
                    <option key={r.id} value={r.name}>
                      {r.display_name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Department</label>
              <input
                value={invDept}
                onChange={(e) => setInvDept(e.target.value)}
                placeholder="Engineering"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Job Title</label>
              <input
                value={invTitle}
                onChange={(e) => setInvTitle(e.target.value)}
                placeholder="Software Engineer"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">
              Initial Password (optional; auto-generated if empty)
            </label>
            <input
              type="password"
              minLength={8}
              value={invPassword}
              onChange={(e) => setInvPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          {createdTempPass && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
              Account created! Temporary password:{" "}
              <code className="font-mono font-bold">{createdTempPass}</code>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setInviteOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm dark:border-slate-700"
            >
              Close
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Add Employee
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Modal */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`Manage ${editing?.full_name || ""}`}
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium">Full Name</label>
            <input
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Department</label>
              <input
                value={editDept}
                onChange={(e) => setEditDept(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Job Title</label>
              <input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Role</label>
              <select
                value={editRole}
                onChange={(e) => setEditRole(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                {roles
                  .filter((r) => r.name !== "super_admin" || user?.is_super_admin)
                  .map((r) => (
                    <option key={r.id} value={r.name}>
                      {r.display_name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Membership Status</label>
              <select
                value={editStatus}
                onChange={(e) =>
                  setEditStatus(e.target.value as "active" | "inactive" | "invited")
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive (Deactivated)</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Save Changes
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
