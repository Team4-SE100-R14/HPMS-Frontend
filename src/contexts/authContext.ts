import { createContext } from "react";
import type { AuthUser } from "@/types/account";
import type { AccessTokenClaims, AuthTokenResponse } from "@/types/auth";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

export interface AuthContextValue {
  status: AuthStatus;
  isAuthenticated: boolean;
  isLoading: boolean;
  user: AuthUser | null;
  claims: AccessTokenClaims | null;
  mustChangePassword: boolean;
  completeAuthSession: (
    tokenResponse: AuthTokenResponse,
    displayHint?: string | null,
  ) => AuthUser | null;
  refreshSession: () => Promise<string | null>;
  logout: (options?: { allDevices?: boolean }) => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

