import { decodeAccessToken, isTokenExpired } from "@/utils/jwt";
import { buildApiUrl } from "./apiConfig";
import { ApiError, parseBaseResponseError, toApiError } from "./apiError";
import {
  getAccessToken,
  notifySessionExpired,
  runSingleFlightRefresh,
} from "./tokenStore";

export interface SseEvent {
  id?: string;
  event: string;
  data: string;
  retry?: number;
}

export type SseConnectionState =
  | "connecting"
  | "open"
  | "reconnecting"
  | "closed";

export interface SseClientOptions {
  path: string;
  query?: Record<string, string | number | boolean | null | undefined>;
  initialLastEventId?: string | null;
  onEvent: (event: SseEvent) => void;
  onStateChange?: (state: SseConnectionState) => void;
  onError?: (error: ApiError) => void;
  getAccessToken?: () => string | null;
  refreshAccessToken?: () => Promise<string | null>;
  baseReconnectDelayMs?: number;
  maxReconnectDelayMs?: number;
  fetchImpl?: typeof fetch;
}

export interface SseSubscription {
  close(): void;
  getLastEventId(): string | null;
}

const DEFAULT_BASE_RECONNECT_MS = 1000;
const DEFAULT_MAX_RECONNECT_MS = 30_000;

function appendQuery(
  url: string,
  query?: Record<string, string | number | boolean | null | undefined>,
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

export interface SseParserCallbacks {
  onId?: (id: string) => void;
  onRetry?: (retryMs: number) => void;
}

/**
 * Incremental WHATWG Server-Sent Events parser supporting multi-line data,
 * custom event names, `id`, `retry`, CRLF/LF endings, and heartbeat comments.
 */
export function createSseParser(
  onDispatch: (event: SseEvent) => void,
  callbacks?: SseParserCallbacks,
): {
  feed: (chunk: string) => void;
  flush: () => void;
} {
  let buffer = "";
  let eventName = "message";
  let dataLines: string[] = [];
  let hasDataField = false;
  let lastEventId: string | undefined;
  let hasIdField = false;
  let retryMs: number | undefined;

  const dispatch = () => {
    if (hasDataField) {
      onDispatch({
        id: hasIdField ? lastEventId : undefined,
        event: eventName || "message",
        data: dataLines.join("\n"),
        retry: retryMs,
      });
    }
    eventName = "message";
    dataLines = [];
    hasDataField = false;
    retryMs = undefined;
  };

  const processLine = (rawLine: string) => {
    const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
    if (line === "") {
      dispatch();
      return;
    }

    // Comment / heartbeat line (`: ...`)
    if (line.startsWith(":")) {
      return;
    }

    const colonIndex = line.indexOf(":");
    const field = colonIndex === -1 ? line : line.slice(0, colonIndex);
    let value = colonIndex === -1 ? "" : line.slice(colonIndex + 1);
    if (value.startsWith(" ")) {
      value = value.slice(1);
    }

    switch (field) {
      case "event":
        eventName = value;
        break;
      case "data":
        dataLines.push(value);
        hasDataField = true;
        break;
      case "id":
        if (!value.includes("\0")) {
          lastEventId = value;
          hasIdField = true;
          callbacks?.onId?.(value);
        }
        break;
      case "retry":
        if (/^\d+$/.test(value)) {
          const parsed = Number.parseInt(value, 10);
          retryMs = parsed;
          callbacks?.onRetry?.(parsed);
        }
        break;
      default:
        break;
    }
  };

  return {
    feed(chunk: string) {
      buffer += chunk;
      let start = 0;
      for (let i = 0; i < buffer.length; i++) {
        const ch = buffer[i];
        if (ch === "\n") {
          processLine(buffer.slice(start, i));
          start = i + 1;
        } else if (ch === "\r") {
          if (i + 1 < buffer.length && buffer[i + 1] === "\n") {
            processLine(buffer.slice(start, i));
            i += 1;
            start = i + 1;
          } else if (i + 1 < buffer.length) {
            processLine(buffer.slice(start, i));
            start = i + 1;
          }
        }
      }
      buffer = buffer.slice(start);
    },
    flush() {
      if (buffer.length > 0) {
        processLine(buffer);
        buffer = "";
      }
      dispatch();
    },
  };
}

function computeReconnectDelay(
  attempt: number,
  baseMs: number,
  maxMs: number,
  serverRetryMs?: number,
): number {
  if (serverRetryMs !== undefined && serverRetryMs >= 0) {
    return Math.min(serverRetryMs, maxMs);
  }
  const exponential = Math.min(baseMs * 2 ** Math.max(0, attempt), maxMs);
  const jitter = Math.floor(Math.random() * Math.min(400, exponential * 0.25));
  return exponential + jitter;
}

/**
 * Connect to an authenticated HPMS SSE stream using `fetch` (supports
 * `Authorization: Bearer`, `Last-Event-ID`, automatic token refresh & reconnect).
 */
export function connectSse(options: SseClientOptions): SseSubscription {
  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  const readToken = options.getAccessToken ?? getAccessToken;
  const refreshFn = options.refreshAccessToken ?? runSingleFlightRefresh;
  const baseDelayMs =
    options.baseReconnectDelayMs ?? DEFAULT_BASE_RECONNECT_MS;
  const maxDelayMs = options.maxReconnectDelayMs ?? DEFAULT_MAX_RECONNECT_MS;

  let lastEventId: string | null = options.initialLastEventId ?? null;
  let serverRetryMs: number | undefined;
  let closed = false;
  let attempt = 0;
  let authRetryCount = 0;
  let activeController: AbortController | null = null;
  let reconnectTimer: ReturnType<typeof globalThis.setTimeout> | undefined;

  const setState = (state: SseConnectionState) => {
    options.onStateChange?.(state);
  };

  const cleanupActive = () => {
    if (reconnectTimer !== undefined) {
      globalThis.clearTimeout(reconnectTimer);
      reconnectTimer = undefined;
    }
    if (activeController) {
      activeController.abort();
      activeController = null;
    }
  };

  const closeTerminal = (error?: ApiError) => {
    if (closed) return;
    closed = true;
    cleanupActive();
    setState("closed");
    if (error) {
      options.onError?.(error);
    }
  };

  const scheduleReconnect = (immediate = false) => {
    if (closed) return;
    setState("reconnecting");
    const delay = immediate
      ? 0
      : computeReconnectDelay(attempt++, baseDelayMs, maxDelayMs, serverRetryMs);
    reconnectTimer = globalThis.setTimeout(() => {
      reconnectTimer = undefined;
      void openConnection();
    }, delay);
  };

  const ensureUsableToken = async (): Promise<string | null> => {
    const existing = readToken();
    if (existing) {
      const claims = decodeAccessToken(existing);
      if (!claims || !isTokenExpired(claims, 30)) {
        return existing;
      }
    }
    return refreshFn();
  };

  const openConnection = async (): Promise<void> => {
    if (closed) return;
    setState(attempt === 0 ? "connecting" : "reconnecting");

    const token = await ensureUsableToken();
    if (closed) return;

    if (!token) {
      notifySessionExpired();
      closeTerminal(
        new ApiError({
          status: 401,
          errorCode: "AUTH_011",
          message:
            "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục nhận cập nhật.",
        }),
      );
      return;
    }

    const controller = new AbortController();
    activeController = controller;

    const url = appendQuery(buildApiUrl(options.path), options.query);
    const headers: Record<string, string> = {
      Accept: "text/event-stream",
      "Cache-Control": "no-cache",
      Authorization: `Bearer ${token}`,
    };
    if (lastEventId !== null && lastEventId !== "") {
      headers["Last-Event-ID"] = lastEventId;
    }

    try {
      const response = await fetchFn(url, {
        method: "GET",
        headers,
        credentials: "include",
        signal: controller.signal,
      });

      if (closed) return;

      if (response.status === 401) {
        if (authRetryCount < 1) {
          authRetryCount += 1;
          const refreshed = await refreshFn();
          if (closed) return;
          if (refreshed) {
            scheduleReconnect(true);
            return;
          }
        }
        let body: unknown = null;
        try {
          body = await response.json();
        } catch {
          body = null;
        }
        notifySessionExpired();
        closeTerminal(parseBaseResponseError(response.status, body));
        return;
      }

      if (response.status === 403) {
        let body: unknown = null;
        try {
          body = await response.json();
        } catch {
          body = null;
        }
        closeTerminal(parseBaseResponseError(response.status, body));
        return;
      }

      if (!response.ok || !response.body) {
        let body: unknown = null;
        try {
          body = await response.json();
        } catch {
          body = null;
        }
        options.onError?.(parseBaseResponseError(response.status, body));
        scheduleReconnect(false);
        return;
      }

      // Connected cleanly
      attempt = 0;
      authRetryCount = 0;
      setState("open");

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      const parser = createSseParser(
        (event) => {
          if (event.id !== undefined) {
            lastEventId = event.id;
          }
          if (event.retry !== undefined) {
            serverRetryMs = event.retry;
          }
          options.onEvent(event);
        },
        {
          onId(id) {
            lastEventId = id;
          },
          onRetry(retry) {
            serverRetryMs = retry;
          },
        },
      );

      while (!closed) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          parser.feed(decoder.decode(value, { stream: true }));
        }
      }

      const trailing = decoder.decode();
      if (trailing) {
        parser.feed(trailing);
      }

      if (!closed) {
        // Server ended the stream (e.g. JWT expiry or reverse proxy timeout): reconnect with Last-Event-ID.
        scheduleReconnect(false);
      }
    } catch (error) {
      if (closed || controller.signal.aborted) {
        return;
      }
      options.onError?.(toApiError(error));
      scheduleReconnect(false);
    } finally {
      if (activeController === controller) {
        activeController = null;
      }
    }
  };

  void openConnection();

  return {
    close() {
      closeTerminal();
    },
    getLastEventId() {
      return lastEventId;
    },
  };
}

