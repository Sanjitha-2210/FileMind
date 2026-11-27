import { fetchWithAuth } from "./api";
import { HealthResponse, SystemInfoResponse } from "../types/api";

export async function checkBackendHealth(): Promise<HealthResponse> {
  return fetchWithAuth<HealthResponse>("/api/v1/health");
}

export async function getSystemInfo(): Promise<SystemInfoResponse> {
  return fetchWithAuth<SystemInfoResponse>("/api/v1/system/info");
}
