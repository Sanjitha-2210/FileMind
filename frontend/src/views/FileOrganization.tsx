import React, { useState, useEffect, useCallback } from "react";
import {
  Sparkles,
  Layers,
  FolderTree,
  CheckCircle,
  XCircle,
  AlertTriangle,
  FolderSync,
  Edit2,
  Trash2,
  Search,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  Database,
  ArrowRight,
  Clock,
  RefreshCw,
  Folder,
  Play,
  Undo2,
  Cpu,
  Boxes,
  Info,
} from "lucide-react";
import {
  organizationService,
  OrganizationPlanSummary,
  OrganizationPlanDetail,
  OrganizationEntryItem,
  OrganizationGroupItem,
  ModelStatusResponse,
  PreviewFolderNode,
} from "../services/organizationService";
import { scannerService, ScanListItem } from "../services/scannerService";
import { FileTypeIcon } from "../components/common/FileTypeIcon";

const CATEGORIES = [
  "all",
  "Documents",
  "Images",
  "Videos",
  "Audio",
  "Archives",
  "Development",
  "College",
  "Personal",
  "Work",
  "Other",
];

export const FileOrganization: React.FC = () => {
  // Scans and Active Plan State
  const [completedScans, setCompletedScans] = useState<ScanListItem[]>([]);
  const [selectedScanId, setSelectedScanId] = useState<string>("");
  const [savedPlans, setSavedPlans] = useState<OrganizationPlanSummary[]>([]);
  const [activePlan, setActivePlan] = useState<OrganizationPlanDetail | null>(null);
  const [planGroups, setPlanGroups] = useState<OrganizationGroupItem[]>([]);
  const [modelStatus, setModelStatus] = useState<ModelStatusResponse | null>(null);

  // Loading & Action states
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [isLoadingEntries, setIsLoadingEntries] = useState<boolean>(false);
  const [isLoadingGroups, setIsLoadingGroups] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Recommendations Table State
  const [entries, setEntries] = useState<OrganizationEntryItem[]>([]);
  const [selectedEntryIds, setSelectedEntryIds] = useState<number[]>([]);
  const [page, setPage] = useState<number>(1);
  const [pageSize] = useState<number>(25);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalEntries, setTotalEntries] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [confidenceFilter, setConfidenceFilter] = useState<string>("all");
  const [conflictFilter, setConflictFilter] = useState<string>("all");
  const [reviewFilter, setReviewFilter] = useState<string>("all");

  // Tab View: Recommendations Table vs Context Groups vs Before/After Tree vs History
  const [activeTab, setActiveTab] = useState<"recommendations" | "groups" | "preview" | "history">("recommendations");
  const [previewData, setPreviewData] = useState<{
    before_tree: PreviewFolderNode[];
    after_tree: PreviewFolderNode[];
  } | null>(null);
  const [previewMode, setPreviewMode] = useState<"after" | "before">("after");

  // Custom Destination Modal / Prompt
  const [editingEntry, setEditingEntry] = useState<OrganizationEntryItem | null>(null);
  const [customDestInput, setCustomDestInput] = useState<string>("");

  // Execution & Rollback states
  const [isExecuting, setIsExecuting] = useState<boolean>(false);
  const [isUndoing, setIsUndoing] = useState<boolean>(false);
  const [showExecuteModal, setShowExecuteModal] = useState<boolean>(false);
  const [dryRunSimulation, setDryRunSimulation] = useState<boolean>(false);

  // 1. Load initial scan sessions and existing plans
  const loadInitialData = useCallback(async () => {
    try {
      // Model & AI status
      organizationService.getModelStatus().then((status) => {
        setModelStatus(status);
      }).catch((err) => {
        console.warn("Could not load AI model status:", err);
      });

      const scanRes = await scannerService.listScans(20);
      const validScans = (scanRes.scans || []).filter(
        (s) => s.status === "completed" || s.status === "completed_with_errors"
      );
      setCompletedScans(validScans);
      if (validScans.length > 0 && !selectedScanId) {
        setSelectedScanId(validScans[0].id);
      }

      const plansRes = await organizationService.listPlans(20);
      setSavedPlans(plansRes || []);
      if (plansRes && plansRes.length > 0 && !activePlan) {
        const firstDetail = await organizationService.getPlan(plansRes[0].id);
        setActivePlan(firstDetail);
      }
    } catch (err) {
      console.warn("Could not load initial scans or plans:", err);
    }
  }, [selectedScanId, activePlan]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  // 2. Load Groups for active plan
  const loadGroups = useCallback(async (planId: string) => {
    setIsLoadingGroups(true);
    try {
      const groups = await organizationService.getPlanGroups(planId);
      setPlanGroups(groups || []);
    } catch (err) {
      console.warn("Failed to load plan groups:", err);
      setPlanGroups([]);
    } finally {
      setIsLoadingGroups(false);
    }
  }, []);

  // 3. Load Entries for active plan
  const loadEntries = useCallback(async (planId: string) => {
    setIsLoadingEntries(true);
    try {
      const res = await organizationService.getEntries(planId, {
        page,
        page_size: pageSize,
        search: searchQuery || undefined,
        category: categoryFilter !== "all" ? categoryFilter : undefined,
        confidence: confidenceFilter !== "all" ? confidenceFilter : undefined,
        conflict_status: conflictFilter !== "all" ? conflictFilter : undefined,
        review_status: reviewFilter !== "all" ? reviewFilter : undefined,
      });
      setEntries(res.items || []);
      setTotalPages(res.total_pages || 1);
      setTotalEntries(res.total || 0);
    } catch (err) {
      console.error("Failed to load plan entries:", err);
    } finally {
      setIsLoadingEntries(false);
    }
  }, [page, pageSize, searchQuery, categoryFilter, confidenceFilter, conflictFilter, reviewFilter]);

  // Load preview tree
  const loadPreview = useCallback(async (planId: string) => {
    try {
      const p = await organizationService.getPreview(planId);
      setPreviewData(p);
    } catch (err) {
      console.error("Failed to load preview:", err);
    }
  }, []);

  useEffect(() => {
    if (activePlan) {
      loadEntries(activePlan.id);
      loadGroups(activePlan.id);
      loadPreview(activePlan.id);
    }
  }, [activePlan, loadEntries, loadGroups, loadPreview]);

  // 3. Trigger New Organization Analysis
  const handleAnalyzeFiles = async () => {
    if (!selectedScanId) {
      setErrorMsg("Please select a completed scan to analyze.");
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsAnalyzing(true);

    try {
      const newPlan = await organizationService.analyzeScan(selectedScanId);
      setActivePlan(newPlan);
      setPage(1);
      setSelectedEntryIds([]);
      setSuccessMsg(`Generated organization plan for ${newPlan.total_files} files.`);
      // Reload plans list
      const updatedPlans = await organizationService.listPlans(20);
      setSavedPlans(updatedPlans || []);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(`Analysis failed: ${msg}`);
    } finally {
      setIsAnalyzing(false);
    }
  };

  // 4. Entry Review Decisions
  const handleUpdateEntryStatus = async (entryId: number, status: string) => {
    if (!activePlan) return;
    try {
      await organizationService.updateEntry(activePlan.id, entryId, { review_status: status });
      loadEntries(activePlan.id);
    } catch (err) {
      console.error("Failed to update status:", err);
    }
  };

  const handleBulkAction = async (action: "approve" | "reject" | "keep_current") => {
    if (!activePlan || selectedEntryIds.length === 0) return;
    try {
      await organizationService.bulkReview(activePlan.id, selectedEntryIds, action);
      setSelectedEntryIds([]);
      loadEntries(activePlan.id);
      setSuccessMsg(`Applied action '${action}' to selected files.`);
    } catch (err) {
      console.error("Failed to bulk update:", err);
    }
  };

  // 5. Custom Destination Save
  const handleSaveCustomDestination = async () => {
    if (!activePlan || !editingEntry) return;
    try {
      await organizationService.updateEntry(activePlan.id, editingEntry.id, {
        custom_destination: customDestInput,
      });
      setEditingEntry(null);
      setCustomDestInput("");
      loadEntries(activePlan.id);
      loadPreview(activePlan.id);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      alert(msg);
    }
  };

  // 6. Plan Level Actions (Approve & Move / Undo / Delete)
  const handleApprovePlan = async () => {
    if (!activePlan) return;
    setIsExecuting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await organizationService.approvePlan(activePlan.id);
      setActivePlan({ ...activePlan, status: "executed" });
      setSuccessMsg(
        `Plan Approved & Executed! Moved ${res.moved_count ?? activePlan.suggested_files} files on your laptop. Click "Undo Plan" anytime to restore them.`
      );
      loadEntries(activePlan.id);
      loadPreview(activePlan.id);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(`Failed to move files: ${msg}`);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleExecuteDirectly = async () => {
    if (!activePlan) return;
    setIsExecuting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await organizationService.executePlan(activePlan.id, false);
      setActivePlan({ ...activePlan, status: "executed" });
      setSuccessMsg(
        `Successfully moved ${res.moved_count} files on your laptop! Click "Undo Plan" anytime to restore them.`
      );
      loadEntries(activePlan.id);
      loadPreview(activePlan.id);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(`Execution failed: ${msg}`);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleExecutePlan = async () => {
    if (!activePlan) return;
    setIsExecuting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await organizationService.executePlan(activePlan.id, dryRunSimulation);
      setShowExecuteModal(false);
      if (dryRunSimulation) {
        setSuccessMsg(res.message);
      } else {
        setActivePlan({ ...activePlan, status: "executed" });
        setSuccessMsg(`Success! ${res.moved_count} files moved into organized folders. (Undo is available)`);
        loadEntries(activePlan.id);
        loadPreview(activePlan.id);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(`Execution failed: ${msg}`);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleUndoPlan = async () => {
    if (!activePlan) return;
    if (!window.confirm("Are you sure you want to revert this plan and restore all files to their original locations?")) {
      return;
    }
    setIsUndoing(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await organizationService.undoPlan(activePlan.id);
      setActivePlan({ ...activePlan, status: "reverted" });
      setSuccessMsg(`Undo successful! ${res.total_reverted} files restored back to original paths.`);
      loadEntries(activePlan.id);
      loadPreview(activePlan.id);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(`Undo failed: ${msg}`);
    } finally {
      setIsUndoing(false);
    }
  };

  const handleDeletePlan = async (planId: string) => {
    if (!window.confirm("Are you sure you want to delete this saved plan? Source files will not be touched.")) {
      return;
    }
    try {
      await organizationService.deletePlan(planId);
      const remaining = savedPlans.filter((p) => p.id !== planId);
      setSavedPlans(remaining);
      if (activePlan?.id === planId) {
        if (remaining.length > 0) {
          const first = await organizationService.getPlan(remaining[0].id);
          setActivePlan(first);
        } else {
          setActivePlan(null);
          setEntries([]);
          setPreviewData(null);
        }
      }
      setSuccessMsg("Organization plan deleted successfully.");
    } catch (err) {
      console.error("Failed to delete plan:", err);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 select-none">
      {/* Header Banner */}
      <div className="bg-surface-50 border border-surface-300 rounded-2xl p-6 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary-100 text-primary-700 text-xs font-semibold border border-primary-200">
              <Sparkles className="w-3.5 h-3.5 text-primary-600" />
              <span>Intelligent File Organization • Active Filesystem Engine</span>
            </div>
            {modelStatus && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-100 text-text-muted text-xs font-medium border border-surface-300">
                <Cpu className="w-3.5 h-3.5 text-primary-600" />
                <span>
                  {modelStatus.embedding_engine} ({modelStatus.dimensions}D) • {modelStatus.ollama_available ? "Ollama Active" : "Ollama Standby"}
                </span>
              </div>
            )}
          </div>
          <h2 className="text-xl font-bold text-text-main tracking-tight">Intelligent File Organization</h2>
          <p className="text-text-muted text-xs sm:text-sm mt-1">
            Context-aware clustering preserves your personal collections &amp; project hierarchies without blind extension scattering.
          </p>
        </div>

        {/* Safety Shield */}
        <div className="bg-surface-100 border border-surface-300 px-4 py-3 rounded-xl text-xs space-y-1 max-w-xs shrink-0">
          <div className="flex items-center gap-1.5 text-primary-800 font-bold">
            <Undo2 className="w-4 h-4 text-primary-600" />
            <span>Safe File Movement with 1-Click Undo</span>
          </div>
          <p className="text-[11px] text-text-muted leading-tight">
            Files are moved into category folders on your laptop upon your approval. Revert them anytime with 1-click Undo.
          </p>
        </div>
      </div>

      {/* Messages */}
      {errorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs flex items-center justify-between">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="text-red-500 hover:text-red-700 font-bold">
            ✕
          </button>
        </div>
      )}
      {successMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs flex items-center justify-between">
          <span>{successMsg}</span>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-600 hover:text-emerald-800 font-bold">
            ✕
          </button>
        </div>
      )}

      {/* Scan Selector & Engine Control Bar */}
      <div className="bg-white border border-surface-300 rounded-2xl p-5 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3 w-full md:w-auto flex-1">
          <Database className="w-5 h-5 text-primary-600 shrink-0" />
          <div className="flex-1">
            <label className="text-[11px] font-bold uppercase text-text-muted block mb-1">
              Select Scanned Inventory Source
            </label>
            <select
              value={selectedScanId}
              onChange={(e) => setSelectedScanId(e.target.value)}
              disabled={isAnalyzing}
              className="w-full bg-surface-100 border border-surface-300 text-text-main text-xs rounded-lg px-3 py-2 outline-none focus:border-primary-500"
            >
              {completedScans.length === 0 ? (
                <option value="">No completed scans available (Scan a folder in File Explorer first)</option>
              ) : (
                completedScans.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.root_path} ({s.total_files} files) • {new Date(s.started_at).toLocaleString()}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto justify-end">
          <button
            onClick={handleAnalyzeFiles}
            disabled={isAnalyzing || completedScans.length === 0}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
          >
            <FolderSync className={`w-4 h-4 ${isAnalyzing ? "animate-spin" : ""}`} />
            <span>{isAnalyzing ? "Analyzing File Context..." : "Analyze Files"}</span>
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      {activePlan && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="bg-surface-50 border border-surface-300 rounded-xl p-3.5 shadow-2xs">
            <span className="text-[10px] font-bold uppercase text-text-muted block">Total Analyzed</span>
            <span className="text-xl font-bold text-text-main mt-0.5 block">{activePlan.total_files}</span>
            <span className="text-[10px] text-text-muted">Files in inventory</span>
          </div>
          <div className="bg-surface-50 border border-surface-300 rounded-xl p-3.5 shadow-2xs">
            <span className="text-[10px] font-bold uppercase text-primary-700 block">Suggested Reorg</span>
            <span className="text-xl font-bold text-primary-800 mt-0.5 block">{activePlan.suggested_files}</span>
            <span className="text-[10px] text-primary-700 font-medium">Categorized</span>
          </div>
          <div className="bg-surface-50 border border-surface-300 rounded-xl p-3.5 shadow-2xs">
            <span className="text-[10px] font-bold uppercase text-text-muted block">Already Clean</span>
            <span className="text-xl font-bold text-text-main mt-0.5 block">{activePlan.unchanged_files}</span>
            <span className="text-[10px] text-text-muted">In place</span>
          </div>
          <div className="bg-surface-50 border border-surface-300 rounded-xl p-3.5 shadow-2xs">
            <span className="text-[10px] font-bold uppercase text-amber-700 block">Requires Review</span>
            <span className="text-xl font-bold text-amber-800 mt-0.5 block">
              {activePlan.confidence_distribution["Low"] || 0}
            </span>
            <span className="text-[10px] text-amber-700 font-medium">Low confidence</span>
          </div>
          <div className="bg-surface-50 border border-surface-300 rounded-xl p-3.5 shadow-2xs">
            <span className="text-[10px] font-bold uppercase text-red-700 block">Conflicts</span>
            <span className="text-xl font-bold text-red-800 mt-0.5 block">{activePlan.conflict_count}</span>
            <span className="text-[10px] text-red-700 font-medium">Potential collisions</span>
          </div>
        </div>
      )}

      {/* Main Tab Switcher */}
      <div className="flex items-center justify-between border-b border-surface-300 pb-2">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab("recommendations")}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === "recommendations"
                ? "bg-primary-600 text-white shadow-xs"
                : "text-text-muted hover:text-text-main hover:bg-surface-200"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Organization Recommendations</span>
          </button>
          <button
            onClick={() => setActiveTab("groups")}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === "groups"
                ? "bg-primary-600 text-white shadow-xs"
                : "text-text-muted hover:text-text-main hover:bg-surface-200"
            }`}
          >
            <Boxes className="w-3.5 h-3.5" />
            <span>Context Groups ({planGroups.length})</span>
          </button>
          <button
            onClick={() => setActiveTab("preview")}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === "preview"
                ? "bg-primary-600 text-white shadow-xs"
                : "text-text-muted hover:text-text-main hover:bg-surface-200"
            }`}
          >
            <FolderTree className="w-3.5 h-3.5" />
            <span>Before &amp; After Preview</span>
          </button>
          <button
            onClick={() => setActiveTab("history")}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === "history"
                ? "bg-primary-600 text-white shadow-xs"
                : "text-text-muted hover:text-text-main hover:bg-surface-200"
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Plan History ({savedPlans.length})</span>
          </button>
        </div>

        {activePlan && (
          <div className="flex items-center gap-2">
            <span
              className={`text-[11px] font-mono uppercase px-2 py-0.5 rounded font-bold ${
                activePlan.status === "approved"
                  ? "bg-emerald-100 text-emerald-800"
                  : activePlan.status === "executed"
                  ? "bg-primary-100 text-primary-800"
                  : activePlan.status === "reverted"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-surface-200 text-text-muted"
              }`}
            >
              Plan: {activePlan.status}
            </span>

            {/* If Draft, allow approval & move */}
            {activePlan.status === "draft" && (
              <button
                onClick={handleApprovePlan}
                disabled={isExecuting}
                className="flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {isExecuting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Moving Files...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-3.5 h-3.5" />
                    <span>Approve & Move Files</span>
                  </>
                )}
              </button>
            )}

            {/* If Approved, allow Move Files to Approved Paths Now */}
            {activePlan.status === "approved" && (
              <button
                onClick={handleExecuteDirectly}
                disabled={isExecuting}
                className="flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {isExecuting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Moving Files to Approved Paths...</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Move Files to Approved Paths</span>
                  </>
                )}
              </button>
            )}

            {/* If Executed, show prominent Undo Plan (Restore Files) button */}
            {activePlan.status === "executed" && (
              <button
                onClick={handleUndoPlan}
                disabled={isUndoing}
                className="flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>{isUndoing ? "Restoring Files..." : "Undo Plan (Restore Files to Old Path)"}</span>
              </button>
            )}

            {/* If Reverted, allow Re-apply */}
            {activePlan.status === "reverted" && (
              <button
                onClick={handleExecuteDirectly}
                disabled={isExecuting}
                className="flex items-center gap-1.5 px-3.5 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-xs font-semibold shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {isExecuting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Moving Files...</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Re-apply Plan (Move Files)</span>
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </div>

      {/* TAB 1: RECOMMENDATIONS TABLE */}
      {activeTab === "recommendations" && (
        <div className="bg-white border border-surface-300 rounded-2xl shadow-xs overflow-hidden">
          {/* Filter & Search Bar */}
          <div className="p-4 border-b border-surface-200 bg-surface-50 flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Filter by filename or relative path..."
                  className="w-full pl-8 pr-3 py-1.5 bg-white border border-surface-300 rounded-lg text-xs outline-none focus:border-primary-500"
                />
              </div>

              {/* Confidence filter */}
              <select
                value={confidenceFilter}
                onChange={(e) => {
                  setConfidenceFilter(e.target.value);
                  setPage(1);
                }}
                className="bg-white border border-surface-300 rounded-lg text-xs px-2.5 py-1.5 text-text-main outline-none"
              >
                <option value="all">All Confidence</option>
                <option value="High">High Confidence</option>
                <option value="Medium">Medium Confidence</option>
                <option value="Low">Low Confidence</option>
              </select>

              {/* Conflict filter */}
              <select
                value={conflictFilter}
                onChange={(e) => {
                  setConflictFilter(e.target.value);
                  setPage(1);
                }}
                className="bg-white border border-surface-300 rounded-lg text-xs px-2.5 py-1.5 text-text-main outline-none"
              >
                <option value="all">All Conflicts</option>
                <option value="no_conflict">No Conflicts</option>
                <option value="duplicate_destination">Duplicate Dest</option>
                <option value="existing_file">Existing File</option>
              </select>

              {/* Review status filter */}
              <select
                value={reviewFilter}
                onChange={(e) => {
                  setReviewFilter(e.target.value);
                  setPage(1);
                }}
                className="bg-white border border-surface-300 rounded-lg text-xs px-2.5 py-1.5 text-text-main outline-none"
              >
                <option value="all">All Status</option>
                <option value="pending">Pending Review</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
                <option value="keep_current">Keep Current</option>
                <option value="custom">Custom Destination</option>
              </select>
            </div>

            {/* Category pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <SlidersHorizontal className="w-3.5 h-3.5 text-text-muted mr-1 shrink-0" />
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => {
                    setCategoryFilter(cat);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    categoryFilter === cat
                      ? "bg-primary-600 text-white shadow-2xs"
                      : "bg-surface-100 text-text-muted hover:text-text-main hover:bg-surface-200"
                  }`}
                >
                  {cat === "all" ? "All Categories" : cat}
                </button>
              ))}
            </div>

            {/* Bulk Action Controls */}
            {selectedEntryIds.length > 0 && (
              <div className="flex items-center justify-between bg-primary-50 border border-primary-200 p-2 rounded-lg text-xs">
                <span className="font-semibold text-primary-800">
                  {selectedEntryIds.length} recommendation(s) selected
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleBulkAction("approve")}
                    className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-semibold cursor-pointer"
                  >
                    Approve Selected
                  </button>
                  <button
                    onClick={() => handleBulkAction("keep_current")}
                    className="px-2.5 py-1 bg-surface-200 hover:bg-surface-300 text-text-main rounded text-[11px] font-semibold cursor-pointer"
                  >
                    Keep in Place
                  </button>
                  <button
                    onClick={() => handleBulkAction("reject")}
                    className="px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white rounded text-[11px] font-semibold cursor-pointer"
                  >
                    Reject Selected
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            {isLoadingEntries ? (
              <div className="flex flex-col items-center justify-center h-48 text-text-muted">
                <RefreshCw className="w-6 h-6 animate-spin text-primary-600 mb-2" />
                <span className="text-xs">Loading recommendations...</span>
              </div>
            ) : entries.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-48 text-text-muted">
                <Layers className="w-10 h-10 text-surface-300 mb-2" />
                <span className="text-xs font-semibold text-text-main">No Recommendations Found</span>
                <span className="text-[11px] text-text-muted mt-0.5">
                  {activePlan ? "No entries match the current filter." : "Click 'Analyze Files' to generate a plan."}
                </span>
              </div>
            ) : (
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-surface-100 text-text-muted sticky top-0 border-b border-surface-200">
                  <tr>
                    <th className="py-2.5 px-3 w-8">
                      <input
                        type="checkbox"
                        checked={selectedEntryIds.length === entries.length && entries.length > 0}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedEntryIds(entries.map((item) => item.id));
                          } else {
                            setSelectedEntryIds([]);
                          }
                        }}
                      />
                    </th>
                    <th className="py-2.5 px-3 font-semibold">File & Current Location</th>
                    <th className="py-2.5 px-3 font-semibold">Suggested Destination</th>
                    <th className="py-2.5 px-3 font-semibold">Category</th>
                    <th className="py-2.5 px-3 font-semibold">Confidence</th>
                    <th className="py-2.5 px-3 font-semibold">Status / Conflict</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-200">
                  {entries.map((item) => {
                    const isSelected = selectedEntryIds.includes(item.id);
                    const isCustom = item.review_status === "custom";

                    return (
                      <tr
                        key={item.id}
                        className={`hover:bg-primary-50/40 transition-colors ${
                          isSelected ? "bg-primary-100/50" : ""
                        }`}
                      >
                        <td className="py-2.5 px-3">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedEntryIds((prev) => [...prev, item.id]);
                              } else {
                                setSelectedEntryIds((prev) => prev.filter((id) => id !== item.id));
                              }
                            }}
                          />
                        </td>
                        <td className="py-2.5 px-3 max-w-xs truncate">
                          <div className="flex items-center gap-2">
                            <FileTypeIcon type={item.original_path.split(".").pop() || ""} className="w-4 h-4 shrink-0" />
                            <div className="truncate">
                              <span className="font-semibold text-text-main truncate block">
                                {item.original_path.split(/[\\/]/).pop()}
                              </span>
                              <span className="text-[10px] text-text-muted font-mono truncate block">
                                {item.original_path}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 max-w-sm">
                          <div className="flex items-center gap-1.5 text-primary-800 font-mono text-[11px] truncate">
                            <ArrowRight className="w-3 h-3 text-primary-500 shrink-0" />
                            <span className="truncate">{item.proposed_path}</span>
                            {isCustom && (
                              <span className="text-[9px] bg-amber-100 text-amber-800 px-1 rounded uppercase font-bold">
                                Custom
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-text-muted truncate block mt-0.5">
                            {item.reason}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-surface-100 text-text-main border border-surface-200">
                            {item.category}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              item.confidence === "High"
                                ? "bg-emerald-100 text-emerald-800"
                                : item.confidence === "Medium"
                                ? "bg-blue-100 text-blue-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {item.confidence}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {item.conflict_status !== "no_conflict" ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-red-700 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded">
                              <AlertTriangle className="w-3 h-3" />
                              <span>{item.conflict_status.replace(/_/g, " ")}</span>
                            </span>
                          ) : item.review_status === "approved" ? (
                            <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-1.5 py-0.5 rounded">
                              Approved
                            </span>
                          ) : item.review_status === "rejected" ? (
                            <span className="text-[10px] text-red-700 font-bold bg-red-50 px-1.5 py-0.5 rounded">
                              Rejected
                            </span>
                          ) : item.review_status === "keep_current" ? (
                            <span className="text-[10px] text-text-muted font-bold bg-surface-100 px-1.5 py-0.5 rounded">
                              Keep in place
                            </span>
                          ) : (
                            <span className="text-[10px] text-text-muted italic">Pending</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => {
                                setEditingEntry(item);
                                setCustomDestInput(item.custom_destination || item.proposed_path);
                              }}
                              className="p-1 hover:bg-surface-200 rounded text-text-muted hover:text-text-main transition-colors cursor-pointer"
                              title="Edit destination path"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleUpdateEntryStatus(item.id, "approved")}
                              className="p-1 hover:bg-emerald-100 rounded text-emerald-600 transition-colors cursor-pointer"
                              title="Approve recommendation"
                            >
                              <CheckCircle className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleUpdateEntryStatus(item.id, "rejected")}
                              className="p-1 hover:bg-red-100 rounded text-red-600 transition-colors cursor-pointer"
                              title="Reject recommendation"
                            >
                              <XCircle className="w-3.5 h-3.5" />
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

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="p-3 border-t border-surface-200 bg-surface-50 flex items-center justify-between text-xs text-text-muted">
              <span>
                Showing page {page} of {totalPages} ({totalEntries} recommendations)
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="p-1 rounded hover:bg-surface-200 disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="p-1 rounded hover:bg-surface-200 disabled:opacity-40"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CONTEXT GROUPS */}
      {activeTab === "groups" && (
        <div className="bg-white border border-surface-300 rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-surface-200 pb-3">
            <div>
              <h3 className="font-bold text-sm text-text-main">Semantic Context Clusters</h3>
              <p className="text-xs text-text-muted">
                FileMind analyzed multi-signal similarity, directory structures, and filenames to keep related collections together.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-text-muted">
                {planGroups.length} Context Group{planGroups.length === 1 ? "" : "s"} Detected
              </span>
            </div>
          </div>

          {isLoadingGroups ? (
            <div className="flex flex-col items-center justify-center h-48 text-text-muted">
              <RefreshCw className="w-6 h-6 animate-spin text-primary-600 mb-2" />
              <span className="text-xs">Loading context groups...</span>
            </div>
          ) : planGroups.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 text-text-muted">
              <Boxes className="w-10 h-10 text-surface-300 mb-2" />
              <span className="text-xs font-semibold text-text-main">No Context Groups Generated</span>
              <span className="text-[11px] text-text-muted mt-0.5">
                {activePlan ? "All files in this plan are organized individually or loose." : "Generate a plan to see detected context groups."}
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {planGroups.map((group) => {
                const typeLabel = group.group_type
                  .split("_")
                  .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
                  .join(" ");

                return (
                  <div
                    key={group.id}
                    className="bg-surface-50 border border-surface-300 rounded-xl p-4 space-y-3 shadow-2xs hover:border-primary-400 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <Folder className="w-4 h-4 text-primary-600 shrink-0" />
                          <span className="font-bold text-sm text-text-main">{group.name}</span>
                        </div>
                        <span className="text-[11px] font-mono text-text-muted block pl-6">
                          Target: {group.target_folder}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-surface-200 text-text-main border border-surface-300">
                          {typeLabel}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            group.confidence === "High"
                              ? "bg-emerald-100 text-emerald-800"
                              : group.confidence === "Medium"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {group.confidence}
                        </span>
                      </div>
                    </div>

                    <div className="bg-white/80 border border-surface-200 rounded-lg p-2.5 text-xs text-text-main space-y-1">
                      <div className="flex items-center gap-1 text-[11px] font-semibold text-primary-800">
                        <Info className="w-3.5 h-3.5 text-primary-600 shrink-0" />
                        <span>Rationale</span>
                      </div>
                      <p className="text-[11px] text-text-muted leading-relaxed pl-4.5">
                        {group.reason}
                      </p>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-1 border-t border-surface-200 text-text-muted">
                      <span>{group.file_count} associated file{group.file_count === 1 ? "" : "s"}</span>
                      <button
                        onClick={() => {
                          setSearchQuery(group.name);
                          setActiveTab("recommendations");
                        }}
                        className="text-primary-700 hover:text-primary-800 font-semibold cursor-pointer text-[11px]"
                      >
                        View in Table &rarr;
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: BEFORE & AFTER PREVIEW */}
      {activeTab === "preview" && (
        <div className="bg-white border border-surface-300 rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-surface-200 pb-3">
            <div>
              <h3 className="font-bold text-sm text-text-main">Folder Tree Structure Preview</h3>
              <p className="text-xs text-text-muted">
                Compare original scanned directory layout with the proposed organization layout.
              </p>
            </div>
            <div className="flex items-center bg-surface-100 p-1 rounded-xl border border-surface-200 text-xs">
              <button
                onClick={() => setPreviewMode("before")}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                  previewMode === "before"
                    ? "bg-white text-text-main shadow-2xs font-bold"
                    : "text-text-muted hover:text-text-main"
                }`}
              >
                Current Scanned Structure
              </button>
              <button
                onClick={() => setPreviewMode("after")}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                  previewMode === "after"
                    ? "bg-primary-600 text-white shadow-2xs font-bold"
                    : "text-text-muted hover:text-text-main"
                }`}
              >
                Proposed Target Structure
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Tree nodes */}
            {(previewMode === "after" ? previewData?.after_tree : previewData?.before_tree)?.map((node) => (
              <div
                key={node.path}
                className="bg-surface-50 border border-surface-200 rounded-xl p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Folder className={`w-4 h-4 ${previewMode === "after" ? "text-primary-600" : "text-amber-600"}`} />
                    <span className="font-bold text-xs text-text-main">{node.name}</span>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-200 text-text-main">
                    {node.file_count} files
                  </span>
                </div>

                <div className="pl-6 space-y-1 text-xs">
                  {node.files.map((file, idx) => (
                    <div key={idx} className="flex items-center gap-1.5 text-text-muted truncate">
                      <span className="w-1.5 h-1.5 rounded-full bg-surface-300 shrink-0" />
                      <span className="truncate text-[11px] font-mono">{file}</span>
                    </div>
                  ))}
                  {node.file_count > node.files.length && (
                    <span className="text-[10px] text-text-muted italic block pt-1">
                      + {node.file_count - node.files.length} more files
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: PLAN HISTORY */}
      {activeTab === "history" && (
        <div className="bg-white border border-surface-300 rounded-2xl shadow-xs overflow-hidden">
          <div className="p-4 border-b border-surface-200 bg-surface-50 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase text-text-muted">Saved Organization Plans</h3>
            <button
              onClick={loadInitialData}
              className="p-1 hover:bg-surface-200 rounded text-text-muted transition-colors"
              title="Refresh plans"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-surface-200">
            {savedPlans.length === 0 ? (
              <div className="p-8 text-center text-text-muted text-xs">
                No organization plans saved yet. Select a scan and click "Analyze Files".
              </div>
            ) : (
              savedPlans.map((plan) => (
                <div
                  key={plan.id}
                  className="p-4 flex items-center justify-between hover:bg-surface-50 transition-colors"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-text-main">{plan.root_path}</span>
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold uppercase ${
                          plan.status === "approved"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-surface-200 text-text-muted"
                        }`}
                      >
                        {plan.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-text-muted">
                      <span>{plan.total_files} files analyzed</span>
                      <span>•</span>
                      <span className="text-primary-700 font-semibold">{plan.suggested_files} recommended</span>
                      <span>•</span>
                      <span>Created {new Date(plan.created_at).toLocaleString()}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={async () => {
                        const detail = await organizationService.getPlan(plan.id);
                        setActivePlan(detail);
                        setActiveTab("recommendations");
                      }}
                      className="px-3 py-1.5 bg-surface-200 hover:bg-primary-600 hover:text-white rounded-lg text-xs font-semibold text-text-main transition-colors cursor-pointer"
                    >
                      Open Plan
                    </button>
                    <button
                      onClick={() => handleDeletePlan(plan.id)}
                      className="p-1.5 text-text-muted hover:text-red-600 transition-colors cursor-pointer"
                      title="Delete Plan Record"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* CUSTOM DESTINATION EDIT MODAL */}
      {editingEntry && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 border border-surface-300">
            <div>
              <h3 className="font-bold text-sm text-text-main">Custom Destination Folder</h3>
              <p className="text-xs text-text-muted mt-1">
                Specify a customized relative path inside the scan root for{" "}
                <span className="font-semibold text-text-main">{editingEntry.original_path}</span>.
              </p>
            </div>

            <div>
              <label className="text-[11px] font-bold uppercase text-text-muted block mb-1">
                Relative Destination Path
              </label>
              <input
                type="text"
                value={customDestInput}
                onChange={(e) => setCustomDestInput(e.target.value)}
                placeholder="e.g. Work/Finance/Invoices/file.pdf"
                className="w-full px-3 py-2 border border-surface-300 rounded-lg text-xs font-mono outline-none focus:border-primary-500"
              />
              <span className="text-[10px] text-text-muted block mt-1">
                Must remain strictly within scan root: {activePlan?.root_path}
              </span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-surface-200">
              <button
                onClick={() => setEditingEntry(null)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-text-muted hover:bg-surface-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveCustomDestination}
                className="px-4 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-xs font-semibold shadow-xs cursor-pointer"
              >
                Save Custom Path
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EXECUTION CONFIRMATION MODAL */}
      {showExecuteModal && activePlan && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-surface-300 shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-surface-200 bg-surface-50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-primary-100 text-primary-700 rounded-lg">
                  <Play className="w-4 h-4 fill-current" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-text-main">Execute Organization Plan</h3>
                  <p className="text-[11px] text-text-muted">Move approved files into organized categories</p>
                </div>
              </div>
              <button
                onClick={() => setShowExecuteModal(false)}
                className="text-text-muted hover:text-text-main text-xs p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="bg-surface-50 border border-surface-200 rounded-xl p-3.5 space-y-2 text-xs">
                <div className="flex justify-between text-text-muted">
                  <span>Target Root:</span>
                  <span className="font-mono text-text-main truncate max-w-[200px]" title={activePlan.root_path}>
                    {activePlan.root_path}
                  </span>
                </div>
                <div className="flex justify-between text-text-muted">
                  <span>Files to Move:</span>
                  <span className="font-bold text-primary-700">{activePlan.suggested_files} files</span>
                </div>
                <div className="flex justify-between text-text-muted">
                  <span>Unchanged (In Place):</span>
                  <span className="text-text-main">{activePlan.unchanged_files} files</span>
                </div>
              </div>

              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold">Local Filesystem Action</p>
                  <p className="text-[11px] leading-relaxed text-amber-700">
                    FileMind will create category directories (e.g., Documents\, Images\) and safely move approved files. 
                    A 1-click Undo option will be available to restore files back to their exact original locations.
                  </p>
                </div>
              </div>

              {/* Dry-run Toggle */}
              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-surface-200 hover:bg-surface-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={dryRunSimulation}
                  onChange={(e) => setDryRunSimulation(e.target.checked)}
                  className="rounded text-primary-600 focus:ring-primary-500 w-4 h-4 cursor-pointer"
                />
                <div>
                  <span className="text-xs font-semibold text-text-main block">Dry Run Simulation Only</span>
                  <span className="text-[10px] text-text-muted block">Test move rules without modifying files on disk</span>
                </div>
              </label>
            </div>

            <div className="p-4 bg-surface-50 border-t border-surface-200 flex justify-end gap-2.5">
              <button
                onClick={() => setShowExecuteModal(false)}
                disabled={isExecuting}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-text-muted hover:text-text-main hover:bg-surface-200 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleExecutePlan}
                disabled={isExecuting}
                className="flex items-center gap-2 px-5 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isExecuting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Processing Files...</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{dryRunSimulation ? "Run Simulation" : "Confirm & Move Files"}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
