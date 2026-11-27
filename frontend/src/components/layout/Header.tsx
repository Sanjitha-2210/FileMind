import React from "react";
import { HealthResponse } from "../../types/api";
import { CheckCircle2, AlertTriangle, RefreshCw, Cpu } from "lucide-react";

interface HeaderProps {
  health: HealthResponse | null;
  isLoading: boolean;
  onRefreshHealth: () => void;
  title: string;
}

export const Header: React.FC<HeaderProps> = ({
  health,
  isLoading,
  onRefreshHealth,
  title,
}) => {
  return (
    <header className="h-16 bg-surface-50 border-b border-surface-300 px-8 flex items-center justify-between">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">{title}</h2>
      </div>

      <div className="flex items-center gap-4">
        {/* Backend Connectivity Status */}
        <div className="flex items-center gap-2 bg-surface-100 border border-surface-300 px-3 py-1.5 rounded-full text-xs">
          {health?.status === "ok" ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-primary-600" />
              <span className="text-neutral-700 font-medium">
                Backend: Connected (Python {health.python_version})
              </span>
            </>
          ) : (
            <>
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              <span className="text-neutral-700 font-medium">Backend: Offline / Standby</span>
            </>
          )}

          <button
            onClick={onRefreshHealth}
            disabled={isLoading}
            title="Refresh backend status"
            className="ml-1 p-0.5 text-neutral-400 hover:text-neutral-700 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${isLoading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {/* Runtime badge */}
        <div className="hidden sm:flex items-center gap-1.5 text-xs text-neutral-500 bg-surface-100 border border-surface-300 px-2.5 py-1.5 rounded-md">
          <Cpu className="w-3.5 h-3.5 text-neutral-400" />
          <span>Tauri 2 Runtime</span>
        </div>
      </div>
    </header>
  );
};
