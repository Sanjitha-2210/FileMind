import React from "react";
import { LucideIcon } from "lucide-react";

interface QuickActionCardProps {
  title: string;
  description: string;
  icon: LucideIcon;
  onClick: () => void;
  statusBadge?: string;
  isAvailable?: boolean;
}

export const QuickActionCard: React.FC<QuickActionCardProps> = ({
  title,
  description,
  icon: Icon,
  onClick,
  statusBadge,
  isAvailable = true,
}) => {
  return (
    <button
      onClick={onClick}
      className={`text-left w-full p-4 rounded-xl border bg-surface-50 transition-all duration-200 shadow-sm ${
        isAvailable
          ? "border-surface-300 hover:border-primary-500 hover:bg-primary-50/40 cursor-pointer"
          : "border-surface-300 opacity-90 cursor-pointer hover:border-accent-300"
      }`}
    >
      <div className="flex items-start justify-between mb-2">
        <div className="w-9 h-9 rounded-lg bg-primary-100 text-primary-700 flex items-center justify-center">
          <Icon className="w-4 h-4" />
        </div>
        {statusBadge && (
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-surface-200 text-text-muted border border-surface-300 uppercase">
            {statusBadge}
          </span>
        )}
      </div>
      <h4 className="text-sm font-semibold text-text-main mb-1">{title}</h4>
      <p className="text-xs text-text-muted leading-relaxed line-clamp-2">{description}</p>
    </button>
  );
};
