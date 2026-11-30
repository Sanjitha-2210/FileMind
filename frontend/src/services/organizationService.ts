import { fetchWithAuth } from "./api";

export interface OrganizationPlanSummary {
  id: string;
  scan_id: string;
  root_path: string;
  status: "draft" | "reviewed" | "approved" | "executed" | "reverted" | "archived";
  total_files: number;
  suggested_files: number;
  unchanged_files: number;
  conflict_count: number;
  created_at: string;
  updated_at: string;
}

export interface OrganizationPlanDetail extends OrganizationPlanSummary {
  category_distribution: Record<string, number>;
  confidence_distribution: Record<string, number>;
}

export interface OrganizationEntryItem {
  id: number;
  plan_id: string;
  scanned_file_id: number;
  original_path: string;
  proposed_path: string;
  category: string;
  reason: string;
  confidence: "High" | "Medium" | "Low";
  conflict_status: string;
  review_status: "pending" | "approved" | "rejected" | "keep_current" | "custom";
  custom_destination: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaginatedEntriesResponse {
  plan_id: string;
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  items: OrganizationEntryItem[];
}

export interface PreviewFolderNode {
  name: string;
  path: string;
  file_count: number;
  files: string[];
  children?: PreviewFolderNode[];
}

export interface OrganizationPreviewResponse {
  plan_id: string;
  root_path: string;
  before_tree: PreviewFolderNode[];
  after_tree: PreviewFolderNode[];
}

export interface ExecutionRecordItem {
  id: number;
  plan_id: string;
  entry_id: number;
  source_path: string;
  target_path: string;
  status: string;
  error_message?: string | null;
  executed_at: string;
  reverted_at?: string | null;
}

export interface OrganizationGroupItem {
  id: number;
  plan_id: string;
  name: string;
  group_type: string;
  confidence: "High" | "Medium" | "Low";
  reason: string;
  target_folder: string;
  file_count: number;
  file_ids: number[];
}

export interface ModelStatusResponse {
  embedding_engine: string;
  dimensions: number;
  ollama_available: boolean;
  ollama_model: string;
  ollama_endpoint: string;
  device: string;
  cache_size: number;
}

export interface ExecutePlanResponse {
  plan_id: string;
  status: string;
  dry_run: boolean;
  total_eligible: number;
  moved_count: number;
  skipped_count: number;
  failed_count: number;
  message: string;
  records: ExecutionRecordItem[];
}

export interface UndoPlanResponse {
  plan_id: string;
  status: string;
  total_reverted: number;
  failed_revert_count: number;
  message: string;
}

export const organizationService = {
  /**
   * Generates an organization plan from a completed scan session.
   */
  analyzeScan: async (scanId: string): Promise<OrganizationPlanDetail> => {
    return fetchWithAuth<OrganizationPlanDetail>("/api/v1/organization/analyze", {
      method: "POST",
      body: JSON.stringify({ scan_id: scanId }),
    });
  },

  /**
   * Retrieves list of all generated organization plans.
   */
  listPlans: async (limit: number = 20): Promise<OrganizationPlanSummary[]> => {
    return fetchWithAuth<OrganizationPlanSummary[]>(`/api/v1/organization/plans?limit=${limit}`);
  },

  /**
   * Retrieves detailed metrics for a specific organization plan.
   */
  getPlan: async (planId: string): Promise<OrganizationPlanDetail> => {
    return fetchWithAuth<OrganizationPlanDetail>(`/api/v1/organization/plans/${planId}`);
  },

  /**
   * Retrieves paginated recommendations with filtering and search.
   */
  getEntries: async (
    planId: string,
    params: {
      page?: number;
      page_size?: number;
      search?: string;
      category?: string;
      confidence?: string;
      conflict_status?: string;
      review_status?: string;
    } = {}
  ): Promise<PaginatedEntriesResponse> => {
    const query = new URLSearchParams();
    if (params.page) query.set("page", params.page.toString());
    if (params.page_size) query.set("page_size", params.page_size.toString());
    if (params.search) query.set("search", params.search);
    if (params.category && params.category !== "all") query.set("category", params.category);
    if (params.confidence && params.confidence !== "all") query.set("confidence", params.confidence);
    if (params.conflict_status && params.conflict_status !== "all") query.set("conflict_status", params.conflict_status);
    if (params.review_status && params.review_status !== "all") query.set("review_status", params.review_status);

    const qs = query.toString();
    return fetchWithAuth<PaginatedEntriesResponse>(`/api/v1/organization/plans/${planId}/entries${qs ? `?${qs}` : ""}`);
  },

  /**
   * Retrieves before/after folder structure preview trees.
   */
  getPreview: async (planId: string): Promise<OrganizationPreviewResponse> => {
    return fetchWithAuth<OrganizationPreviewResponse>(`/api/v1/organization/plans/${planId}/preview`);
  },

  /**
   * Updates an individual recommendation (e.g., custom destination or review status).
   */
  updateEntry: async (
    planId: string,
    entryId: number,
    update: { review_status?: string; custom_destination?: string }
  ): Promise<OrganizationEntryItem> => {
    return fetchWithAuth<OrganizationEntryItem>(`/api/v1/organization/plans/${planId}/entries/${entryId}`, {
      method: "PATCH",
      body: JSON.stringify(update),
    });
  },

  /**
   * Bulk updates review status for multiple recommendations.
   */
  bulkReview: async (
    planId: string,
    entryIds: number[],
    action: "approve" | "reject" | "keep_current"
  ): Promise<{ message: string; count: number }> => {
    return fetchWithAuth<{ message: string; count: number }>(`/api/v1/organization/plans/${planId}/review`, {
      method: "POST",
      body: JSON.stringify({ entry_ids: entryIds, action }),
    });
  },

  /**
   * Approves plan recommendations and physically moves files on the local filesystem.
   */
  approvePlan: async (
    planId: string
  ): Promise<{
    message: string;
    status: string;
    moved_count?: number;
    failed_count?: number;
    skipped_count?: number;
  }> => {
    return fetchWithAuth<{
      message: string;
      status: string;
      moved_count?: number;
      failed_count?: number;
      skipped_count?: number;
    }>(`/api/v1/organization/plans/${planId}/approve`, {
      method: "POST",
    });
  },

  /**
   * Archives an organization plan.
   */
  archivePlan: async (planId: string): Promise<{ message: string; status: string }> => {
    return fetchWithAuth<{ message: string; status: string }>(`/api/v1/organization/plans/${planId}/archive`, {
      method: "POST",
    });
  },

  /**
   * Deletes a saved plan without modifying original files.
   */
  deletePlan: async (planId: string): Promise<{ message: string }> => {
    return fetchWithAuth<{ message: string }>(`/api/v1/organization/plans/${planId}`, {
      method: "DELETE",
    });
  },

  /**
   * Executes approved plan recommendations on the real filesystem.
   */
  executePlan: async (planId: string, dryRun: boolean = false): Promise<ExecutePlanResponse> => {
    return fetchWithAuth<ExecutePlanResponse>(`/api/v1/organization/plans/${planId}/execute`, {
      method: "POST",
      body: JSON.stringify({ dry_run: dryRun }),
    });
  },

  /**
   * Undoes and restores moved files back to their exact original locations.
   */
  undoPlan: async (planId: string): Promise<UndoPlanResponse> => {
    return fetchWithAuth<UndoPlanResponse>(`/api/v1/organization/plans/${planId}/undo`, {
      method: "POST",
    });
  },

  /**
   * Retrieves audit log of file movements for this plan.
   */
  getExecutions: async (planId: string): Promise<ExecutionRecordItem[]> => {
    return fetchWithAuth<ExecutionRecordItem[]>(`/api/v1/organization/plans/${planId}/executions`);
  },

  /**
   * Retrieves detected semantic context groups for a plan.
   */
  getPlanGroups: async (planId: string): Promise<OrganizationGroupItem[]> => {
    return fetchWithAuth<OrganizationGroupItem[]>(`/api/v1/organization/plans/${planId}/groups`);
  },

  /**
   * Retrieves AI/ML embedding engine and Ollama connectivity status.
   */
  getModelStatus: async (): Promise<ModelStatusResponse> => {
    return fetchWithAuth<ModelStatusResponse>("/api/v1/organization/model-status");
  },
};
