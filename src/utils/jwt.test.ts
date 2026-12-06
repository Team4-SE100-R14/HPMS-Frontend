import { describe, expect, it } from "vitest";
import type { BackendRole } from "@/types/auth";
import {
  backendRoleToUserRole,
  claimsToAuthUser,
  decodeAccessToken,
  isTokenExpired,
  normalizeAllowedRole,
} from "./jwt";
import { getDashboardPathForRole } from "./session";

function encodeBase64Url(value: string): string {
  return Buffer.from(value, "utf-8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function makeFakeJwt(payload: Record<string, unknown>): string {
  const header = encodeBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = encodeBase64Url(JSON.stringify(payload));
  return `${header}.${body}.signature`;
}

describe("jwt helpers", () => {
  it("decodes valid access JWT claims including UTF-8 fields", () => {
    const token = makeFakeJwt({
      sub: "USR-001",
      role: "DOCTOR",
      sid: "sid-123",
      khoaPhongIds: ["Khoa Ngoại tổng quát"],
      token_type: "access",
      pwd_change_required: false,
      exp: Math.floor(Date.now() / 1000) + 900,
    });

    const claims = decodeAccessToken(token);
    expect(claims).not.toBeNull();
    expect(claims?.sub).toBe("USR-001");
    expect(claims?.role).toBe("DOCTOR");
    expect(claims?.khoaPhongIds).toEqual(["Khoa Ngoại tổng quát"]);

    const user = claimsToAuthUser(claims!, "dat.nguyen");
    expect(user).toEqual({
      id: "USR-001",
      name: "dat.nguyen",
      role: "physician",
      department: "Khoa Ngoại tổng quát",
    });
  });

  it("rejects mfa_pending and malformed tokens in decodeAccessToken", () => {
    const mfaToken = makeFakeJwt({
      sub: "USR-001",
      token_type: "mfa_pending",
      exp: Math.floor(Date.now() / 1000) + 600,
    });

    expect(decodeAccessToken(mfaToken)).toBeNull();
    expect(decodeAccessToken("not.a.valid-jwt")).toBeNull();
    expect(decodeAccessToken("single-segment")).toBeNull();
  });

  it("checks token expiry with safety buffer", () => {
    const nowMs = 1_700_000_000_000;
    const nowSec = Math.floor(nowMs / 1000);

    expect(isTokenExpired({ exp: nowSec + 20 }, 30, nowMs)).toBe(true);
    expect(isTokenExpired({ exp: nowSec + 120 }, 30, nowMs)).toBe(false);
  });

  it("maps all 6 backend roles to UserRole and expected dashboard paths", () => {
    const cases: Array<[BackendRole, string, string]> = [
      ["ADMIN", "admin", "/admin"],
      ["DOCTOR", "physician", "/clinical"],
      ["NURSE", "nurse", "/nurse"],
      ["PARACLINICAL_TECHNICIAN", "paraclinical_tech", "/clinical/paraclinical"],
      ["RECEPTIONIST", "receptionist", "/reception"],
      ["PATIENT", "patient", "/patient"],
    ];

    for (const [backendRole, expectedUserRole, expectedPath] of cases) {
      const mapped = backendRoleToUserRole(backendRole);
      expect(mapped).toBe(expectedUserRole);
      expect(getDashboardPathForRole(mapped)).toBe(expectedPath);
    }

    expect(normalizeAllowedRole("BacSi")).toBe("physician");
    expect(normalizeAllowedRole("DOCTOR")).toBe("physician");
    expect(normalizeAllowedRole("NhanVienTiepDon")).toBe("receptionist");
  });
});

