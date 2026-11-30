/**
 * System discovery, storage, application, and archive API client.
 */

import { fetchWithAuth } from "./api";

export interface DriveInfoItem {
  id: string;
  drive_letter: string;
  volume_name: string;
  drive_type: string;
  filesystem: string;
  total_bytes: number;
  used_bytes: number;
  free_bytes: number;
  available_bytes?: number;
  used_percent: number;
  is_accessible: boolean;
  is_system_drive: boolean;
  status?: string;
  last_scanned_at?: string | null;
  last_refreshed_at?: string | null;
}

export interface DrivesListResponse {
  drives: DriveInfoItem[];
  total_drives: number;
  system_drive: string;
}

export interface ScanPolicyInfo {
  protected_system_paths: string[];
  skip_reparse_points: boolean;
  skip_recycle_bin: boolean;
  allowed_scan_roots: string[];
  description: string;
}

export interface ApplicationItem {
  id: number;
  name: string;
  publisher: string;
  version: string;
  latest_version?: string;
  is_outdated?: boolean;
  install_location: string;
  executable_path?: string;
  display_icon?: string;
  uninstall_string?: string;
  quiet_uninstall_string?: string;
  install_date: string;
  estimated_size_bytes: number;
  app_type: string;
  health_status?: "healthy" | "attention_needed" | "missing_path" | "missing_executable" | "outdated";
  health_notes?: string;
  is_multiple_installation?: boolean;
  multiple_instance_group?: string;
  supported_actions?: string[];
  can_move: boolean;
  safety_note: string;
}

export interface ApplicationsResponse {
  applications: ApplicationItem[];
  total_count: number;
  healthy_count?: number;
  attention_count?: number;
  outdated_count?: number;
  multiple_instances_count?: number;
}

export interface ApplicationActionResponse {
  success: boolean;
  action: string;
  message: string;
  details?: Record<string, string | number | boolean>;
}

export interface LargeFileItem {
  name: string;
  path: string;
  size_bytes: number;
  category: string;
  last_modified: string;
}

export interface StorageAnalyticsResponse {
  drive_letter: string;
  total_bytes: number;
  used_bytes: number;
  free_bytes: number;
  duplicate_bytes?: number;
  duplicate_files_count?: number;
  potentially_unwanted_bytes?: number;
  potentially_unwanted_count?: number;
  empty_files_count?: number;
  empty_folders_count?: number;
  large_files_count?: number;
  archive_candidates_count?: number;
  archive_candidates_bytes?: number;
  category_distribution: Record<string, number>;
  largest_files: LargeFileItem[];
  potential_savings_bytes: number;
  confirmed_reclaimable_bytes?: number;
  baseline_status?: "not_started" | "running" | "completed" | "failed";
  monitoring_status?: "idle" | "active" | "paused" | "error" | "reconciling";
  total_indexed?: number;
  new_duplicates_detected?: number;
  new_empty_detected?: number;
  new_large_detected?: number;
  last_reconciled_at?: string | null;
  last_baseline_at?: string | null;
}

export interface StorageMonitorStatus {
  drive_letter: string;
  target_path: string;
  baseline_status: "not_started" | "running" | "completed" | "failed";
  monitoring_status: "idle" | "active" | "paused" | "error" | "reconciling";
  total_files_indexed: number;
  total_bytes_indexed: number;
  new_duplicates_count: number;
  new_empty_count: number;
  new_large_count: number;
  last_baseline_at?: string | null;
  last_reconciled_at?: string | null;
  is_watcher_active: boolean;
}

export interface StorageMonitorActionResponse {
  success: boolean;
  action: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface StorageRecommendationItem {
  id: number;
  drive_letter: string;
  target_path: string;
  recommendation_type: string;
  description: string;
  size_bytes: number;
  risk_level: "Low" | "Medium" | "High";
  action_type: string;
  status: string;
  created_at: string;
}

export interface StorageRecommendationsResponse {
  recommendations: StorageRecommendationItem[];
  total_reclaimable_bytes: number;
}

export interface StorageCleanupRequest {
  recommendation_ids?: number[];
  paths?: string[];
  clean_temp_files?: boolean;
  confirmed: boolean;
}

export interface StorageCleanupResponse {
  success: boolean;
  bytes_reclaimed: number;
  files_deleted_count: number;
  message: string;
  cleaned_items: string[];
}

export interface ArchiveItem {
  id: string;
  name: string;
  source_path: string;
  archive_path: string;
  original_size_bytes: number;
  archive_size_bytes: number;
  compression_ratio: string;
  checksum_sha256: string;
  is_verified: boolean;
  status: string;
  created_at: string;
  restored_at?: string | null;
}

export interface ArchivesListResponse {
  archives: ArchiveItem[];
  total_count: number;
}

export interface FileOperationJournalItem {
  id: number;
  operation_type: string;
  source_path: string;
  destination_path: string;
  source_checksum?: string | null;
  destination_checksum?: string | null;
  status: string;
  error_message?: string | null;
  executed_at: string;
  reverted_at?: string | null;
}

export interface JournalListResponse {
  operations: FileOperationJournalItem[];
  total_count: number;
}

export const systemService = {
  listDrives: async (): Promise<DrivesListResponse> => {
    // 1. Ultra-fast Tauri 2 native Rust IPC command (~0.1ms) when in desktop host
    try {
      if (typeof window !== "undefined" && ("__TAURI_INTERNALS__" in window || "__TAURI__" in window)) {
        const { invoke } = await import("@tauri-apps/api/core");
        const nativeDrives = await invoke<DriveInfoItem[]>("get_system_drives");
        if (Array.isArray(nativeDrives) && nativeDrives.length > 0) {
          const sys = nativeDrives.find((d) => d.is_system_drive)?.drive_letter || "C:";
          return {
            drives: nativeDrives,
            total_drives: nativeDrives.length,
            system_drive: sys,
          };
        }
      }
    } catch {
      // Fallback to local FastAPI endpoint
    }

    // 2. Local Python Win32 ctypes endpoint (~0.5ms)
    return fetchWithAuth<DrivesListResponse>("/api/v1/drives");
  },

  refreshDrives: async (): Promise<DrivesListResponse> => {
    return fetchWithAuth<DrivesListResponse>("/api/v1/drives/refresh", { method: "POST" });
  },

  getScanPolicies: async (): Promise<ScanPolicyInfo> => {
    return fetchWithAuth<ScanPolicyInfo>("/api/v1/drives/policies");
  },

  listApplications: async (): Promise<ApplicationsResponse> => {
    return fetchWithAuth<ApplicationsResponse>("/api/v1/applications");
  },

  refreshApplications: async (): Promise<ApplicationsResponse> => {
    return fetchWithAuth<ApplicationsResponse>("/api/v1/applications/scan", { method: "POST" });
  },

  executeAppAction: async (
    appId: number,
    action: "open" | "open_folder" | "check_update" | "uninstall",
    confirmed: boolean = false
  ): Promise<ApplicationActionResponse> => {
    return fetchWithAuth<ApplicationActionResponse>(`/api/v1/applications/${appId}/action`, {
      method: "POST",
      body: JSON.stringify({ action, confirmed }),
    });
  },

  getStorageAnalytics: async (drive?: string): Promise<StorageAnalyticsResponse> => {
    const q = drive ? `?drive=${encodeURIComponent(drive)}` : "";
    return fetchWithAuth<StorageAnalyticsResponse>(`/api/v1/storage/analytics${q}`);
  },

  getStorageRecommendations: async (drive?: string): Promise<StorageRecommendationsResponse> => {
    const q = drive ? `?drive=${encodeURIComponent(drive)}` : "";
    return fetchWithAuth<StorageRecommendationsResponse>(`/api/v1/storage/recommendations${q}`);
  },

  executeCleanup: async (request: StorageCleanupRequest): Promise<StorageCleanupResponse> => {
    return fetchWithAuth<StorageCleanupResponse>("/api/v1/storage/cleanup", {
      method: "POST",
      body: JSON.stringify(request),
    });
  },

  createArchive: async (sourcePath: string, archiveName: string, deleteSource: boolean = false): Promise<ArchiveItem> => {
    return fetchWithAuth<ArchiveItem>("/api/v1/storage/archive", {
      method: "POST",
      body: JSON.stringify({
        source_path: sourcePath,
        archive_name: archiveName,
        delete_source_after: deleteSource,
      }),
    });
  },

  restoreArchive: async (archiveId: string, targetDir?: string): Promise<{ id: string; status: string; extracted_to: string }> => {
    const q = targetDir ? `?target_dir=${encodeURIComponent(targetDir)}` : "";
    return fetchWithAuth<{ id: string; status: string; extracted_to: string }>(`/api/v1/storage/archive/${archiveId}/restore${q}`, {
      method: "POST",
    });
  },

  listArchives: async (): Promise<ArchivesListResponse> => {
    return fetchWithAuth<ArchivesListResponse>("/api/v1/storage/archives");
  },

  listJournal: async (limit: number = 50): Promise<JournalListResponse> => {
    return fetchWithAuth<JournalListResponse>(`/api/v1/storage/journal?limit=${limit}`);
  },

  rollbackJournal: async (journalId: number): Promise<{ success: boolean; message: string }> => {
    return fetchWithAuth<{ success: boolean; message: string }>(`/api/v1/storage/journal/${journalId}/rollback`, {
      method: "POST",
    });
  },

  getMonitorStatus: async (driveLetter?: string): Promise<StorageMonitorStatus> => {
    const q = driveLetter ? `?drive=${encodeURIComponent(driveLetter)}` : "";
    return fetchWithAuth<StorageMonitorStatus>(`/api/v1/storage/monitor/status${q}`);
  },

  runBaseline: async (driveLetter: string, targetPath?: string): Promise<StorageMonitorActionResponse> => {
    return fetchWithAuth<StorageMonitorActionResponse>("/api/v1/storage/monitor/baseline", {
      method: "POST",
      body: JSON.stringify({ drive_letter: driveLetter, target_path: targetPath }),
    });
  },

  startMonitoring: async (driveLetter: string): Promise<StorageMonitorActionResponse> => {
    return fetchWithAuth<StorageMonitorActionResponse>("/api/v1/storage/monitor/start", {
      method: "POST",
      body: JSON.stringify({ drive_letter: driveLetter }),
    });
  },

  pauseMonitoring: async (driveLetter: string): Promise<StorageMonitorActionResponse> => {
    return fetchWithAuth<StorageMonitorActionResponse>("/api/v1/storage/monitor/pause", {
      method: "POST",
      body: JSON.stringify({ drive_letter: driveLetter }),
    });
  },

  resumeMonitoring: async (driveLetter: string): Promise<StorageMonitorActionResponse> => {
    return fetchWithAuth<StorageMonitorActionResponse>("/api/v1/storage/monitor/resume", {
      method: "POST",
      body: JSON.stringify({ drive_letter: driveLetter }),
    });
  },

  reconcileStorage: async (driveLetter: string): Promise<StorageMonitorActionResponse> => {
    return fetchWithAuth<StorageMonitorActionResponse>("/api/v1/storage/monitor/reconcile", {
      method: "POST",
      body: JSON.stringify({ drive_letter: driveLetter }),
    });
  },

  resetMonitorBadges: async (driveLetter: string): Promise<StorageMonitorActionResponse> => {
    return fetchWithAuth<StorageMonitorActionResponse>("/api/v1/storage/monitor/reset-badges", {
      method: "POST",
      body: JSON.stringify({ drive_letter: driveLetter }),
    });
  },

  getCategoryFiles: async (
    category: string,
    driveLetter?: string,
    search?: string,
    limit: number = 200,
    offset: number = 0
  ): Promise<CategoryFilesResponse> => {
    const params = new URLSearchParams({
      category,
      limit: String(limit),
      offset: String(offset),
    });
    if (driveLetter) params.append("drive", driveLetter);
    if (search) params.append("search", search);
    return fetchWithAuth<CategoryFilesResponse>(`/api/v1/storage/category-files?${params.toString()}`);
  },

  keepStorageFiles: async (paths: string[], driveLetter?: string): Promise<StorageKeepResponse> => {
    return fetchWithAuth<StorageKeepResponse>("/api/v1/storage/keep", {
      method: "POST",
      body: JSON.stringify({ paths, drive_letter: driveLetter }),
    });
  },
};

export interface CategoryFileItem {
  id: number;
  name: string;
  canonical_path: string;
  size_bytes: number;
  extension: string;
  file_type: string;
  modified_time?: string;
  is_directory: boolean;
  is_empty: boolean;
  is_large: boolean;
  is_unwanted: boolean;
  is_archive_candidate: boolean;
  is_protected: boolean;
  is_project_file: boolean;
  duplicate_group?: string;
  status: string;
}

export interface CategoryFilesResponse {
  category: string;
  drive_letter: string;
  total_count: number;
  total_bytes: number;
  files: CategoryFileItem[];
}

export interface StorageKeepRequest {
  paths: string[];
  drive_letter?: string;
}

export interface StorageKeepResponse {
  success: boolean;
  count_kept: number;
  message: string;
  kept_items: string[];
}
