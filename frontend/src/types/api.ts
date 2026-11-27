export interface HealthResponse {
  status: string;
  app_name: string;
  version: string;
  environment: string;
  python_version: string;
  database_connected: boolean;
  timestamp: string;
}

export interface SystemInfoResponse {
  platform: string;
  machine: string;
  read_only_mode: boolean;
  cloud_connected: boolean;
}
