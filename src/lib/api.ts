const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export class ApiRequestError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

export const tokenStore = {
  get access() {
    return typeof window === "undefined" ? null : localStorage.getItem("accessToken");
  },
  get refresh() {
    return typeof window === "undefined" ? null : localStorage.getItem("refreshToken");
  },
  get companyId() {
    return typeof window === "undefined" ? null : localStorage.getItem("companyId");
  },
  setTokens(access: string, refresh: string) {
    localStorage.setItem("accessToken", access);
    localStorage.setItem("refreshToken", refresh);
  },
  setCompany(id: string) {
    localStorage.setItem("companyId", id);
  },
  clear() {
    localStorage.removeItem("accessToken");
    localStorage.removeItem("refreshToken");
    localStorage.removeItem("companyId");
  },
};

let refreshing: Promise<boolean> | null = null;

async function tryRefresh(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      const token = tokenStore.refresh;
      if (!token) return false;
      try {
        const res = await fetch(`${API_URL}/api/v1/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken: token }),
        });
        if (!res.ok) return false;
        const body = await res.json();
        tokenStore.setTokens(body.accessToken, body.refreshToken);
        return true;
      } catch {
        return false;
      } finally {
        refreshing = null;
      }
    })();
  }
  return refreshing;
}

export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown; retry?: boolean } = {}
): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (tokenStore.access) headers.Authorization = `Bearer ${tokenStore.access}`;
  if (tokenStore.companyId) headers["x-company-id"] = tokenStore.companyId;

  const res = await fetch(`${API_URL}/api/v1${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  if (res.status === 401 && options.retry !== false) {
    if (await tryRefresh()) return api<T>(path, { ...options, retry: false });
    tokenStore.clear();
    if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login"))
      window.location.href = "/login";
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new ApiRequestError(res.status, body.error ?? "Request failed");
  }
  return res.json();
}

/** Multipart upload — same auth/refresh handling as api(), but sends FormData. */
export async function apiUpload<T>(path: string, file: File, retry = true): Promise<T> {
  const headers: Record<string, string> = {};
  if (tokenStore.access) headers.Authorization = `Bearer ${tokenStore.access}`;
  if (tokenStore.companyId) headers["x-company-id"] = tokenStore.companyId;

  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${API_URL}/api/v1${path}`, { method: "POST", headers, body: form });

  if (res.status === 401 && retry) {
    if (await tryRefresh()) return apiUpload<T>(path, file, false);
    tokenStore.clear();
    if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login"))
      window.location.href = "/login";
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new ApiRequestError(res.status, body.error ?? "Upload failed");
  }
  return res.json();
}
