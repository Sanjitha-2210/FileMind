import React, { useState } from "react";
import {
  FileX,
  FolderX,
  Trash2,
  FolderInput,
  Check,
  Boxes,
  AlertCircle,
  FolderTree,
  RefreshCw,
} from "lucide-react";
import {
  ProjectItem,
  ProjectFindingItem,
  projectService,
} from "../../services/projectService";

interface ProjectReviewCardProps {
  project: ProjectItem;
  onRefresh: () => void;
}

export const ProjectReviewCard: React.FC<ProjectReviewCardProps> = ({
  project,
  onRefresh,
}) => {
  const [actionInProgress, setActionInProgress] = useState<number | null>(null);
  const [isOrganizing, setIsOrganizing] = useState<boolean>(false);
  const [organizeMessage, setOrganizeMessage] = useState<string | null>(null);
  const [expandedFindingId, setExpandedFindingId] = useState<number | null>(null);
  const [moveDestDir, setMoveDestDir] = useState<string>("");
  const [actionError, setActionError] = useState<string | null>(null);

  const handleAction = async (
    findingId: number,
    action: "keep" | "delete" | "move",
    destDir?: string
  ) => {
    setActionInProgress(findingId);
    setActionError(null);
    try {
      await projectService.executeFindingAction(findingId, action, destDir);
      setExpandedFindingId(null);
      onRefresh();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Action failed";
      setActionError(`Error: ${msg}`);
    } finally {
      setActionInProgress(null);
    }
  };

  const handleOrganizeProject = async () => {
    setIsOrganizing(true);
    setOrganizeMessage(null);
    setActionError(null);
    try {
      const res = await projectService.organizeProject(project.id);
      setOrganizeMessage(`Moved to: ${res.destination_path}`);
      onRefresh();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to organize project";
      setActionError(`Organization error: ${msg}`);
    } finally {
      setIsOrganizing(false);
    }
  };

  const getFindingIcon = (type: ProjectFindingItem["finding_type"]) => {
    switch (type) {
      case "empty_file":
        return <FileX className="w-5 h-5 text-neutral-400 group-hover:text-amber-400 transition-colors" />;
      case "empty_folder":
        return <FolderX className="w-5 h-5 text-neutral-400 group-hover:text-amber-400 transition-colors" />;
      case "unwanted_artifact":
        return <AlertCircle className="w-5 h-5 text-neutral-400 group-hover:text-rose-400 transition-colors" />;
    }
  };

  return (
    <div className="bg-[#121614] border border-[#233529] rounded-xl p-5 shadow-lg text-white mb-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#1f2f25]">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-lg font-bold tracking-tight text-neutral-100">
              Project {project.name} — Review findings
            </h3>
            <span className="text-xs px-2 py-0.5 rounded bg-emerald-950/60 text-emerald-400 border border-emerald-800/40 font-mono">
              {project.project_type}
            </span>
          </div>

          <div className="flex items-center gap-2 mt-2 flex-wrap">
            {project.pending_findings_count > 0 ? (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/15 text-amber-400 border border-amber-500/30">
                {project.pending_findings_count} {project.pending_findings_count === 1 ? "item needs" : "items need"} attention
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                <Check className="w-3 h-3" /> All clean (0 items need attention)
              </span>
            )}
            <span className="text-xs text-neutral-400 font-mono truncate max-w-md">
              {project.root_path}
            </span>
          </div>
        </div>

        {/* Organize into Projects/ Folder button */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleOrganizeProject}
            disabled={isOrganizing}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1b2b20] hover:bg-[#253d2d] text-emerald-300 border border-emerald-800/50 rounded-lg text-xs font-semibold transition-all cursor-pointer disabled:opacity-50"
            title="Preserve entire project structure and move root into central Projects/ directory"
          >
            {isOrganizing ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Organizing...</span>
              </>
            ) : (
              <>
                <FolderTree className="w-3.5 h-3.5 text-emerald-400" />
                <span>Organize into Projects/ Folder</span>
              </>
            )}
          </button>
        </div>
      </div>

      {organizeMessage && (
        <div className="mt-3 p-2.5 bg-emerald-950/40 border border-emerald-800/40 rounded-lg text-xs text-emerald-300 flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{organizeMessage}</span>
        </div>
      )}

      {actionError && (
        <div className="mt-3 p-2.5 bg-rose-950/40 border border-rose-800/40 rounded-lg text-xs text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Findings List */}
      <div className="mt-4 space-y-2">
        {project.findings.length === 0 ? (
          <div className="py-6 text-center text-xs text-neutral-400 bg-[#0d1210] rounded-lg border border-[#1b2820]">
            <Boxes className="w-8 h-8 text-neutral-600 mx-auto mb-2" />
            No empty files or unwanted project artifacts found in this project.
          </div>
        ) : (
          project.findings.map((finding) => {
            const isPending = finding.status === "pending";
            const isExpanded = expandedFindingId === finding.id;

            return (
              <div
                key={finding.id}
                className={`group rounded-lg p-3 transition-colors border ${
                  isPending
                    ? "bg-[#161c18] border-[#223326] hover:border-[#2f4935]"
                    : "bg-[#0f1411] border-[#18231c] opacity-60"
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 rounded-lg bg-[#0e1310] border border-[#223326]">
                      {getFindingIcon(finding.finding_type)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-neutral-200 truncate">
                        {finding.relative_path}
                      </p>
                      <p className="text-xs text-neutral-400">
                        {finding.description}
                      </p>
                    </div>
                  </div>

                  {/* Actions / Status */}
                  <div className="flex items-center gap-2 shrink-0">
                    {isPending ? (
                      <button
                        onClick={() =>
                          setExpandedFindingId(isExpanded ? null : finding.id)
                        }
                        className="px-3 py-1 bg-[#1e2821] hover:bg-[#28382d] text-neutral-300 rounded-md text-xs font-medium transition-colors cursor-pointer"
                      >
                        {isExpanded ? "Close" : "Review"}
                      </button>
                    ) : (
                      <span
                        className={`text-xs px-2.5 py-0.5 rounded-full font-mono uppercase font-semibold ${
                          finding.status === "keep"
                            ? "bg-emerald-950/60 text-emerald-400 border border-emerald-800/40"
                            : finding.status === "deleted"
                            ? "bg-rose-950/60 text-rose-400 border border-rose-800/40"
                            : "bg-sky-950/60 text-sky-400 border border-sky-800/40"
                        }`}
                      >
                        {finding.status}
                      </span>
                    )}
                  </div>
                </div>

                {/* Expanded Action Drawer */}
                {isExpanded && isPending && (
                  <div className="mt-3 pt-3 border-t border-[#233529] flex flex-col gap-2.5">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <p className="text-xs text-neutral-300 font-medium">
                        Action for this item:
                      </p>
                      <div className="flex items-center gap-2">
                        {/* KEEP */}
                        <button
                          onClick={() => handleAction(finding.id, "keep")}
                          disabled={actionInProgress === finding.id}
                          className="px-3 py-1 bg-[#143d26] hover:bg-[#1a5233] text-emerald-300 rounded-full text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1"
                        >
                          <Check className="w-3 h-3" />
                          <span>Keep</span>
                        </button>

                        {/* DELETE */}
                        <button
                          onClick={() => handleAction(finding.id, "delete")}
                          disabled={actionInProgress === finding.id}
                          className="px-3 py-1 bg-[#47181c] hover:bg-[#612127] text-rose-300 rounded-full text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>

                        {/* MOVE */}
                        <button
                          onClick={() => handleAction(finding.id, "move", moveDestDir || undefined)}
                          disabled={actionInProgress === finding.id}
                          className="px-3 py-1 bg-[#142e47] hover:bg-[#1c3d5e] text-sky-300 rounded-full text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1"
                        >
                          <FolderInput className="w-3 h-3" />
                          <span>Move</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={moveDestDir}
                        onChange={(e) => setMoveDestDir(e.target.value)}
                        placeholder="Optional target move folder (defaults to _project_review/)"
                        className="w-full text-xs bg-[#0b0e0c] border border-[#233529] rounded px-2.5 py-1.5 text-neutral-300 placeholder-neutral-500 focus:outline-hidden focus:border-emerald-600"
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Footer quick reference matching screenshot */}
      <div className="mt-5 pt-3 border-t border-[#1f2f25]">
        <p className="text-xs font-semibold text-neutral-300 mb-2">
          Actions for each finding
        </p>
        <div className="flex items-center gap-2">
          <span className="px-3 py-1 bg-[#143d26] text-emerald-300 rounded-full text-xs font-medium">
            Keep
          </span>
          <span className="px-3 py-1 bg-[#47181c] text-rose-300 rounded-full text-xs font-medium">
            Delete
          </span>
          <span className="px-3 py-1 bg-[#142e47] text-sky-300 rounded-full text-xs font-medium">
            Move
          </span>
        </div>
      </div>
    </div>
  );
};
