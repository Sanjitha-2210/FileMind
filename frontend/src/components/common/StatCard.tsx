import React from "react";
import { LucideIcon } from "lucide-react";

interface StatCardProps {
  title: string;
  value: string | number;
  description: string;
  icon: LucideIcon;
  badgeText?: string;
  badgeVariant?: "sample" | "active" | "neutral" | "gold";
  trend?: string;
  onClick?: () => void;
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  description,
  icon: Icon,
  badgeText = "SAMPLE",
  badgeVariant = "sample",
  trend,
  onClick,
}) => {
  const getBadgeStyle = () => {
    switch (badgeVariant) {
      case "active":
        return "bg-primary-100 text-primary-700 border-primary-200";
      case "gold":
        return "bg-accent-100 text-accent-700 border-accent-200";
      case "neutral":
        return "bg-surface-200 text-text-muted border-surface-300";
      case "sample":
      default:
        return "bg-surface-200 text-text-muted border-surface-300 font-mono";
    }
  };

  return (
    <div
      onClick={onClick}
      className={`bg-surface-50 border border-surface-300 rounded-xl p-5 shadow-sm hover:border-primary-300 transition-colors duration-200 flex flex-col justify-between ${
        onClick ? "cursor-pointer hover:shadow-md transition-all group" : ""
      }`}
    >
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-semibold text-text-muted uppercase tracking-wider">
          {title}
        </span>
        <div className="w-8 h-8 rounded-lg bg-primary-50 border border-primary-100 flex items-center justify-center text-primary-600">
          <Icon className="w-4 h-4" />
        </div>
      </div>
      <div>
        <div className="text-2xl font-bold text-text-main tracking-tight mb-1">
          {value}
        </div>
        <div className="flex items-center justify-between text-xs mt-2 pt-2 border-t border-surface-200">
          <span className="text-text-muted text-[11px] truncate mr-2">{description}</span>
          {badgeText && (
            <span
              className={`text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded border shrink-0 ${getBadgeStyle()}`}
            >
              {badgeText}
            </span>
          )}
        </div>
      </div>
      {trend && (
        <span className="text-[11px] text-primary-600 font-medium mt-1">
          {trend}
        </span>
      )}
    </div>
  );
};
