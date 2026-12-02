import React from "react";

export const LoadingState: React.FC<{ label?: string }> = ({
  label = "Loading workspace data...",
}) => {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-slate-500 dark:text-slate-400">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
      <p className="mt-3 text-sm font-medium">{label}</p>
    </div>
  );
};
