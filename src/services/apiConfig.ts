const DEFAULT_API_BASE_URL = "/api";

/**
 * Resolve configured API base URL (defaults to `/api` for Vite dev proxy and Nginx reverse proxy).
 */
export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  if (typeof configured !== "string" || !configured.trim()) {
    return DEFAULT_API_BASE_URL;
  }
  const trimmed = configured.trim().replace(/\/+$/, "");
  return trimmed || DEFAULT_API_BASE_URL;
}

/**
 * Join API base URL with an endpoint path.
 * Passes through absolute `http(s)://` URLs and avoids duplicate `/api` prefixes.
 */
export function buildApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }

  const base = getApiBaseUrl();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;

  if (
    base.startsWith("/") &&
    (normalizedPath === base || normalizedPath.startsWith(`${base}/`))
  ) {
    return normalizedPath;
  }

  return `${base}${normalizedPath}`;
}

