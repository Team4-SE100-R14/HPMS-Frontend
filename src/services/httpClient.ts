import type { BaseResponse } from "@/types/common";
import { buildApiUrl } from "./apiConfig";
import { ApiError, parseBaseResponseError, toApiError } from "./apiError";
import {
  clearSession,
  getAccessToken,
  notifySessionExpired,
  runSingleFlightRefresh,
} from "./tokenStore";

export type QueryParamValue = string | number | boolean | null | undefined;

export interface HttpRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  headers?: Record<string, string>;
  body?: unknown;
  query?: Record<string, QueryParamValue>;
  signal?: AbortSignal;
  timeoutMs?: number;
  /** Explicit Bearer token override (e.g. short-lived `mfaToken`). */
  token?: string;
  /** Skip injecting `Authorization` header (e.g. login / refresh). */
  skipAuth?: boolean;
  /** Do not attempt token refresh on 401. */
  skipRefresh?: boolean;
}

const DEFAULT_TIMEOUT_MS = 30_000;

const NO_REFRESH_PATHS = [
  "/v1/auth/staff/login",
  "/v1/auth/patient/login",
  "/v1/auth/refresh",
  "/v1/auth/mfa/",
];

function isAuthFlowPath(path: string): boolean {
  return NO_REFRESH_PATHS.some((segment) => path.includes(segment));
}

function appendQueryParams(
  url: string,
  query?: Record<string, QueryParamValue>,
): string {
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null) {
      params.set(key, String(value));
    }
  }
  const serialized = params.toString();
  if (!serialized) return url;
  return url.includes("?") ? `${url}&${serialized}` : `${url}?${serialized}`;
}

function isBodyInitLike(body: unknown): body is BodyInit {
  if (typeof body === "string") return true;
  if (typeof FormData !== "undefined" && body instanceof FormData) return true;
  if (typeof Blob !== "undefined" && body instanceof Blob) return true;
  if (typeof URLSearchParams !== "undefined" && body instanceof URLSearchParams)
    return true;
  if (typeof ArrayBuffer !== "undefined" && body instanceof ArrayBuffer)
    return true;
  return false;
}

function combineSignals(
  externalSignal?: AbortSignal,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): { signal: AbortSignal; isTimeoutTriggered: () => boolean; cleanup: () => void } {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  const timerId =
    timeoutMs > 0
      ? globalThis.setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : undefined;

  return {
    signal: controller.signal,
    isTimeoutTriggered: () => timedOut,
    cleanup: () => {
      if (timerId !== undefined) {
        globalThis.clearTimeout(timerId);
      }
      if (externalSignal) {
        externalSignal.removeEventListener("abort", onExternalAbort);
      }
    },
  };
}

function abortErrorFromSignal(signal: AbortSignal): unknown {
  if (signal.reason instanceof Error || signal.reason instanceof DOMException) {
    return signal.reason;
  }
  return new DOMException("The operation was aborted.", "AbortError");
}

async function readResponseText(
  response: Response,
  signal?: AbortSignal,
): Promise<string> {
  if (!signal) {
    return response.text();
  }
  if (signal.aborted) {
    void response.body?.cancel?.().catch(() => {});
    throw abortErrorFromSignal(signal);
  }

  let onAbort: (() => void) | undefined;
  const textPromise = response.text();
  const abortPromise = new Promise<never>((_resolve, reject) => {
    onAbort = () => {
      void textPromise.catch(() => {});
      void response.body?.cancel?.().catch(() => {});
      reject(abortErrorFromSignal(signal));
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });

  try {
    return await Promise.race([textPromise, abortPromise]);
  } finally {
    if (onAbort) {
      signal.removeEventListener("abort", onAbort);
    }
  }
}

async function parseResponseBody(
  response: Response,
  signal?: AbortSignal,
): Promise<unknown> {
  if (response.status === 204 || response.status === 205) {
    return null;
  }

  const text = await readResponseText(response, signal);
  if (!text.trim()) {
    return null;
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

async function executeEnvelope<T>(
  path: string,
  options: HttpRequestOptions = {},
  hasRetried = false,
): Promise<BaseResponse<T>> {
  const url = appendQueryParams(buildApiUrl(path), options.query);
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(options.headers ?? {}),
  };

  const bearer = options.skipAuth
    ? null
    : (options.token ?? getAccessToken());
  if (bearer && !headers.Authorization && !headers.authorization) {
    headers.Authorization = `Bearer ${bearer}`;
  }

  let preparedBody: BodyInit | undefined;
  if (options.body !== undefined) {
    if (isBodyInitLike(options.body)) {
      preparedBody = options.body;
    } else {
      preparedBody = JSON.stringify(options.body);
      if (!headers["Content-Type"] && !headers["content-type"]) {
        headers["Content-Type"] = "application/json";
      }
    }
  }

  const { signal, isTimeoutTriggered, cleanup } = combineSignals(
    options.signal,
    options.timeoutMs,
  );

  let response: Response;
  let parsed: unknown;
  try {
    response = await globalThis.fetch(url, {
      method: options.method ?? "GET",
      headers,
      body: preparedBody,
      credentials: "include",
      signal,
    });

    if (
      response.status === 401 &&
      !hasRetried &&
      !options.skipAuth &&
      !options.skipRefresh &&
      !options.token &&
      !isAuthFlowPath(path)
    ) {
      const refreshedToken = await runSingleFlightRefresh(bearer ?? undefined);
      if (refreshedToken) {
        void response.body?.cancel?.().catch(() => {});
        cleanup();
        return executeEnvelope<T>(path, options, true);
      }

      parsed = await parseResponseBody(response, signal);
      clearSession();
      notifySessionExpired();
      throw parseBaseResponseError(response.status, parsed);
    }

    parsed = await parseResponseBody(response, signal);
  } catch (error) {
    throw toApiError(error, isTimeoutTriggered());
  } finally {
    cleanup();
  }

  if (!response.ok) {
    throw parseBaseResponseError(response.status, parsed);
  }

  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
    const envelope = parsed as BaseResponse<T>;
    if (envelope.success === false) {
      throw parseBaseResponseError(envelope.status || response.status, envelope);
    }
    return envelope;
  }

  if (response.status === 204 || parsed === null) {
    return {
      timestamp: new Date().toISOString(),
      status: response.status,
      success: true,
      data: undefined as T,
    };
  }

  throw new ApiError({
    status: response.status,
    errorCode: null,
    message: "Phản hồi từ máy chủ không đúng định dạng JSON.",
  });
}

export const httpClient = {
  requestEnvelope<T>(
    path: string,
    options?: HttpRequestOptions,
  ): Promise<BaseResponse<T>> {
    return executeEnvelope<T>(path, options, false);
  },

  async request<T>(path: string, options?: HttpRequestOptions): Promise<T> {
    const envelope = await executeEnvelope<T>(path, options, false);
    return envelope.data as T;
  },

  get<T>(
    path: string,
    options?: Omit<HttpRequestOptions, "method" | "body">,
  ): Promise<T> {
    return httpClient.request<T>(path, { ...options, method: "GET" });
  },

  post<T>(
    path: string,
    body?: unknown,
    options?: Omit<HttpRequestOptions, "method" | "body">,
  ): Promise<T> {
    return httpClient.request<T>(path, { ...options, method: "POST", body });
  },

  put<T>(
    path: string,
    body?: unknown,
    options?: Omit<HttpRequestOptions, "method" | "body">,
  ): Promise<T> {
    return httpClient.request<T>(path, { ...options, method: "PUT", body });
  },

  patch<T>(
    path: string,
    body?: unknown,
    options?: Omit<HttpRequestOptions, "method" | "body">,
  ): Promise<T> {
    return httpClient.request<T>(path, { ...options, method: "PATCH", body });
  },

  delete<T>(
    path: string,
    options?: Omit<HttpRequestOptions, "method" | "body">,
  ): Promise<T> {
    return httpClient.request<T>(path, { ...options, method: "DELETE" });
  },
};

export default httpClient;

