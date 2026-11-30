import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  HardDrive,
  PieChart,
  FileText,
  FileWarning,
  Sparkles,
  RefreshCw,
  Archive,
  History,
  ShieldCheck,
  RotateCcw,
  PackageCheck,
  FolderArchive,
  Copy,
  Trash2,
  FileX,
  Layers,
  CheckCircle2,
  Info,
  Zap,
  CheckCheck,
  Pause,
  Play,
  X,
  Search,
  CheckSquare,
  Square,
  BookmarkCheck,
  AlertTriangle,
} from "lucide-react";
import {
  systemService,
  DriveInfoItem,
  StorageAnalyticsResponse,
  StorageRecommendationItem,
  ArchiveItem,
  FileOperationJournalItem,
  CategoryFileItem,
} from "../services/systemService";

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

export const StorageManagement: React.FC = () => {
  const [activeTab, setActiveTab] = useState<
    "overview" | "recommendations" | "largest_files" | "archives" | "journal"
  >("overview");

  // State data
  const [drives, setDrives] = useState<DriveInfoItem[]>([]);
  const [selectedDrive, setSelectedDrive] = useState<string>("");
  const [analytics, setAnalytics] = useState<StorageAnalyticsResponse | null>(null);
  const [recommendations, setRecommendations] = useState<StorageRecommendationItem[]>([]);
  const [archives, setArchives] = useState<ArchiveItem[]>([]);
  const [journal, setJournal] = useState<FileOperationJournalItem[]>([]);

  // Filter for recommendations
  const [recFilter, setRecFilter] = useState<"all" | "duplicate" | "installer" | "temporary" | "large">("all");

  // Loading & status states
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isCleaning, setIsCleaning] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Archive modal states
  const [archiveSourcePath, setArchiveSourcePath] = useState<string>("");
  const [archiveNameInput, setArchiveNameInput] = useState<string>("");
  const [isArchiving, setIsArchiving] = useState<boolean>(false);

  // Delete confirmation & batch cleaning modal states
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState<StorageRecommendationItem | null>(null);
  const [batchCleanModalOpen, setBatchCleanModalOpen] = useState<boolean>(false);

  // Category Drilldown & Multi-Selection states
  const [drilldownCategory, setDrilldownCategory] = useState<string | null>(null);
  const [drilldownFiles, setDrilldownFiles] = useState<CategoryFileItem[]>([]);
  const [drilldownTotalCount, setDrilldownTotalCount] = useState<number>(0);
  const [drilldownTotalBytes, setDrilldownTotalBytes] = useState<number>(0);
  const [drilldownLoading, setDrilldownLoading] = useState<boolean>(false);
  const [drilldownSearch, setDrilldownSearch] = useState<string>("");
  const [selectedFilePaths, setSelectedFilePaths] = useState<Set<string>>(new Set());
  const [isPerformingFileAction, setIsPerformingFileAction] = useState<boolean>(false);
  const [lastUndoableJournalId, setLastUndoableJournalId] = useState<number | null>(null);
  const [categoryDeleteConfirmOpen, setCategoryDeleteConfirmOpen] = useState<boolean>(false);

  // 1. Fetch drives
  const loadDrives = useCallback(async () => {
    try {
      const res = await systemService.listDrives();
      setDrives(res.drives || []);
      if (res.drives.length > 0 && !selectedDrive) {
        setSelectedDrive(res.drives[0].drive_letter);
      }
    } catch (err) {
      console.warn("Failed to load drives:", err);
    }
  }, [selectedDrive]);

  // 2. Fetch analytics & recommendations for selected drive (independent, non-blocking)
  const loadStorageData = useCallback((driveLetter: string) => {
    setIsLoading(true);
    setErrorMsg(null);

    // Fast analytics first (cached in <1ms)
    systemService
      .getStorageAnalytics(driveLetter)
      .then((data) => {
        setAnalytics(data);
        setIsLoading(false);
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        setErrorMsg(`Failed to load storage analytics: ${msg}`);
        setIsLoading(false);
      });

    // Recommendations stream in independently
    systemService
      .getStorageRecommendations(driveLetter)
      .then((data) => {
        setRecommendations(data.recommendations || []);
      })
      .catch((err) => {
        console.warn("Failed to load recommendations:", err);
      });
  }, []);

  // 3. Load archives & journal
  const loadArchivesAndJournal = useCallback(async () => {
    try {
      const [archRes, journalRes] = await Promise.all([
        systemService.listArchives(),
        systemService.listJournal(50),
      ]);
      setArchives(archRes.archives || []);
      setJournal(journalRes.operations || []);
    } catch (err) {
      console.warn("Failed to load archives or journal:", err);
    }
  }, []);

  useEffect(() => {
    loadDrives();
    loadArchivesAndJournal();
  }, [loadDrives, loadArchivesAndJournal]);

  useEffect(() => {
    if (selectedDrive) {
      loadStorageData(selectedDrive);
    }
  }, [selectedDrive, loadStorageData]);

  // Actions
  const handleRefreshDrives = async () => {
    setIsLoading(true);
    try {
      const res = await systemService.refreshDrives();
      setDrives(res.drives || []);
      setStatusMsg("Drives refreshed successfully.");
      if (selectedDrive) loadStorageData(selectedDrive);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(`Drive discovery failed: ${msg}`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateArchive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!archiveSourcePath.trim() || !archiveNameInput.trim()) return;
    setIsArchiving(true);
    try {
      const res = await systemService.createArchive(archiveSourcePath.trim(), archiveNameInput.trim(), false);
      setStatusMsg(`Archive created successfully: ${res.name} (${res.compression_ratio})`);
      setArchiveSourcePath("");
      setArchiveNameInput("");
      loadArchivesAndJournal();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(`Archive creation failed: ${msg}`);
    } finally {
      setIsArchiving(false);
    }
  };

  const handleRestoreArchive = async (archiveId: string) => {
    try {
      const res = await systemService.restoreArchive(archiveId);
      setStatusMsg(`Archive restored to: ${res.extracted_to}`);
      loadArchivesAndJournal();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(`Archive restoration failed: ${msg}`);
    }
  };

  const handleRollbackJournal = async (journalId: number) => {
    try {
      const res = await systemService.rollbackJournal(journalId);
      setStatusMsg(res.message);
      loadArchivesAndJournal();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(`Rollback failed: ${msg}`);
    }
  };

  // Category Drilldown & Multi-Selection Handlers
  const openCategoryDrilldown = useCallback(
    async (categoryName: string) => {
      setDrilldownCategory(categoryName);
      setDrilldownLoading(true);
      setDrilldownSearch("");
      setSelectedFilePaths(new Set());
      try {
        const res = await systemService.getCategoryFiles(categoryName, selectedDrive);
        setDrilldownFiles(res.files || []);
        setDrilldownTotalCount(res.total_count || 0);
        setDrilldownTotalBytes(res.total_bytes || 0);
      } catch (err) {
        console.warn("Failed to load category files:", err);
      } finally {
        setDrilldownLoading(false);
      }
    },
    [selectedDrive]
  );

  const handleSearchCategoryFiles = useCallback(
    async (searchQuery: string) => {
      setDrilldownSearch(searchQuery);
      if (!drilldownCategory) return;
      setDrilldownLoading(true);
      try {
        const res = await systemService.getCategoryFiles(
          drilldownCategory,
          selectedDrive,
          searchQuery
        );
        setDrilldownFiles(res.files || []);
        setDrilldownTotalCount(res.total_count || 0);
        setDrilldownTotalBytes(res.total_bytes || 0);
      } catch (err) {
        console.warn("Failed to filter category files:", err);
      } finally {
        setDrilldownLoading(false);
      }
    },
    [drilldownCategory, selectedDrive]
  );

  const handleToggleSelectFile = (path: string) => {
    setSelectedFilePaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  };

  const handleToggleSelectAll = () => {
    if (selectedFilePaths.size === drilldownFiles.length) {
      setSelectedFilePaths(new Set());
    } else {
      setSelectedFilePaths(new Set(drilldownFiles.map((f) => f.canonical_path)));
    }
  };

  const handleExecuteCategoryClear = async () => {
    if (selectedFilePaths.size === 0) return;
    setIsPerformingFileAction(true);
    setErrorMsg(null);
    try {
      const pathsToClean = Array.from(selectedFilePaths);
      const res = await systemService.executeCleanup({
        paths: pathsToClean,
        clean_temp_files: false,
        confirmed: true,
      });
      setStatusMsg(`Safely moved ${res.files_deleted_count} files to trash (${formatBytes(res.bytes_reclaimed)} freed).`);

      const journalRes = await systemService.listJournal(5);
      if (journalRes.operations && journalRes.operations.length > 0) {
        setLastUndoableJournalId(journalRes.operations[0].id);
      }

      if (drilldownCategory) {
        const updated = await systemService.getCategoryFiles(drilldownCategory, selectedDrive, drilldownSearch);
        setDrilldownFiles(updated.files || []);
        setDrilldownTotalCount(updated.total_count || 0);
        setDrilldownTotalBytes(updated.total_bytes || 0);
      }
      setSelectedFilePaths(new Set());
      setCategoryDeleteConfirmOpen(false);
      if (selectedDrive) loadStorageData(selectedDrive);
      loadArchivesAndJournal();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(`Clear operation failed: ${msg}`);
    } finally {
      setIsPerformingFileAction(false);
    }
  };

  const handleExecuteCategoryKeep = async (paths?: string[]) => {
    const targetPaths = paths || Array.from(selectedFilePaths);
    if (targetPaths.length === 0) return;
    setIsPerformingFileAction(true);
    setErrorMsg(null);
    try {
      const res = await systemService.keepStorageFiles(targetPaths, selectedDrive);
      setStatusMsg(`Preserved ${res.count_kept} files. Dismissed from cleanup.`);

      const journalRes = await systemService.listJournal(5);
      if (journalRes.operations && journalRes.operations.length > 0) {
        setLastUndoableJournalId(journalRes.operations[0].id);
      }

      if (drilldownCategory) {
        const updated = await systemService.getCategoryFiles(drilldownCategory, selectedDrive, drilldownSearch);
        setDrilldownFiles(updated.files || []);
        setDrilldownTotalCount(updated.total_count || 0);
        setDrilldownTotalBytes(updated.total_bytes || 0);
      }
      setSelectedFilePaths(new Set());
      if (selectedDrive) loadStorageData(selectedDrive);
      loadArchivesAndJournal();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(`Keep operation failed: ${msg}`);
    } finally {
      setIsPerformingFileAction(false);
    }
  };

  const handleExecuteUndo = async () => {
    if (!lastUndoableJournalId) return;
    setIsPerformingFileAction(true);
    setErrorMsg(null);
    try {
      const res = await systemService.rollbackJournal(lastUndoableJournalId);
      setStatusMsg(`Undo successful: ${res.message}`);
      setLastUndoableJournalId(null);

      if (drilldownCategory) {
        const updated = await systemService.getCategoryFiles(drilldownCategory, selectedDrive, drilldownSearch);
        setDrilldownFiles(updated.files || []);
        setDrilldownTotalCount(updated.total_count || 0);
        setDrilldownTotalBytes(updated.total_bytes || 0);
      }
      if (selectedDrive) loadStorageData(selectedDrive);
      loadArchivesAndJournal();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(`Undo failed: ${msg}`);
    } finally {
      setIsPerformingFileAction(false);
    }
  };

  // Safe Cleanup Handlers
  const handleExecuteSingleClean = async (item: StorageRecommendationItem) => {
    setIsCleaning(true);
    try {
      const res = await systemService.executeCleanup({
        recommendation_ids: [item.id],
        paths: [item.target_path],
        clean_temp_files: item.id === 999901,
        confirmed: true,
      });
      setStatusMsg(res.message);
      setRecommendations((prev) => prev.filter((r) => r.id !== item.id));
      setDeleteConfirmTarget(null);
      if (selectedDrive) loadStorageData(selectedDrive);
      loadArchivesAndJournal();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(`Cleanup failed: ${msg}`);
    } finally {
      setIsCleaning(false);
    }
  };

  const handleCleanSafeTempOnly = async () => {
    setIsCleaning(true);
    try {
      const res = await systemService.executeCleanup({
        clean_temp_files: true,
        confirmed: true,
      });
      setStatusMsg(res.message);
      setRecommendations((prev) => prev.filter((r) => r.id !== 999901));
      if (selectedDrive) loadStorageData(selectedDrive);
      loadArchivesAndJournal();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(`Temp cleanup failed: ${msg}`);
    } finally {
      setIsCleaning(false);
    }
  };

  const handleBatchCleanLowRisk = async () => {
    setIsCleaning(true);
    try {
      const lowRiskItems = recommendations.filter((r) => r.risk_level === "Low");
      const res = await systemService.executeCleanup({
        recommendation_ids: lowRiskItems.map((r) => r.id),
        paths: lowRiskItems.map((r) => r.target_path),
        clean_temp_files: lowRiskItems.some((r) => r.id === 999901),
        confirmed: true,
      });
      setStatusMsg(res.message);
      const lowRiskIds = new Set(lowRiskItems.map((r) => r.id));
      setRecommendations((prev) => prev.filter((r) => !lowRiskIds.has(r.id)));
      setBatchCleanModalOpen(false);
      if (selectedDrive) loadStorageData(selectedDrive);
      loadArchivesAndJournal();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(`Batch cleanup failed: ${msg}`);
    } finally {
      setIsCleaning(false);
    }
  };

  // Continuous monitoring & incremental analysis handlers
  const [isMonitoringAction, setIsMonitoringAction] = useState<boolean>(false);

  const handleRunBaseline = async () => {
    if (!selectedDrive) return;
    setIsMonitoringAction(true);
    setStatusMsg(`Establishing initial storage baseline for ${selectedDrive}...`);
    try {
      const res = await systemService.runBaseline(selectedDrive);
      setStatusMsg(res.message);
      loadStorageData(selectedDrive);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(`Baseline analysis failed: ${msg}`);
    } finally {
      setIsMonitoringAction(false);
    }
  };

  const handleToggleMonitoring = async () => {
    if (!selectedDrive) return;
    setIsMonitoringAction(true);
    try {
      if (analytics?.monitoring_status === "active") {
        const res = await systemService.pauseMonitoring(selectedDrive);
        setStatusMsg(res.message);
      } else {
        const res = await systemService.resumeMonitoring(selectedDrive);
        setStatusMsg(res.message);
      }
      loadStorageData(selectedDrive);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(`Monitoring toggle failed: ${msg}`);
    } finally {
      setIsMonitoringAction(false);
    }
  };

  const handleReconcile = async () => {
    if (!selectedDrive) return;
    setIsMonitoringAction(true);
    setStatusMsg(`Reconciling storage index against filesystem for ${selectedDrive}...`);
    try {
      const res = await systemService.reconcileStorage(selectedDrive);
      setStatusMsg(res.message);
      loadStorageData(selectedDrive);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(`Reconciliation failed: ${msg}`);
    } finally {
      setIsMonitoringAction(false);
    }
  };

  const handleResetBadges = async () => {
    if (!selectedDrive) return;
    try {
      await systemService.resetMonitorBadges(selectedDrive);
      loadStorageData(selectedDrive);
    } catch (err) {
      console.warn("Failed to reset badges:", err);
    }
  };

  // Live laptop disk telemetry (primary capacity available immediately from fast drive enumeration)
  const currentDrive = drives.find((d) => d.drive_letter === selectedDrive) || drives[0] || null;

  const totalCapacity = currentDrive?.total_bytes || analytics?.total_bytes || 0;
  const usedStorage = currentDrive?.used_bytes || analytics?.used_bytes || 0;
  const remainingSpace = currentDrive?.free_bytes || analytics?.free_bytes || 0;
  const duplicateStorage = analytics?.duplicate_bytes || 0;
  const duplicateFilesCount = analytics?.duplicate_files_count || 0;
  const potentiallyUnwanted = analytics?.potentially_unwanted_bytes || 0;
  const potentiallyUnwantedCount = analytics?.potentially_unwanted_count || 0;
  const emptyFilesCount = analytics?.empty_files_count || 0;
  const emptyFoldersCount = analytics?.empty_folders_count || 0;
  const largeFilesCount = analytics?.large_files_count || 0;
  const archiveCandidatesCount = analytics?.archive_candidates_count || 0;
  const archiveCandidatesBytes = analytics?.archive_candidates_bytes || 0;
  const potentialSavings = analytics?.potential_savings_bytes || 0;

  // Filtered recommendations
  const filteredRecommendations = useMemo(() => {
    if (recFilter === "all") return recommendations;
    if (recFilter === "duplicate") return recommendations.filter((r) => r.recommendation_type === "duplicate_file");
    if (recFilter === "installer") return recommendations.filter((r) => r.recommendation_type === "old_installer");
    if (recFilter === "temporary") return recommendations.filter((r) => r.recommendation_type === "temporary_file");
    if (recFilter === "large") return recommendations.filter((r) => r.recommendation_type === "large_file");
    return recommendations;
  }, [recommendations, recFilter]);

  const categories = analytics?.category_distribution || {};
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
      {/* Top Banner & Drive Selector */}
      <div className="bg-surface-50 border border-surface-300 rounded-2xl p-6 shadow-sm flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary-100 text-primary-800 text-xs font-semibold border border-primary-200 mb-3 shadow-2xs">
            <Sparkles className="w-3.5 h-3.5 text-primary-600" />
            <span>Storage Overview &amp; Management • Zero Double-Counting Guarantee</span>
          </div>
          <h2 className="text-2xl font-bold text-text-main tracking-tight">
            Storage Overview
          </h2>
          <p className="text-text-muted text-xs sm:text-sm mt-1 max-w-2xl leading-relaxed">
            Multi-dimensional storage health, deduplication analysis, safe cleanup recommendations, and lossless archiving.
          </p>
        </div>

        {/* Drive selector & controls */}
        <div className="flex flex-wrap items-center gap-3">
          {drives.length > 0 && (
            <select
              value={selectedDrive}
              onChange={(e) => setSelectedDrive(e.target.value)}
              className="px-3 py-2 rounded-xl bg-surface-100 border border-surface-300 text-xs font-semibold text-text-main focus:outline-hidden"
            >
              {drives.map((d) => (
                <option key={d.drive_letter} value={d.drive_letter}>
                  {d.drive_letter} ({d.volume_name || "Drive"})
                </option>
              ))}
            </select>
          )}

          <button
            onClick={handleRefreshDrives}
            disabled={isLoading}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-100 hover:bg-surface-200 text-text-main text-xs font-semibold border border-surface-300 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-primary-600 ${isLoading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Messages */}
      {statusMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{statusMsg}</span>
          </div>
          <button onClick={() => setStatusMsg(null)} className="text-emerald-600 font-bold cursor-pointer ml-3">✕</button>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2">
            <FileWarning className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="text-rose-500 font-bold cursor-pointer ml-3">✕</button>
        </div>
      )}

      {/* CONTINUOUS MONITORING & INCREMENTAL INTELLIGENCE BAR */}
      <div className="bg-surface-50 border border-surface-300 rounded-2xl p-4 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div
            className={`w-3.5 h-3.5 rounded-full shrink-0 ${
              analytics?.monitoring_status === "active"
                ? "bg-emerald-500 shadow-sm shadow-emerald-400 animate-pulse"
                : analytics?.monitoring_status === "reconciling"
                ? "bg-purple-500 animate-spin"
                : analytics?.monitoring_status === "paused"
                ? "bg-amber-400"
                : "bg-neutral-400"
            }`}
          />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-text-main">
                {analytics?.baseline_status === "completed"
                  ? analytics?.monitoring_status === "active"
                    ? "Continuous Filesystem Monitoring: Active"
                    : `Monitoring: ${analytics?.monitoring_status === "paused" ? "Paused" : analytics?.monitoring_status}`
                  : "Initial Baseline Required"}
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded bg-surface-200 text-text-muted border border-surface-300 font-mono font-semibold">
                {analytics?.total_indexed
                  ? `${analytics.total_indexed.toLocaleString()} files indexed`
                  : "0 files indexed"}
              </span>
              {(Boolean(analytics?.new_duplicates_detected) ||
                Boolean(analytics?.new_empty_detected) ||
                Boolean(analytics?.new_large_detected)) && (
                <button
                  onClick={handleResetBadges}
                  className="text-[10px] font-semibold text-primary-600 hover:underline cursor-pointer ml-1"
                >
                  Mark changes seen
                </button>
              )}
            </div>
            <p className="text-[11px] text-text-muted mt-0.5">
              {analytics?.last_reconciled_at
                ? `Last reconciled: ${new Date(analytics.last_reconciled_at).toLocaleTimeString()} • Real-time event tracking active`
                : "Continuous incremental analysis active • No full drive re-scan required"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap self-end md:self-center">
          {analytics?.baseline_status !== "completed" ? (
            <button
              onClick={handleRunBaseline}
              disabled={isMonitoringAction}
              className="px-3.5 py-1.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Zap className={`w-3.5 h-3.5 ${isMonitoringAction ? "animate-spin" : ""}`} />
              <span>{isMonitoringAction ? "Analyzing..." : "Establish Baseline"}</span>
            </button>
          ) : (
            <>
              <button
                onClick={handleToggleMonitoring}
                disabled={isMonitoringAction}
                className="px-3 py-1.5 rounded-xl bg-surface-200 hover:bg-surface-300 text-text-main text-xs font-semibold border border-surface-300 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                title={analytics?.monitoring_status === "active" ? "Pause change watcher" : "Resume change watcher"}
              >
                {analytics?.monitoring_status === "active" ? (
                  <>
                    <Pause className="w-3 h-3 text-amber-600" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3 text-emerald-600" />
                    <span>Resume</span>
                  </>
                )}
              </button>

              <button
                onClick={handleReconcile}
                disabled={isMonitoringAction}
                className="px-3 py-1.5 rounded-xl bg-surface-200 hover:bg-surface-300 text-text-main text-xs font-semibold border border-surface-300 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                title="Fast metadata comparison of filesystem against index to reconcile missed changes"
              >
                <RotateCcw className={`w-3 h-3 text-primary-600 ${isMonitoringAction ? "animate-spin" : ""}`} />
                <span>Reconcile</span>
              </button>

              <button
                onClick={handleRunBaseline}
                disabled={isMonitoringAction}
                className="px-3 py-1.5 rounded-xl bg-surface-200 hover:bg-surface-300 text-text-main text-xs font-semibold border border-surface-300 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                title="Rebuild entire baseline index from scratch"
              >
                <RefreshCw className={`w-3 h-3 text-neutral-600 ${isMonitoringAction ? "animate-spin" : ""}`} />
                <span>Rebuild Baseline</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* 4 PRIMARY STORAGE OVERVIEW CARDS */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted flex items-center gap-1.5">
            <HardDrive className="w-3.5 h-3.5 text-primary-600" />
            <span>Storage Overview — {selectedDrive || "System Drive"}</span>
            <span className="text-[10px] text-text-muted font-normal lowercase">({formatBytes(totalCapacity)} total capacity)</span>
          </h3>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-200 text-text-muted border border-surface-300">
            Live disk telemetry
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Used Storage */}
          <div className="bg-surface-50 border border-surface-300 rounded-2xl p-5 shadow-xs flex flex-col justify-between hover:border-primary-300 transition-all">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-text-muted uppercase tracking-wider">Used Storage</span>
              <div className="w-8 h-8 rounded-xl bg-primary-100 flex items-center justify-center text-primary-700">
                <HardDrive className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold text-text-main tracking-tight font-mono">
                {formatBytes(usedStorage)}
              </div>
              <div className="flex items-center justify-between text-xs mt-2 pt-2 border-t border-surface-200 text-text-muted">
                <span>{Math.round((usedStorage / totalCapacity) * 100)}% of total drive</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-primary-100 text-primary-700 uppercase">
                  In Use
                </span>
              </div>
            </div>
          </div>

          {/* Card 2: Remaining Space */}
          <div className="bg-surface-50 border border-surface-300 rounded-2xl p-5 shadow-xs flex flex-col justify-between hover:border-primary-300 transition-all">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-text-muted uppercase tracking-wider">Remaining Space</span>
              <div className="w-8 h-8 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-700">
                <ShieldCheck className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold text-emerald-700 tracking-tight font-mono">
                {formatBytes(remainingSpace)}
              </div>
              <div className="flex items-center justify-between text-xs mt-2 pt-2 border-t border-surface-200 text-text-muted">
                <span>Available for write</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 uppercase">
                  Free
                </span>
              </div>
            </div>
          </div>

          {/* Card 3: Duplicate Storage */}
          <div
            onClick={() => openCategoryDrilldown("Duplicates")}
            className="bg-surface-50 border border-surface-300 rounded-2xl p-5 shadow-xs flex flex-col justify-between hover:border-indigo-400 hover:shadow-md transition-all cursor-pointer group active:scale-[0.99]"
            title="Click to view and manage duplicate files"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-text-muted uppercase tracking-wider group-hover:text-indigo-700 transition-colors">Duplicate Storage</span>
              <div className="flex items-center gap-1.5">
                {Boolean(analytics?.new_duplicates_detected && analytics.new_duplicates_detected > 0) && (
                  <span className="px-1.5 py-0.5 rounded-full bg-indigo-600 text-white text-[9px] font-bold animate-pulse">
                    +{analytics?.new_duplicates_detected} new
                  </span>
                )}
                <div className="w-8 h-8 rounded-xl bg-indigo-100 flex items-center justify-center text-indigo-700 group-hover:scale-110 transition-transform">
                  <Copy className="w-4 h-4" />
                </div>
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold text-indigo-700 tracking-tight font-mono">
                {formatBytes(duplicateStorage)}
              </div>
              <div className="flex items-center justify-between text-xs mt-2 pt-2 border-t border-surface-200 text-text-muted">
                <span>{duplicateFilesCount} redundant files</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 uppercase flex items-center gap-1 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                  View Files →
                </span>
              </div>
            </div>
          </div>

          {/* Card 4: Potentially Unwanted */}
          <div
            onClick={() => openCategoryDrilldown("Unnecessary Files")}
            className="bg-surface-50 border border-surface-300 rounded-2xl p-5 shadow-xs flex flex-col justify-between hover:border-amber-400 hover:shadow-md transition-all cursor-pointer group active:scale-[0.99]"
            title="Click to view and manage temporary and unwanted clutter"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-text-muted uppercase tracking-wider group-hover:text-amber-700 transition-colors">Potentially Unwanted</span>
              <div className="w-8 h-8 rounded-xl bg-amber-100 flex items-center justify-center text-amber-700 group-hover:scale-110 transition-transform">
                <FileX className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold text-amber-700 tracking-tight font-mono">
                {formatBytes(potentiallyUnwanted)}
              </div>
              <div className="flex items-center justify-between text-xs mt-2 pt-2 border-t border-surface-200 text-text-muted">
                <span>{potentiallyUnwantedCount} old installers &amp; logs</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 uppercase flex items-center gap-1 group-hover:bg-amber-600 group-hover:text-white transition-colors">
                  View Files →
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 5 DEEP INFORMATION CARDS */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-primary-600" />
            <span>Additional Storage Intelligence</span>
          </h3>
          <span className="text-[10px] text-text-muted">
            Strict deduplication • Zero double-counting
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {/* 1. Empty Files & Folders */}
          <div
            onClick={() => openCategoryDrilldown("Empty Items")}
            className="bg-surface-50 border border-surface-200 rounded-xl p-4 shadow-2xs hover:border-stone-400 hover:shadow-md transition-all cursor-pointer group active:scale-[0.99]"
            title="Click to view and clean empty files and directories"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold text-text-muted uppercase group-hover:text-stone-700 transition-colors">Empty Items</span>
              <div className="flex items-center gap-1.5">
                {Boolean(analytics?.new_empty_detected && analytics.new_empty_detected > 0) && (
                  <span className="px-1.5 py-0.5 rounded-full bg-stone-600 text-white text-[9px] font-bold">
                    +{analytics?.new_empty_detected}
                  </span>
                )}
                <FileText className="w-3.5 h-3.5 text-stone-500 group-hover:scale-110 transition-transform" />
              </div>
            </div>
            <div className="text-lg font-bold text-text-main font-mono">
              {emptyFilesCount + emptyFoldersCount}
            </div>
            <div className="text-[10px] text-text-muted mt-1 pt-1.5 border-t border-surface-200 flex justify-between items-center">
              <span>{emptyFilesCount} files · {emptyFoldersCount} folders</span>
              <span className="text-stone-600 font-semibold group-hover:underline">View →</span>
            </div>
          </div>

          {/* 2. Potentially Unnecessary Files */}
          <div
            onClick={() => openCategoryDrilldown("Unnecessary Files")}
            className="bg-surface-50 border border-surface-200 rounded-xl p-4 shadow-2xs hover:border-amber-400 hover:shadow-md transition-all cursor-pointer group active:scale-[0.99]"
            title="Click to view temporary files, installers, and logs"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold text-text-muted uppercase group-hover:text-amber-700 transition-colors">Unnecessary Files</span>
              <Trash2 className="w-3.5 h-3.5 text-amber-600 group-hover:scale-110 transition-transform" />
            </div>
            <div className="text-lg font-bold text-amber-700 font-mono">
              {formatBytes(potentiallyUnwanted)}
            </div>
            <div className="text-[10px] text-text-muted mt-1 pt-1.5 border-t border-surface-200 flex justify-between items-center">
              <span>{potentiallyUnwantedCount} installers, temp &amp; logs</span>
              <span className="text-amber-700 font-semibold group-hover:underline">View →</span>
            </div>
          </div>

          {/* 3. Large Files & Folders */}
          <div
            onClick={() => openCategoryDrilldown("Large Assets")}
            className="bg-surface-50 border border-surface-200 rounded-xl p-4 shadow-2xs hover:border-purple-400 hover:shadow-md transition-all cursor-pointer group active:scale-[0.99]"
            title="Click to view largest individual files (> 50 MB)"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold text-text-muted uppercase group-hover:text-purple-700 transition-colors">Large Assets</span>
              <div className="flex items-center gap-1.5">
                {Boolean(analytics?.new_large_detected && analytics.new_large_detected > 0) && (
                  <span className="px-1.5 py-0.5 rounded-full bg-purple-600 text-white text-[9px] font-bold">
                    +{analytics?.new_large_detected}
                  </span>
                )}
                <HardDrive className="w-3.5 h-3.5 text-primary-600 group-hover:scale-110 transition-transform" />
              </div>
            </div>
            <div className="text-lg font-bold text-text-main font-mono">
              {largeFilesCount} Assets
            </div>
            <div className="text-[10px] text-text-muted mt-1 pt-1.5 border-t border-surface-200 flex justify-between items-center">
              <span>Individual files &gt; 50 MB</span>
              <span className="text-purple-700 font-semibold group-hover:underline">View →</span>
            </div>
          </div>

          {/* 4. Archive Candidates */}
          <div
            onClick={() => openCategoryDrilldown("Archive Candidates")}
            className="bg-surface-50 border border-surface-200 rounded-xl p-4 shadow-2xs hover:border-stone-400 hover:shadow-md transition-all cursor-pointer group active:scale-[0.99]"
            title="Click to view dormant files ready for lossless ZIP archiving"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold text-text-muted uppercase group-hover:text-stone-700 transition-colors">Archive Candidates</span>
              <Archive className="w-3.5 h-3.5 text-stone-600 group-hover:scale-110 transition-transform" />
            </div>
            <div className="text-lg font-bold text-text-main font-mono">
              {formatBytes(archiveCandidatesBytes)}
            </div>
            <div className="text-[10px] text-text-muted mt-1 pt-1.5 border-t border-surface-200 flex justify-between items-center">
              <span>{archiveCandidatesCount} dormant items ready for ZIP</span>
              <span className="text-stone-700 font-semibold group-hover:underline">View →</span>
            </div>
          </div>

          {/* 5. Potential Storage Savings */}
          <div
            onClick={() => openCategoryDrilldown("Duplicates")}
            className="bg-emerald-50/70 border border-emerald-300 rounded-xl p-4 shadow-2xs hover:border-emerald-400 hover:shadow-md transition-all cursor-pointer group active:scale-[0.99]"
            title="Click to view reclaimable files"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-emerald-900 uppercase group-hover:text-emerald-950 transition-colors">Potential Savings</span>
              <Sparkles className="w-3.5 h-3.5 text-emerald-600 group-hover:scale-110 transition-transform" />
            </div>
            <div className="text-lg font-bold text-emerald-800 font-mono">
              {formatBytes(potentialSavings)}
            </div>
            <div className="text-[10px] text-emerald-800/80 mt-1 pt-1.5 border-t border-emerald-200 flex justify-between items-center">
              <span>Duplicates + Unwanted (clean sum)</span>
              <span className="text-emerald-900 font-semibold group-hover:underline">View →</span>
            </div>
          </div>
        </div>
      </div>

      {/* POLICY INVARIANT NOTICE */}
      <div className="p-3.5 bg-surface-100 border border-surface-200 rounded-xl flex items-start gap-2.5 text-xs text-text-muted shadow-2xs">
        <Info className="w-4 h-4 text-primary-600 shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <strong className="text-text-main font-semibold">Integrity Rule: </strong>
          Duplicate storage and potentially reclaimable storage are calculated without double-counting.
          A recommendation is an estimated optimization opportunity, not confirmed reclaimable space.
          FileMind never deletes or relocates files automatically; every action requires explicit confirmation.
        </div>
      </div>

      {/* TABS NAVIGATION */}
      <div className="border-b border-surface-200 flex items-center justify-between">
        <div className="flex gap-2">
          <button
            onClick={() => setActiveTab("overview")}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === "overview"
                ? "border-primary-600 text-primary-800 bg-primary-50/50"
                : "border-transparent text-text-muted hover:text-text-main"
            }`}
          >
            <PieChart className="w-4 h-4" />
            <span>Category Distribution</span>
          </button>
          <button
            onClick={() => setActiveTab("recommendations")}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === "recommendations"
                ? "border-primary-600 text-primary-800 bg-primary-50/50"
                : "border-transparent text-text-muted hover:text-text-main"
            }`}
          >
            <FileWarning className="w-4 h-4" />
            <span>Cleanup Suggestions</span>
            {recommendations.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-primary-100 text-primary-800 border border-primary-200">
                {recommendations.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab("largest_files")}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === "largest_files"
                ? "border-primary-600 text-primary-800 bg-primary-50/50"
                : "border-transparent text-text-muted hover:text-text-main"
            }`}
          >
            <HardDrive className="w-4 h-4" />
            <span>Largest Files</span>
          </button>
          <button
            onClick={() => setActiveTab("archives")}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === "archives"
                ? "border-primary-600 text-primary-800 bg-primary-50/50"
                : "border-transparent text-text-muted hover:text-text-main"
            }`}
          >
            <Archive className="w-4 h-4" />
            <span>ZIP Archives</span>
            {archives.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-surface-200 text-text-main">
                {archives.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab("journal")}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === "journal"
                ? "border-primary-600 text-primary-800 bg-primary-50/50"
                : "border-transparent text-text-muted hover:text-text-main"
            }`}
          >
            <History className="w-4 h-4" />
            <span>Operations Journal</span>
          </button>
        </div>
      </div>

      {/* TAB 1: CATEGORY DISTRIBUTION */}
      {activeTab === "overview" && (
        <div className="bg-surface-50 border border-surface-300 rounded-2xl p-6 shadow-xs space-y-6">
          <div>
            <h4 className="text-sm font-bold text-text-main flex items-center gap-2">
              <PieChart className="w-4 h-4 text-primary-600" />
              <span>Drive Content Breakdown</span>
            </h4>
            <p className="text-xs text-text-muted mt-1">
              Visual allocation of storage by file classification type.
            </p>
          </div>

          {categoryTotalBytes === 0 ? (
            <div className="py-8 text-center text-xs text-text-muted bg-surface-100 rounded-xl border border-surface-200">
              No scanned files indexed for category distribution yet. Run a disk scan in File Explorer to visualize content categories.
            </div>
          ) : (
            <>
              {/* Color bar */}
              <div className="w-full h-3 rounded-full bg-surface-200 flex overflow-hidden shadow-inner">
                {Object.entries(categories).map(([cat, bytes]) => {
                  const pct = categoryTotalBytes > 0 ? (bytes / categoryTotalBytes) * 100 : 0;
                  if (pct < 0.5) return null;
                  return (
                    <div
                      key={cat}
                      className={`h-full ${categoryColors[cat] || "bg-neutral-400"} transition-all duration-300`}
                      style={{ width: `${pct}%` }}
                      title={`${cat}: ${formatBytes(bytes)} (${pct.toFixed(1)}%)`}
                    />
                  );
                })}
              </div>

              {/* Categories Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {Object.entries(categories).map(([cat, bytes]) => {
                  const pct = categoryTotalBytes > 0 ? ((bytes / categoryTotalBytes) * 100).toFixed(1) : "0.0";
                  return (
                    <div
                      key={cat}
                      onClick={() => openCategoryDrilldown(cat)}
                      className="p-3 bg-surface-100 rounded-xl border border-surface-200 hover:border-primary-400 hover:shadow-sm transition-all cursor-pointer group active:scale-[0.99]"
                      title={`Click to view and manage all ${cat} files`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2">
                          <span className={`w-2.5 h-2.5 rounded-full ${categoryColors[cat] || "bg-neutral-400"}`} />
                          <span className="text-xs font-semibold text-text-main group-hover:text-primary-700 transition-colors">{cat}</span>
                        </div>
                        <span className="text-[10px] text-text-muted opacity-0 group-hover:opacity-100 transition-opacity">→</span>
                      </div>
                      <div className="text-sm font-bold text-text-main font-mono">{formatBytes(bytes)}</div>
                      <div className="text-[10px] text-text-muted mt-0.5">{pct}% of scanned data</div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: CLEANUP RECOMMENDATIONS */}
      {activeTab === "recommendations" && (
        <div className="space-y-4">
          {/* Smart Storage Clearing Suggestions Banner */}
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-5 shadow-xs">
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="p-2.5 bg-emerald-100 text-emerald-800 rounded-xl mt-0.5 shrink-0 border border-emerald-200">
                  <Zap className="w-5 h-5 text-emerald-700" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-emerald-950 flex items-center gap-2">
                    <span>Intelligent Suggestions to Clear Storage</span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 bg-emerald-200/80 text-emerald-800 rounded-full border border-emerald-300">
                      Zero Double-Counting Guaranteed
                    </span>
                  </h4>
                  <p className="text-xs text-emerald-800 mt-1 max-w-2xl leading-relaxed">
                    Safely clean redundant duplicates, purge expired system temporary caches, and compress inactive projects. Every action verifies checksums, preserves the original primary file, and records to the Audit Journal.
                  </p>

                  <div className="flex flex-wrap items-center gap-3 mt-3 text-[11px] text-emerald-900 font-medium">
                    <span className="flex items-center gap-1.5 bg-white/80 px-2.5 py-1 rounded-lg border border-emerald-200">
                      <Copy className="w-3.5 h-3.5 text-primary-600" />
                      <span>{recommendations.filter((r) => r.recommendation_type === "duplicate_file").length} Duplicates Flagged</span>
                    </span>
                    <span className="flex items-center gap-1.5 bg-white/80 px-2.5 py-1 rounded-lg border border-emerald-200">
                      <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                      <span>{recommendations.filter((r) => r.recommendation_type === "temporary_file" || r.recommendation_type === "empty_file").length} Safe Clutter Items</span>
                    </span>
                    <span className="flex items-center gap-1.5 bg-white/80 px-2.5 py-1 rounded-lg border border-emerald-200">
                      <Archive className="w-3.5 h-3.5 text-stone-600" />
                      <span>{recommendations.filter((r) => r.recommendation_type === "large_file").length} Archive Candidates</span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0 w-full lg:w-auto">
                <button
                  disabled={isCleaning}
                  onClick={handleCleanSafeTempOnly}
                  className="px-3.5 py-2 bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Zap className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Purge Safe Temp Files</span>
                </button>

                {recommendations.some((r) => r.risk_level === "Low") && (
                  <button
                    disabled={isCleaning}
                    onClick={() => setBatchCleanModalOpen(true)}
                    className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <CheckCheck className="w-4 h-4" />
                    <span>Clean All Low-Risk Safe Items</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="bg-surface-50 border border-surface-300 rounded-2xl shadow-xs overflow-hidden space-y-0">
            <div className="p-5 border-b border-surface-200 bg-surface-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h4 className="text-sm font-bold text-text-main flex items-center gap-2">
                  <FileWarning className="w-4 h-4 text-accent-600" />
                  <span>Space Optimization Recommendations</span>
                </h4>
                <p className="text-xs text-text-muted mt-0.5">
                  Targeted opportunities to reclaim space: duplicate files, obsolete installers, and temporary caches.
                </p>
              </div>

              {/* Filter buttons */}
              <div className="flex items-center gap-1.5 bg-surface-200 p-1 rounded-xl text-xs">
                <button
                  onClick={() => setRecFilter("all")}
                  className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                    recFilter === "all" ? "bg-white text-text-main shadow-2xs" : "text-text-muted hover:text-text-main"
                  }`}
                >
                  All ({recommendations.length})
                </button>
                <button
                  onClick={() => setRecFilter("duplicate")}
                  className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                    recFilter === "duplicate" ? "bg-white text-text-main shadow-2xs" : "text-text-muted hover:text-text-main"
                  }`}
                >
                  Duplicates
                </button>
                <button
                  onClick={() => setRecFilter("installer")}
                  className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                    recFilter === "installer" ? "bg-white text-text-main shadow-2xs" : "text-text-muted hover:text-text-main"
                  }`}
                >
                  Installers
                </button>
                <button
                  onClick={() => setRecFilter("temporary")}
                  className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                    recFilter === "temporary" ? "bg-white text-text-main shadow-2xs" : "text-text-muted hover:text-text-main"
                  }`}
                >
                  Temporary
                </button>
                <button
                  onClick={() => setRecFilter("large")}
                  className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                    recFilter === "large" ? "bg-white text-text-main shadow-2xs" : "text-text-muted hover:text-text-main"
                  }`}
                >
                  Large Files
                </button>
              </div>
            </div>

            <div className="divide-y divide-surface-200 text-xs">
              {filteredRecommendations.length === 0 ? (
                <div className="p-12 text-center text-text-muted text-xs space-y-2">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                  <p className="font-semibold text-text-main">No recommendations pending in this filter category</p>
                  <p className="text-[11px]">Your storage is well-maintained and free from redundant items.</p>
                </div>
              ) : (
                filteredRecommendations.map((rec) => (
                  <div key={rec.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between hover:bg-surface-100 transition-colors gap-4">
                    <div className="space-y-1 max-w-2xl min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-text-main">{rec.description}</span>
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${
                            rec.risk_level === "Low"
                              ? "bg-emerald-100 text-emerald-800"
                              : rec.risk_level === "Medium"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          {rec.risk_level} Risk
                        </span>
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-surface-200 text-text-muted uppercase">
                          {rec.recommendation_type.replace(/_/g, " ")}
                        </span>
                      </div>
                      <p className="text-[11px] text-text-muted font-mono truncate">{rec.target_path}</p>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-mono font-bold text-text-main mr-2">{formatBytes(rec.size_bytes)}</span>

                      {/* Archive Action */}
                      <button
                        onClick={() => {
                          setArchiveSourcePath(rec.target_path);
                          setArchiveNameInput(`${rec.target_path.split(/[\\/]/).pop()}_archive.zip`);
                          setActiveTab("archives");
                        }}
                        className="px-3 py-1.5 rounded-xl bg-surface-200 hover:bg-primary-600 hover:text-white text-text-main font-semibold text-xs transition-colors cursor-pointer flex items-center gap-1"
                      >
                        <FolderArchive className="w-3.5 h-3.5" />
                        <span>Archive</span>
                      </button>

                      {/* Delete action */}
                      <button
                        onClick={() => setDeleteConfirmTarget(rec)}
                        className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-xs transition-colors cursor-pointer flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Clean</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: LARGEST FILES */}
      {activeTab === "largest_files" && (
        <div className="bg-surface-50 border border-surface-300 rounded-2xl shadow-xs overflow-hidden">
          <div className="p-4 border-b border-surface-200 bg-surface-100 flex items-center justify-between">
            <div>
              <h4 className="text-sm font-bold text-text-main flex items-center gap-2">
                <FileWarning className="w-4 h-4 text-primary-600" />
                <span>Largest Detected Files ({analytics?.largest_files.length || 0})</span>
              </h4>
              <p className="text-xs text-text-muted">High-density assets sorted by byte footprint</p>
            </div>
          </div>

          <div className="divide-y divide-surface-200 text-xs">
            {(!analytics || analytics.largest_files.length === 0) ? (
              <div className="p-8 text-center text-text-muted">
                No large files recorded on this volume yet. Run a disk scan to discover assets.
              </div>
            ) : (
              analytics.largest_files.map((file, i) => (
                <div key={i} className="p-4 flex items-center justify-between hover:bg-surface-100 transition-colors">
                  <div className="space-y-0.5 max-w-xl min-w-0">
                    <p className="font-bold text-text-main truncate">{file.name}</p>
                    <p className="text-[11px] text-text-muted font-mono truncate">{file.path}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="px-2 py-0.5 text-[10px] font-mono rounded bg-surface-200 text-text-muted">
                      {file.category}
                    </span>
                    <span className="font-mono font-bold text-text-main">{formatBytes(file.size_bytes)}</span>
                    <button
                      onClick={() => {
                        setArchiveSourcePath(file.path);
                        setArchiveNameInput(`${file.name}.zip`);
                        setActiveTab("archives");
                      }}
                      className="px-2.5 py-1 text-xs rounded-lg bg-surface-200 hover:bg-primary-600 hover:text-white transition-colors cursor-pointer"
                    >
                      Archive
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: ARCHIVES */}
      {activeTab === "archives" && (
        <div className="space-y-6">
          {/* Create Archive Form */}
          <div className="bg-surface-50 border border-surface-300 rounded-2xl p-6 shadow-xs">
            <h4 className="text-sm font-bold text-text-main flex items-center gap-2 mb-2">
              <FolderArchive className="w-4 h-4 text-primary-600" />
              <span>Create Verified Lossless ZIP Archive</span>
            </h4>
            <p className="text-xs text-text-muted mb-4">
              Compress dormant project folders or historical datasets into verified standard ZIP archives with SHA-256 integrity validation.
            </p>

            <form onSubmit={handleCreateArchive} className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-text-main mb-1">Source Path (Folder or File)</label>
                  <input
                    type="text"
                    value={archiveSourcePath}
                    onChange={(e) => setArchiveSourcePath(e.target.value)}
                    placeholder="e.g. C:\Users\sanji\Projects\LegacyData"
                    className="w-full px-3 py-2 bg-surface-100 border border-surface-300 rounded-xl text-xs text-text-main focus:outline-hidden focus:border-primary-500 font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-text-main mb-1">Archive Output Name</label>
                  <input
                    type="text"
                    value={archiveNameInput}
                    onChange={(e) => setArchiveNameInput(e.target.value)}
                    placeholder="e.g. legacy_data_2026.zip"
                    className="w-full px-3 py-2 bg-surface-100 border border-surface-300 rounded-xl text-xs text-text-main focus:outline-hidden focus:border-primary-500 font-mono"
                    required
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={isArchiving}
                  className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isArchiving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <PackageCheck className="w-3.5 h-3.5" />}
                  <span>{isArchiving ? "Compressing & Verifying..." : "Create Verified Archive"}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Existing Archives List */}
          <div className="bg-surface-50 border border-surface-300 rounded-2xl shadow-xs overflow-hidden">
            <div className="p-4 border-b border-surface-200 bg-surface-100 flex items-center justify-between">
              <h4 className="text-sm font-bold text-text-main flex items-center gap-2">
                <Archive className="w-4 h-4 text-primary-600" />
                <span>Existing Verified Archives ({archives.length})</span>
              </h4>
            </div>

            <div className="divide-y divide-surface-200 text-xs">
              {archives.length === 0 ? (
                <div className="p-8 text-center text-text-muted">
                  No archives created yet. Use the tool above to archive inactive projects and reclaim disk space.
                </div>
              ) : (
                archives.map((arch) => (
                  <div key={arch.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-surface-100 transition-colors">
                    <div className="space-y-1 max-w-xl min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-text-main">{arch.name}</span>
                        {arch.is_verified && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-100 text-emerald-800 uppercase flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3 text-emerald-600" />
                            <span>SHA-256 Verified</span>
                          </span>
                        )}
                        <span className="text-[10px] font-mono text-text-muted px-1.5 py-0.5 bg-surface-200 rounded">
                          {arch.compression_ratio}
                        </span>
                      </div>
                      <p className="text-[11px] text-text-muted font-mono truncate">{arch.archive_path}</p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right text-[11px]">
                        <span className="font-bold font-mono text-text-main">{formatBytes(arch.archive_size_bytes)}</span>
                        <div className="text-text-muted text-[10px]">from {formatBytes(arch.original_size_bytes)}</div>
                      </div>

                      <button
                        onClick={() => handleRestoreArchive(arch.id)}
                        className="px-3 py-1.5 rounded-xl bg-surface-200 hover:bg-primary-600 hover:text-white text-text-main font-semibold text-xs transition-colors cursor-pointer flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restore</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: JOURNAL */}
      {activeTab === "journal" && (
        <div className="bg-surface-50 border border-surface-300 rounded-2xl shadow-xs overflow-hidden">
          <div className="p-4 border-b border-surface-200 bg-surface-100 flex items-center justify-between">
            <div>
              <h4 className="text-sm font-bold text-text-main flex items-center gap-2">
                <History className="w-4 h-4 text-primary-600" />
                <span>File Operation Audit Journal ({journal.length})</span>
              </h4>
              <p className="text-xs text-text-muted">
                Persistent trace of all move, copy, and archive actions with 1-click rollback support.
              </p>
            </div>
          </div>

          <div className="divide-y divide-surface-200 text-xs">
            {journal.length === 0 ? (
              <div className="p-8 text-center text-text-muted">
                No recorded operations in this journal session yet.
              </div>
            ) : (
              journal.map((item) => (
                <div key={item.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-surface-100 transition-colors">
                  <div className="space-y-1 max-w-xl min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-text-main uppercase font-mono text-[11px]">
                        {item.operation_type.replace(/_/g, " ")}
                      </span>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${
                          item.status === "completed"
                            ? "bg-emerald-100 text-emerald-800"
                            : item.status === "reverted"
                            ? "bg-stone-200 text-stone-700"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {item.status}
                      </span>
                      <span className="text-[10px] text-text-muted font-mono">
                        {new Date(item.executed_at).toLocaleString()}
                      </span>
                    </div>

                    <div className="text-[11px] text-text-muted font-mono space-y-0.5">
                      <div className="truncate">Source: {item.source_path}</div>
                      {item.destination_path && <div className="truncate text-text-main">Dest: {item.destination_path}</div>}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {item.status === "completed" && item.operation_type.includes("move") && (
                      <button
                        onClick={() => handleRollbackJournal(item.id)}
                        className="px-3 py-1.5 rounded-xl bg-surface-200 hover:bg-rose-600 hover:text-white text-text-main font-semibold text-xs transition-colors cursor-pointer flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Rollback</span>
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteConfirmTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="bg-surface-50 border border-rose-300 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 text-rose-600">
              <Trash2 className="w-6 h-6 shrink-0" />
              <h3 className="text-base font-bold text-text-main">Confirm Clean Up</h3>
            </div>

            <div className="text-xs text-text-muted space-y-2 bg-surface-100 p-3.5 rounded-xl border border-surface-200">
              <p>
                Are you sure you want to clean up this file?
              </p>
              <p className="font-mono text-rose-700 break-all font-semibold">
                {deleteConfirmTarget.target_path}
              </p>
              <p className="text-[11px]">
                Size: {formatBytes(deleteConfirmTarget.size_bytes)} · Risk: {deleteConfirmTarget.risk_level}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                disabled={isCleaning}
                onClick={() => setDeleteConfirmTarget(null)}
                className="px-3.5 py-1.5 bg-surface-200 hover:bg-surface-300 text-text-main rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                disabled={isCleaning}
                onClick={() => handleExecuteSingleClean(deleteConfirmTarget)}
                className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs disabled:opacity-50"
              >
                {isCleaning ? "Cleaning..." : "Confirm Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BATCH CLEAN LOW-RISK MODAL */}
      {batchCleanModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="bg-surface-50 border border-emerald-300 rounded-2xl p-6 max-w-lg w-full shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 text-emerald-700">
              <CheckCheck className="w-6 h-6 shrink-0" />
              <div>
                <h3 className="text-base font-bold text-text-main">Confirm Clean All Low-Risk Items</h3>
                <p className="text-xs text-text-muted">Safe cleanup of redundant duplicates, temporary caches, and empty items.</p>
              </div>
            </div>

            <div className="text-xs text-text-muted space-y-2.5 bg-surface-100 p-4 rounded-xl border border-surface-200 max-h-60 overflow-y-auto">
              <div className="font-semibold text-text-main flex justify-between">
                <span>Items to be cleaned:</span>
                <span className="text-emerald-700 font-bold">
                  {recommendations.filter((r) => r.risk_level === "Low").length} items
                </span>
              </div>
              <ul className="space-y-1.5 font-mono text-[11px] text-text-main">
                {recommendations
                  .filter((r) => r.risk_level === "Low")
                  .slice(0, 10)
                  .map((r) => (
                    <li key={r.id} className="flex justify-between items-center bg-surface-50 p-1.5 rounded border border-surface-200">
                      <span className="truncate max-w-[280px]">{r.description}</span>
                      <span className="font-bold text-emerald-700 shrink-0 ml-2">{formatBytes(r.size_bytes)}</span>
                    </li>
                  ))}
              </ul>
              {recommendations.filter((r) => r.risk_level === "Low").length > 10 && (
                <p className="text-[10px] text-text-muted text-center italic">
                  + {recommendations.filter((r) => r.risk_level === "Low").length - 10} more safe items
                </p>
              )}
              <div className="pt-2 border-t border-surface-200 text-[11px] text-text-muted flex justify-between">
                <span>Total space to be reclaimed:</span>
                <span className="font-bold text-emerald-800 font-mono text-xs">
                  {formatBytes(
                    recommendations
                      .filter((r) => r.risk_level === "Low")
                      .reduce((acc, r) => acc + r.size_bytes, 0)
                  )}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                disabled={isCleaning}
                onClick={() => setBatchCleanModalOpen(false)}
                className="px-3.5 py-1.5 bg-surface-200 hover:bg-surface-300 text-text-main rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                disabled={isCleaning}
                onClick={handleBatchCleanLowRisk}
                className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs disabled:opacity-50 flex items-center gap-1.5"
              >
                {isCleaning ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCheck className="w-3.5 h-3.5" />}
                <span>{isCleaning ? "Cleaning..." : "Confirm Batch Clean"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CATEGORY DRILLDOWN DRAWER / MODAL */}
      {drilldownCategory && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/60 backdrop-blur-xs">
          <div className="bg-surface-50 border-l border-surface-300 w-full max-w-4xl h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-200">
            {/* Header */}
            <div className="p-5 border-b border-surface-300 flex items-center justify-between bg-surface-100">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-primary-100 text-primary-800 rounded-xl">
                  <Layers className="w-5 h-5 text-primary-700" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-text-main flex items-center gap-2">
                    <span>{drilldownCategory}</span>
                    <span className="text-xs px-2 py-0.5 rounded-md bg-surface-200 text-text-muted font-mono font-medium">
                      {selectedDrive}
                    </span>
                  </h3>
                  <p className="text-xs text-text-muted">
                    {drilldownTotalCount} items · {formatBytes(drilldownTotalBytes)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => openCategoryDrilldown(drilldownCategory)}
                  disabled={drilldownLoading}
                  className="p-2 rounded-xl bg-surface-200 hover:bg-surface-300 text-text-muted hover:text-text-main transition-colors cursor-pointer"
                  title="Refresh list"
                >
                  <RefreshCw className={`w-4 h-4 ${drilldownLoading ? "animate-spin" : ""}`} />
                </button>
                <button
                  onClick={() => {
                    setDrilldownCategory(null);
                    setSelectedFilePaths(new Set());
                  }}
                  className="p-2 rounded-xl bg-surface-200 hover:bg-surface-300 text-text-muted hover:text-text-main transition-colors cursor-pointer"
                  title="Close drawer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Search & Bulk Action Bar */}
            <div className="p-4 border-b border-surface-200 bg-surface-50 space-y-3">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                {/* Search */}
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-text-muted absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={drilldownSearch}
                    onChange={(e) => handleSearchCategoryFiles(e.target.value)}
                    placeholder="Search by file name or extension..."
                    className="w-full text-xs pl-9 pr-3 py-2 bg-surface-100 border border-surface-300 rounded-xl text-text-main placeholder-text-muted focus:outline-hidden focus:border-primary-600"
                  />
                </div>

                {/* Actions: Clear, Keep, Undo */}
                <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                  {/* Keep Selected */}
                  <button
                    disabled={selectedFilePaths.size === 0 || isPerformingFileAction}
                    onClick={() => handleExecuteCategoryKeep()}
                    className="px-3 py-1.5 bg-surface-200 hover:bg-emerald-50 hover:text-emerald-700 text-text-main rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    title="Mark selected as kept (dismiss duplicate/unwanted classification)"
                  >
                    <BookmarkCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Keep Selected ({selectedFilePaths.size})</span>
                  </button>

                  {/* Clear Selected */}
                  <button
                    disabled={selectedFilePaths.size === 0 || isPerformingFileAction}
                    onClick={() => setCategoryDeleteConfirmOpen(true)}
                    className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shadow-xs"
                    title="Safely move selected files to trash"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear Selected ({selectedFilePaths.size})</span>
                  </button>

                  {/* Undo Button */}
                  {lastUndoableJournalId && (
                    <button
                      disabled={isPerformingFileAction}
                      onClick={handleExecuteUndo}
                      className="px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs animate-in fade-in"
                      title="Undo the last file action"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Undo</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Safeguards Warning Banner if protected or project files selected */}
              {Array.from(selectedFilePaths).some((p) => {
                const f = drilldownFiles.find((item) => item.canonical_path === p);
                return f?.is_project_file || f?.is_protected;
              }) && (
                <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl flex items-center gap-2 text-xs text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    <strong>Safeguard Active:</strong> One or more selected files belong to active software projects or protected directories. Destructive unconfirmed deletion is guarded.
                  </span>
                </div>
              )}
            </div>

            {/* File Table */}
            <div className="flex-1 overflow-y-auto">
              {drilldownLoading ? (
                <div className="py-20 flex flex-col items-center justify-center gap-3 text-text-muted">
                  <RefreshCw className="w-6 h-6 animate-spin text-primary-600" />
                  <span className="text-xs">Querying indexed category entries...</span>
                </div>
              ) : drilldownFiles.length === 0 ? (
                <div className="py-20 text-center text-xs text-text-muted">
                  No files found matching category &quot;{drilldownCategory}&quot;.
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-100 text-text-muted sticky top-0 border-b border-surface-200 z-10">
                    <tr>
                      <th className="p-3 w-10 text-center">
                        <button
                          onClick={handleToggleSelectAll}
                          className="text-text-muted hover:text-text-main cursor-pointer"
                        >
                          {selectedFilePaths.size === drilldownFiles.length && drilldownFiles.length > 0 ? (
                            <CheckSquare className="w-4 h-4 text-primary-600" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </th>
                      <th className="p-3 font-semibold text-text-main">File Name</th>
                      <th className="p-3 font-semibold text-text-main">Path</th>
                      <th className="p-3 font-semibold text-text-main text-right">Size</th>
                      <th className="p-3 font-semibold text-text-main text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-200">
                    {drilldownFiles.map((f) => {
                      const isSelected = selectedFilePaths.has(f.canonical_path);
                      return (
                        <tr
                          key={f.id}
                          className={`hover:bg-surface-100 transition-colors ${
                            isSelected ? "bg-primary-50/50" : ""
                          }`}
                        >
                          <td className="p-3 text-center">
                            <button
                              onClick={() => handleToggleSelectFile(f.canonical_path)}
                              className="text-text-muted hover:text-text-main cursor-pointer"
                            >
                              {isSelected ? (
                                <CheckSquare className="w-4 h-4 text-primary-600" />
                              ) : (
                                <Square className="w-4 h-4" />
                              )}
                            </button>
                          </td>
                          <td className="p-3">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-text-main truncate max-w-[220px]" title={f.name}>
                                {f.name}
                              </span>
                              {f.is_project_file && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold border border-amber-300">
                                  Project
                                </span>
                              )}
                              {f.is_protected && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-bold border border-rose-300">
                                  Protected
                                </span>
                              )}
                              {f.duplicate_group && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 font-bold">
                                  Duplicate
                                </span>
                              )}
                              {f.is_empty && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-stone-200 text-stone-700 font-bold">
                                  Empty
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-3 text-text-muted font-mono text-[11px] truncate max-w-[280px]" title={f.canonical_path}>
                            {f.canonical_path}
                          </td>
                          <td className="p-3 text-right font-mono font-bold text-text-main">
                            {formatBytes(f.size_bytes)}
                          </td>
                          <td className="p-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => handleExecuteCategoryKeep([f.canonical_path])}
                                className="p-1.5 rounded-lg bg-surface-200 hover:bg-emerald-100 hover:text-emerald-800 text-text-muted transition-colors cursor-pointer"
                                title="Keep this file"
                              >
                                <BookmarkCheck className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => {
                                  setSelectedFilePaths(new Set([f.canonical_path]));
                                  setCategoryDeleteConfirmOpen(true);
                                }}
                                className="p-1.5 rounded-lg bg-surface-200 hover:bg-rose-100 hover:text-rose-800 text-text-muted transition-colors cursor-pointer"
                                title="Clear this file"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {/* Footer Summary */}
            <div className="p-3.5 border-t border-surface-200 bg-surface-100 flex items-center justify-between text-xs text-text-muted">
              <span>
                {selectedFilePaths.size} of {drilldownFiles.length} files selected
              </span>
              <span className="font-mono font-semibold text-text-main">
                Total: {formatBytes(
                  drilldownFiles
                    .filter((f) => selectedFilePaths.has(f.canonical_path))
                    .reduce((acc, f) => acc + f.size_bytes, 0)
                )}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM CLEAR CATEGORY FILES MODAL */}
      {categoryDeleteConfirmOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="bg-surface-50 border border-rose-300 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 text-rose-600">
              <Trash2 className="w-6 h-6 shrink-0" />
              <div>
                <h3 className="text-base font-bold text-text-main">Safe Cleanup Confirmation</h3>
                <p className="text-xs text-text-muted">
                  Selected files will be moved to safe quarantine trash (.filemind_trash) and can be reverted via Undo.
                </p>
              </div>
            </div>

            <div className="text-xs text-text-muted space-y-1.5 bg-surface-100 p-3 rounded-xl border border-surface-200">
              <p className="font-semibold text-text-main">
                Files to be cleared: {selectedFilePaths.size} items
              </p>
              <p className="text-[11px]">
                Total space reclaimed:{" "}
                <span className="font-bold text-emerald-700">
                  {formatBytes(
                    drilldownFiles
                      .filter((f) => selectedFilePaths.has(f.canonical_path))
                      .reduce((acc, f) => acc + f.size_bytes, 0)
                  )}
                </span>
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                disabled={isPerformingFileAction}
                onClick={() => setCategoryDeleteConfirmOpen(false)}
                className="px-3.5 py-1.5 bg-surface-200 hover:bg-surface-300 text-text-main rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                disabled={isPerformingFileAction}
                onClick={handleExecuteCategoryClear}
                className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs disabled:opacity-50 flex items-center gap-1.5"
              >
                {isPerformingFileAction ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>{isPerformingFileAction ? "Clearing..." : "Confirm Clear"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
