import React from "react";
import { HealthResponse } from "../types/api";
import { NavigationTab } from "../types/navigation";
import { StatCard } from "../components/common/StatCard";
import { QuickActionCard } from "../components/common/QuickActionCard";
import {
  HardDrive,
  FolderTree,
  Copy,
  Search,
  FolderOpen,
  PieChart,
  Clock,
  Sparkles,
  Info,
  CheckCircle2,
  FileCheck2,
} from "lucide-react";

interface OverviewProps {
  health: HealthResponse | null;
  onNavigate: (tab: NavigationTab) => void;
}

export const Overview: React.FC<OverviewProps> = ({ health, onNavigate }) => {
  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Welcome Banner */}
      <div className="bg-surface-50 border border-surface-300 rounded-2xl p-6 shadow-sm flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary-100 text-primary-700 text-xs font-semibold border border-primary-200 mb-3">
            <Sparkles className="w-3.5 h-3.5 text-primary-600" />
            <span>FileMind Desktop • Local First</span>
          </div>
          <h2 className="text-2xl font-bold text-text-main tracking-tight">
            Welcome to FileMind
          </h2>
          <p className="text-text-muted text-xs sm:text-sm mt-1.5 leading-relaxed">
            Your intelligent local-first Windows file system manager. Analyze, organize and safeguard your local files with complete control and zero cloud uploads.
          </p>
        </div>

        <div className="bg-surface-100 border border-surface-300 rounded-xl p-4 text-xs space-y-2 min-w-[260px] w-full lg:w-auto shadow-2xs">
          <div className="font-semibold text-text-main flex items-center gap-2 mb-1 border-b border-surface-200 pb-2">
            <CheckCircle2 className="w-4 h-4 text-primary-600" />
            <span>Local System Integrity</span>
          </div>
          <div className="flex justify-between text-text-muted">
            <span>Desktop Host:</span>
            <span className="font-medium text-text-main">Tauri 2 + WebView2</span>
          </div>
          <div className="flex justify-between text-text-muted">
            <span>Local Backend:</span>
            <span className="font-medium text-text-main">
              {health?.status === "ok" ? `Python ${health.python_version}` : "Standby"}
            </span>
          </div>
          <div className="flex justify-between text-text-muted">
            <span>Operating Policy:</span>
            <span className="font-semibold text-primary-700">Read-Only Safe</span>
          </div>
        </div>
      </div>

      {/* Explicit Safety Notice */}
      <div className="flex items-start gap-3 bg-accent-50/70 border border-accent-200 p-4 rounded-xl text-xs text-text-main">
        <Info className="w-4 h-4 text-accent-600 shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <span className="font-semibold text-text-main">Read-Only Foundation Mode: </span>
          FileMind never automatically scans whole disks or alters files. All cards show structured visual placeholders until you explicitly select target folders for analysis.
        </div>
      </div>

      {/* 4 Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Storage Analyzed"
          value="-- GB"
          description="Awaiting target folder selection"
          icon={HardDrive}
          badgeText="SAMPLE"
        />
        <StatCard
          title="Cataloged Files"
          value="0"
          description="Ready for directory inspection"
          icon={FolderTree}
          badgeText="SAMPLE"
        />
        <StatCard
          title="Potential Duplicate Files"
          value="-- MB"
          description="SHA-256 detection idle"
          icon={Copy}
          badgeText="SAMPLE"
          badgeVariant="sample"
        />
        <StatCard
          title="Search Index Status"
          value="Standby"
          description="Local index engine ready"
          icon={Search}
          badgeText="STANDBY"
          badgeVariant="neutral"
        />
      </div>

      {/* Quick Actions */}
      <div>
        <h3 className="text-sm font-bold text-text-main mb-3 uppercase tracking-wider text-xs">
          Quick Actions
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <QuickActionCard
            title="Browse Files"
            description="Inspect directory hierarchy, file metadata, and types in read-only mode."
            icon={FolderOpen}
            onClick={() => onNavigate("file-explorer")}
            statusBadge="Active UI"
          />
          <QuickActionCard
            title="Analyze Storage"
            description="Visualize folder footprints, large files, and format distribution."
            icon={PieChart}
            onClick={() => onNavigate("storage-management")}
            statusBadge="Active UI"
          />
          <QuickActionCard
            title="Find Duplicates"
            description="Examine duplicate groups and side-by-side file comparisons."
            icon={Copy}
            onClick={() => onNavigate("duplicate-finder")}
            statusBadge="Active UI"
          />
          <QuickActionCard
            title="Search Files"
            description="Filter by name, extension, date modified, and size brackets."
            icon={Search}
            onClick={() => onNavigate("smart-search")}
            statusBadge="Active UI"
          />
        </div>
      </div>

      {/* Storage Overview & Recent Activity Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Storage Summary Visual */}
        <div className="lg:col-span-2 bg-surface-50 border border-surface-300 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-surface-200">
            <div>
              <h4 className="text-sm font-bold text-text-main">Storage Overview (Illustrative Placeholder)</h4>
              <p className="text-[11px] text-text-muted">Sample visual distribution of system file categories</p>
            </div>
            <span className="text-[10px] font-mono uppercase bg-surface-200 text-text-muted px-2 py-0.5 rounded border border-surface-300">
              SAMPLE DATA
            </span>
          </div>

          {/* Illustrative Bar */}
          <div>
            <div className="h-3 rounded-full bg-surface-200 overflow-hidden flex gap-0.5">
              <div className="w-[40%] bg-primary-600 rounded-l-full" title="Documents (40%)" />
              <div className="w-[25%] bg-accent-500" title="Media & Video (25%)" />
              <div className="w-[15%] bg-primary-300" title="Development (15%)" />
              <div className="w-[10%] bg-stone-400" title="Archives (10%)" />
              <div className="w-[10%] bg-surface-300 rounded-r-full" title="Other (10%)" />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mt-4 text-[11px] text-text-muted">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-primary-600 shrink-0" />
                <span>Documents (40%)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-accent-500 shrink-0" />
                <span>Media (25%)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-primary-300 shrink-0" />
                <span>Development (15%)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-stone-400 shrink-0" />
                <span>Archives (10%)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-surface-300 shrink-0" />
                <span>Other (10%)</span>
              </div>
            </div>
          </div>

          <div className="p-3 bg-surface-100 rounded-xl border border-surface-200 flex items-center justify-between text-xs text-text-muted">
            <span>Accurate real-time disk charts will populate in Module 04 upon explicit scan.</span>
            <button
              onClick={() => onNavigate("storage-management")}
              className="text-primary-700 hover:text-primary-800 font-semibold text-xs cursor-pointer"
            >
              View Storage Screen &rarr;
            </button>
          </div>
        </div>

        {/* Recent Activity */}
        <div className="bg-surface-50 border border-surface-300 rounded-2xl p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-surface-200 mb-4">
              <h4 className="text-sm font-bold text-text-main flex items-center gap-2">
                <Clock className="w-4 h-4 text-primary-600" />
                <span>Recent Activity</span>
              </h4>
              <span className="text-[10px] text-text-muted font-medium">Session Log</span>
            </div>

            {/* Clean Empty State */}
            <div className="flex flex-col items-center justify-center text-center py-8">
              <FileCheck2 className="w-8 h-8 text-surface-400 mb-2" />
              <p className="text-xs font-medium text-text-main">No recent operations</p>
              <p className="text-[11px] text-text-muted max-w-[200px] mt-1 leading-normal">
                Folder scans and organization plans will be logged here once executed.
              </p>
            </div>
          </div>

          <button
            onClick={() => onNavigate("activity-history")}
            className="w-full py-2 rounded-lg bg-surface-100 border border-surface-300 text-xs font-semibold text-text-main hover:bg-surface-200 transition-colors cursor-pointer text-center"
          >
            Open Activity History
          </button>
        </div>
      </div>
    </div>
  );
};
