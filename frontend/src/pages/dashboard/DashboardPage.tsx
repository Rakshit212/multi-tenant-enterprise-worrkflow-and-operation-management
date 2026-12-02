import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FolderKanban,
  LifeBuoy,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAuth } from "../../contexts/AuthContext";
import { api, getApiErrorMessage } from "../../services/api";
import { DashboardAnalytics, Task } from "../../types";
import { LoadingState } from "../../components/ui/LoadingState";
import { Badge } from "../../components/ui/Badge";
import { formatDate } from "../../utils/formatters";

const PIE_COLORS = ["#64748b", "#6366f1", "#f59e0b", "#10b981"];

export const DashboardPage: React.FC = () => {
  const { user, activeOrg, can } = useAuth();
  const [analytics, setAnalytics] = useState<DashboardAnalytics | null>(null);
  const [myTasks, setMyTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [analyticsRes, tasksRes] = await Promise.all([
          api.get<DashboardAnalytics>("/analytics/dashboard"),
          api.get<{ items: Task[] }>("/tasks", {
            params: { assignee_id: user?.id, page_size: 5 },
          }),
        ]);
        if (!cancelled) {
          setAnalytics(analyticsRes.data);
          setMyTasks(tasksRes.data.items);
        }
      } catch (err) {
        if (!cancelled) setError(getApiErrorMessage(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [activeOrg?.organization_id, user?.id]);

  if (loading) return <LoadingState label="Loading enterprise dashboard..." />;
  if (error || !analytics) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
        {error || "Unable to load analytics"}
      </div>
    );
  }

  const isExecutive =
    activeOrg?.role_name === "org_admin" ||
    activeOrg?.role_name === "super_admin" ||
    activeOrg?.role_name === "project_manager";

  const kpis = [
    {
      label: "Total Employees",
      value: analytics.total_employees,
      sub: `${analytics.active_employees} active`,
      icon: Users,
      tone: "text-indigo-600 bg-indigo-50 dark:bg-indigo-950/70 dark:text-indigo-400",
    },
    {
      label: "Total Projects",
      value: analytics.total_projects,
      sub: `${analytics.active_projects} active`,
      icon: FolderKanban,
      tone: "text-violet-600 bg-violet-50 dark:bg-violet-950/70 dark:text-violet-400",
    },
    {
      label: "Completed Tasks",
      value: analytics.completed_tasks,
      sub: `${analytics.project_completion_rate}% completion rate`,
      icon: CheckCircle2,
      tone: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/70 dark:text-emerald-400",
    },
    {
      label: "Pending / Overdue",
      value: analytics.pending_tasks,
      sub: `${analytics.overdue_tasks} overdue`,
      icon: analytics.overdue_tasks > 0 ? AlertTriangle : Clock,
      tone:
        analytics.overdue_tasks > 0
          ? "text-rose-600 bg-rose-50 dark:bg-rose-950/70 dark:text-rose-400"
          : "text-amber-600 bg-amber-50 dark:bg-amber-950/70 dark:text-amber-400",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {isExecutive ? "Operations Command Center" : "My Workspace Dashboard"}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Real-time overview for{" "}
            <strong className="text-slate-700 dark:text-slate-200">
              {activeOrg?.organization_name}
            </strong>{" "}
            · Role: {activeOrg?.role_display_name}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can("project:create") && (
            <Link
              to="/projects"
              className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              + New Project
            </Link>
          )}
          <Link
            to="/tasks"
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          >
            Open Kanban Board
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {kpi.label}
              </span>
              <span className={`rounded-xl p-2 ${kpi.tone}`}>
                <kpi.icon className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {kpi.value}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{kpi.sub}</p>
          </div>
        ))}
      </div>

      {/* Operational Quick Counters */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Link
          to="/tickets"
          className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center gap-3">
            <LifeBuoy className="h-5 w-5 text-indigo-500" />
            <div>
              <p className="text-xs text-slate-500">Open Support Tickets</p>
              <p className="text-lg font-bold">{analytics.open_tickets}</p>
            </div>
          </div>
          <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
            View →
          </span>
        </Link>

        <Link
          to="/approvals"
          className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center gap-3">
            <ClipboardCheck className="h-5 w-5 text-amber-500" />
            <div>
              <p className="text-xs text-slate-500">Pending Approvals</p>
              <p className="text-lg font-bold">{analytics.pending_approvals}</p>
            </div>
          </div>
          <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
            Review →
          </span>
        </Link>

        <Link
          to="/analytics"
          className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center gap-3">
            <TrendingUp className="h-5 w-5 text-emerald-500" />
            <div>
              <p className="text-xs text-slate-500">Completion Rate</p>
              <p className="text-lg font-bold">{analytics.project_completion_rate}%</p>
            </div>
          </div>
          <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
            Insights →
          </span>
        </Link>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Monthly Operations Activity
          </h2>
          <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
            Tasks created, tasks completed, and tickets opened over the last 6 months
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics.monthly_activity}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="tasks_created"
                  name="Tasks Created"
                  stroke="#6366f1"
                  fill="#6366f1"
                  fillOpacity={0.18}
                />
                <Area
                  type="monotone"
                  dataKey="tasks_completed"
                  name="Tasks Completed"
                  stroke="#10b981"
                  fill="#10b981"
                  fillOpacity={0.18}
                />
                <Area
                  type="monotone"
                  dataKey="tickets_opened"
                  name="Tickets Opened"
                  stroke="#f59e0b"
                  fill="#f59e0b"
                  fillOpacity={0.14}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Task Status Distribution
          </h2>
          <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
            Current organization workload split
          </p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={analytics.task_distribution}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={45}
                  outerRadius={72}
                  paddingAngle={4}
                >
                  {analytics.task_distribution.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {analytics.task_distribution.map((item, idx) => (
              <div key={item.name} className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                  />
                  {item.name}
                </span>
                <span className="font-semibold">{item.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Row: My Assigned Tasks & Employee Productivity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              My Assigned Tasks
            </h2>
            <Link to="/tasks" className="text-xs font-medium text-indigo-600 hover:underline">
              View all
            </Link>
          </div>
          {myTasks.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              No tasks currently assigned to you.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {myTasks.map((t) => (
                <div key={t.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div className="min-w-0 pr-3">
                    <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                      {t.title}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {t.project_name || "Project"} · Due {formatDate(t.due_date)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Badge value={t.priority} />
                    <Badge value={t.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Team Task Throughput
          </h2>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            Assigned vs completed tasks per team member
          </p>
          {analytics.employee_productivity.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              Assign tasks to team members to see productivity metrics.
            </p>
          ) : (
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.employee_productivity}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                  <XAxis dataKey="full_name" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="assigned_tasks" name="Assigned" fill="#6366f1" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="completed_tasks" name="Completed" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
