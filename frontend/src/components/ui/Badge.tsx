import React from "react";
import { humanizeLabel, statusColor } from "../../utils/formatters";

interface BadgeProps {
  value: string;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({ value, className = "" }) => {
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${statusColor(
        value
      )} ${className}`}
    >
      {humanizeLabel(value)}
    </span>
  );
};
