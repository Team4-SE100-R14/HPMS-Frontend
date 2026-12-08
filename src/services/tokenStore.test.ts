import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearSession,
  getAccessToken,
  registerRefreshHandler,
  resetTokenStoreForTests,
  runSingleFlightRefresh,
  runSingleFlightRefreshWithResult,
  setSession,
} from "./tokenStore";

function encodeBase64Url(value: string): string {
  return Buffer.from(value, "utf-8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function makeAccessJwt(sub: string, expOffsetSec = 900): string {
  const header = encodeBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = encodeBase64Url(
    JSON.stringify({
      sub,
      role: "DOCTOR",
      token_type: "access",
      exp: Math.floor(Date.now() / 1000) + expOffsetSec,
    }),
  );
  return `${header}.${payload}.sig`;
}

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe("tokenStore cross-tab coordination", () => {
  beforeEach(() => {
    resetTokenStoreForTests();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetTokenStoreForTests();
  });

  it("serializes refresh through navigator.locks (hpms:auth:refresh)", async () => {
    const newToken = makeAccessJwt("USR-1", 1800);
    const lockRequest = vi.fn(
      async (_name: string, callback: () => Promise<unknown>) => callback(),
    );
    vi.stubGlobal("navigator", { locks: { request: lockRequest } });

    const refreshSpy = vi.fn().mockImplementation(async () => {
      setSession(newToken);
      return newToken;
    });
    registerRefreshHandler(refreshSpy);

    const result = await runSingleFlightRefreshWithResult();

    expect(lockRequest).toHaveBeenCalledTimes(1);
    expect(lockRequest.mock.calls[0]?.[0]).toBe("hpms:auth:refresh");
    expect(refreshSpy).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      accessToken: newToken,
      error: null,
      terminal: false,
    });
  });

  it("reuses token received over BroadcastChannel while waiting on lock without calling refreshHandler", async () => {
    const oldToken = makeAccessJwt("USR-1", 10);
    const remoteToken = makeAccessJwt("USR-1", 1800);
    setSession(oldToken);

    const channels = new Set<FakeBroadcastChannel>();
    class FakeBroadcastChannel {
      onmessage: ((event: MessageEvent<unknown>) => void) | null = null;
      constructor(readonly name: string) {
        channels.add(this);
      }
      postMessage(data: unknown) {
        for (const ch of channels) {
          if (ch !== this && ch.name === this.name) {
            ch.onmessage?.({ data } as MessageEvent<unknown>);
          }
        }
      }
      close() {
        channels.delete(this);
      }
    }
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);

    const lockRequest = vi.fn(
      async (_name: string, callback: () => Promise<unknown>) => {
        const remotePeer = new FakeBroadcastChannel("hpms:auth:sync");
        await new Promise((resolve) => setTimeout(resolve, 10));
        remotePeer.postMessage({
          type: "REFRESH_SUCCESS",
          senderId: "remote-tab-1",
          accessToken: remoteToken,
          timestamp: Date.now(),
        });
        remotePeer.close();
        return callback();
      },
    );
    vi.stubGlobal("navigator", { locks: { request: lockRequest } });

    const refreshSpy = vi.fn().mockResolvedValue(null);
    registerRefreshHandler(refreshSpy);

    const result = await runSingleFlightRefreshWithResult(oldToken);

    expect(refreshSpy).not.toHaveBeenCalled();
    expect(result.accessToken).toBe(remoteToken);
    expect(getAccessToken()).toBe(remoteToken);
  });

  it("returns already-rotated token immediately when staleToken differs from currentAccessToken", async () => {
    const staleToken = makeAccessJwt("USR-1", 10);
    const freshToken = makeAccessJwt("USR-1", 1800);
    setSession(freshToken);

    const refreshSpy = vi.fn();
    registerRefreshHandler(refreshSpy);

    const token = await runSingleFlightRefresh(staleToken);

    expect(token).toBe(freshToken);
    expect(refreshSpy).not.toHaveBeenCalled();
  });

  it("broadcasts SESSION_CLEARED and clears local session when another tab clears", () => {
    const token = makeAccessJwt("USR-1", 1800);
    setSession(token);

    const channels = new Set<FakeBroadcastChannel>();
    const posted: unknown[] = [];
    class FakeBroadcastChannel {
      onmessage: ((event: MessageEvent<unknown>) => void) | null = null;
      constructor(readonly name: string) {
        channels.add(this);
      }
      postMessage(data: unknown) {
        posted.push(data);
        for (const ch of channels) {
          if (ch !== this && ch.name === this.name) {
            ch.onmessage?.({ data } as MessageEvent<unknown>);
          }
        }
      }
      close() {
        channels.delete(this);
      }
    }
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);

    clearSession({ broadcast: true });
    expect(getAccessToken()).toBeNull();
    expect(posted).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: "SESSION_CLEARED" }),
      ]),
    );

    // Simulate receiving SESSION_CLEARED from another tab while a session is active
    setSession(token);
    expect(getAccessToken()).toBe(token);
    const peer = new FakeBroadcastChannel("hpms:auth:sync");
    peer.postMessage({
      type: "SESSION_CLEARED",
      senderId: "remote-tab-2",
      timestamp: Date.now(),
    });
    peer.close();

    expect(getAccessToken()).toBeNull();
  });

  it("uses localStorage fallback lock when navigator.locks is unavailable and never writes JWTs to storage", async () => {
    const newToken = makeAccessJwt("USR-1", 1800);
    const storage = createMemoryStorage();
    const observedDuringRefresh: string[] = [];

    vi.stubGlobal("navigator", {});
    vi.stubGlobal("localStorage", storage);

    const refreshSpy = vi.fn().mockImplementation(async () => {
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key) {
          observedDuringRefresh.push(storage.getItem(key) ?? "");
        }
      }
      setSession(newToken);
      return newToken;
    });
    registerRefreshHandler(refreshSpy);

    const token = await runSingleFlightRefresh();

    expect(token).toBe(newToken);
    expect(refreshSpy).toHaveBeenCalledTimes(1);
    expect(observedDuringRefresh.length).toBe(1);
    expect(observedDuringRefresh[0]).toContain("owner");
    expect(observedDuringRefresh[0]).not.toContain(newToken);
    expect(storage.length).toBe(0);
  });
});

