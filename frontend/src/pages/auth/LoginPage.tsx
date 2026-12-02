import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { Activity, Lock, Mail } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import { api, getApiErrorMessage } from "../../services/api";
import { AuthResponse } from "../../types";

interface LoginForm {
  email: string;
  password: string;
}

export const LoginPage: React.FC = () => {
  const { register, handleSubmit, setValue, formState: { errors } } = useForm<LoginForm>();
  const { loginWithTokens } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (values: LoginForm) => {
    setSubmitting(true);
    try {
      const res = await api.post<AuthResponse>("/auth/login", values);
      loginWithTokens(res.data);
      pushToast("Welcome back!", "success", `Signed in as ${res.data.user.full_name}`);
      navigate("/dashboard");
    } catch (err) {
      pushToast("Sign in failed", "error", getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (email: string) => {
    setValue("email", email);
    setValue("password", "DemoPass123!");
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 via-indigo-50/40 to-slate-100 px-4 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">EnterpriseFlow</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sign in to your organization workspace
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Work Email
            </label>
            <div className="relative">
              <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="email"
                {...register("email", { required: "Email is required" })}
                placeholder="you@company.com"
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            {errors.email && (
              <p className="mt-1 text-xs text-rose-500">{errors.email.message}</p>
            )}
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Password
              </label>
              <Link
                to="/forgot-password"
                className="text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="password"
                {...register("password", { required: "Password is required" })}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            {errors.password && (
              <p className="mt-1 text-xs text-rose-500">{errors.password.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-50"
          >
            {submitting ? "Signing in..." : "Sign In"}
          </button>
        </form>

        {/* Demo quick-fill helper for seeded evaluation accounts */}
        <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Seeded Demo Accounts (Quick Fill)
          </p>
          <div className="grid grid-cols-2 gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => fillDemo("admin@acme-demo.enterpriseflow.dev")}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-left font-medium hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900"
            >
              Acme Org Admin
            </button>
            <button
              type="button"
              onClick={() => fillDemo("pm@acme-demo.enterpriseflow.dev")}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-left font-medium hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900"
            >
              Acme Project Mgr
            </button>
            <button
              type="button"
              onClick={() => fillDemo("employee@acme-demo.enterpriseflow.dev")}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-left font-medium hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900"
            >
              Acme Employee
            </button>
            <button
              type="button"
              onClick={() => fillDemo("admin@globex-demo.enterpriseflow.dev")}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-left font-medium hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900"
            >
              Globex Org Admin
            </button>
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-slate-500 dark:text-slate-400">
          New to EnterpriseFlow?{" "}
          <Link
            to="/register"
            className="font-semibold text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
          >
            Create an organization
          </Link>
        </p>
      </div>
    </div>
  );
};
