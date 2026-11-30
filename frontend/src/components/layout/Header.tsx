import React from "react";
import { HealthResponse } from "../../types/api";
import { CheckCircle2, AlertTriangle, RefreshCw, HardDrive, Shield } from "lucide-react";

interface HeaderProps {
  health: HealthResponse | null;
  isLoading: boolean;
  onRefreshHealth: () => void;
  title: string;
  subtitle?: string;
  activePath?: string;
}

export const Header: React.FC<HeaderProps> = ({
  health,
  isLoading,
  onRefreshHealth,
  title,
  subtitle,
  activePath,
}) => {
  return (
    <header className="h-16 bg-surface-50 border-b border-surface-300 px-6 flex items-center justify-between shrink-0 select-none">
      <div className="flex flex-col justify-center">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-bold text-text-main">{title}</h2>
          {activePath && (
            <span className="text-xs text-text-muted font-mono bg-surface-200 px-2 py-0.5 rounded border border-surface-300">
              {activePath}
            </span>
          )}
        </div>
        {subtitle && <p className="text-[11px] text-text-muted mt-0.5">{subtitle}</p>}
      </div>

      <div className="flex items-center gap-3">
        {/* Local Security Indicator */}
        <div className="hidden md:flex items-center gap-1.5 text-xs text-primary-700 bg-primary-50 border border-primary-200 px-2.5 py-1 rounded-md">
          <Shield className="w-3.5 h-3.5 text-primary-600" />
          <span className="font-medium text-[11px]">Localhost Only</span>
        </div>

        {/* Backend Connectivity Status */}
        <div className="flex items-center gap-2 bg-surface-100 border border-surface-300 px-3 py-1.5 rounded-full text-xs">
          {isLoading ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 text-primary-600 animate-spin" />
              <span className="text-text-main font-medium text-[11px]">Connecting...</span>
            </>
          ) : health?.status === "ok" ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-primary-600" />
              <span className="text-text-main font-medium text-[11px]">
                Backend: Online (Python {health.python_version})
              </span>
            </>
          ) : (
            <>
              <AlertTriangle className="w-3.5 h-3.5 text-accent-600" />
              <span className="text-text-main font-medium text-[11px]">Backend: Offline</span>
            </>
          )}

          <button
            onClick={onRefreshHealth}
            disabled={isLoading}
            title={health?.status === "ok" ? "Check connection" : "Reconnect to backend"}
            className="ml-1 p-0.5 text-text-muted hover:text-text-main transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${isLoading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {/* Runtime info */}
        <div className="hidden lg:flex items-center gap-1.5 text-xs text-text-muted bg-surface-100 border border-surface-300 px-2.5 py-1.5 rounded-md">
          <HardDrive className="w-3.5 h-3.5 text-text-muted" />
          <span className="text-[11px]">Tauri 2 Windows Runtime</span>
        </div>
      </div>
    </header>
  );
};
