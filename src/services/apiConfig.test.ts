import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApiUrl, getApiBaseUrl } from "./apiConfig";

describe("apiConfig", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("defaults to /api when VITE_API_BASE_URL is unset or blank", () => {
    vi.stubEnv("VITE_API_BASE_URL", "");
    expect(getApiBaseUrl()).toBe("/api");

    vi.stubEnv("VITE_API_BASE_URL", "   ");
    expect(getApiBaseUrl()).toBe("/api");
  });

  it("trims whitespace and trailing slashes from configured base URL", () => {
    vi.stubEnv("VITE_API_BASE_URL", "  https://api.hpms.local/api/// ");
    expect(getApiBaseUrl()).toBe("https://api.hpms.local/api");
  });

  it("passes through absolute http(s) URLs untouched", () => {
    expect(buildApiUrl("https://s3.amazonaws.com/bucket/key")).toBe(
      "https://s3.amazonaws.com/bucket/key",
    );
    expect(buildApiUrl("http://127.0.0.1:8080/health")).toBe(
      "http://127.0.0.1:8080/health",
    );
  });

  it("joins relative paths and avoids duplicate /api prefix", () => {
    vi.stubEnv("VITE_API_BASE_URL", "/api");
    expect(buildApiUrl("/v1/auth/me")).toBe("/api/v1/auth/me");
    expect(buildApiUrl("v1/auth/me")).toBe("/api/v1/auth/me");
    expect(buildApiUrl("/api/v1/auth/me")).toBe("/api/v1/auth/me");
    expect(buildApiUrl("/api")).toBe("/api");
  });
});
