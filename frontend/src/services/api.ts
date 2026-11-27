// Local backend API client with desktop token authorization

const API_BASE_URL = "http://127.0.0.1:8000";
// Default dev token matching backend core config
const AUTH_TOKEN = "filemind-dev-local-token-secure-2026";

export async function fetchWithAuth<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`;
  const headers = new Headers(options.headers || {});
  
  headers.set("Content-Type", "application/json");
  headers.set("X-FileMind-Auth-Token", AUTH_TOKEN);

  const response = await fetch(url, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`API error [${response.status}]: ${errorText || response.statusText}`);
  }

  return response.json() as Promise<T>;
}
