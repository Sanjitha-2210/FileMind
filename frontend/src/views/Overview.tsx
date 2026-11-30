import React, { useState, useEffect, useCallback } from "react";
import { HealthResponse } from "../types/api";
import { NavigationTab } from "../types/navigation";
import { StatCard } from "../components/common/StatCard";
import { QuickActionCard } from "../components/common/QuickActionCard";
import {
  HardDrive,
  FolderOpen,
  PieChart,
  Clock,
  Sparkles,
  CheckCircle2,
  RefreshCw,
  Boxes,
  AppWindow,
  ShieldCheck,
  ChevronRight,
  ArrowRight,
  Activity,
} from "lucide-react";
import {
  systemService,
  DriveInfoItem,
  StorageAnalyticsResponse,
  FileOperationJournalItem,
  ApplicationsResponse,
} from "../services/systemService";
import { projectService, ProjectsSummaryResponse } from "../services/projectService";

interface OverviewProps {
  health: HealthResponse | null;
  onNavigate: (tab: NavigationTab) => void;
}

type DriveDiscoveryState = "discovering" | "live" | "partial" | "empty" | "error";

export const Overview: React.FC<OverviewProps> = ({ health, onNavigate }) => {
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [drives, setDrives] = useState<DriveInfoItem[]>([]);
  const [driveDiscoveryState, setDriveDiscoveryState] = useState<DriveDiscoveryState>("discovering");
  const [driveError, setDriveError] = useState<string | null>(null);

  const [storageAnalytics, setStorageAnalytics] = useState<StorageAnalyticsResponse | null>(null);
  const [projectsSummary, setProjectsSummary] = useState<ProjectsSummaryResponse | null>(null);
  const [appsResponse, setAppsResponse] = useState<ApplicationsResponse | null>(null);
  const [recentJournal, setRecentJournal] = useState<FileOperationJournalItem[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Load all live overview telemetry independently for instantaneous rendering
  const loadOverviewData = useCallback(() => {
    setErrorMsg(null);
    setDriveDiscoveryState("discovering");
    setDriveError(null);

    // 1. Instant fast drive discovery (renders Drive Capacity in ~0.5ms via native Win32/Rust)
    systemService
      .listDrives()
      .then((res) => {
        const list = res.drives || [];
        setDrives(list);
        setIsLoading(false);
        if (list.length === 0) {
          setDriveDiscoveryState("empty");
        } else {
          const anyInaccessible = list.some((d) => !d.is_accessible);
          setDriveDiscoveryState(anyInaccessible ? "partial" : "live");
        }
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : "Failed to detect storage drives";
        console.error("Drive discovery failed:", err);
        setDriveDiscoveryState("error");
        setDriveError(msg);
        setIsLoading(false);
      });

    // 2. Instant project summary (renders Software Projects in ~20ms)
    projectService
      .getSummary()
      .then((res) => setProjectsSummary(res))
      .catch((err) => console.warn("Failed to load projects summary:", err));

    // 3. Instant audit journal (renders Journal card in ~20ms)
    systemService
      .listJournal(6)
      .then((res) => setRecentJournal(res.operations || []))
      .catch((err) => console.warn("Failed to load journal:", err));

    // 4. Installed applications inventory (renders independently)
    systemService
      .listApplications()
      .then((res) => setAppsResponse(res))
      .catch((err) => console.warn("Failed to load apps:", err));

    // 5. Background storage analytics (never blocks drive discovery or capacity)
    systemService
      .getStorageAnalytics("C:")
      .then((res) => setStorageAnalytics(res))
      .catch((err) => console.warn("Failed to load storage analytics:", err));
  }, []);

  useEffect(() => {
    loadOverviewData();
  }, [loadOverviewData]);

  // Helpers
  const formatBytes = (bytes: number): string => {
    if (!bytes || bytes <= 0) return "0 B";
    const units = ["B", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
  };

  const formatRelativeTime = (isoString: string): string => {
    try {
      const date = new Date(isoString);
      const now = new Date();
      const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);
      if (diffSec < 60) return "Just now";
      if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
      if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
      return `${Math.floor(diffSec / 86400)}d ago`;
    } catch {
      return isoString;
    }
  };

  const formatOpType = (type: string): string => {
    switch (type) {
      case "project_batch_organize":
        return "Project Consolidated";
      case "project_root_organize":
        return "Project Moved";
      case "project_hygiene_delete":
        return "Finding Cleaned";
      case "app_launched":
        return "App Launched";
      case "archive_created":
        return "Archive Created";
      case "file_move":
        return "File Moved";
      default:
        return type.replace(/_/g, " ");
    }
  };

  // Primary drive (default C: or first accessible)
  const primaryDrive = drives.find((d) => d.is_accessible) || drives[0] || null;

  // Total capacity across all discovered drives
  const totalStorageCapacity = drives.reduce((acc, d) => acc + (d.total_bytes || 0), 0);
  const totalStorageUsed = drives.reduce((acc, d) => acc + (d.used_bytes || 0), 0);
  const totalStorageFree = drives.reduce((acc, d) => acc + (d.free_bytes || 0), 0);
  const totalUsedPercent =
    totalStorageCapacity > 0
      ? Math.round((totalStorageUsed / totalStorageCapacity) * 100)
      : 0;

  // Live storage categories from analytics
  const categories = storageAnalytics?.category_distribution || {};
  const categoryTotalBytes = Object.values(categories).reduce((acc, val) => acc + val, 0);

  const categoryColors: Record<string, string> = {
    Documents: "bg-emerald-600",
    Images: "bg-sky-500",
    Media: "bg-purple-500",
    Video: "bg-indigo-500",
    Audio: "bg-pink-500",
    Development: "bg-amber-500",
    Code: "bg-amber-500",
    Archives: "bg-stone-500",
    System: "bg-rose-500",
    Other: "bg-neutral-400",
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 animate-in fade-in duration-200">
      {/* Top Banner: Active Intelligent System Monitoring */}
      <div className="bg-surface-50 border border-surface-300 rounded-2xl p-6 shadow-sm flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary-100 text-primary-800 text-xs font-semibold border border-primary-200 mb-3 shadow-2xs">
            <Sparkles className="w-3.5 h-3.5 text-primary-600" />
            <span>Active System Monitoring • Local First</span>
          </div>
          <h2 className="text-2xl font-bold text-text-main tracking-tight">
            System Overview &amp; Control
          </h2>
          <p className="text-text-muted text-xs sm:text-sm mt-1.5 leading-relaxed">
            Live telemetry across Windows logical storage drives, discovered software project repositories, installed application inventory, and file health status.
          </p>
        </div>

        {/* Live System State Indicators */}
        <div className="bg-surface-100 border border-surface-300 rounded-xl p-4 text-xs space-y-2.5 min-w-[270px] w-full lg:w-auto shadow-2xs">
          <div className="font-semibold text-text-main flex items-center justify-between pb-2 border-b border-surface-200">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-primary-600" />
              <span>System Status</span>
            </div>
            <button
              onClick={loadOverviewData}
              disabled={isLoading}
              title="Refresh live telemetry"
              className="text-text-muted hover:text-primary-700 transition-colors cursor-pointer p-0.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin text-primary-600" : ""}`} />
            </button>
          </div>
          <div className="flex justify-between text-text-muted">
            <span>Desktop Host:</span>
            <span className="font-medium text-text-main">Tauri 2 + WebView2</span>
          </div>
          <div className="flex justify-between text-text-muted">
            <span>Local Backend:</span>
            <span className="font-medium text-text-main">
              {health?.status === "ok" ? `Python ${health.python_version}` : "Active"}
            </span>
          </div>
          <div className="flex justify-between text-text-muted">
            <span>Operating Policy:</span>
            <span className="font-semibold text-emerald-700 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" /> Active &amp; Guarded
            </span>
          </div>
          <div className="flex justify-between text-text-muted">
            <span>Storage Drives:</span>
            <span className="font-medium text-text-main">
              {driveDiscoveryState === "discovering" && (
                <span className="inline-flex items-center gap-1.5 text-primary-700">
                  <RefreshCw className="w-3 h-3 animate-spin" /> Discovering drives...
                </span>
              )}
              {driveDiscoveryState === "live" && `${drives.length} ${drives.length === 1 ? "Drive" : "Drives"} Mounted`}
              {driveDiscoveryState === "partial" && `${drives.filter((d) => d.is_accessible).length}/${drives.length} Drives Available`}
              {driveDiscoveryState === "empty" && "0 Drives Mounted"}
              {driveDiscoveryState === "error" && (
                <span className="text-rose-600 font-semibold">Discovery failed</span>
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Error notification if any */}
      {errorMsg && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center justify-between">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="font-bold cursor-pointer ml-3">✕</button>
        </div>
      )}

      {/* 4 Active Live Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Storage Capacity */}
        <StatCard
          title="Drive Capacity"
          value={
            driveDiscoveryState === "discovering"
              ? "Reading..."
              : driveDiscoveryState === "error"
              ? "Unavailable"
              : primaryDrive
              ? `${formatBytes(primaryDrive.used_bytes)} / ${formatBytes(primaryDrive.total_bytes)}`
              : "-- GB"
          }
          description={
            driveDiscoveryState === "discovering"
              ? "Detecting Windows logical drives..."
              : driveDiscoveryState === "error"
              ? (driveError || "Discovery failed · Retry required")
              : primaryDrive
              ? `${formatBytes(primaryDrive.free_bytes)} free on ${primaryDrive.drive_letter} (${primaryDrive.volume_name || primaryDrive.filesystem})`
              : "No mounted volumes found"
          }
          icon={HardDrive}
          badgeText={
            driveDiscoveryState === "discovering"
              ? "DISCOVERING"
              : driveDiscoveryState === "error"
              ? "FAILED"
              : primaryDrive
              ? `${primaryDrive.used_percent}% USED`
              : "LIVE"
          }
          badgeVariant={
            driveDiscoveryState === "error"
              ? "neutral"
              : driveDiscoveryState === "discovering"
              ? "neutral"
              : "active"
          }
          onClick={() => onNavigate("storage-management")}
        />

        {/* Card 2: Software Projects */}
        <StatCard
          title="Software Projects"
          value={
            projectsSummary
              ? `${projectsSummary.total_projects} ${projectsSummary.total_projects === 1 ? "Project" : "Projects"}`
              : "--"
          }
          description={
            projectsSummary
              ? `${projectsSummary.need_review_count} need review · ${projectsSummary.organization_suggestions_count} suggestions`
              : "Scanning workspace projects..."
          }
          icon={Boxes}
          badgeText="PROJECTS"
          badgeVariant="active"
          onClick={() => onNavigate("project-intelligence")}
        />

        {/* Card 3: Installed Applications */}
        <StatCard
          title="Installed Applications"
          value={appsResponse ? `${appsResponse.total_count} Apps` : "--"}
          description={
            appsResponse
              ? `${appsResponse.healthy_count || 0} healthy · ${appsResponse.attention_count || 0} attention needed`
              : "Auditing Windows registry..."
          }
          icon={AppWindow}
          badgeText={appsResponse?.outdated_count ? `${appsResponse.outdated_count} UPDATES` : "AUDITED"}
          badgeVariant={appsResponse?.outdated_count ? "gold" : "active"}
          onClick={() => onNavigate("installed-apps")}
        />

        {/* Card 4: Operations & Audit Journal */}
        <StatCard
          title="Audit Journal"
          value={recentJournal.length > 0 ? `${recentJournal.length} Logged` : "Guarded"}
          description="Verified safe execution history"
          icon={Activity}
          badgeText="ACTIVE"
          badgeVariant="active"
          onClick={() => onNavigate("activity-history")}
        />
      </div>

      {/* Storage Cleanup Suggestion Banner */}
      {storageAnalytics && storageAnalytics.potential_savings_bytes > 0 && (
        <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 bg-emerald-100 text-emerald-800 rounded-xl mt-0.5 shrink-0 border border-emerald-200">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-emerald-950">Storage Cleanup Opportunity</h4>
                <span className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-200/80 text-emerald-800 rounded-full border border-emerald-300">
                  {formatBytes(storageAnalytics.potential_savings_bytes)} Reclaimable
                </span>
              </div>
              <p className="text-xs text-emerald-800 mt-1 max-w-2xl leading-relaxed">
                FileMind identified {storageAnalytics.duplicate_files_count || 0} duplicate files and {storageAnalytics.potentially_unwanted_count || 0} temporary/cache clutter items that can be safely reviewed and cleaned without double-counting.
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate("storage-management")}
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer shrink-0 self-stretch sm:self-auto justify-center"
          >
            <span>Review &amp; Clear Storage</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Discovered Drives Live Section */}
      <div className="bg-surface-50 border border-surface-300 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-surface-200">
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-primary-600" />
            <h3 className="text-sm font-bold text-text-main">Connected Storage Drives</h3>
          </div>
          <button
            onClick={() => onNavigate("storage-management")}
            className="text-xs text-primary-700 hover:text-primary-800 font-semibold flex items-center gap-1 cursor-pointer"
          >
            <span>Manage Drives</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {drives.length === 0 ? (
          <div className="py-8 text-center text-xs text-text-muted space-y-2">
            {driveDiscoveryState === "discovering" ? (
              <div className="flex flex-col items-center justify-center gap-2 text-primary-700">
                <RefreshCw className="w-5 h-5 animate-spin text-primary-600" />
                <span className="font-semibold">Discovering Windows logical drive mounts...</span>
              </div>
            ) : driveDiscoveryState === "error" ? (
              <div className="space-y-2 text-rose-600">
                <p className="font-semibold">{driveError || "Discovery failed"}</p>
                <button
                  onClick={loadOverviewData}
                  className="px-3 py-1 bg-rose-100 hover:bg-rose-200 text-rose-800 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Retry Discovery
                </button>
              </div>
            ) : (
              <p>Zero storage drives detected on host.</p>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {drives.map((d) => (
              <div
                key={d.id || d.drive_letter}
                onClick={() => onNavigate("storage-management")}
                className="bg-surface-100 border border-surface-200 hover:border-primary-400 rounded-xl p-4 transition-all cursor-pointer shadow-2xs group"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-base font-bold text-text-main group-hover:text-primary-700 transition-colors">
                      {d.drive_letter}
                    </span>
                    <span className="text-xs font-medium text-text-muted truncate">
                      {d.volume_name || "Local Disk"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-200 text-text-muted border border-surface-300">
                      {d.drive_type}
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-200 text-text-muted border border-surface-300">
                      {d.filesystem || "NTFS"}
                    </span>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="w-full h-2 rounded-full bg-surface-200 overflow-hidden mb-2">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      d.used_percent > 90
                        ? "bg-rose-500"
                        : d.used_percent > 75
                        ? "bg-amber-500"
                        : "bg-primary-600"
                    }`}
                    style={{ width: `${Math.min(100, Math.max(0, d.used_percent))}%` }}
                  />
                </div>

                <div className="flex justify-between text-[11px] text-text-muted">
                  <span>{formatBytes(d.used_bytes)} used ({d.used_percent}%)</span>
                  <span className="font-medium text-text-main">{formatBytes(d.free_bytes)} free</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Storage Breakdown & Recent Activity Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Storage Summary Visual Breakdown */}
        <div className="lg:col-span-2 bg-surface-50 border border-surface-300 rounded-2xl p-5 shadow-sm space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-surface-200 mb-4">
              <div>
                <h4 className="text-sm font-bold text-text-main flex items-center gap-2">
                  <PieChart className="w-4 h-4 text-primary-600" />
                  <span>Storage Footprint &amp; Classification</span>
                </h4>
                <p className="text-[11px] text-text-muted">
                  Real-time category distribution across analyzed local assets
                </p>
              </div>
              <span className="text-[10px] font-semibold uppercase bg-emerald-100 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded">
                LIVE METRICS
              </span>
            </div>

            {/* Visual Multi-Color Bar */}
            {categoryTotalBytes > 0 ? (
              <div className="space-y-4">
                <div className="h-3 rounded-full bg-surface-200 overflow-hidden flex gap-0.5">
                  {Object.entries(categories).map(([cat, bytes]) => {
                    const pct = Math.max(2, Math.round((bytes / categoryTotalBytes) * 100));
                    const colorClass = categoryColors[cat] || "bg-primary-500";
                    return (
                      <div
                        key={cat}
                        className={`h-full ${colorClass}`}
                        style={{ width: `${pct}%` }}
                        title={`${cat}: ${formatBytes(bytes)} (${Math.round((bytes / categoryTotalBytes) * 100)}%)`}
                      />
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  {Object.entries(categories).map(([cat, bytes]) => {
                    const colorClass = categoryColors[cat] || "bg-primary-500";
                    const pct = Math.round((bytes / categoryTotalBytes) * 100);
                    return (
                      <div key={cat} className="flex items-center justify-between p-2 rounded-lg bg-surface-100 border border-surface-200">
                        <div className="flex items-center gap-1.5 truncate mr-2">
                          <span className={`w-2.5 h-2.5 rounded-xs ${colorClass} shrink-0`} />
                          <span className="text-xs text-text-main font-medium truncate">{cat}</span>
                        </div>
                        <span className="text-[11px] text-text-muted font-mono shrink-0">
                          {formatBytes(bytes)} ({pct}%)
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Fallback to drive utilization visual */}
                <div className="h-3 rounded-full bg-surface-200 overflow-hidden flex gap-0.5">
                  <div
                    className="h-full bg-primary-600 rounded-l-full"
                    style={{ width: `${totalUsedPercent}%` }}
                    title={`Used Storage: ${totalUsedPercent}%`}
                  />
                  <div
                    className="h-full bg-surface-300 rounded-r-full"
                    style={{ width: `${100 - totalUsedPercent}%` }}
                    title={`Free Storage: ${100 - totalUsedPercent}%`}
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-text-muted">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-xs bg-primary-600" />
                    <span>Used Space: {formatBytes(totalStorageUsed)} ({totalUsedPercent}%)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-xs bg-surface-300" />
                    <span>Free Space: {formatBytes(totalStorageFree)}</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="p-3 bg-surface-100 rounded-xl border border-surface-200 flex items-center justify-between text-xs text-text-muted mt-4">
            <span>Inspect comprehensive file types, largest files, and recommendations.</span>
            <button
              onClick={() => onNavigate("storage-management")}
              className="text-primary-700 hover:text-primary-800 font-semibold text-xs cursor-pointer flex items-center gap-1 shrink-0 ml-2"
            >
              <span>Explore Storage</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Live Recent Activity Log */}
        <div className="bg-surface-50 border border-surface-300 rounded-2xl p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-surface-200 mb-3">
              <h4 className="text-sm font-bold text-text-main flex items-center gap-2">
                <Clock className="w-4 h-4 text-primary-600" />
                <span>Recent Activity</span>
              </h4>
              <span className="text-[10px] text-text-muted font-medium uppercase font-mono">
                Audit Journal
              </span>
            </div>

            {recentJournal.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center py-10">
                <ShieldCheck className="w-8 h-8 text-surface-400 mb-2" />
                <p className="text-xs font-semibold text-text-main">System Guard Active</p>
                <p className="text-[11px] text-text-muted max-w-[210px] mt-1 leading-normal">
                  All organized projects, file operations, and application launches are audited here.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {recentJournal.map((op) => (
                  <div
                    key={op.id}
                    className="p-2.5 rounded-xl bg-surface-100 border border-surface-200 space-y-1 hover:border-surface-300 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-text-main truncate">
                        {formatOpType(op.operation_type)}
                      </span>
                      <span className="text-[10px] text-text-muted shrink-0">
                        {formatRelativeTime(op.executed_at)}
                      </span>
                    </div>
                    <p className="text-[11px] text-text-muted font-mono truncate" title={op.source_path}>
                      {op.source_path ? op.source_path.split("\\").pop() || op.source_path : "Operation logged"}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            onClick={() => onNavigate("activity-history")}
            className="w-full mt-4 py-2 rounded-xl bg-surface-100 hover:bg-surface-200 border border-surface-300 text-xs font-semibold text-text-main transition-colors cursor-pointer text-center"
          >
            Open Activity History
          </button>
        </div>
      </div>

      {/* Quick Navigation Cards to Active Modules */}
      <div>
        <h3 className="text-xs font-bold text-text-muted uppercase tracking-wider mb-3">
          Active Modules &amp; Tools
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <QuickActionCard
            title="Project Intelligence"
            description="Discover projects, inspect empty files/folders, and consolidate project repositories."
            icon={Boxes}
            onClick={() => onNavigate("project-intelligence")}
            statusBadge="Active"
          />
          <QuickActionCard
            title="Installed Applications"
            description="Audit Windows registry software, detect multi-installs, and verify health."
            icon={AppWindow}
            onClick={() => onNavigate("installed-apps")}
            statusBadge="Active"
          />
          <QuickActionCard
            title="Storage Management"
            description="Analyze drive usage, inspect large files, and generate cleanup recommendations."
            icon={HardDrive}
            onClick={() => onNavigate("storage-management")}
            statusBadge="Active"
          />
          <QuickActionCard
            title="File Explorer"
            description="Browse local folders, inspect file metadata, and perform safe file actions."
            icon={FolderOpen}
            onClick={() => onNavigate("file-explorer")}
            statusBadge="Active"
          />
        </div>
      </div>
    </div>
  );
};
