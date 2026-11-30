/**
 * Frontend client service for Project Intelligence, Hygiene findings, and Central Organization.
 */

import { fetchWithAuth } from './api';

export interface ProjectFindingItem {
  id: number;
  project_id: string;
  finding_type: 'empty_file' | 'empty_folder' | 'unwanted_artifact';
  relative_path: string;
  absolute_path: string;
  size_bytes: number;
  description: string;
  status: 'pending' | 'keep' | 'deleted' | 'moved';
  action_taken_at: string | null;
  created_at: string;
}

export interface ProjectTreeNode {
  name: string;
  relative_path: string;
  is_dir: boolean;
  size_bytes: number;
  is_empty: boolean;
  is_unwanted: boolean;
  status: 'normal' | 'empty' | 'unwanted';
  children: ProjectTreeNode[];
}

export interface ProjectStructureResponse {
  project_id: string;
  project_name: string;
  root_path: string;
  project_type: string;
  files_count: number;
  folders_count: number;
  findings_count: number;
  findings: ProjectFindingItem[];
  tree: ProjectTreeNode;
}

export interface ProjectItem {
  id: string;
  name: string;
  root_path: string;
  project_type: string;
  indicators: string[];
  status: string;
  central_target_path: string | null;
  files_count: number;
  folders_count: number;
  is_in_main_folder: boolean;
  pending_findings_count: number;
  total_findings_count: number;
  findings: ProjectFindingItem[];
  created_at: string;
}

export interface ProjectsSummaryResponse {
  total_projects: number;
  need_review_count: number;
  organization_suggestions_count: number;
  main_folder_path: string;
  projects: ProjectItem[];
}

export interface ProjectsListResponse {
  projects: ProjectItem[];
  total_projects: number;
}

export interface FindingActionResponse {
  finding_id: number;
  action: string;
  status: string;
  message: string;
}

export interface OrganizationProposalItem {
  project_id: string;
  name: string;
  source_path: string;
  destination_path: string;
  structure_preserved: boolean;
  files_count: number;
  folders_count: number;
  status: string;
}

export interface OrganizationPlanResponse {
  central_directory: string;
  total_proposals: number;
  proposals: OrganizationProposalItem[];
}

export interface BatchOrganizeResponse {
  organized_count: number;
  destination_directory: string;
  results: Array<{
    project_id: string;
    name: string;
    status: string;
    destination?: string;
    reason?: string;
  }>;
  message: string;
}

export interface UndoOrganizeResponse {
  success: boolean;
  reverted_count: number;
  message: string;
}

export interface ProjectOrganizeResponse {
  project_id: string;
  project_name: string;
  source_path: string;
  destination_path: string;
  status: string;
  message: string;
}

export const projectService = {
  /**
   * Fetch all detected projects.
   */
  async getProjects(): Promise<ProjectsListResponse> {
    return fetchWithAuth<ProjectsListResponse>('/api/v1/projects');
  },

  /**
   * Fetch project intelligence dashboard summary metrics.
   */
  async getSummary(): Promise<ProjectsSummaryResponse> {
    return fetchWithAuth<ProjectsSummaryResponse>('/api/v1/projects/summary');
  },

  /**
   * Automatically scan laptop drives and user folders to discover software projects.
   */
  async discoverProjects(): Promise<ProjectsListResponse> {
    return fetchWithAuth<ProjectsListResponse>('/api/v1/projects/discover', {
      method: 'POST',
    });
  },

  /**
   * Inspect a specific project directory for findings.
   */
  async inspectProject(rootPath: string, scanId?: string): Promise<ProjectItem> {
    return fetchWithAuth<ProjectItem>('/api/v1/projects/inspect', {
      method: 'POST',
      body: JSON.stringify({
        root_path: rootPath,
        scan_id: scanId,
      }),
    });
  },

  /**
   * Fetch project structure tree hierarchy and items requiring attention.
   */
  async getProjectStructure(projectId: string): Promise<ProjectStructureResponse> {
    return fetchWithAuth<ProjectStructureResponse>(`/api/v1/projects/${projectId}/structure`);
  },

  /**
   * Execute Keep, Delete, or Move action for a specific finding.
   */
  async executeFindingAction(
    findingId: number,
    action: 'keep' | 'delete' | 'move',
    targetMoveDir?: string
  ): Promise<FindingActionResponse> {
    return fetchWithAuth<FindingActionResponse>(
      `/api/v1/projects/findings/${findingId}/action`,
      {
        method: 'POST',
        body: JSON.stringify({
          action,
          target_move_dir: targetMoveDir,
        }),
      }
    );
  },

  /**
   * Get proposed moves for projects outside central Projects directory.
   */
  async getOrganizationProposals(centralDir?: string): Promise<OrganizationPlanResponse> {
    const query = centralDir ? `?central_dir=${encodeURIComponent(centralDir)}` : '';
    return fetchWithAuth<OrganizationPlanResponse>(`/api/v1/projects/organization/proposals${query}`);
  },

  /**
   * Accept organization plan and move projects into central folder.
   */
  async applyBatchOrganization(
    centralDirectory?: string,
    projectIds?: string[]
  ): Promise<BatchOrganizeResponse> {
    return fetchWithAuth<BatchOrganizeResponse>(
      '/api/v1/projects/organization/batch-apply',
      {
        method: 'POST',
        body: JSON.stringify({
          central_directory: centralDirectory,
          project_ids: projectIds,
        }),
      }
    );
  },

  /**
   * 1-Click Undo to restore moved projects back to their previous locations.
   */
  async undoOrganization(): Promise<UndoOrganizeResponse> {
    return fetchWithAuth<UndoOrganizeResponse>(
      '/api/v1/projects/organization/undo',
      {
        method: 'POST',
      }
    );
  },

  /**
   * Move single project root intact into a central Projects directory.
   */
  async organizeProject(
    projectId: string,
    centralProjectsDir?: string
  ): Promise<ProjectOrganizeResponse> {
    return fetchWithAuth<ProjectOrganizeResponse>(
      `/api/v1/projects/${projectId}/organize`,
      {
        method: 'POST',
        body: JSON.stringify({
          central_projects_dir: centralProjectsDir,
        }),
      }
    );
  },
};
