import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, getApiErrorMessage } from "../../services/api";
import { DashboardAnalytics } from "../../types";
import { LoadingState } from "../../components/ui/LoadingState";
import { useToast } from "../../contexts/ToastContext";

const COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ef4444", "#64748b"];

export const AnalyticsPage: React.FC = () => {
  const [data, setData] = useState<DashboardAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const { pushToast } = useToast();

  useEffect(() => {
    api
      .get<DashboardAnalytics>("/analytics/dashboard")
      .then((res) => setData(res.data))
      .catch((err) => pushToast("Analytics error", "error", getApiErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [pushToast]);

  if (loading || !data) return <LoadingState label="Computing organization analytics..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Enterprise Analytics
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Deep operational metrics across tasks, support tickets, projects, and team throughput.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500">Total Tasks</p>
          <p className="mt-1 text-2xl font-bold">{data.total_tasks}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500">Completion Rate</p>
          <p className="mt-1 text-2xl font-bold text-emerald-600">
            {data.project_completion_rate}%
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500">Open Tickets</p>
          <p className="mt-1 text-2xl font-bold text-indigo-600">{data.open_tickets}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500">Overdue Tasks</p>
          <p className="mt-1 text-2xl font-bold text-rose-600">{data.overdue_tasks}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-3 text-sm font-semibold">Monthly Throughput Trend</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.monthly_activity}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="tasks_created" name="Created" stroke="#6366f1" strokeWidth={2} />
                <Line type="monotone" dataKey="tasks_completed" name="Completed" stroke="#10b981" strokeWidth={2} />
                <Line type="monotone" dataKey="tickets_opened" name="Tickets" stroke="#f59e0b" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-3 text-sm font-semibold">Support Ticket Status Split</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.ticket_distribution}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  label
                >
                  {data.ticket_distribution.map((_, idx) => (
                    <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-3 text-sm font-semibold">Employee Productivity Leaderboard</h2>
        {data.employee_productivity.length === 0 ? (
          <p className="text-xs text-slate-500">No assigned tasks recorded yet.</p>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.employee_productivity}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                  <XAxis dataKey="full_name" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="assigned_tasks" name="Assigned" fill="#6366f1" />
                  <Bar dataKey="completed_tasks" name="Completed" fill="#10b981" />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-2">Employee</th>
                    <th className="py-2">Assigned</th>
                    <th className="py-2">Completed</th>
                    <th className="py-2">Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.employee_productivity.map((row) => (
                    <tr key={row.user_id}>
                      <td className="py-2 font-medium">{row.full_name}</td>
                      <td className="py-2">{row.assigned_tasks}</td>
                      <td className="py-2">{row.completed_tasks}</td>
                      <td className="py-2 font-semibold text-emerald-600">
                        {row.completion_rate}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
