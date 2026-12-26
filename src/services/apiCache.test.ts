import { beforeEach, describe, expect, it } from "vitest";
import {
  buildGetCacheKey,
  clearApiCache,
  getCachedResponse,
  invalidateApiCacheForMutation,
  isCacheableGetPath,
  setCachedResponse,
} from "./apiCache";

describe("apiCache", () => {
  beforeEach(() => {
    clearApiCache();
  });

  it("caches and isolates entries by bearer token and expires after TTL", () => {
    const k1 = buildGetCacheKey("/api/v1/admin/departments", "token-user-a-123456789012345678901234");
    const k2 = buildGetCacheKey("/api/v1/admin/departments", "token-user-b-999999999999999999999999");

    setCachedResponse(k1, "/v1/admin/departments", { count: 5 }, 5000, 1000);

    expect(getCachedResponse(k1, 2000)).toEqual({ count: 5 });
    expect(getCachedResponse(k2, 2000)).toBeUndefined();
    expect(getCachedResponse(k1, 6001)).toBeUndefined();
  });

  it("invalidates related GET cache entries on mutations", () => {
    const depKey = buildGetCacheKey("/api/v1/admin/departments", "tok-1");
    const bedRptKey = buildGetCacheKey("/api/v1/reports/bed-capacity", "tok-1");
    const icdKey = buildGetCacheKey("/api/v1/reports/icd-frequency", "tok-1");

    setCachedResponse(depKey, "/v1/admin/departments", ["d1"], 30_000, 1000);
    setCachedResponse(bedRptKey, "/v1/reports/bed-capacity", { total: 3 }, 30_000, 1000);
    setCachedResponse(icdKey, "/v1/reports/icd-frequency", { rows: [] }, 30_000, 1000);

    invalidateApiCacheForMutation("/v1/admin/beds");

    expect(getCachedResponse(depKey, 2000)).toBeUndefined();
    expect(getCachedResponse(bedRptKey, 2000)).toBeUndefined();
    expect(getCachedResponse(icdKey, 2000)).toEqual({ rows: [] });
  });

  it("never caches auth, unmask, or presigned download-url endpoints", () => {
    expect(isCacheableGetPath("/v1/auth/me")).toBe(false);
    expect(isCacheableGetPath("/v1/patient/profile/unmask")).toBe(false);
    expect(isCacheableGetPath("/v1/paraclinical/details/1/attachments/2/download-url")).toBe(false);
    expect(isCacheableGetPath("/v1/admin/departments")).toBe(true);
    expect(isCacheableGetPath("/v1/reports/patient-volume")).toBe(true);
  });
});
