import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Folder,
  FolderOpen,
  Search,
  Play,
  Square,
  RefreshCw,
  HardDrive,
  FileText,
  AlertCircle,
  Clock,
  Database,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  SlidersHorizontal,
} from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { FileTypeIcon } from "../components/common/FileTypeIcon";
import {
  scannerService,
  ScannedFileItem,
  ScanStatusResponse,
  ScanListItem,
  ScanSummaryResponse,
} from "../services/scannerService";
import { systemService, DriveInfoItem } from "../services/systemService";
import { HealthResponse } from "../types/api";

const CATEGORIES = [
  { id: "all", label: "All Types" },
  { id: "Documents", label: "Documents" },
  { id: "Images", label: "Images" },
  { id: "Videos", label: "Videos" },
  { id: "Audio", label: "Audio" },
  { id: "Archives", label: "Archives" },
  { id: "Development", label: "Development" },
  { id: "Other", label: "Other" },
];

function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || isNaN(bytes) || bytes <= 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  if (i < 0 || i >= sizes.length) return `${bytes} B`;
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

interface FileExplorerProps {
  health?: HealthResponse | null;
  onRefreshHealth?: () => void;
}

export const FileExplorer: React.FC<FileExplorerProps> = ({ health, onRefreshHealth }) => {
  // Folder & Scan Session State
  const [selectedFolder, setSelectedFolder] = useState<string>("");
  const [activeScanId, setActiveScanId] = useState<string | null>(null);
  const [scanStatus, setScanStatus] = useState<ScanStatusResponse | null>(null);
  const [scanSummary, setScanSummary] = useState<ScanSummaryResponse | null>(null);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanHistory, setScanHistory] = useState<ScanListItem[]>([]);
  const [drives, setDrives] = useState<DriveInfoItem[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // File Listing State
  const [files, setFiles] = useState<ScannedFileItem[]>([]);
  const [selectedFile, setSelectedFile] = useState<ScannedFileItem | null>(null);
  const [totalFiles, setTotalFiles] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [pageSize] = useState<number>(50);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"name" | "size" | "modified">("name");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [isLoadingFiles, setIsLoadingFiles] = useState<boolean>(false);

  // Polling ref
  const pollTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Load past scans on mount
  const loadScanHistory = useCallback(async () => {
    try {
      const res = await scannerService.listScans(15);
      setScanHistory(res.scans || []);
      if (!activeScanId && res.scans && res.scans.length > 0) {
        // Select latest scan by default
        const latest = res.scans[0];
        setActiveScanId(latest.id);
        setSelectedFolder(latest.root_path);
      }
    } catch (err) {
      // Backend might be offline on startup
      console.warn("Backend not ready or past scans unavailable:", err);
    }
  }, [activeScanId]);

  useEffect(() => {
    loadScanHistory();
    systemService.listDrives().then((res) => setDrives(res.drives || [])).catch(() => {});
  }, [loadScanHistory]);

  // Load files for current active scan
  const loadFiles = useCallback(async (scanId: string) => {
    setIsLoadingFiles(true);
    try {
      const res = await scannerService.getScannedFiles(scanId, {
        page,
        page_size: pageSize,
        search: searchQuery || undefined,
        file_type: typeFilter !== "all" ? typeFilter : undefined,
        sort_by: sortBy,
        sort_order: sortOrder,
      });
      setFiles(res.items || []);
      setTotalFiles(res.total || 0);
      setTotalPages(res.total_pages || 1);
      if (res.items && res.items.length > 0 && !selectedFile) {
        setSelectedFile(res.items[0]);
      }
    } catch (err) {
      console.error("Failed to load scanned files:", err);
    } finally {
      setIsLoadingFiles(false);
    }
  }, [page, pageSize, searchQuery, typeFilter, sortBy, sortOrder, selectedFile]);

  // Load scan summary when completed
  const loadSummary = useCallback(async (scanId: string) => {
    try {
      const summary = await scannerService.getScanSummary(scanId);
      setScanSummary(summary);
    } catch (err) {
      console.error("Failed to load summary:", err);
    }
  }, []);

  // Poll scan status while running
  useEffect(() => {
    if (!activeScanId || !isScanning) {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      return;
    }

    const poll = async () => {
      try {
        const st = await scannerService.getScanStatus(activeScanId);
        setScanStatus(st);

        if (st.status === "completed" || st.status === "completed_with_errors" || st.status === "cancelled" || st.status === "failed") {
          setIsScanning(false);
          if (pollTimerRef.current) clearInterval(pollTimerRef.current);
          loadFiles(activeScanId);
          loadSummary(activeScanId);
          loadScanHistory();
        } else {
          // Incrementally reload first page of files every 2 seconds during active scan
          loadFiles(activeScanId);
        }
      } catch (err) {
        console.error("Scan polling error:", err);
      }
    };

    poll();
    pollTimerRef.current = setInterval(poll, 1500);

    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, [activeScanId, isScanning, loadFiles, loadSummary, loadScanHistory]);

  // When activeScanId changes and not scanning, fetch its files & status
  useEffect(() => {
    if (activeScanId && !isScanning) {
      scannerService.getScanStatus(activeScanId).then(setScanStatus).catch(console.error);
      loadFiles(activeScanId);
      loadSummary(activeScanId);
    }
  }, [activeScanId, isScanning, loadFiles, loadSummary]);

  // Browse Folder dialog (native via Tauri command, fallback for browser)
  const handleBrowseFolder = async () => {
    setErrorMsg(null);
    try {
      let chosenPath: string | null = null;
      try {
        chosenPath = await invoke<string | null>("select_folder");
      } catch (invokeErr) {
        console.warn("Tauri invoke failed (falling back to prompt):", invokeErr);
        const promptVal = window.prompt(
          "Enter directory path to scan (e.g. C:\\Users\\...):",
          selectedFolder || "C:\\Users"
        );
        if (promptVal && promptVal.trim()) {
          chosenPath = promptVal.trim();
        }
      }

      if (chosenPath && chosenPath.trim()) {
        setSelectedFolder(chosenPath.trim());
      }
    } catch (err) {
      setErrorMsg("Failed to open folder picker: " + String(err));
    }
  };

  // Start new scan
  const handleStartScan = async () => {
    if (!selectedFolder) {
      setErrorMsg("Please select or enter a folder path first.");
      return;
    }
    setErrorMsg(null);
    setSelectedFile(null);
    setPage(1);

    try {
      const res = await scannerService.startScan(selectedFolder);
      setActiveScanId(res.scan_id);
      setIsScanning(true);
      setScanStatus({
        scan_id: res.scan_id,
        status: "running",
        root_path: res.root_path,
        total_files: 0,
        total_directories: 0,
        total_size_bytes: 0,
        error_count: 0,
        started_at: new Date().toISOString(),
        completed_at: null,
        duration_seconds: null,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
    }
  };

  // Cancel active scan
  const handleCancelScan = async () => {
    if (!activeScanId) return;
    try {
      await scannerService.cancelScan(activeScanId);
      setIsScanning(false);
      const st = await scannerService.getScanStatus(activeScanId);
      setScanStatus(st);
    } catch (err) {
      console.error("Failed to cancel scan:", err);
    }
  };

  const handleSort = (field: "name" | "size" | "modified") => {
    if (sortBy === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortBy(field);
      setSortOrder("asc");
    }
  };

  return (
    <div className="flex h-full overflow-hidden select-none">
      {/* Left Sidebar: Folder & Past Scans */}
      <div className="w-64 border-r border-surface-300 bg-surface-50 p-4 flex flex-col justify-between shrink-0">
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-surface-200">
            <span className="text-xs font-bold uppercase text-text-muted tracking-wider">Scanner Controls</span>
            <span className="text-[10px] text-primary-800 font-semibold bg-primary-100 px-1.5 py-0.5 rounded">
              READ-ONLY
            </span>
          </div>

          {/* Discovered Drives Quick Select */}
          {drives.length > 0 && (
            <div className="space-y-1.5 pb-2 border-b border-surface-200">
              <span className="text-[10px] font-bold uppercase text-text-muted block">Discovered Drives</span>
              <div className="flex flex-wrap gap-1.5">
                {drives.map((d) => (
                  <button
                    key={d.drive_letter}
                    type="button"
                    onClick={() => {
                      setSelectedFolder(`${d.drive_letter}\\`);
                    }}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer border transition-colors ${
                      selectedFolder === `${d.drive_letter}\\`
                        ? "bg-primary-600 text-white border-primary-600 shadow-2xs"
                        : "bg-surface-100 hover:bg-surface-200 text-text-main border-surface-300"
                    }`}
                    title={`${d.volume_name} (${d.drive_letter}) - Free: ${formatBytes(d.free_bytes)}`}
                  >
                    <HardDrive className="w-3.5 h-3.5 shrink-0" />
                    <span>{d.drive_letter}</span>
                  </button>
                ))}
              </div>
              {selectedFolder && selectedFolder.length <= 3 && selectedFolder.includes(":") && (
                <p className="text-[10px] text-primary-800 bg-primary-50 p-1.5 rounded border border-primary-200 leading-tight">
                  Whole-Drive Mode: Core Windows system &amp; Program Files will be safely skipped.
                </p>
              )}
            </div>
          )}

          <div className="space-y-2">
            <button
              onClick={handleBrowseFolder}
              disabled={isScanning}
              className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-surface-200 hover:bg-surface-300 text-text-main text-xs font-medium transition-colors disabled:opacity-50"
            >
              <FolderOpen className="w-4 h-4 text-primary-600" />
              <span>Browse Folder</span>
            </button>

            {isScanning ? (
              <button
                onClick={handleCancelScan}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-accent-500 hover:bg-accent-600 text-white text-xs font-semibold shadow-sm transition-colors"
              >
                <Square className="w-4 h-4 fill-current" />
                <span>Stop Scan</span>
              </button>
            ) : (
              <button
                onClick={handleStartScan}
                disabled={!selectedFolder}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold shadow-sm transition-colors disabled:opacity-50"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Start Scan</span>
              </button>
            )}
          </div>

          {/* Past Scan History */}
          <div className="pt-2">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase text-text-muted">Scan History</span>
              <button
                onClick={loadScanHistory}
                className="p-1 hover:bg-surface-200 rounded text-text-muted transition-colors"
                title="Refresh history"
              >
                <RefreshCw className="w-3 h-3" />
              </button>
            </div>

            <div className="space-y-1 max-h-56 overflow-y-auto">
              {scanHistory.length === 0 ? (
                <p className="text-[11px] text-text-muted italic py-1">No previous scans found</p>
              ) : (
                scanHistory.map((scan) => (
                  <button
                    key={scan.id}
                    onClick={() => {
                      if (!isScanning) {
                        setActiveScanId(scan.id);
                        setSelectedFolder(scan.root_path);
                        setPage(1);
                      }
                    }}
                    className={`w-full text-left px-2 py-1.5 rounded-md text-xs transition-colors ${
                      activeScanId === scan.id
                        ? "bg-primary-100 text-primary-900 font-semibold"
                        : "text-text-muted hover:text-text-main hover:bg-surface-200"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      <Database className="w-3.5 h-3.5 shrink-0 opacity-70" />
                      <span className="truncate">{scan.root_path.split(/[\\/]/).pop() || scan.root_path}</span>
                    </div>
                    <div className="text-[10px] text-text-muted pl-5 flex justify-between">
                      <span>{scan.total_files} files</span>
                      <span>{formatBytes(scan.total_size_bytes)}</span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Safety Note */}
        <div className="p-3 bg-surface-100 rounded-xl border border-surface-200 text-[11px] text-text-muted leading-tight">
          <p className="font-semibold text-text-main mb-1">Local Filesystem Engine</p>
          Bounded read-only traversal. Never modifies, moves, or deletes user files.
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 bg-surface-50">
        {/* Top Control Bar */}
        <div className="p-4 border-b border-surface-200 bg-white flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <div className="flex-1 flex items-center gap-2 px-3 py-1.5 bg-surface-100 border border-surface-300 rounded-lg text-xs font-mono">
              <HardDrive className="w-4 h-4 text-primary-600 shrink-0" />
              <input
                type="text"
                value={selectedFolder}
                onChange={(e) => setSelectedFolder(e.target.value)}
                placeholder="Select a folder or enter path e.g. C:\Users\..."
                disabled={isScanning}
                className="w-full bg-transparent outline-none text-text-main placeholder-text-muted"
              />
            </div>

            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 text-text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search files by name..."
                className="w-full pl-8 pr-3 py-1.5 bg-surface-100 border border-surface-300 rounded-lg text-xs outline-none focus:border-primary-500"
              />
            </div>
          </div>

          {/* Filter Bar */}
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <SlidersHorizontal className="w-3.5 h-3.5 text-text-muted mr-1" />
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => {
                    setTypeFilter(cat.id);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-md transition-colors text-xs font-medium ${
                    typeFilter === cat.id
                      ? "bg-primary-600 text-white shadow-xs"
                      : "bg-surface-100 text-text-muted hover:text-text-main hover:bg-surface-200"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="flex items-center gap-2 text-xs text-text-muted">
                <span>
                  Page {page} of {totalPages} ({totalFiles} items)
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

          {/* Progress / Status Banner */}
          {errorMsg && (
            <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {scanStatus && (
            <div className="p-2.5 bg-surface-100 border border-surface-200 rounded-lg text-xs flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-text-main">Status:</span>
                  <span
                    className={`font-mono uppercase text-[11px] px-2 py-0.5 rounded font-bold ${
                      scanStatus.status === "completed"
                        ? "bg-primary-100 text-primary-800"
                        : scanStatus.status === "running"
                        ? "bg-amber-100 text-amber-800 animate-pulse"
                        : "bg-surface-200 text-text-muted"
                    }`}
                  >
                    {scanStatus.status.replace(/_/g, " ")}
                  </span>
                </div>
                <div>
                  <span className="text-text-muted">Discovered: </span>
                  <span className="font-semibold text-text-main">
                    {(scanStatus.total_files ?? 0).toLocaleString()} files (
                    {scanStatus.total_directories ?? 0} dirs)
                  </span>
                </div>
                <div>
                  <span className="text-text-muted">Total Size: </span>
                  <span className="font-semibold text-text-main">
                    {formatBytes(scanStatus.total_size_bytes)}
                  </span>
                </div>
                {(scanStatus.error_count ?? 0) > 0 && (
                  <div className="text-amber-700 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>{scanStatus.error_count} errors</span>
                  </div>
                )}
              </div>

              {typeof scanStatus.duration_seconds === "number" && !isNaN(scanStatus.duration_seconds) && (
                <div className="text-text-muted flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{scanStatus.duration_seconds.toFixed(2)}s</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Files Table View */}
        <div className="flex-1 overflow-auto">
          {isLoadingFiles && files.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-text-muted">
              <RefreshCw className="w-8 h-8 animate-spin text-primary-600 mb-2" />
              <p className="text-sm font-medium">Scanning local filesystem...</p>
            </div>
          ) : files.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-text-muted">
              <Folder className="w-12 h-12 text-surface-300 mb-2" />
              <p className="text-sm font-medium text-text-main">No files to display</p>
              <p className="text-xs text-text-muted mt-1">
                {activeScanId ? "No matching files found in this scan." : "Select a folder and click Start Scan to begin."}
              </p>
            </div>
          ) : (
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-surface-100 text-text-muted sticky top-0 border-b border-surface-200 z-10">
                <tr>
                  <th
                    onClick={() => handleSort("name")}
                    className="py-2.5 px-4 font-semibold cursor-pointer hover:text-text-main"
                  >
                    <div className="flex items-center gap-1">
                      <span>Name</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </div>
                  </th>
                  <th className="py-2.5 px-4 font-semibold">Category</th>
                  <th
                    onClick={() => handleSort("size")}
                    className="py-2.5 px-4 font-semibold cursor-pointer hover:text-text-main"
                  >
                    <div className="flex items-center gap-1">
                      <span>Size</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("modified")}
                    className="py-2.5 px-4 font-semibold cursor-pointer hover:text-text-main"
                  >
                    <div className="flex items-center gap-1">
                      <span>Modified</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </div>
                  </th>
                  <th className="py-2.5 px-4 font-semibold">Relative Path</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-200">
                {files.map((file) => (
                  <tr
                    key={file.id}
                    onClick={() => setSelectedFile(file)}
                    className={`hover:bg-primary-50/50 cursor-pointer transition-colors ${
                      selectedFile?.id === file.id ? "bg-primary-100/60 font-medium" : ""
                    }`}
                  >
                    <td className="py-2 px-4 flex items-center gap-2 max-w-xs truncate">
                      <FileTypeIcon type={file.extension} className="w-4 h-4 shrink-0" />
                      <span className="truncate text-text-main">{file.name}</span>
                    </td>
                    <td className="py-2 px-4 text-text-muted">
                      <span className="px-1.5 py-0.5 rounded text-[11px] bg-surface-200 text-text-main">
                        {file.file_type}
                      </span>
                    </td>
                    <td className="py-2 px-4 font-mono text-text-muted whitespace-nowrap">
                      {formatBytes(file.size_bytes)}
                    </td>
                    <td className="py-2 px-4 text-text-muted whitespace-nowrap">
                      {file.modified_at ? new Date(file.modified_at).toLocaleString() : "—"}
                    </td>
                    <td className="py-2 px-4 text-text-muted max-w-sm truncate font-mono text-[11px]">
                      {file.relative_path}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Right Detail Inspector Panel */}
      <div className="w-80 border-l border-surface-300 bg-white p-5 flex flex-col justify-between shrink-0 overflow-y-auto">
        {selectedFile ? (
          <div className="space-y-5">
            <div>
              <div className="w-12 h-12 rounded-xl bg-primary-100 flex items-center justify-center mb-3">
                <FileTypeIcon type={selectedFile.extension} className="w-6 h-6 text-primary-700" />
              </div>
              <h3 className="font-bold text-text-main text-sm truncate" title={selectedFile.name}>
                {selectedFile.name}
              </h3>
              <p className="text-xs text-text-muted font-mono">{formatBytes(selectedFile.size_bytes)}</p>
            </div>

            <div className="border-t border-surface-200 pt-4 space-y-3 text-xs">
              <div>
                <span className="text-text-muted block text-[11px] uppercase font-bold tracking-wider">Type</span>
                <span className="text-text-main font-medium">{selectedFile.file_type} (.{selectedFile.extension})</span>
              </div>

              <div>
                <span className="text-text-muted block text-[11px] uppercase font-bold tracking-wider">Relative Path</span>
                <span className="text-text-main font-mono text-[11px] break-all">{selectedFile.relative_path}</span>
              </div>

              <div>
                <span className="text-text-muted block text-[11px] uppercase font-bold tracking-wider">Parent Directory</span>
                <span className="text-text-main font-mono text-[11px] break-all">{selectedFile.parent_path || "."}</span>
              </div>

              <div>
                <span className="text-text-muted block text-[11px] uppercase font-bold tracking-wider">Modified Date</span>
                <span className="text-text-main">
                  {selectedFile.modified_at ? new Date(selectedFile.modified_at).toLocaleString() : "Unknown"}
                </span>
              </div>

              <div>
                <span className="text-text-muted block text-[11px] uppercase font-bold tracking-wider">Attributes</span>
                <div className="flex gap-2 mt-1">
                  {selectedFile.is_hidden && (
                    <span className="px-1.5 py-0.5 rounded bg-surface-200 text-text-muted text-[10px]">Hidden</span>
                  )}
                  {selectedFile.is_readonly && (
                    <span className="px-1.5 py-0.5 rounded bg-surface-200 text-text-muted text-[10px]">Read-Only</span>
                  )}
                  {!selectedFile.is_hidden && !selectedFile.is_readonly && (
                    <span className="text-text-muted text-[11px]">Normal file</span>
                  )}
                </div>
              </div>
            </div>

            {/* Category breakdown summary if available */}
            {scanSummary && scanSummary.categories && scanSummary.categories.length > 0 && (
              <div className="border-t border-surface-200 pt-4">
                <span className="text-text-muted block text-[11px] uppercase font-bold tracking-wider mb-2">
                  Session Distribution
                </span>
                <div className="space-y-1.5">
                  {scanSummary.categories.map((c) => {
                    const categoryName = c.category || (c as unknown as { file_type?: string }).file_type || "Other";
                    const totalFilesCount = scanSummary.total_files || 1;
                    const percent =
                      c.percentage_of_files ?? Math.round((c.count / totalFilesCount) * 100);

                    return (
                      <div key={categoryName} className="text-[11px]">
                        <div className="flex justify-between text-text-main">
                          <span>{categoryName}</span>
                          <span>
                            {c.count} ({percent}%)
                          </span>
                        </div>
                        <div className="w-full bg-surface-200 rounded-full h-1 mt-0.5 overflow-hidden">
                          <div
                            className="bg-primary-600 h-1 rounded-full"
                            style={{ width: `${Math.min(100, percent)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-center text-text-muted">
            <FileText className="w-10 h-10 text-surface-300 mb-2" />
            <p className="text-xs font-semibold text-text-main">No File Selected</p>
            <p className="text-[11px] text-text-muted mt-1">Click any file in the table to inspect details.</p>
          </div>
        )}

        <div className="border-t border-surface-200 pt-3 text-[11px] text-text-muted flex items-center justify-between">
          <span>Engine Status</span>
          <div className="flex items-center gap-1.5">
            {health?.status === "ok" ? (
              <span className="font-semibold text-primary-700">Online (FastAPI)</span>
            ) : (
              <span className="font-semibold text-accent-600">Offline</span>
            )}
            {onRefreshHealth && health?.status !== "ok" && (
              <button
                onClick={onRefreshHealth}
                className="text-[10px] underline text-primary-600 hover:text-primary-800 ml-1 cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
