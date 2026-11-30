import React, { useState, useEffect, useCallback } from "react";
import {
  Boxes,
  FolderTree,
  Folder,
  FileText,
  FileX,
  FolderX,
  ChevronRight,
  ChevronDown,
  ArrowLeft,
  Check,
  Trash2,
  FolderInput,
  AlertCircle,
  RefreshCw,
  Search,
  Sparkles,
  Undo2,
  CheckCircle2,
  Code2,
  Edit3,
} from "lucide-react";
import {
  projectService,
  ProjectsSummaryResponse,
  ProjectStructureResponse,
  ProjectTreeNode,
  OrganizationProposalItem,
  ProjectFindingItem,
} from "../services/projectService";

export const ProjectIntelligence: React.FC = () => {
  // Navigation between the 3 views: 'hub' | 'details' | 'organize'
  const [viewMode, setViewMode] = useState<"hub" | "details" | "organize">("hub");
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  // Data states
  const [summary, setSummary] = useState<ProjectsSummaryResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isDiscovering, setIsDiscovering] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Manual Inspect Input
  const [showInspectInput, setShowInspectInput] = useState<boolean>(false);
  const [manualInspectPath, setManualInspectPath] = useState<string>("");
  const [isInspecting, setIsInspecting] = useState<boolean>(false);

  // Screen 2 (Details) State
  const [projectDetails, setProjectDetails] = useState<ProjectStructureResponse | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState<boolean>(false);
  const [isTreeExpanded, setIsTreeExpanded] = useState<boolean>(true);
  const [selectedFindingId, setSelectedFindingId] = useState<number | null>(null);
  const [actionInProgress, setActionInProgress] = useState<number | null>(null);
  const [deleteConfirmFinding, setDeleteConfirmFinding] = useState<ProjectFindingItem | null>(null);
  const [moveModalFinding, setMoveModalFinding] = useState<ProjectFindingItem | null>(null);
  const [customMoveDir, setCustomMoveDir] = useState<string>("");

  // Screen 3 (Organization) State
  const [proposals, setProposals] = useState<OrganizationProposalItem[]>([]);
  const [centralDir, setCentralDir] = useState<string>("");
  const [isLoadingProposals, setIsLoadingProposals] = useState<boolean>(false);
  const [isApplyingPlan, setIsApplyingPlan] = useState<boolean>(false);
  const [isUndoingPlan, setIsUndoingPlan] = useState<boolean>(false);
  const [isModifyMode, setIsModifyMode] = useState<boolean>(false);
  const [selectedProposalIds, setSelectedProposalIds] = useState<Set<string>>(new Set());

  // 1. Fetch Dashboard Summary
  const loadSummary = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const data = await projectService.getSummary();
      setSummary(data);
      if (data.main_folder_path && !centralDir) {
        setCentralDir(data.main_folder_path);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load project summary";
      setErrorMsg(msg);
    } finally {
      setIsLoading(false);
    }
  }, [centralDir]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  // 2. Discover Projects (Whole-Laptop Scan)
  const handleDiscoverProjects = async () => {
    setIsDiscovering(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await projectService.discoverProjects();
      setSuccessMsg("System-wide project scan completed successfully.");
      await loadSummary();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Discovery scan failed";
      setErrorMsg(msg);
    } finally {
      setIsDiscovering(false);
    }
  };

  // 3. Manual Path Inspection
  const handleManualInspect = async () => {
    if (!manualInspectPath.trim()) return;
    setIsInspecting(true);
    setErrorMsg(null);
    try {
      const res = await projectService.inspectProject(manualInspectPath.trim());
      setSuccessMsg(`Project "${res.name}" inspected successfully.`);
      setManualInspectPath("");
      setShowInspectInput(false);
      await loadSummary();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Manual inspection failed";
      setErrorMsg(msg);
    } finally {
      setIsInspecting(false);
    }
  };

  // 4. Load Project Details (Screen 2)
  const openProjectDetails = async (projectId: string) => {
    setSelectedProjectId(projectId);
    setViewMode("details");
    setIsLoadingDetails(true);
    setErrorMsg(null);
    setSelectedFindingId(null);
    try {
      const details = await projectService.getProjectStructure(projectId);
      setProjectDetails(details);
      if (details.findings && details.findings.length > 0) {
        setSelectedFindingId(details.findings[0].id);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load project structure";
      setErrorMsg(msg);
    } finally {
      setIsLoadingDetails(false);
    }
  };

  // 5. Load Organization Proposals (Screen 3)
  const openOrganizationPage = async () => {
    setViewMode("organize");
    setIsLoadingProposals(true);
    setErrorMsg(null);
    setIsModifyMode(false);
    try {
      const data = await projectService.getOrganizationProposals();
      setCentralDir(data.central_directory);
      setProposals(data.proposals);
      setSelectedProposalIds(new Set(data.proposals.map((p) => p.project_id)));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load organization proposals";
      setErrorMsg(msg);
    } finally {
      setIsLoadingProposals(false);
    }
  };

  // Finding Action Handlers (Keep, Delete, Move)
  const handleExecuteFindingAction = async (
    findingId: number,
    action: "keep" | "delete" | "move",
    destDir?: string
  ) => {
    setActionInProgress(findingId);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await projectService.executeFindingAction(findingId, action, destDir);
      setDeleteConfirmFinding(null);
      setMoveModalFinding(null);
      setCustomMoveDir("");
      setSuccessMsg(res.message);

      // Optimistically update local projectDetails so the item vanishes immediately
      if (projectDetails) {
        const remainingFindings = (projectDetails.findings || []).filter((f) => f.id !== findingId);
        setProjectDetails({
          ...projectDetails,
          findings: remainingFindings,
          findings_count: remainingFindings.length,
          files_count:
            (action === "delete" || action === "move") && projectDetails.files_count > 0
              ? projectDetails.files_count - 1
              : projectDetails.files_count,
        });
        if (selectedFindingId === findingId) {
          setSelectedFindingId(remainingFindings.length > 0 ? remainingFindings[0].id : null);
        }
      }

      // Refresh details from backend in background
      if (selectedProjectId) {
        projectService.getProjectStructure(selectedProjectId).then((details) => {
          setProjectDetails(details);
        });
      }
      loadSummary();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Action failed";
      setErrorMsg(msg);
    } finally {
      setActionInProgress(null);
    }
  };

  // Batch Organization Execution
  const handleAcceptOrganizationPlan = async () => {
    setIsApplyingPlan(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const targetIds = Array.from(selectedProposalIds);
      const res = await projectService.applyBatchOrganization(centralDir, targetIds);
      setSuccessMsg(res.message);
      // Reload proposals and summary
      const updated = await projectService.getOrganizationProposals(centralDir);
      setProposals(updated.proposals);
      setSelectedProposalIds(new Set(updated.proposals.map((p) => p.project_id)));
      loadSummary();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to execute project moves";
      setErrorMsg(msg);
    } finally {
      setIsApplyingPlan(false);
    }
  };

  // Batch Organization Undo
  const handleUndoOrganization = async () => {
    setIsUndoingPlan(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await projectService.undoOrganization();
      setSuccessMsg(res.message);
      const updated = await projectService.getOrganizationProposals(centralDir);
      setProposals(updated.proposals);
      setSelectedProposalIds(new Set(updated.proposals.map((p) => p.project_id)));
      loadSummary();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to undo organization";
      setErrorMsg(msg);
    } finally {
      setIsUndoingPlan(false);
    }
  };

  // Helper for rendering collapsible tree items
  const renderTreeItem = (node: ProjectTreeNode, depth: number = 0) => {
    const isDir = node.is_dir;
    return (
      <div key={node.relative_path || node.name} className="text-xs font-mono">
        <div
          className={`flex items-center gap-2 py-1 px-2 rounded hover:bg-[#1a251e] transition-colors ${
            node.status === "empty"
              ? "text-amber-400 bg-amber-950/20"
              : node.status === "unwanted"
              ? "text-rose-400 bg-rose-950/20"
              : "text-neutral-300"
          }`}
          style={{ paddingLeft: `${depth * 18 + 8}px` }}
        >
          {isDir ? (
            <Folder className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          ) : node.status === "empty" ? (
            <FileX className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          ) : node.name.endsWith(".py") || node.name.endsWith(".ts") || node.name.endsWith(".js") ? (
            <Code2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          ) : (
            <FileText className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
          )}

          <span className="truncate">{node.name}</span>

          {node.status === "empty" && (
            <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30 font-sans ml-2 font-medium">
              Empty
            </span>
          )}
          {node.status === "unwanted" && (
            <span className="text-[10px] px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-400 border border-rose-500/30 font-sans ml-2 font-medium">
              Artifact
            </span>
          )}
        </div>

        {node.children && node.children.length > 0 && (
          <div>
            {node.children.map((child) => renderTreeItem(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  // =========================================================================
  // SCREEN 2: DEDICATED PROJECT DETAILS PAGE (Matching Screenshot 2 & 3)
  // =========================================================================
  if (viewMode === "details") {
    if (isLoadingDetails) {
      return (
        <div className="py-24 text-center text-xs text-neutral-400">
          <RefreshCw className="w-8 h-8 animate-spin text-emerald-500 mx-auto mb-3" />
          <p>Loading project details and structure...</p>
        </div>
      );
    }

    if (!projectDetails) return null;

    const findings = (projectDetails.findings || []).filter((f) => f.status === "pending");
    const activeFinding = findings.find((f) => f.id === selectedFindingId) || findings[0] || null;

    return (
      <div className="space-y-6 max-w-5xl mx-auto pb-12 animate-in fade-in duration-200">
        {/* Alerts / Feedback Banners for Screen 2 */}
        {errorMsg && (
          <div className="p-3.5 bg-rose-950/40 border border-rose-800/60 rounded-xl text-rose-300 text-xs flex items-center justify-between shadow-md">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button
              onClick={() => setErrorMsg(null)}
              className="text-rose-400 hover:text-rose-200 cursor-pointer ml-3 font-bold"
            >
              ✕
            </button>
          </div>
        )}
        {successMsg && (
          <div className="p-3.5 bg-emerald-950/40 border border-emerald-800/60 rounded-xl text-emerald-300 text-xs flex items-center justify-between shadow-md">
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{successMsg}</span>
            </div>
            <button
              onClick={() => setSuccessMsg(null)}
              className="text-emerald-400 hover:text-emerald-200 cursor-pointer ml-3 font-bold"
            >
              ✕
            </button>
          </div>
        )}

        {/* Green Header Banner (Matching Image 3) */}
        <div className="bg-[#102419] border border-[#1b3d2b] rounded-2xl p-6 shadow-xl text-white">
          <div className="flex items-center justify-between gap-4 mb-4">
            <button
              onClick={() => {
                setViewMode("hub");
                setSelectedProjectId(null);
                setProjectDetails(null);
              }}
              className="flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300 text-xs font-semibold transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>All Projects</span>
            </button>

            {findings.length > 0 ? (
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-amber-500/20 text-amber-400 border border-amber-500/40">
                {findings.length} findings
              </span>
            ) : (
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> Healthy
              </span>
            )}
          </div>

          <div className="flex items-start gap-3">
            <Folder className="w-8 h-8 text-emerald-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h2 className="text-2xl font-bold tracking-tight text-neutral-100 truncate">
                {projectDetails.project_name}
              </h2>
              <p className="text-xs text-emerald-400 font-mono mt-0.5 capitalize">
                {projectDetails.project_type.replace("_", " ")}
              </p>
              <p className="text-xs text-neutral-300 font-mono mt-1 truncate">
                {projectDetails.root_path}
              </p>
            </div>
          </div>
        </div>

        {/* 3 Metric Counters (Matching Image 3) */}
        <div className="grid grid-cols-3 gap-4">
          <div className="bg-[#121815] border border-[#233529] rounded-xl p-4 text-center">
            <p className="text-2xl font-bold text-neutral-100">{projectDetails.files_count}</p>
            <p className="text-xs text-neutral-400 mt-1 uppercase font-semibold">Files</p>
          </div>
          <div className="bg-[#121815] border border-[#233529] rounded-xl p-4 text-center">
            <p className="text-2xl font-bold text-neutral-100">{projectDetails.folders_count}</p>
            <p className="text-xs text-neutral-400 mt-1 uppercase font-semibold">Folders</p>
          </div>
          <div className="bg-[#121815] border border-[#233529] rounded-xl p-4 text-center">
            <p className="text-2xl font-bold text-amber-400">{findings.length}</p>
            <p className="text-xs text-neutral-400 mt-1 uppercase font-semibold">Findings</p>
          </div>
        </div>

        {/* Collapsible Project Structure (Matching Image 3) */}
        <div className="bg-[#121815] border border-[#233529] rounded-2xl p-5 shadow-lg space-y-3">
          <div className="flex items-center justify-between pb-3 border-b border-[#1f2f25]">
            <div className="flex items-center gap-2">
              <FolderTree className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-bold text-neutral-100">Project structure</h3>
            </div>
            <button
              onClick={() => setIsTreeExpanded(!isTreeExpanded)}
              className="text-xs text-neutral-400 hover:text-emerald-400 flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span>{isTreeExpanded ? "Collapse" : "Expand"}</span>
              {isTreeExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>
          </div>

          {isTreeExpanded && (
            <div className="max-h-80 overflow-y-auto space-y-1 pr-2 pt-1">
              {renderTreeItem(projectDetails.tree)}
            </div>
          )}
        </div>

        {/* Items Requiring Your Attention (Matching Image 1 & 3) */}
        <div className="bg-[#121815] border border-[#233529] rounded-2xl p-6 shadow-xl space-y-5">
          <div>
            <h3 className="text-sm font-bold text-neutral-100">Items requiring your attention</h3>
            <p className="text-xs text-neutral-400 mt-0.5">
              Only findings are displayed here. Normal project files are left alone.
            </p>
          </div>

          {findings.length === 0 ? (
            <div className="py-8 text-center text-xs text-neutral-400 bg-[#0d1210] rounded-xl border border-[#1b2820]">
              <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto mb-2" />
              All clean! No empty files, empty directories, or unwanted artifacts in this project.
            </div>
          ) : (
            <div className="space-y-3">
              {findings.map((f) => {
                const isSelected = activeFinding?.id === f.id;
                return (
                  <div
                    key={f.id}
                    onClick={() => setSelectedFindingId(f.id)}
                    className={`border rounded-xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 transition-all cursor-pointer ${
                      isSelected
                        ? "bg-[#18261e] border-emerald-500/60 shadow-md ring-1 ring-emerald-500/30"
                        : "bg-[#161f1a] border-[#233529] hover:border-[#2f4935] hover:bg-[#1a251e]"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-[#0e1411] border border-[#223326] shrink-0">
                        {f.finding_type === "empty_file" ? (
                          <FileX className="w-4 h-4 text-amber-400" />
                        ) : f.finding_type === "empty_folder" ? (
                          <FolderX className="w-4 h-4 text-amber-400" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-rose-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-neutral-100 truncate">{f.relative_path}</p>
                        <p className="text-[11px] text-neutral-400">{f.description}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedFindingId(f.id);
                        }}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-emerald-600 text-white"
                            : "bg-[#1c2820] text-neutral-300 hover:bg-[#25352b]"
                        }`}
                      >
                        Review
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Action Bar (Matching Image 1 & 3: Choose an action for each finding) */}
          {findings.length > 0 && activeFinding && (
            <div className="pt-4 border-t border-[#1f2f25] space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-neutral-200">
                    Actions for: <span className="text-emerald-400 font-mono">{activeFinding.relative_path}</span>
                  </h4>
                  <p className="text-[11px] text-neutral-400">
                    Choose an action to resolve this item.
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  {/* KEEP BUTTON */}
                  <button
                    onClick={() => handleExecuteFindingAction(activeFinding.id, "keep")}
                    disabled={actionInProgress === activeFinding.id}
                    className="px-4 py-1.5 bg-[#143d26] hover:bg-[#1a5233] text-emerald-300 rounded-full text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Keep</span>
                  </button>

                  {/* DELETE BUTTON */}
                  <button
                    onClick={() => setDeleteConfirmFinding(activeFinding)}
                    disabled={actionInProgress === activeFinding.id}
                    className="px-4 py-1.5 bg-[#5e1920] hover:bg-[#782029] text-rose-200 rounded-full text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>

                  {/* MOVE BUTTON */}
                  <button
                    onClick={() => {
                      setMoveModalFinding(activeFinding);
                      setCustomMoveDir("");
                    }}
                    disabled={actionInProgress === activeFinding.id}
                    className="px-4 py-1.5 bg-[#143657] hover:bg-[#1c4b78] text-sky-200 rounded-full text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
                  >
                    <FolderInput className="w-3.5 h-3.5" />
                    <span>Move</span>
                  </button>
                </div>
              </div>

              <p className="text-[11px] text-neutral-500">
                Move opens a destination selector. Delete requires confirmation. Keep dismisses the finding.
              </p>
            </div>
          )}
        </div>

        {/* DELETE CONFIRMATION MODAL */}
        {deleteConfirmFinding && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
            <div className="bg-[#121815] border border-rose-800/80 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center gap-3 text-rose-400">
                <Trash2 className="w-6 h-6 shrink-0" />
                <h3 className="text-base font-bold text-neutral-100">Confirm Safe Deletion</h3>
              </div>

              <div className="text-xs text-neutral-300 space-y-2 bg-[#181f1b] p-3.5 rounded-xl border border-[#233529]">
                <p>
                  Are you sure you want to permanently delete this item from your project?
                </p>
                <p className="font-mono text-rose-300 break-all font-semibold">
                  {deleteConfirmFinding.relative_path}
                </p>
                <p className="text-neutral-400 text-[11px]">
                  Type: {deleteConfirmFinding.finding_type.replace("_", " ")} ({deleteConfirmFinding.description})
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  onClick={() => setDeleteConfirmFinding(null)}
                  className="px-3.5 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-xl text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={() => handleExecuteFindingAction(deleteConfirmFinding.id, "delete")}
                  disabled={actionInProgress === deleteConfirmFinding.id}
                  className="px-4 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-sm flex items-center gap-1.5"
                >
                  {actionInProgress === deleteConfirmFinding.id ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>Delete Permanently</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MOVE MODAL */}
        {moveModalFinding && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
            <div className="bg-[#121815] border border-[#233529] rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center gap-3 text-sky-400">
                <FolderInput className="w-6 h-6 shrink-0" />
                <h3 className="text-base font-bold text-neutral-100">Move Finding</h3>
              </div>

              <div className="space-y-2">
                <p className="text-xs text-neutral-300">
                  Target item: <span className="font-mono text-emerald-400">{moveModalFinding.relative_path}</span>
                </p>
                <input
                  type="text"
                  value={customMoveDir}
                  onChange={(e) => setCustomMoveDir(e.target.value)}
                  placeholder="Destination folder (defaults to project _ReviewArtifacts/)"
                  className="w-full text-xs bg-[#090d0b] border border-[#233529] rounded-xl px-3 py-2 text-neutral-200 placeholder-neutral-500 focus:outline-hidden focus:border-emerald-500 font-mono"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  onClick={() => setMoveModalFinding(null)}
                  className="px-3.5 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-xl text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={() =>
                    handleExecuteFindingAction(
                      moveModalFinding.id,
                      "move",
                      customMoveDir.trim() || undefined
                    )
                  }
                  disabled={actionInProgress === moveModalFinding.id}
                  className="px-4 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-sm flex items-center gap-1.5"
                >
                  {actionInProgress === moveModalFinding.id ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FolderInput className="w-3.5 h-3.5" />
                  )}
                  <span>Confirm Move</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // SCREEN 3: PROJECT ORGANIZATION PAGE (Matching Screenshot 4)
  // =========================================================================
  if (viewMode === "organize") {
    const activeCount = selectedProposalIds.size;

    return (
      <div className="space-y-6 max-w-4xl mx-auto pb-12 animate-in fade-in duration-200">
        {/* Back and Title */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => setViewMode("hub")}
            className="flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300 text-xs font-semibold transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Projects</span>
          </button>
        </div>

        {/* Feedback Banners for Screen 3 */}
        {errorMsg && (
          <div className="p-3.5 bg-rose-950/40 border border-rose-800/60 rounded-xl text-rose-300 text-xs flex items-center justify-between shadow-md">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button
              onClick={() => setErrorMsg(null)}
              className="text-rose-400 hover:text-rose-200 cursor-pointer ml-3 font-bold"
            >
              ✕
            </button>
          </div>
        )}
        {successMsg && (
          <div className="p-3.5 bg-emerald-950/40 border border-emerald-800/60 rounded-xl text-emerald-300 text-xs flex items-center justify-between shadow-md">
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{successMsg}</span>
            </div>
            <button
              onClick={() => setSuccessMsg(null)}
              className="text-emerald-400 hover:text-emerald-200 cursor-pointer ml-3 font-bold"
            >
              ✕
            </button>
          </div>
        )}

        <div className="bg-[#121815] border border-[#233529] rounded-2xl p-6 shadow-xl space-y-6">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-neutral-100">Organize Projects</h2>
            <p className="text-xs text-neutral-400 mt-1">
              Bring your projects together without changing their internal structures.
            </p>
          </div>

          {/* Destination (Matching Image 4) */}
          <div className="bg-[#161f1a] border border-[#233529] rounded-xl p-4 space-y-1">
            <label className="text-xs font-semibold text-neutral-300 block uppercase tracking-wider">
              Destination
            </label>
            <div className="flex items-center gap-2">
              <Folder className="w-4 h-4 text-emerald-400 shrink-0" />
              <input
                type="text"
                value={centralDir}
                onChange={(e) => setCentralDir(e.target.value)}
                className="w-full text-xs font-mono bg-transparent border-0 text-neutral-100 font-bold focus:outline-hidden"
              />
            </div>
            <p className="text-[11px] text-neutral-400 pl-6">Your central project location</p>
          </div>

          {/* Proposed Changes (Matching Image 4) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-neutral-200">Proposed changes</h3>
              {isModifyMode && (
                <button
                  onClick={() => {
                    if (selectedProposalIds.size === proposals.length) {
                      setSelectedProposalIds(new Set());
                    } else {
                      setSelectedProposalIds(new Set(proposals.map((p) => p.project_id)));
                    }
                  }}
                  className="text-xs text-emerald-400 hover:text-emerald-300 cursor-pointer"
                >
                  {selectedProposalIds.size === proposals.length ? "Deselect All" : "Select All"}
                </button>
              )}
            </div>

            {isLoadingProposals ? (
              <div className="py-12 text-center text-xs text-neutral-400">
                <RefreshCw className="w-6 h-6 animate-spin text-emerald-500 mx-auto mb-2" />
                Analyzing project paths...
              </div>
            ) : proposals.length === 0 ? (
              <div className="py-8 text-center text-xs text-neutral-400 bg-[#0d1210] rounded-xl border border-[#1b2820]">
                <Check className="w-6 h-6 text-emerald-400 mx-auto mb-1.5" />
                All detected projects are already consolidated in your main Projects directory!
              </div>
            ) : (
              proposals.map((p) => {
                const isSelected = selectedProposalIds.has(p.project_id);
                return (
                  <div
                    key={p.project_id}
                    onClick={() => {
                      if (isModifyMode) {
                        const next = new Set(selectedProposalIds);
                        if (next.has(p.project_id)) {
                          next.delete(p.project_id);
                        } else {
                          next.add(p.project_id);
                        }
                        setSelectedProposalIds(next);
                      }
                    }}
                    className={`bg-[#161f1a] border rounded-xl p-4 space-y-2 transition-colors ${
                      isModifyMode ? "cursor-pointer" : ""
                    } ${
                      isSelected
                        ? "border-[#2f4935] hover:border-emerald-500/60"
                        : "opacity-50 border-neutral-800"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {isModifyMode && (
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {}}
                            className="w-3.5 h-3.5 accent-emerald-500 cursor-pointer mr-1"
                          />
                        )}
                        <Folder className="w-4 h-4 text-emerald-400" />
                        <span className="text-sm font-bold text-neutral-100">{p.name}</span>
                      </div>
                      <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-950/80 text-emerald-400 border border-emerald-800/40 font-medium">
                        Structure preserved
                      </span>
                    </div>

                    <div className="text-xs font-mono text-neutral-400 space-y-0.5 pl-6">
                      <p className="truncate">From: {p.source_path}</p>
                      <p className="text-emerald-400 truncate">↓ To: {p.destination_path}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Actions & Rollback (Matching Image 4: Accept plan, Modify, Cancel) */}
          <div className="pt-4 border-t border-[#1f2f25] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <p className="text-[11px] text-neutral-400">
              Illustrative moves. Actual destinations must be checked for conflicts and permissions.
            </p>

            <div className="flex items-center gap-2 flex-wrap">
              {/* ACCEPT PLAN */}
              <button
                onClick={handleAcceptOrganizationPlan}
                disabled={isApplyingPlan || activeCount === 0}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
              >
                {isApplyingPlan ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Organizing...</span>
                  </>
                ) : (
                  <span>Accept plan {activeCount > 0 ? `(${activeCount})` : ""}</span>
                )}
              </button>

              {/* MODIFY */}
              <button
                onClick={() => setIsModifyMode(!isModifyMode)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
                  isModifyMode
                    ? "bg-emerald-950/80 text-emerald-300 border border-emerald-700/60"
                    : "bg-[#1f2a23] hover:bg-[#28372e] text-neutral-200 border border-[#2f4935]"
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{isModifyMode ? "Done Modifying" : "Modify"}</span>
              </button>

              {/* CANCEL */}
              <button
                onClick={() => setViewMode("hub")}
                className="px-4 py-2 bg-[#42191c] hover:bg-[#572025] text-rose-200 border border-rose-800/40 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
              >
                Cancel
              </button>

              {/* UNDO */}
              <button
                onClick={handleUndoOrganization}
                disabled={isUndoingPlan}
                className="px-3 py-2 bg-amber-950/60 hover:bg-amber-900/60 text-amber-300 border border-amber-800/60 rounded-xl text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5"
                title="1-Click Rollback restoring recently organized projects back to original paths"
              >
                {isUndoingPlan ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Undo2 className="w-3.5 h-3.5" />
                )}
                <span>Undo</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // SCREEN 1: MAIN PROJECT INTELLIGENCE HUB ("Your Projects" - Matching Screenshot 1 & 2)
  // =========================================================================
  const allProjects = summary?.projects || [];
  const projectsWithFindings = allProjects.filter((p) => p.pending_findings_count > 0);
  const healthyProjects = allProjects.filter((p) => p.pending_findings_count === 0);

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12 animate-in fade-in duration-200">
      {/* Top Header (Matching Image 2) */}
      <div className="bg-[#121815] border border-[#233529] rounded-2xl p-6 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Boxes className="w-5 h-5 text-emerald-400" />
            <span className="text-xs font-bold text-neutral-300 tracking-wide">Project Intelligence</span>
            <span className="px-2 py-0.2 rounded bg-emerald-950/80 text-emerald-400 border border-emerald-800/40 text-[10px] font-semibold">
              Local
            </span>
          </div>

          <h2 className="text-2xl font-bold tracking-tight text-neutral-100 mt-2">Your Projects</h2>
          <p className="text-xs text-neutral-400 mt-0.5">
            Discover, monitor and maintain your project folders.
          </p>
        </div>

        {/* Action Buttons: Whole-System Scan & Manual Inspect */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleDiscoverProjects}
            disabled={isDiscovering}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-semibold shadow-sm transition-colors cursor-pointer disabled:opacity-50"
            title="Scan laptop drives and user folders to automatically discover projects"
          >
            {isDiscovering ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Scanning Laptop...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>Auto-Scan Drives</span>
              </>
            )}
          </button>

          <button
            onClick={() => setShowInspectInput(!showInspectInput)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-[#1a251e] hover:bg-[#233529] text-neutral-200 border border-[#2f4935] rounded-xl text-xs font-semibold transition-colors cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 text-emerald-400" />
            <span>Inspect Path</span>
          </button>

          <button
            onClick={loadSummary}
            disabled={isLoading}
            className="p-2 bg-[#1a251e] hover:bg-[#233529] text-neutral-300 rounded-xl border border-[#2f4935] cursor-pointer"
            title="Refresh summary"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Manual Inspect Dropdown Input */}
      {showInspectInput && (
        <div className="bg-[#121815] border border-[#233529] rounded-xl p-4 shadow-lg flex items-center gap-3 animate-in fade-in duration-150">
          <input
            type="text"
            value={manualInspectPath}
            onChange={(e) => setManualInspectPath(e.target.value)}
            placeholder="Enter full folder path (e.g. C:\Users\sanji\Documents\TourEzy)..."
            className="w-full text-xs bg-[#0b0e0c] border border-[#233529] rounded-lg px-3 py-2 text-neutral-100 placeholder-neutral-500 font-mono focus:outline-hidden focus:border-emerald-500"
          />
          <button
            onClick={handleManualInspect}
            disabled={isInspecting || !manualInspectPath.trim()}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 shrink-0"
          >
            {isInspecting ? "Scanning..." : "Inspect"}
          </button>
        </div>
      )}

      {/* Notifications */}
      {errorMsg && (
        <div className="p-3 bg-rose-950/40 border border-rose-800/40 rounded-xl text-xs text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3 bg-emerald-950/40 border border-emerald-800/40 rounded-xl text-xs text-emerald-300 flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* 3 Metric Stat Cards (Matching Image 2: 12 Projects found, 04 Need review, 02 Organization suggestions) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#121815] border border-[#233529] rounded-2xl p-5 shadow-lg">
          <p className="text-3xl font-extrabold text-neutral-100">
            {summary ? String(summary.total_projects).padStart(2, "0") : "00"}
          </p>
          <p className="text-xs text-neutral-400 mt-1 font-medium">Projects found</p>
        </div>

        <div className="bg-[#121815] border border-[#233529] rounded-2xl p-5 shadow-lg">
          <p className="text-3xl font-extrabold text-neutral-100">
            {summary ? String(summary.need_review_count).padStart(2, "0") : "00"}
          </p>
          <p className="text-xs text-neutral-400 mt-1 font-medium">Need review</p>
        </div>

        <div className="bg-[#121815] border border-[#233529] rounded-2xl p-5 shadow-lg">
          <p className="text-3xl font-extrabold text-neutral-100">
            {summary ? String(summary.organization_suggestions_count).padStart(2, "0") : "00"}
          </p>
          <p className="text-xs text-neutral-400 mt-1 font-medium">Organization suggestions</p>
        </div>
      </div>

      {/* SECTION 1: PROJECT COLLECTION (Matching Image 2) */}
      <div className="bg-[#121815] border border-[#233529] rounded-2xl p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-[#1f2f25]">
          <h3 className="text-sm font-bold text-neutral-100">Project collection</h3>
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-950/80 text-emerald-400 border border-emerald-800/40 font-semibold">
            {allProjects.length} detected
          </span>
        </div>

        <div className="space-y-2.5">
          {/* Main Central Folder Row (Matching Image 2) */}
          <div className="bg-[#151e18] border border-[#233529] rounded-xl p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Folder className="w-5 h-5 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-neutral-100">Projects</p>
                <p className="text-xs text-neutral-400 font-mono truncate">
                  {summary?.main_folder_path || "C:\\Users\\sanji\\Projects"}
                </p>
              </div>
            </div>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-950/80 text-emerald-400 border border-emerald-800/40 font-semibold shrink-0">
              Main folder
            </span>
          </div>

          {/* Detected Projects List */}
          {allProjects.length === 0 ? (
            <div className="py-8 text-center text-xs text-neutral-400 bg-[#0d1210] rounded-xl border border-[#1b2820]">
              <Boxes className="w-8 h-8 text-neutral-600 mx-auto mb-2" />
              No projects detected yet. Click &quot;Auto-Scan Drives&quot; above to discover your project folders.
            </div>
          ) : (
            allProjects.map((proj) => {
              const needsReview = proj.pending_findings_count > 0;
              return (
                <div
                  key={proj.id}
                  onClick={() => openProjectDetails(proj.id)}
                  className="bg-[#161f1a] border border-[#233529] hover:border-[#2f4935] hover:bg-[#1a251e] rounded-xl p-3.5 flex items-center justify-between gap-3 cursor-pointer transition-all group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Folder className="w-5 h-5 text-emerald-400 shrink-0 group-hover:text-emerald-300 transition-colors" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-neutral-100 group-hover:text-white transition-colors truncate">
                        {proj.name}
                      </p>
                      <p className="text-xs text-neutral-400">
                        {proj.files_count} files · {proj.folders_count} folders
                      </p>
                      <p className="text-xs text-neutral-500 font-mono truncate mt-0.5">
                        {proj.root_path}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {needsReview ? (
                      <span className="text-xs px-2.5 py-0.5 rounded-full bg-orange-950/60 text-orange-400 border border-orange-800/40 font-semibold flex items-center gap-1">
                        Review needed <ChevronRight className="w-3.5 h-3.5 inline ml-0.5" />
                      </span>
                    ) : (
                      <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-950/60 text-emerald-400 border border-emerald-800/40 font-semibold flex items-center gap-1">
                        Healthy <ChevronRight className="w-3.5 h-3.5 inline ml-0.5" />
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <p className="text-[11px] text-neutral-500 pt-2 border-t border-[#1f2f25]">
          Illustrative project data and paths.
        </p>
      </div>

      {/* SECTION 2: ORGANIZATION SUGGESTION (Matching Image 2) */}
      <div className="bg-[#121815] border border-[#233529] rounded-2xl p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-[#1f2f25]">
          <h3 className="text-sm font-bold text-neutral-100">Organization</h3>
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-orange-950/60 text-orange-400 border border-orange-800/40 font-semibold">
            {summary?.organization_suggestions_count || 0} suggestions
          </span>
        </div>

        <div className="bg-[#161f1a] border border-[#233529] rounded-xl p-5 space-y-3">
          <div className="flex items-start gap-3">
            <FolderTree className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-neutral-100">Move projects into one location</h4>
              <p className="text-xs text-neutral-400">
                Some detected projects are outside your main Projects folder.
              </p>
              <p className="text-xs font-bold text-neutral-200">
                {summary?.organization_suggestions_count || 0} projects could be organized.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              onClick={openOrganizationPage}
              className="px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            >
              Preview changes
            </button>
            <button
              onClick={openOrganizationPage}
              className="px-3.5 py-1.5 bg-[#1b251e] hover:bg-[#233529] text-neutral-300 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            >
              Review first
            </button>
          </div>
        </div>
      </div>

      {/* SECTION 3: PROJECT HEALTH (Matching Image 2: Review findings only) */}
      <div className="bg-[#121815] border border-[#233529] rounded-2xl p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-[#1f2f25]">
          <div>
            <h3 className="text-sm font-bold text-neutral-100">Project health</h3>
            <p className="text-[11px] text-neutral-400 mt-0.5">Review findings only</p>
          </div>
        </div>

        <div className="space-y-2">
          {projectsWithFindings.length === 0 && healthyProjects.length === 0 ? (
            <div className="py-6 text-center text-xs text-neutral-400">
              No project health records available.
            </div>
          ) : (
            <>
              {projectsWithFindings.map((p) => {
                const emptyFiles = p.findings.filter((f) => f.finding_type === "empty_file").length;
                const emptyFolders = p.findings.filter((f) => f.finding_type === "empty_folder").length;
                const artifacts = p.findings.filter((f) => f.finding_type === "unwanted_artifact").length;

                const detailParts = [];
                if (emptyFiles > 0) detailParts.push(`${emptyFiles} empty file`);
                if (emptyFolders > 0) detailParts.push(`${emptyFolders} empty folder`);
                if (artifacts > 0) detailParts.push(`${artifacts} artifact`);

                return (
                  <div
                    key={p.id}
                    onClick={() => openProjectDetails(p.id)}
                    className="bg-[#161f1a] border border-[#233529] hover:border-[#2f4935] rounded-xl p-3.5 flex items-center justify-between gap-3 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <FileX className="w-4 h-4 text-orange-400 shrink-0" />
                      <div>
                        <p className="text-xs font-bold text-neutral-100">{p.name}</p>
                        <p className="text-[11px] text-neutral-400">
                          {detailParts.join(" · ") || "Findings requiring attention"}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-orange-950/60 text-orange-400 border border-orange-800/40 font-semibold">
                      {p.pending_findings_count} findings
                    </span>
                  </div>
                );
              })}

              {healthyProjects.slice(0, 3).map((p) => (
                <div
                  key={p.id}
                  onClick={() => openProjectDetails(p.id)}
                  className="bg-[#161f1a] border border-[#233529] hover:border-[#2f4935] rounded-xl p-3.5 flex items-center justify-between gap-3 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div>
                      <p className="text-xs font-bold text-neutral-100">{p.name}</p>
                      <p className="text-[11px] text-neutral-400">No findings requiring review</p>
                    </div>
                  </div>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-950/60 text-emerald-400 border border-emerald-800/40 font-semibold">
                    Healthy
                  </span>
                </div>
              ))}
            </>
          )}
        </div>

        <p className="text-[11px] text-neutral-500 pt-2 border-t border-[#1f2f25]">
          Last checked: Live system state
        </p>
      </div>
    </div>
  );
};
