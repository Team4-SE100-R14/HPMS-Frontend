interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  path: string;
}

export const DEFAULT_GET_CACHE_TTL_MS = 30_000;
const MAX_CACHE_ENTRIES = 120;

const responseCache = new Map<string, CacheEntry<unknown>>();
const inflightRequests = new Map<string, Promise<unknown>>();

const NON_CACHEABLE_PATH_FRAGMENTS = [
  "/v1/auth/",
  "/download-url",
  "/stream",
  "/events",
  "/unmask",
];

export function isCacheableGetPath(path: string): boolean {
  return !NON_CACHEABLE_PATH_FRAGMENTS.some((fragment) =>
    path.includes(fragment),
  );
}

function tokenScopeKey(bearer?: string | null): string {
  if (!bearer) return "anon";
  // Use the trailing signature segment so token refreshes/user switches isolate cache cleanly.
  return bearer.slice(-24);
}

export function buildGetCacheKey(
  url: string,
  bearer?: string | null,
): string {
  return `${tokenScopeKey(bearer)}::${url}`;
}

export function getCachedResponse<T>(key: string, now = Date.now()): T | undefined {
  const entry = responseCache.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= now) {
    responseCache.delete(key);
    return undefined;
  }
  // Refresh LRU order on hit.
  responseCache.delete(key);
  responseCache.set(key, entry);
  return entry.value as T;
}

export function setCachedResponse<T>(
  key: string,
  path: string,
  value: T,
  ttlMs = DEFAULT_GET_CACHE_TTL_MS,
  now = Date.now(),
): void {
  if (ttlMs <= 0) return;
  if (responseCache.has(key)) {
    responseCache.delete(key);
  }
  responseCache.set(key, {
    value,
    path,
    expiresAt: now + ttlMs,
  });
  while (responseCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey === undefined) break;
    responseCache.delete(oldestKey);
  }
}

export function getInflightRequest<T>(key: string): Promise<T> | undefined {
  return inflightRequests.get(key) as Promise<T> | undefined;
}

export function setInflightRequest<T>(key: string, promise: Promise<T>): void {
  inflightRequests.set(key, promise);
  void promise.finally(() => {
    if (inflightRequests.get(key) === promise) {
      inflightRequests.delete(key);
    }
  });
}

function resolveMutationInvalidationPrefixes(path: string): string[] {
  const prefixes = new Set<string>();
  // Base resource prefix (first 3 path segments, e.g. /v1/admin/departments -> /v1/admin/departments)
  const segments = path.split("?")[0].split("/").filter(Boolean);
  if (segments.length >= 2) {
    prefixes.add(`/${segments.slice(0, 2).join("/")}`);
  }
  if (segments.length >= 3) {
    prefixes.add(`/${segments.slice(0, 3).join("/")}`);
  }

  // Cross-domain invalidations so overview KPIs & audit logs stay fresh after mutations.
  prefixes.add("/v1/reports/audit-logs");
  if (path.includes("/departments") || path.includes("/beds")) {
    prefixes.add("/v1/departments");
    prefixes.add("/v1/admin/departments");
    prefixes.add("/v1/admin/beds");
    prefixes.add("/v1/beds");
    prefixes.add("/v1/reports/bed-capacity");
    prefixes.add("/v1/inpatient-departments");
  }
  if (path.includes("/staff-accounts") || path.includes("/patient-accounts")) {
    prefixes.add("/v1/admin/staff-accounts");
    prefixes.add("/v1/admin/patient-accounts");
  }
  if (path.includes("/patient/profile")) {
    prefixes.add("/v1/patient/profile");
    prefixes.add("/v1/admin/patient-accounts");
  }
  if (path.includes("/encounters") || path.includes("/inpatient-records")) {
    prefixes.add("/v1/reports/patient-volume");
    prefixes.add("/v1/reports/bed-capacity");
    prefixes.add("/v1/patient/");
  }
  if (path.includes("/analytics/ai-report")) {
    prefixes.add("/v1/analytics/");
  }
  return Array.from(prefixes);
}

export function invalidateApiCachePrefix(prefix: string): void {
  for (const [key, entry] of responseCache.entries()) {
    if (entry.path.includes(prefix)) {
      responseCache.delete(key);
    }
  }
}

export function invalidateApiCacheForMutation(path: string): void {
  const prefixes = resolveMutationInvalidationPrefixes(path);
  for (const [key, entry] of responseCache.entries()) {
    if (prefixes.some((prefix) => entry.path.includes(prefix))) {
      responseCache.delete(key);
    }
  }
}

export function clearApiCache(): void {
  responseCache.clear();
  inflightRequests.clear();
}
