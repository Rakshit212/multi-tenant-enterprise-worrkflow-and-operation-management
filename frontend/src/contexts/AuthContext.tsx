import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  api,
  ORG_STORAGE_KEY,
  REFRESH_STORAGE_KEY,
  TOKEN_STORAGE_KEY,
} from "../services/api";
import { AuthResponse, OrgMembership, User } from "../types";

interface AuthContextValue {
  user: User | null;
  organizations: OrgMembership[];
  activeOrg: OrgMembership | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  can: (permission: string) => boolean;
  loginWithTokens: (data: AuthResponse) => void;
  switchOrganization: (orgId: string) => void;
  refreshProfile: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [organizations, setOrganizations] = useState<OrgMembership[]>([]);
  const [activeOrgId, setActiveOrgId] = useState<string | null>(() =>
    localStorage.getItem(ORG_STORAGE_KEY)
  );
  const [isLoading, setIsLoading] = useState(true);

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(REFRESH_STORAGE_KEY);
    localStorage.removeItem(ORG_STORAGE_KEY);
    setUser(null);
    setOrganizations([]);
    setActiveOrgId(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) {
      setIsLoading(false);
      return;
    }
    try {
      const res = await api.get<{ user: User; organizations: OrgMembership[] }>("/auth/me");
      setUser(res.data.user);
      setOrganizations(res.data.organizations);
      const savedOrg = localStorage.getItem(ORG_STORAGE_KEY);
      const valid = res.data.organizations.find((o) => o.organization_id === savedOrg);
      const chosen = valid
        ? valid.organization_id
        : res.data.organizations[0]?.organization_id || null;
      if (chosen) {
        localStorage.setItem(ORG_STORAGE_KEY, chosen);
        setActiveOrgId(chosen);
      }
    } catch {
      clearSession();
    } finally {
      setIsLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    refreshProfile();
    const handleExpiry = () => clearSession();
    window.addEventListener("ef:auth-expired", handleExpiry);
    return () => window.removeEventListener("ef:auth-expired", handleExpiry);
  }, [refreshProfile, clearSession]);

  const loginWithTokens = useCallback((data: AuthResponse) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, data.access_token);
    localStorage.setItem(REFRESH_STORAGE_KEY, data.refresh_token);
    const chosenOrg =
      data.active_organization_id || data.organizations[0]?.organization_id || null;
    if (chosenOrg) {
      localStorage.setItem(ORG_STORAGE_KEY, chosenOrg);
    }
    setUser(data.user);
    setOrganizations(data.organizations);
    setActiveOrgId(chosenOrg);
    setIsLoading(false);
  }, []);

  const switchOrganization = useCallback((orgId: string) => {
    localStorage.setItem(ORG_STORAGE_KEY, orgId);
    setActiveOrgId(orgId);
  }, []);

  const logout = useCallback(async () => {
    const refreshToken = localStorage.getItem(REFRESH_STORAGE_KEY);
    try {
      if (localStorage.getItem(TOKEN_STORAGE_KEY)) {
        await api.post("/auth/logout", { refresh_token: refreshToken });
      }
    } catch {
      // ignore network error on logout
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const activeOrg =
    organizations.find((o) => o.organization_id === activeOrgId) ||
    organizations[0] ||
    null;

  const can = useCallback(
    (permission: string) => {
      if (!user || !activeOrg) return false;
      if (user.is_super_admin || activeOrg.role_name === "super_admin") return true;
      return activeOrg.permissions.includes(permission);
    },
    [user, activeOrg]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        organizations,
        activeOrg,
        isLoading,
        isAuthenticated: Boolean(user),
        can,
        loginWithTokens,
        switchOrganization,
        refreshProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
