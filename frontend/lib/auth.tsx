"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { Role, User } from "@/lib/types";

interface RegisterInput {
  username: string;
  password: string;
  full_name: string;
  email: string;
  phone: string;
  role: "tenant" | "landlord";
}

interface AuthState {
  user: User | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<User>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function dashboardPath(role?: Role | string) {
  if (role === "admin") return "/admin";
  if (role === "landlord") return "/landlord";
  return "/tenant";
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("hh_access");
    if (!token) {
      setLoading(false);
      return;
    }
    api<User>("/api/auth/me/")
      .then(setUser)
      .catch(() => {
        localStorage.removeItem("hh_access");
        localStorage.removeItem("hh_refresh");
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (username: string, password: string) => {
    const data = await api<{ access: string; refresh: string; user: User }>("/api/auth/token/", {
      method: "POST",
      json: { username, password },
      auth: false,
    });
    localStorage.setItem("hh_access", data.access);
    localStorage.setItem("hh_refresh", data.refresh);
    setUser(data.user);
    return data.user;
  };

  const register = async (input: RegisterInput) => {
    await api("/api/auth/register/", { method: "POST", json: input, auth: false });
  };

  const logout = () => {
    localStorage.removeItem("hh_access");
    localStorage.removeItem("hh_refresh");
    setUser(null);
  };

  const refreshUser = useCallback(async () => {
    setUser(await api<User>("/api/auth/me/"));
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
