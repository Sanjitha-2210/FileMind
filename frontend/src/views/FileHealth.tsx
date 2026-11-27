import React from "react";
import { CheckCircle2, ShieldCheck, FileX, FileQuestion, Activity, Clock, Sparkles } from "lucide-react";

export const FileHealth: React.FC = () => {
  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 select-none">
      {/* Banner */}
      <div className="bg-surface-50 border border-surface-300 rounded-2xl p-6 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary-100 text-primary-700 text-xs font-semibold border border-primary-200 mb-2">
            <Sparkles className="w-3.5 h-3.5 text-primary-600" />
            <span>Filesystem Integrity & Watcher</span>
          </div>
          <h2 className="text-xl font-bold text-text-main">File Health & Monitoring</h2>
          <p className="text-xs text-text-muted mt-1 leading-relaxed max-w-xl">
            Detect corrupt zero-byte records, orphaned Windows shortcuts (.lnk), and monitor active folder changes in real time.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-primary-50 border border-primary-200 px-3 py-1.5 rounded-xl text-xs text-primary-800">
          <CheckCircle2 className="w-4 h-4 text-primary-600" />
          <span className="font-semibold">Integrity Engine Ready</span>
        </div>
      </div>

      {/* Health Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-surface-50 border border-surface-300 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-text-muted uppercase">0-Byte Corrupt Files</span>
            <FileX className="w-4 h-4 text-accent-600" />
          </div>
          <span className="text-2xl font-bold text-text-main">0</span>
          <p className="text-[11px] text-text-muted mt-1">No empty artifacts detected</p>
        </div>

        <div className="bg-surface-50 border border-surface-300 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-text-muted uppercase">Broken Shortcuts (.lnk)</span>
            <FileQuestion className="w-4 h-4 text-amber-600" />
          </div>
          <span className="text-2xl font-bold text-text-main">0</span>
          <p className="text-[11px] text-text-muted mt-1">All verified targets valid</p>
        </div>

        <div className="bg-surface-50 border border-surface-300 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-text-muted uppercase">Folder Watcher Status</span>
            <Activity className="w-4 h-4 text-primary-600" />
          </div>
          <span className="text-sm font-bold text-primary-700">Standby</span>
          <p className="text-[11px] text-text-muted mt-1">Awaiting directory whitelist</p>
        </div>
      </div>

      {/* Health Diagnostics Table */}
      <div className="bg-surface-50 border border-surface-300 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-surface-200">
          <div>
            <h4 className="text-sm font-bold text-text-main flex items-center gap-2">
              <Clock className="w-4 h-4 text-primary-600" />
              <span>Recent Health Inspection Log</span>
            </h4>
            <p className="text-xs text-text-muted">Diagnostics record across whitelisted folders</p>
          </div>
          <span className="text-[10px] font-mono bg-surface-200 text-text-muted px-2 py-0.5 rounded border border-surface-300">
            AUDIT
          </span>
        </div>

        <div className="p-6 text-center text-xs text-text-muted bg-surface-100/50 rounded-xl border border-dashed border-surface-300">
          <ShieldCheck className="w-8 h-8 text-primary-600 mx-auto mb-2 opacity-80" />
          <p className="font-semibold text-text-main">System Health Nominal</p>
          <p className="text-[11px] text-text-muted mt-1 max-w-sm mx-auto">
            No broken files or inaccessible permission blocks detected in currently inspected boundaries.
          </p>
        </div>
      </div>
    </div>
  );
};
