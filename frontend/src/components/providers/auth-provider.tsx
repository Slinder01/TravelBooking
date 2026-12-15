"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  clearSessionHint,
  fetchCurrentUser,
  logoutCurrentUser,
} from "@/lib/auth-client";
import { SessionUser } from "@/types/flights";

interface AuthContextValue {
  user: SessionUser | null;
  isLoading: boolean;
  logout: () => Promise<void>;
  clearUser: () => void;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    const currentUser = await fetchCurrentUser();
    setUser(currentUser);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    let isCancelled = false;

    fetchCurrentUser().then((currentUser) => {
      if (!isCancelled) {
        setUser(currentUser);
        setIsLoading(false);
      }
    });

    return () => {
      isCancelled = true;
    };
  }, []);

  const logout = useCallback(async () => {
    await logoutCurrentUser();
    setUser(null);
  }, []);

  const clearUser = useCallback(() => {
    clearSessionHint();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      isLoading,
      logout,
      clearUser,
      refresh,
    }),
    [user, isLoading, logout, clearUser, refresh]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
