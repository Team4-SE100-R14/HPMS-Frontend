import { describe, expect, it, vi } from "vitest";
import { connectSse, createSseParser, type SseEvent } from "./sseClient";

function streamFromChunks(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
}

describe("sseClient", () => {
  it("parses multi-line data, event, id, retry and ignores heartbeats across partial chunks", () => {
    const events: SseEvent[] = [];
    const parser = createSseParser((evt) => events.push(evt));

    parser.feed(": heartbeat\n\n");
    parser.feed("id: 42\nevent: alert\nre");
    parser.feed("try: 2500\ndata: line 1\ndata: line 2\n\n");
    parser.feed("data: standalone\r\n\r\n");

    expect(events).toEqual([
      {
        id: "42",
        event: "alert",
        data: "line 1\nline 2",
        retry: 2500,
      },
      {
        id: "42",
        event: "message",
        data: "standalone",
        retry: undefined,
      },
    ]);
  });

  it("sends Bearer header, tracks Last-Event-ID on reconnect, and refreshes after 401", async () => {
    let callCount = 0;
    const seenHeaders: Array<Record<string, string>> = [];
    const receivedEvents: SseEvent[] = [];

    const fetchMock = vi.fn().mockImplementation(async (_url, init) => {
      callCount += 1;
      seenHeaders.push(init?.headers as Record<string, string>);

      if (callCount === 1) {
        // First connection receives an event with id=evt-10 then ends
        return new Response(
          streamFromChunks(["id: evt-10\nevent: queue\ndata: {\"pos\":1}\n\n"]),
          { status: 200, headers: { "Content-Type": "text/event-stream" } },
        );
      }

      if (callCount === 2) {
        // Reconnect returns 401 -> client refreshes token and retries immediately
        return new Response(
          JSON.stringify({
            status: 401,
            success: false,
            errorCode: "SYS_008",
            message: "Token expired",
          }),
          { status: 401, headers: { "Content-Type": "application/json" } },
        );
      }

      return new Response(
        streamFromChunks(["id: evt-11\nevent: queue\ndata: {\"pos\":2}\n\n"]),
        { status: 200, headers: { "Content-Type": "text/event-stream" } },
      );
    });

    let currentToken = "token-1";
    const refreshMock = vi.fn().mockImplementation(async () => {
      currentToken = "token-2";
      return currentToken;
    });

    await new Promise<void>((resolve) => {
      const subscription = connectSse({
        path: "/v1/encounters/queue/stream",
        baseReconnectDelayMs: 5,
        maxReconnectDelayMs: 10,
        fetchImpl: fetchMock as unknown as typeof fetch,
        getAccessToken: () => currentToken,
        refreshAccessToken: refreshMock,
        onEvent(event) {
          receivedEvents.push(event);
          if (receivedEvents.length === 2) {
            subscription.close();
            resolve();
          }
        },
      });
    });

    expect(refreshMock).toHaveBeenCalledTimes(1);
    expect(receivedEvents.map((e) => e.id)).toEqual(["evt-10", "evt-11"]);
    expect(seenHeaders[0].Authorization).toBe("Bearer token-1");
    expect(seenHeaders[1]["Last-Event-ID"]).toBe("evt-10");
    expect(seenHeaders[2].Authorization).toBe("Bearer token-2");
    expect(seenHeaders[2]["Last-Event-ID"]).toBe("evt-10");
  });

  it("stops permanently on 403 without infinite retry", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 403,
          success: false,
          errorCode: "SYS_009",
          message: "Không có quyền truy cập luồng",
        }),
        { status: 403, headers: { "Content-Type": "application/json" } },
      ),
    );

    const states: string[] = [];
    const errors: string[] = [];

    await new Promise<void>((resolve) => {
      connectSse({
        path: "/v1/monitoring/alerts/stream",
        fetchImpl: fetchMock as unknown as typeof fetch,
        getAccessToken: () => "valid-non-jwt-test-token",
        onEvent: () => {},
        onStateChange: (s) => {
          states.push(s);
          if (s === "closed") resolve();
        },
        onError: (err) => errors.push(err.message),
      });
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(states[states.length - 1]).toBe("closed");
    expect(errors[0]).toContain("Không có quyền");
  });

  it("invokes onId and onRetry callbacks immediately for control-only blocks without dispatching events", () => {
    const events: SseEvent[] = [];
    const seenIds: string[] = [];
    const seenRetries: number[] = [];
    const parser = createSseParser((evt) => events.push(evt), {
      onId: (id) => seenIds.push(id),
      onRetry: (retry) => seenRetries.push(retry),
    });

    parser.feed("id: ctrl-1\nretry: 3000\n\n");

    expect(events).toEqual([]);
    expect(seenIds).toEqual(["ctrl-1"]);
    expect(seenRetries).toEqual([3000]);
  });

  it("persists Last-Event-ID and retry delay from control-only SSE blocks across reconnects", async () => {
    let callCount = 0;
    const seenHeaders: Array<Record<string, string>> = [];
    const receivedEvents: SseEvent[] = [];

    const fetchMock = vi.fn().mockImplementation(async (_url, init) => {
      callCount += 1;
      seenHeaders.push(init?.headers as Record<string, string>);

      if (callCount === 1) {
        return new Response(
          streamFromChunks(["id: ctrl-99\nretry: 10\n\n"]),
          { status: 200, headers: { "Content-Type": "text/event-stream" } },
        );
      }

      return new Response(
        streamFromChunks(["id: evt-100\nevent: alert\ndata: {\"ok\":true}\n\n"]),
        { status: 200, headers: { "Content-Type": "text/event-stream" } },
      );
    });

    let subscription!: ReturnType<typeof connectSse>;
    await new Promise<void>((resolve) => {
      subscription = connectSse({
        path: "/v1/monitoring/alerts/stream",
        baseReconnectDelayMs: 500,
        maxReconnectDelayMs: 1000,
        fetchImpl: fetchMock as unknown as typeof fetch,
        getAccessToken: () => "valid-non-jwt-test-token",
        onEvent(event) {
          receivedEvents.push(event);
          subscription.close();
          resolve();
        },
      });
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(seenHeaders[0]["Last-Event-ID"]).toBeUndefined();
    expect(seenHeaders[1]["Last-Event-ID"]).toBe("ctrl-99");
    expect(subscription.getLastEventId()).toBe("evt-100");
    expect(receivedEvents).toHaveLength(1);
  });

  it("clears Last-Event-ID when server sends an empty id field", async () => {
    let callCount = 0;
    const seenHeaders: Array<Record<string, string>> = [];

    const fetchMock = vi.fn().mockImplementation(async (_url, init) => {
      callCount += 1;
      seenHeaders.push(init?.headers as Record<string, string>);

      if (callCount === 1) {
        return new Response(
          streamFromChunks(["id: evt-1\ndata: one\n\nid:\n\n"]),
          { status: 200, headers: { "Content-Type": "text/event-stream" } },
        );
      }

      return new Response(
        streamFromChunks(["data: two\n\n"]),
        { status: 200, headers: { "Content-Type": "text/event-stream" } },
      );
    });

    const received: SseEvent[] = [];
    await new Promise<void>((resolve) => {
      const sub = connectSse({
        path: "/v1/monitoring/alerts/stream",
        baseReconnectDelayMs: 5,
        maxReconnectDelayMs: 10,
        fetchImpl: fetchMock as unknown as typeof fetch,
        getAccessToken: () => "valid-non-jwt-test-token",
        onEvent(event) {
          received.push(event);
          if (received.length === 2) {
            sub.close();
            resolve();
          }
        },
      });
    });

    expect(seenHeaders[1]["Last-Event-ID"]).toBeUndefined();
  });
});
