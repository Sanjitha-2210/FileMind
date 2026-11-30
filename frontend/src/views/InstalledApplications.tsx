import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  AppWindow,
  Search,
  RefreshCw,
  Play,
  FolderOpen,
  ArrowUpCircle,
  Trash2,
  Info,
  CheckCircle2,
  AlertTriangle,
  Layers,
  ShieldCheck,
  Filter,
} from "lucide-react";
import { systemService, ApplicationItem, ApplicationsResponse } from "../services/systemService";

export const InstalledApplications: React.FC = () => {
  const [applications, setApplications] = useState<ApplicationItem[]>([]);
  const [metrics, setMetrics] = useState<{
    total_count: number;
    healthy_count: number;
    attention_count: number;
    outdated_count: number;
    multiple_instances_count: number;
  }>({
    total_count: 0,
    healthy_count: 0,
    attention_count: 0,
    outdated_count: 0,
    multiple_instances_count: 0,
  });

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [actionInProgress, setActionInProgress] = useState<number | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [filterMode, setFilterMode] = useState<"all" | "healthy" | "attention" | "outdated" | "multiple">("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");

  // Modals & Drawers
  const [selectedAppForDetails, setSelectedAppForDetails] = useState<ApplicationItem | null>(null);
  const [appToUninstall, setAppToUninstall] = useState<ApplicationItem | null>(null);
  const [uninstallConfirmed, setUninstallConfirmed] = useState<boolean>(false);

  // Notifications
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // 1. Load Applications
  const loadApplications = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res: ApplicationsResponse = await systemService.listApplications();
      setApplications(res.applications || []);
      setMetrics({
        total_count: res.total_count,
        healthy_count: res.healthy_count ?? (res.applications || []).filter((a) => a.health_status === "healthy").length,
        attention_count: res.attention_count ?? (res.applications || []).filter((a) => a.health_status === "attention_needed").length,
        outdated_count: res.outdated_count ?? (res.applications || []).filter((a) => a.is_outdated).length,
        multiple_instances_count: res.multiple_instances_count ?? (res.applications || []).filter((a) => a.is_multiple_installation).length,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load application inventory";
      setErrorMsg(msg);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadApplications();
  }, [loadApplications]);

  // 2. Refresh / Force Rescan
  const handleRefreshScan = async () => {
    setIsScanning(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await systemService.refreshApplications();
      setApplications(res.applications || []);
      setMetrics({
        total_count: res.total_count,
        healthy_count: res.healthy_count ?? 0,
        attention_count: res.attention_count ?? 0,
        outdated_count: res.outdated_count ?? 0,
        multiple_instances_count: res.multiple_instances_count ?? 0,
      });
      setSuccessMsg(`Inventory refreshed successfully. Detected ${res.total_count} installed applications across Registry, Store, and system paths.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to scan applications";
      setErrorMsg(msg);
    } finally {
      setIsScanning(false);
    }
  };

  // 3. App Actions
  const handleAppAction = async (
    appId: number,
    action: "open" | "open_folder" | "check_update" | "uninstall",
    confirmed: boolean = false
  ) => {
    setActionInProgress(appId);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await systemService.executeAppAction(appId, action, confirmed);
      setSuccessMsg(res.message);
      if (action === "check_update") {
        await loadApplications();
      }
      if (action === "uninstall") {
        setAppToUninstall(null);
        setUninstallConfirmed(false);
      }
    } catch (err: unknown) {
      let msg = err instanceof Error ? err.message : `Failed to execute ${action}`;
      try {
        const jsonMatch = msg.match(/\{.*?\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          if (parsed.detail) msg = parsed.detail;
        }
      } catch {
        // Fallback to original error text
      }
      setErrorMsg(msg);
    } finally {
      setActionInProgress(null);
    }
  };

  // Format File Size
  const formatBytes = (bytes: number) => {
    if (!bytes || bytes <= 0) return "--";
    const mb = bytes / (1024 * 1024);
    if (mb >= 1024) {
      return `${(mb / 1024).toFixed(2)} GB`;
    }
    return `${mb.toFixed(1)} MB`;
  };

  // Filtered Applications
  const filteredApps = useMemo(() => {
    return applications.filter((app) => {
      // Search
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        !q ||
        app.name.toLowerCase().includes(q) ||
        app.publisher.toLowerCase().includes(q) ||
        app.install_location.toLowerCase().includes(q) ||
        (app.executable_path && app.executable_path.toLowerCase().includes(q));

      if (!matchesSearch) return false;

      // Filter Mode
      if (filterMode === "healthy" && app.health_status !== "healthy") return false;
      if (filterMode === "attention" && app.health_status !== "attention_needed") return false;
      if (filterMode === "outdated" && !app.is_outdated) return false;
      if (filterMode === "multiple" && !app.is_multiple_installation) return false;

      // Type Filter
      if (typeFilter !== "all" && app.app_type !== typeFilter) return false;

      return true;
    });
  }, [applications, searchQuery, filterMode, typeFilter]);

  return (
    <div className="flex flex-col h-full overflow-hidden select-none bg-background">
      {/* Top Banner */}
      <div className="p-4 border-b border-surface-300 bg-surface-50 flex flex-col md:flex-row md:items-center justify-between gap-3 shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <AppWindow className="w-5 h-5 text-primary-600" />
            <h2 className="text-base font-bold text-text-main">Installed Applications Management</h2>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold border border-emerald-300">
              Windows Guarded
            </span>
          </div>
          <p className="text-xs text-text-muted mt-0.5">
            Discover, monitor health, inspect binaries, check updates, and safely launch or uninstall Windows applications.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleRefreshScan}
            disabled={isScanning || isLoading}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? "animate-spin" : ""}`} />
            <span>{isScanning ? "Scanning System..." : "Rescan Applications"}</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {/* Alerts / Feedback Banners */}
        {errorMsg && (
          <div className="p-3.5 bg-rose-50 border border-rose-300 rounded-xl text-rose-800 text-xs flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button onClick={() => setErrorMsg(null)} className="text-rose-500 hover:text-rose-800 cursor-pointer font-bold">✕</button>
          </div>
        )}
        {successMsg && (
          <div className="p-3.5 bg-emerald-50 border border-emerald-300 rounded-xl text-emerald-800 text-xs flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
            <button onClick={() => setSuccessMsg(null)} className="text-emerald-500 hover:text-emerald-800 cursor-pointer font-bold">✕</button>
          </div>
        )}

        {/* 4 Metrics Stat Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div
            onClick={() => setFilterMode("all")}
            className={`p-4 rounded-2xl border transition-all cursor-pointer ${
              filterMode === "all"
                ? "bg-primary-50/70 border-primary-500 ring-1 ring-primary-500/30"
                : "bg-surface-50 border-surface-300 hover:border-surface-400"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-text-muted">Total Installed</span>
              <AppWindow className="w-4 h-4 text-primary-600" />
            </div>
            <p className="text-2xl font-bold text-text-main mt-1">{metrics.total_count}</p>
            <span className="text-[11px] text-text-muted">Registry, Store & System</span>
          </div>

          <div
            onClick={() => setFilterMode("healthy")}
            className={`p-4 rounded-2xl border transition-all cursor-pointer ${
              filterMode === "healthy"
                ? "bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500/30"
                : "bg-surface-50 border-surface-300 hover:border-surface-400"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-text-muted">Verified Healthy</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="text-2xl font-bold text-emerald-700 mt-1">{metrics.healthy_count}</p>
            <span className="text-[11px] text-text-muted">Binaries confirmed on disk</span>
          </div>

          <div
            onClick={() => setFilterMode("attention")}
            className={`p-4 rounded-2xl border transition-all cursor-pointer ${
              filterMode === "attention"
                ? "bg-amber-50 border-amber-500 ring-1 ring-amber-500/30"
                : "bg-surface-50 border-surface-300 hover:border-surface-400"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-text-muted">Needs Attention</span>
              <AlertTriangle className="w-4 h-4 text-amber-600" />
            </div>
            <p className="text-2xl font-bold text-amber-700 mt-1">{metrics.attention_count}</p>
            <span className="text-[11px] text-text-muted">Missing path or orphaned key</span>
          </div>

          <div
            onClick={() => setFilterMode("outdated")}
            className={`p-4 rounded-2xl border transition-all cursor-pointer ${
              filterMode === "outdated"
                ? "bg-purple-50 border-purple-500 ring-1 ring-purple-500/30"
                : "bg-surface-50 border-surface-300 hover:border-surface-400"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-text-muted">Updates Available</span>
              <ArrowUpCircle className="w-4 h-4 text-purple-600" />
            </div>
            <p className="text-2xl font-bold text-purple-700 mt-1">{metrics.outdated_count}</p>
            <span className="text-[11px] text-text-muted">Newer versions detected</span>
          </div>
        </div>

        {/* Safety Guarantee Callout */}
        <div className="p-4 rounded-2xl bg-surface-50 border border-surface-300 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-primary-600 shrink-0 mt-0.5" />
          <div className="text-xs text-text-muted space-y-0.5">
            <p className="font-semibold text-text-main">
              Protected Environment — Zero Destructive File Manipulation
            </p>
            <p>
              FileMind will <strong>never</strong> move, rename, delete or alter application binaries or registry entries.
              All uninstall and launch operations are executed through standard Windows API and official vendor uninstallers.
            </p>
          </div>
        </div>

        {/* Multi-Installation Banner when filtering or available */}
        {filterMode === "multiple" && (
          <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-300 flex items-start gap-3 text-xs text-amber-900">
            <Layers className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Multiple Installations Detected ({metrics.multiple_instances_count} entries)</p>
              <p className="mt-0.5">
                Software found installed across different versions or locations (e.g. multiple Python versions or user-level vs. system IDEs).
                FileMind preserves all instances intact so development environments and system workflows remain uninterrupted.
              </p>
            </div>
          </div>
        )}

        {/* Search & Filter Toolbar */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-3 bg-surface-50 p-3.5 rounded-2xl border border-surface-300">
          {/* Search Input */}
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-text-muted absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, publisher, path..."
              className="w-full text-xs pl-9 pr-3 py-2 bg-surface-100 border border-surface-300 rounded-xl text-text-main placeholder-text-muted focus:outline-hidden focus:border-primary-600"
            />
          </div>

          {/* Quick Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto">
            <button
              onClick={() => setFilterMode("all")}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                filterMode === "all" ? "bg-primary-600 text-white" : "text-text-muted hover:text-text-main hover:bg-surface-200"
              }`}
            >
              All ({metrics.total_count})
            </button>
            <button
              onClick={() => setFilterMode("multiple")}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1 ${
                filterMode === "multiple" ? "bg-amber-600 text-white" : "text-text-muted hover:text-text-main hover:bg-surface-200"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Multi-Instance ({metrics.multiple_instances_count})</span>
            </button>
            <button
              onClick={() => setFilterMode("healthy")}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                filterMode === "healthy" ? "bg-emerald-600 text-white" : "text-text-muted hover:text-text-main hover:bg-surface-200"
              }`}
            >
              Healthy ({metrics.healthy_count})
            </button>
            <button
              onClick={() => setFilterMode("attention")}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                filterMode === "attention" ? "bg-rose-600 text-white" : "text-text-muted hover:text-text-main hover:bg-surface-200"
              }`}
            >
              Attention ({metrics.attention_count})
            </button>
            <button
              onClick={() => setFilterMode("outdated")}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                filterMode === "outdated" ? "bg-purple-600 text-white" : "text-text-muted hover:text-text-main hover:bg-surface-200"
              }`}
            >
              Outdated ({metrics.outdated_count})
            </button>
          </div>

          {/* Type Filter Dropdown */}
          <div className="flex items-center gap-2 shrink-0">
            <Filter className="w-3.5 h-3.5 text-text-muted" />
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="text-xs bg-surface-100 border border-surface-300 rounded-xl px-2.5 py-1.5 text-text-main font-semibold focus:outline-hidden"
            >
              <option value="all">All Types</option>
              <option value="installed_system">System Registry</option>
              <option value="installed_user">User Registry</option>
              <option value="msstore">Microsoft Store</option>
              <option value="application_specific">App Specific</option>
              <option value="package_manager">Package Manager</option>
            </select>
          </div>
        </div>

        {/* Applications List */}
        {isLoading ? (
          <div className="py-24 text-center text-xs text-text-muted bg-surface-50 rounded-2xl border border-surface-300">
            <RefreshCw className="w-8 h-8 animate-spin text-primary-600 mx-auto mb-3" />
            <p className="font-semibold text-text-main">Inspecting Windows application inventory...</p>
            <p className="text-[11px] text-text-muted mt-1">Checking Registry, Microsoft Store, and vendor executables</p>
          </div>
        ) : filteredApps.length === 0 ? (
          <div className="py-20 text-center text-xs text-text-muted bg-surface-50 rounded-2xl border border-surface-300">
            <AppWindow className="w-10 h-10 text-surface-400 mx-auto mb-2" />
            <p className="font-semibold text-text-main">No applications matched the criteria</p>
            <p className="text-[11px] text-text-muted mt-0.5">Try adjusting your search query or switching filter tabs.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredApps.map((app) => (
              <div
                key={app.id}
                className="bg-surface-50 border border-surface-300 rounded-2xl p-4 shadow-xs hover:border-surface-400 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                {/* App Main Info */}
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-primary-100 text-primary-800 font-bold flex items-center justify-center shrink-0 text-sm shadow-2xs border border-primary-200">
                    {app.name.charAt(0).toUpperCase()}
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-sm font-bold text-text-main truncate">{app.name}</h4>
                      {app.version && (
                        <span className="text-[11px] px-2 py-0.5 rounded-md bg-surface-200 text-text-muted font-mono font-medium">
                          v{app.version}
                        </span>
                      )}
                      {app.is_outdated && (
                        <span className="text-[11px] px-2 py-0.5 rounded-md bg-purple-100 text-purple-800 font-semibold border border-purple-300 flex items-center gap-1">
                          <ArrowUpCircle className="w-3 h-3" /> Update: v{app.latest_version}
                        </span>
                      )}
                      {app.is_multiple_installation && (
                        <span className="text-[11px] px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 font-semibold border border-amber-300 flex items-center gap-1">
                          <Layers className="w-3 h-3" /> {app.multiple_instance_group || "Multi-Instance"}
                        </span>
                      )}
                      <span
                        className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-md ${
                          app.health_status === "healthy"
                            ? "bg-emerald-100 text-emerald-800"
                            : app.health_status === "outdated"
                            ? "bg-purple-100 text-purple-800"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {app.health_status === "healthy" ? "Verified" : app.health_status}
                      </span>
                    </div>

                    <p className="text-xs text-text-muted flex items-center gap-2">
                      <span className="font-semibold text-text-main">{app.publisher || "Unknown Publisher"}</span>
                      {app.install_date && <span>• Installed: {app.install_date}</span>}
                      {app.estimated_size_bytes > 0 && <span>• Size: {formatBytes(app.estimated_size_bytes)}</span>}
                    </p>

                    <p className="text-[11px] font-mono text-text-muted truncate max-w-2xl" title={app.install_location || app.executable_path}>
                      {app.install_location || app.executable_path || "System Registered Component"}
                    </p>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                  {/* Open App */}
                  <button
                    onClick={() => handleAppAction(app.id, "open")}
                    disabled={
                      actionInProgress === app.id ||
                      !app.executable_path ||
                      !app.executable_path.trim() ||
                      app.health_status === "attention_needed"
                    }
                    title={
                      !app.executable_path || !app.executable_path.trim()
                        ? "No launchable executable (.exe) for this component"
                        : app.health_status === "attention_needed"
                        ? "Executable not found on disk"
                        : "Launch application"
                    }
                    className="p-2 rounded-xl bg-surface-200 hover:bg-primary-50 hover:text-primary-700 text-text-main transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <Play className="w-3.5 h-3.5" />
                  </button>

                  {/* Open Folder */}
                  <button
                    onClick={() => handleAppAction(app.id, "open_folder")}
                    disabled={
                      actionInProgress === app.id ||
                      (!app.install_location?.trim() && !app.executable_path?.trim())
                    }
                    title={
                      !app.install_location?.trim() && !app.executable_path?.trim()
                        ? "Installation folder not known"
                        : "Open installation folder in Windows Explorer"
                    }
                    className="p-2 rounded-xl bg-surface-200 hover:bg-primary-50 hover:text-primary-700 text-text-main transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                  </button>

                  {/* Check Update */}
                  <button
                    onClick={() => handleAppAction(app.id, "check_update")}
                    disabled={actionInProgress === app.id}
                    title="Check for application update"
                    className="p-2 rounded-xl bg-surface-200 hover:bg-purple-50 hover:text-purple-700 text-text-main transition-colors cursor-pointer disabled:opacity-40"
                  >
                    <ArrowUpCircle className="w-3.5 h-3.5" />
                  </button>

                  {/* Technical Details */}
                  <button
                    onClick={() => setSelectedAppForDetails(app)}
                    title="View technical inspection details"
                    className="p-2 rounded-xl bg-surface-200 hover:bg-surface-300 text-text-main transition-colors cursor-pointer"
                  >
                    <Info className="w-3.5 h-3.5" />
                  </button>

                  {/* Uninstall button (opens explicit confirmation) */}
                  {app.uninstall_string && (
                    <button
                      onClick={() => {
                        setAppToUninstall(app);
                        setUninstallConfirmed(false);
                      }}
                      title="Uninstall via official Windows uninstaller"
                      className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* MODAL 1: UNINSTALL CONFIRMATION */}
      {appToUninstall && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-surface-300 space-y-5">
            <div className="flex items-center gap-3 text-rose-700">
              <div className="p-2 rounded-xl bg-rose-100">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-base text-text-main">Uninstall Application Confirmation</h3>
                <p className="text-xs text-text-muted">Launch official vendor uninstaller</p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-surface-50 border border-surface-200 space-y-2 text-xs text-text-main">
              <p>
                <strong>Application:</strong> {appToUninstall.name} ({appToUninstall.version || "Version unspecified"})
              </p>
              <p>
                <strong>Publisher:</strong> {appToUninstall.publisher || "Unknown"}
              </p>
              <p className="text-text-muted font-mono break-all">
                <strong>Windows Command:</strong> {appToUninstall.uninstall_string}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0" />
                Guaranteed Safe Execution
              </p>
              <p>
                FileMind does not directly delete files or registry values. It launches the vendor's official uninstaller registered with Windows.
              </p>
            </div>

            <label className="flex items-center gap-2.5 text-xs text-text-main cursor-pointer select-none">
              <input
                type="checkbox"
                checked={uninstallConfirmed}
                onChange={(e) => setUninstallConfirmed(e.target.checked)}
                className="rounded border-surface-300 text-primary-600 focus:ring-primary-500 w-4 h-4"
              />
              <span>I confirm that I want to launch the official uninstaller for this software.</span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-surface-200">
              <button
                onClick={() => {
                  setAppToUninstall(null);
                  setUninstallConfirmed(false);
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-text-muted hover:bg-surface-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => handleAppAction(appToUninstall.id, "uninstall", true)}
                disabled={!uninstallConfirmed || actionInProgress === appToUninstall.id}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {actionInProgress === appToUninstall.id ? "Launching..." : "Launch Official Uninstaller"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: APPLICATION TECHNICAL DETAILS */}
      {selectedAppForDetails && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-surface-300 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-surface-200">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-primary-100 text-primary-800 font-bold flex items-center justify-center text-sm">
                  {selectedAppForDetails.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <h3 className="font-bold text-sm text-text-main">{selectedAppForDetails.name}</h3>
                  <p className="text-xs text-text-muted">{selectedAppForDetails.publisher || "Unknown Publisher"}</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedAppForDetails(null)}
                className="p-1 rounded-lg text-text-muted hover:text-text-main hover:bg-surface-200 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-surface-50 border border-surface-200">
                  <span className="text-[10px] font-bold uppercase text-text-muted block">Installed Version</span>
                  <span className="font-mono font-semibold text-text-main">{selectedAppForDetails.version || "Unspecified"}</span>
                </div>
                <div className="p-3 rounded-xl bg-surface-50 border border-surface-200">
                  <span className="text-[10px] font-bold uppercase text-text-muted block">Latest Known Version</span>
                  <span className="font-mono font-semibold text-purple-700">{selectedAppForDetails.latest_version || "Up to date"}</span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-surface-50 border border-surface-200 space-y-1">
                <span className="text-[10px] font-bold uppercase text-text-muted block">Installation Directory</span>
                <p className="font-mono text-text-main break-all">{selectedAppForDetails.install_location || "Not specified"}</p>
              </div>

              <div className="p-3 rounded-xl bg-surface-50 border border-surface-200 space-y-1">
                <span className="text-[10px] font-bold uppercase text-text-muted block">Verified Binary Path</span>
                <p className="font-mono text-text-main break-all">{selectedAppForDetails.executable_path || "None identified"}</p>
              </div>

              <div className="p-3 rounded-xl bg-surface-50 border border-surface-200 space-y-1">
                <span className="text-[10px] font-bold uppercase text-text-muted block">Health Assessment</span>
                <p className="text-text-main">{selectedAppForDetails.health_notes || "Verified healthy on system."}</p>
              </div>

              <div className="p-3 rounded-xl bg-surface-50 border border-surface-200 space-y-1">
                <span className="text-[10px] font-bold uppercase text-text-muted block">Safety Rule & Guarantee</span>
                <p className="text-text-muted">{selectedAppForDetails.safety_note}</p>
              </div>
            </div>

            <div className="flex items-center justify-end pt-3 border-t border-surface-200">
              <button
                onClick={() => setSelectedAppForDetails(null)}
                className="px-4 py-2 bg-surface-200 hover:bg-surface-300 text-text-main rounded-xl text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

