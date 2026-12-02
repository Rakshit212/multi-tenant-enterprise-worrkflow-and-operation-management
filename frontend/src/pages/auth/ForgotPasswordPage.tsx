import React, { useState } from "react";
import { Link } from "react-router-dom";
import { api, getApiErrorMessage } from "../../services/api";
import { useToast } from "../../contexts/ToastContext";

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState("");
  const [devToken, setDevToken] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { pushToast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post<{ message: string; token?: string }>(
        "/auth/forgot-password",
        { email }
      );
      pushToast("Reset link issued", "success", res.data.message);
      if (res.data.token) setDevToken(res.data.token);
    } catch (err) {
      pushToast("Request failed", "error", getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 dark:bg-slate-950">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">Reset Password</h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Enter your work email and we will send password reset instructions.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
          />
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {submitting ? "Sending..." : "Send Reset Link"}
          </button>
        </form>

        {devToken && (
          <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-xs dark:border-indigo-800 dark:bg-indigo-950/60">
            <p className="font-semibold text-indigo-800 dark:text-indigo-200">
              Dev Mode Reset Token:
            </p>
            <p className="mt-1 break-all font-mono text-[11px]">{devToken}</p>
            <Link
              to={`/reset-password?token=${encodeURIComponent(devToken)}`}
              className="mt-2 inline-block font-semibold text-indigo-600 underline dark:text-indigo-400"
            >
              Continue to Reset Password →
            </Link>
          </div>
        )}

        <p className="mt-6 text-center text-xs text-slate-500">
          <Link to="/login" className="font-medium text-indigo-600 hover:underline">
            Back to Sign In
          </Link>
        </p>
      </div>
    </div>
  );
};
