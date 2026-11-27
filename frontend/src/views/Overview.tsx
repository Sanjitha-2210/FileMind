import React from "react";
import { HealthResponse } from "../types/api";
import {
  FolderCheck,
  HardDrive,
  FileSearch,
  Sparkles,
  Info,
  Clock,
  Layers,
  CheckCircle2,
} from "lucide-react";

interface OverviewProps {
  health: HealthResponse | null;
}

export const Overview: React.FC<OverviewProps> = ({ health }) => {
  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8">
      {/* Welcome Banner */}
      <div className="bg-surface-50 border border-surface-300 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary-50 text-primary-700 text-xs font-medium border border-primary-200 mb-3">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Module 01: Project Foundation</span>
          </div>
          <h2 className="text-2xl font-bold text-neutral-900">
            Welcome to FileMind
          </h2>
          <p className="text-neutral-600 text-sm mt-1 max-w-2xl leading-relaxed">
            Your intelligent local-first Windows file system manager. FileMind analyzes, organizes, and safeguards your local data with zero cloud uploads and full user control.
          </p>
        </div>

        <div className="bg-surface-100 border border-surface-300 rounded-xl p-4 text-xs space-y-1.5 min-w-[240px]">
          <div className="font-semibold text-neutral-800 flex items-center gap-1.5 mb-2">
            <CheckCircle2 className="w-4 h-4 text-primary-600" />
            <span>Active Foundation Stack</span>
          </div>
          <div className="flex justify-between text-neutral-600">
            <span>Runtime:</span>
            <span className="font-medium text-neutral-900">Tauri 2 + React 19</span>
          </div>
          <div className="flex justify-between text-neutral-600">
            <span>Local Backend:</span>
            <span className="font-medium text-neutral-900">Python {health?.python_version || "3.14"} (FastAPI)</span>
          </div>
          <div className="flex justify-between text-neutral-600">
            <span>Database:</span>
            <span className="font-medium text-neutral-900">SQLite (Prepared)</span>
          </div>
        </div>
      </div>

      {/* Explicit Disclaimer Notice */}
      <div className="flex items-start gap-3 bg-accent-50 border border-accent-200 p-4 rounded-xl text-xs text-neutral-700">
        <Info className="w-4 h-4 text-accent-600 shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-neutral-900">Foundation Mode Notice: </span>
          The metric cards below are structured visual mockups illustrating the future dashboard design.
          In accordance with safety principles, no automated background file scans have been executed.
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-surface-50 border border-surface-300 rounded-xl p-5 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between text-neutral-500 mb-3">
            <span className="text-xs font-medium uppercase tracking-wider">Storage Target</span>
            <HardDrive className="w-4 h-4 text-primary-600" />
          </div>
          <div className="text-2xl font-bold text-neutral-900">-- GB</div>
          <div className="mt-2 text-xs text-neutral-500 flex items-center justify-between">
            <span>Awaiting folder selection</span>
            <span className="text-[10px] font-mono bg-surface-200 px-1 rounded text-neutral-500">SAMPLE</span>
          </div>
        </div>

        <div className="bg-surface-50 border border-surface-300 rounded-xl p-5 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between text-neutral-500 mb-3">
            <span className="text-xs font-medium uppercase tracking-wider">Cataloged Files</span>
            <FolderCheck className="w-4 h-4 text-primary-600" />
          </div>
          <div className="text-2xl font-bold text-neutral-900">0</div>
          <div className="mt-2 text-xs text-neutral-500 flex items-center justify-between">
            <span>Ready for Module 02</span>
            <span className="text-[10px] font-mono bg-surface-200 px-1 rounded text-neutral-500">SAMPLE</span>
          </div>
        </div>

        <div className="bg-surface-50 border border-surface-300 rounded-xl p-5 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between text-neutral-500 mb-3">
            <span className="text-xs font-medium uppercase tracking-wider">Potential Redundancy</span>
            <Layers className="w-4 h-4 text-accent-600" />
          </div>
          <div className="text-2xl font-bold text-neutral-900">-- MB</div>
          <div className="mt-2 text-xs text-neutral-500 flex items-center justify-between">
            <span>Duplicate engine offline</span>
            <span className="text-[10px] font-mono bg-surface-200 px-1 rounded text-neutral-500">SAMPLE</span>
          </div>
        </div>

        <div className="bg-surface-50 border border-surface-300 rounded-xl p-5 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between text-neutral-500 mb-3">
            <span className="text-xs font-medium uppercase tracking-wider">Search Index</span>
            <FileSearch className="w-4 h-4 text-primary-600" />
          </div>
          <div className="text-2xl font-bold text-neutral-900">Standby</div>
          <div className="mt-2 text-xs text-neutral-500 flex items-center justify-between">
            <span>Local embeddings offline</span>
            <span className="text-[10px] font-mono bg-surface-200 px-1 rounded text-neutral-500">SAMPLE</span>
          </div>
        </div>
      </div>

      {/* Planned Capabilities Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-surface-50 border border-surface-300 rounded-2xl p-6 shadow-sm">
          <h3 className="text-base font-semibold text-neutral-900 mb-4 flex items-center gap-2">
            <Clock className="w-4 h-4 text-primary-600" />
            <span>Next Planned Module: Intelligent Organization</span>
          </h3>
          <p className="text-sm text-neutral-600 mb-4 leading-relaxed">
            Module 02 will introduce read-only directory scanning, rule-based categorization (documents, media, development archives), and side-by-side folder plan previews with zero auto-execution.
          </p>
          <ul className="space-y-2 text-xs text-neutral-600">
            <li className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-primary-600" />
              <span>Explicit user directory selection dialogs</span>
            </li>
            <li className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-primary-600" />
              <span>Dry-run diff preview before any file rearrangement</span>
            </li>
            <li className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-primary-600" />
              <span>High-performance SQLite metadata cataloging</span>
            </li>
          </ul>
        </div>

        <div className="bg-surface-50 border border-surface-300 rounded-2xl p-6 shadow-sm">
          <h3 className="text-base font-semibold text-neutral-900 mb-4 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-primary-600" />
            <span>Architecture & Privacy Verification</span>
          </h3>
          <div className="space-y-3 text-xs text-neutral-600">
            <div className="flex justify-between pb-2 border-b border-surface-200">
              <span className="font-medium text-neutral-800">Local Binding:</span>
              <span className="text-primary-700 font-mono">127.0.0.1:8000 (No 0.0.0.0)</span>
            </div>
            <div className="flex justify-between pb-2 border-b border-surface-200">
              <span className="font-medium text-neutral-800">IPC Authentication:</span>
              <span className="text-primary-700 font-mono">X-FileMind-Auth-Token</span>
            </div>
            <div className="flex justify-between pb-2 border-b border-surface-200">
              <span className="font-medium text-neutral-800">Cloud AI Services:</span>
              <span className="text-neutral-500">Disabled (Local Ollama only in future)</span>
            </div>
            <div className="flex justify-between">
              <span className="font-medium text-neutral-800">Telemetry:</span>
              <span className="text-neutral-500">Completely Disabled</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
