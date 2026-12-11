export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8010";

export class ApiError extends Error {
  status: number;
  body: unknown;

  constructor(status: number, body: unknown) {
    super(messageFrom(body));
    this.status = status;
    this.body = body;
  }
}

function messageFrom(body: unknown): string {
  if (!body || typeof body !== "object") return "Something went wrong";
  const record = body as Record<string, unknown>;
  if (typeof record.detail === "string") return record.detail;
  const parts: string[] = [];
  for (const value of Object.values(record)) {
    if (Array.isArray(value)) parts.push(value.map(String).join(" "));
    else if (typeof value === "string") parts.push(value);
  }
  return parts.join(" ") || "Something went wrong";
}

type ApiOptions = Omit<RequestInit, "body"> & {
  json?: unknown;
  body?: BodyInit | null;
  auth?: boolean;
};

async function refreshAccess(): Promise<boolean> {
  const refresh = localStorage.getItem("hh_refresh");
  if (!refresh) return false;
  const response = await fetch(`${API_URL}/api/auth/token/refresh/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh }),
  });
  if (!response.ok) {
    localStorage.removeItem("hh_access");
    localStorage.removeItem("hh_refresh");
    return false;
  }
  const data = (await response.json()) as { access: string };
  localStorage.setItem("hh_access", data.access);
  return true;
}

export async function api<T>(path: string, options: ApiOptions = {}, retry = true): Promise<T> {
  const headers = new Headers(options.headers);
  const useAuth = options.auth !== false;
  if (useAuth) {
    const token = localStorage.getItem("hh_access");
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }
  let body = options.body;
  if (options.json !== undefined) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(options.json);
  }
  const response = await fetch(`${API_URL}${path}`, { ...options, headers, body });
  if (response.status === 401 && retry && useAuth) {
    const refreshed = await refreshAccess();
    if (refreshed) return api<T>(path, options, false);
  }
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { detail: text.slice(0, 180) };
    }
  }
  if (!response.ok) throw new ApiError(response.status, data);
  return data as T;
}

export async function apiBlob(path: string): Promise<Blob> {
  const headers = new Headers();
  const token = localStorage.getItem("hh_access");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  let response = await fetch(`${API_URL}${path}`, { headers });
  if (response.status === 401 && (await refreshAccess())) {
    headers.set("Authorization", `Bearer ${localStorage.getItem("hh_access")}`);
    response = await fetch(`${API_URL}${path}`, { headers });
  }
  if (!response.ok) throw new ApiError(response.status, { detail: "Could not open that document" });
  return response.blob();
}

export function asList<T>(data: T[] | { results?: T[] }): T[] {
  return Array.isArray(data) ? data : data.results ?? [];
}
