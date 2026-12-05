import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export interface UserProfile {
  full_name: string;
  phone?: string | null;
  city?: string | null;
  language: string;
  theme: "light" | "dark";
  notifications_enabled: boolean;
  ai_consent_given: boolean;
  save_ai_history: boolean;
}

export interface AuthUser {
  id: number;
  email: string;
  role: "USER" | "ADMIN";
  profile?: UserProfile;
}

interface AppState {
  accessToken: string | null;
  refreshToken: string | null;
  user: AuthUser | null;
  isGuest: boolean;
  theme: "light" | "dark";
  adminPreviewAsUser: boolean;
  customApiUrl: string | null;
  setAuth: (accessToken: string, refreshToken: string, user: AuthUser) => void;
  setUser: (user: AuthUser) => void;
  enterGuestMode: () => void;
  logout: () => void;
  setTheme: (theme: "light" | "dark") => void;
  setAdminPreviewAsUser: (val: boolean) => void;
  setCustomApiUrl: (url: string | null) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      isGuest: true,
      theme: "light",
      adminPreviewAsUser: false,
      customApiUrl: null,
      setAuth: (accessToken, refreshToken, user) =>
        set({
          accessToken,
          refreshToken,
          user,
          isGuest: false,
          theme: (user.profile?.theme as "light" | "dark") || "light",
        }),
      setUser: (user) =>
        set((state) => ({
          user,
          theme: (user.profile?.theme as "light" | "dark") || state.theme,
        })),
      enterGuestMode: () => set({ accessToken: null, refreshToken: null, user: null, isGuest: true }),
      logout: () =>
        set({
          accessToken: null,
          refreshToken: null,
          user: null,
          isGuest: true,
          adminPreviewAsUser: false,
        }),
      setTheme: (theme) => set({ theme }),
      setAdminPreviewAsUser: (val) => set({ adminPreviewAsUser: val }),
      setCustomApiUrl: (customApiUrl) => set({ customApiUrl }),
    }),
    {
      name: "zan-men-tartip-store",
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
