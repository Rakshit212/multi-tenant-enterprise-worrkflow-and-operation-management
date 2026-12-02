import React from "react";
import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { LoadingState } from "../components/ui/LoadingState";

export const ProtectedRoute: React.FC<{ permission?: string }> = ({ permission }) => {
  const { isAuthenticated, isLoading, can } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <LoadingState label="Authenticating session..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (permission && !can(permission)) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
          Access Restricted
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Your current organization role does not have permission ({permission}) to view this page.
        </p>
      </div>
    );
  }

  return <Outlet />;
};
