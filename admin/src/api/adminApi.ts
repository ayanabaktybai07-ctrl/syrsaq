const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000/api";

export function getStoredToken(): string | null {
  return localStorage.getItem("zmt_admin_token");
}

export function setStoredToken(token: string | null) {
  if (token) localStorage.setItem("zmt_admin_token", token);
  else localStorage.removeItem("zmt_admin_token");
}

export async function adminFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  if (!res.ok) {
    let msg = "Сервер қатесі орын алды.";
    try {
      const err = await res.json();
      if (err.detail) msg = typeof err.detail === "string" ? err.detail : JSON.stringify(err.detail);
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}
