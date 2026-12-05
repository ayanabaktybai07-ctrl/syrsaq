import { Platform } from "react-native";
import { useAppStore } from "../store/useAppStore";

const DEFAULT_API =
  Platform.OS === "web"
    ? "http://localhost:8000/api"
    : process.env.EXPO_PUBLIC_API_URL || "http://172.20.10.3:8000/api";

export function getApiUrl(): string {
  const custom = useAppStore.getState().customApiUrl;
  if (custom && custom.trim()) {
    return custom.trim().replace(/\/+$/, "");
  }
  return DEFAULT_API;
}

export const API_URL = DEFAULT_API;

async function tryRefreshToken(): Promise<string | null> {
  const { refreshToken, setAuth, user, logout } = useAppStore.getState();
  if (!refreshToken) return null;
  try {
    const res = await fetch(`${getApiUrl()}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!res.ok) {
      logout();
      return null;
    }
    const data = await res.json();
    if (user) {
      setAuth(data.access_token, data.refresh_token, user);
    }
    return data.access_token;
  } catch {
    return null;
  }
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const { accessToken } = useAppStore.getState();
  const headers: Record<string, string> = {
    ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
    ...(options.headers as Record<string, string>),
  };

  if (accessToken) {
    headers["Authorization"] = `Bearer ${accessToken}`;
  }

  let response = await fetch(`${getApiUrl()}${path}`, { ...options, headers });

  if (response.status === 401 && accessToken) {
    const newAccess = await tryRefreshToken();
    if (newAccess) {
      headers["Authorization"] = `Bearer ${newAccess}`;
      response = await fetch(`${getApiUrl()}${path}`, { ...options, headers });
    }
  }

  if (!response.ok) {
    let message = "Сервермен байланыс кезінде қате орын алды.";
    try {
      const err = await response.json();
      if (err.detail) {
        message = typeof err.detail === "string" ? err.detail : JSON.stringify(err.detail);
      }
    } catch {
      // ignore json parse error
    }
    throw new Error(message);
  }

  return response.json() as Promise<T>;
}
