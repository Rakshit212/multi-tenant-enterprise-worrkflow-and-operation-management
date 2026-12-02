import React, { useCallback, useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  CheckSquare,
  ClipboardCheck,
  FolderKanban,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Moon,
  Plus,
  Settings,
  ShieldCheck,
  Sun,
  UserCircle,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useTheme } from "../contexts/ThemeContext";
import { useToast } from "../contexts/ToastContext";
import { useNotificationSocket } from "../hooks/useNotificationSocket";
import { api, getApiErrorMessage } from "../services/api";
import { NotificationItem } from "../types";
import { Modal } from "../components/ui/Modal";

export const AppLayout: React.FC = () => {
  const { user, organizations, activeOrg, can, switchOrganization, refreshProfile, logout } =
    useAuth();
  const { theme, toggleTheme } = useTheme();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [orgModalOpen, setOrgModalOpen] = useState(false);
  const [newOrgName, setNewOrgName] = useState("");
  const [newOrgIndustry, setNewOrgIndustry] = useState("");
  const [creatingOrg, setCreatingOrg] = useState(false);

  const loadUnreadCount = useCallback(async () => {
    if (!activeOrg) return;
    try {
      const res = await api.get<{ unread_count: number }>("/notifications/unread-count");
      setUnreadCount(res.data.unread_count);
    } catch {
      // ignore transient error
    }
  }, [activeOrg]);

  useEffect(() => {
    loadUnreadCount();
  }, [loadUnreadCount]);

  const handleRealtimeNotification = useCallback(
    (notif: NotificationItem) => {
      setUnreadCount((c) => c + 1);
      pushToast(notif.title, "info", notif.message);
    },
    [pushToast]
  );

  useNotificationSocket(activeOrg?.organization_id, handleRealtimeNotification);

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOrgName.trim()) return;
    setCreatingOrg(true);
    try {
      const res = await api.post<{ id: string; name: string }>("/organizations", {
        name: newOrgName.trim(),
        industry: newOrgIndustry.trim() || null,
      });
      await refreshProfile();
      switchOrganization(res.data.id);
      pushToast("Organization created", "success", `Switched to ${res.data.name}`);
      setOrgModalOpen(false);
      setNewOrgName("");
      setNewOrgIndustry("");
      navigate("/dashboard");
    } catch (err) {
      pushToast("Could not create organization", "error", getApiErrorMessage(err));
    } finally {
      setCreatingOrg(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const navItems = [
    { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, show: true },
    { to: "/projects", label: "Projects", icon: FolderKanban, show: can("project:read") },
    { to: "/tasks", label: "Tasks & Board", icon: CheckSquare, show: can("task:read") },
    { to: "/tickets", label: "Support Tickets", icon: LifeBuoy, show: can("ticket:read") },
    { to: "/approvals", label: "Approvals", icon: ClipboardCheck, show: can("approval:read") },
    { to: "/employees", label: "Employees", icon: Users, show: can("employee:read") },
    { to: "/analytics", label: "Analytics", icon: BarChart3, show: can("analytics:read") },
    { to: "/notifications", label: "Notifications", icon: Bell, show: true },
    { to: "/audit-logs", label: "Audit Logs", icon: ShieldCheck, show: can("audit:read") },
    { to: "/settings", label: "Organization", icon: Settings, show: can("org:read") },
    { to: "/profile", label: "My Profile", icon: UserCircle, show: true },
  ].filter((item) => item.show);

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
              EnterpriseFlow
            </p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Operations Suite
            </p>
          </div>
        </div>
        <button
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 lg:hidden dark:hover:bg-slate-800"
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Organization Switcher */}
      <div className="border-b border-slate-200 p-3 dark:border-slate-800">
        <label className="mb-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          <span>Workspace</span>
          <button
            onClick={() => setOrgModalOpen(true)}
            className="inline-flex items-center gap-0.5 text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
            title="Create new organization"
          >
            <Plus className="h-3 w-3" /> New
          </button>
        </label>
        <div className="relative flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-800 dark:bg-slate-900">
          <Building2 className="h-4 w-4 shrink-0 text-indigo-500" />
          <select
            aria-label="Select organization"
            value={activeOrg?.organization_id || ""}
            onChange={(e) => {
              switchOrganization(e.target.value);
              pushToast("Switched organization", "info");
            }}
            className="w-full bg-transparent text-xs font-semibold text-slate-800 outline-none dark:text-slate-100"
          >
            {organizations.map((org) => (
              <option
                key={org.organization_id}
                value={org.organization_id}
                className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
              >
                {org.organization_name} ({org.role_display_name})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition ${
                isActive
                  ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100"
              }`
            }
          >
            <span className="flex items-center gap-3">
              <item.icon className="h-4 w-4 shrink-0" />
              {item.label}
            </span>
            {item.to === "/notifications" && unreadCount > 0 && (
              <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                {unreadCount}
              </span>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Footer User Card */}
      <div className="border-t border-slate-200 p-3 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-slate-900">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
              {user?.full_name}
            </p>
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {activeOrg?.role_display_name || user?.email}
            </p>
          </div>
          <button
            onClick={handleLogout}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block dark:border-slate-800 dark:bg-slate-950">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 w-72 bg-white shadow-2xl dark:bg-slate-950">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/85 px-4 backdrop-blur-md sm:px-6 dark:border-slate-800 dark:bg-slate-950/85">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden dark:hover:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:block">
              <span className="text-xs font-medium text-slate-400">Tenant:</span>{" "}
              <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                {activeOrg?.organization_name || "Workspace"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={toggleTheme}
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              title="Toggle light/dark theme"
              aria-label="Toggle theme"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            <button
              onClick={() => navigate("/notifications")}
              className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8" key={activeOrg?.organization_id || "none"}>
          <Outlet />
        </main>
      </div>

      {/* Create Organization Modal */}
      <Modal
        open={orgModalOpen}
        onClose={() => setOrgModalOpen(false)}
        title="Create New Organization"
        subtitle="Launch an isolated multi-tenant workspace with its own projects, team, and audit trail."
      >
        <form onSubmit={handleCreateOrg} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Organization Name *
            </label>
            <input
              required
              value={newOrgName}
              onChange={(e) => setNewOrgName(e.target.value)}
              placeholder="e.g., Horizon Robotics"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Industry
            </label>
            <input
              value={newOrgIndustry}
              onChange={(e) => setNewOrgIndustry(e.target.value)}
              placeholder="e.g., FinTech, Enterprise SaaS"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setOrgModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingOrg}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {creatingOrg ? "Creating..." : "Create Workspace"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
