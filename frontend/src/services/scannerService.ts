import { fetchWithAuth } from "./api";

export interface ScanStartResponse {
  scan_id: string;
  status: string;
  root_path: string;
  directory_name: string;
  message: string;
}

export interface ScanStatusResponse {
  scan_id: string;
  status: "pending" | "running" | "completed" | "completed_with_errors" | "cancelled" | "failed";
  root_path: string;
  total_files: number;
  total_directories: number;
  total_size_bytes: number;
  error_count: number;
  started_at: string;
  completed_at: string | null;
  duration_seconds: number | null;
}

export interface ScannedFileItem {
  id: number;
  scan_id: string;
  name: string;
  extension: string;
  file_type: string;
  size_bytes: number;
  size_formatted?: string;
  created_at: string | null;
  modified_at: string | null;
  accessed_at: string | null;
  relative_path: string;
  parent_path: string;
  is_hidden: boolean;
  is_readonly: boolean;
  is_symlink: boolean;
  scan_status: string;
}

export interface ScannedFilesPaginatedResponse {
  scan_id: string;
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  items: ScannedFileItem[];
}

export interface CategorySummary {
  category: string;
  count: number;
  total_size_bytes: number;
  percentage_of_files?: number;
  percentage_of_size?: number;
}

export interface ScanSummaryResponse {
  scan_id: string;
  root_path: string;
  status: string;
  total_files: number;
  total_directories: number;
  total_size_bytes: number;
  error_count: number;
  duration_seconds: number | null;
  categories: CategorySummary[];
}

export interface ScanErrorItem {
  id: number;
  scan_id: string;
  relative_path: string;
  error_type: string;
  message: string;
  occurred_at: string;
}

export interface ScanErrorsResponse {
  scan_id: string;
  total_errors: number;
  errors: ScanErrorItem[];
}

export interface ScanListItem {
  id: string;
  root_path: string;
  status: string;
  started_at: string;
  completed_at: string | null;
  total_files: number;
  total_size_bytes: number;
  error_count: number;
}

export interface ScanListResponse {
  scans: ScanListItem[];
  total: number;
}

export const scannerService = {
  /**
   * Initiates a new scan session for a given folder path.
   */
  startScan: async (rootPath: string): Promise<ScanStartResponse> => {
    return fetchWithAuth<ScanStartResponse>("/api/v1/scans", {
      method: "POST",
      body: JSON.stringify({ root_path: rootPath }),
    });
  },

  /**
   * Retrieves the live status and progress counters of a scan.
   */
  getScanStatus: async (scanId: string): Promise<ScanStatusResponse> => {
    return fetchWithAuth<ScanStatusResponse>(`/api/v1/scans/${scanId}/status`);
  },

  /**
   * Retrieves paginated scanned files with optional filtering and sorting.
   */
  getScannedFiles: async (
    scanId: string,
    params: {
      page?: number;
      page_size?: number;
      search?: string;
      file_type?: string;
      sort_by?: "name" | "size" | "modified";
      sort_order?: "asc" | "desc";
    } = {}
  ): Promise<ScannedFilesPaginatedResponse> => {
    const query = new URLSearchParams();
    if (params.page) query.set("page", params.page.toString());
    if (params.page_size) query.set("page_size", params.page_size.toString());
    if (params.search) query.set("search", params.search);
    if (params.file_type && params.file_type !== "all") query.set("file_type", params.file_type);
    if (params.sort_by) query.set("sort_by", params.sort_by);
    if (params.sort_order) query.set("sort_order", params.sort_order);

    const queryString = query.toString();
    const endpoint = `/api/v1/scans/${scanId}/files${queryString ? `?${queryString}` : ""}`;
    return fetchWithAuth<ScannedFilesPaginatedResponse>(endpoint);
  },

  /**
   * Retrieves high-level category distribution and metrics for a scan.
   */
  getScanSummary: async (scanId: string): Promise<ScanSummaryResponse> => {
    return fetchWithAuth<ScanSummaryResponse>(`/api/v1/scans/${scanId}/summary`);
  },

  /**
   * Requests immediate cancellation of an active scan.
   */
  cancelScan: async (scanId: string): Promise<{ scan_id: string; status: string; message: string }> => {
    return fetchWithAuth<{ scan_id: string; status: string; message: string }>(`/api/v1/scans/${scanId}/cancel`, {
      method: "POST",
    });
  },

  /**
   * Lists past scan sessions for quick review.
   */
  listScans: async (limit: number = 20): Promise<ScanListResponse> => {
    return fetchWithAuth<ScanListResponse>(`/api/v1/scans?limit=${limit}`);
  },

  /**
   * Retrieves error logs encountered during scanning.
   */
  getScanErrors: async (scanId: string): Promise<ScanErrorsResponse> => {
    return fetchWithAuth<ScanErrorsResponse>(`/api/v1/scans/${scanId}/errors`);
  },
};
