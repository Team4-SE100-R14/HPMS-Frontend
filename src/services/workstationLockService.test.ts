// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { httpClient } from "./httpClient";
import {
  notifyWorkstationLocked,
  notifyWorkstationUnlocked,
  notifyWorkstationUnlockReconnect,
  subscribeWorkstationLock,
  subscribeWorkstationUnlockReconnect,
} from "./workstationLockEvents";
import {
  shouldOmitAuthForWorkstationCall,
  workstationLockService,
} from "./workstationLockService";

describe("workstationLockEvents & workstationLockService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("notifies lock, unlock, and reconnect subscribers and supports unsubscribe", () => {
    const lockListener = vi.fn();
    const unsubLock = subscribeWorkstationLock(lockListener);
    const status = {
      locked: true,
      failedAttempts: 0,
      maxAttempts: 5,
      inactivityTimeoutSeconds: 900,
    };

    notifyWorkstationLocked(status);
    notifyWorkstationUnlocked();
    expect(lockListener).toHaveBeenNthCalledWith(1, true, status);
    expect(lockListener).toHaveBeenNthCalledWith(2, false);

    unsubLock();
    notifyWorkstationUnlocked();
    expect(lockListener).toHaveBeenCalledTimes(2);

    const reconnectListener = vi.fn();
    const unsubReconnect =
      subscribeWorkstationUnlockReconnect(reconnectListener);
    notifyWorkstationUnlockReconnect();
    expect(reconnectListener).toHaveBeenCalledTimes(1);
    unsubReconnect();
    notifyWorkstationUnlockReconnect();
    expect(reconnectListener).toHaveBeenCalledTimes(1);
  });

  it("determines when to omit auth header based on token presence and expiry", () => {
    expect(shouldOmitAuthForWorkstationCall(null, undefined)).toBe(true);
    expect(
      shouldOmitAuthForWorkstationCall("tok", Math.floor(Date.now() / 1000) - 5),
    ).toBe(true);
    expect(
      shouldOmitAuthForWorkstationCall(
        "tok",
        Math.floor(Date.now() / 1000) + 300,
      ),
    ).toBe(false);
  });

  it("invokes lock, status, and unlock endpoints with expected flags", async () => {
    const postSpy = vi.spyOn(httpClient, "post").mockResolvedValue({} as never);
    const getSpy = vi.spyOn(httpClient, "get").mockResolvedValue({} as never);

    await workstationLockService.lock();
    expect(postSpy).toHaveBeenCalledWith(
      "/v1/auth/workstation/lock",
      undefined,
      { skipRefresh: true },
    );

    const controller = new AbortController();
    await workstationLockService.status({
      omitAuth: true,
      signal: controller.signal,
    });
    expect(getSpy).toHaveBeenCalledWith("/v1/auth/workstation/status", {
      skipAuth: true,
      skipRefresh: true,
      signal: controller.signal,
    });

    await workstationLockService.unlock("Password@123", { omitAuth: false });
    expect(postSpy).toHaveBeenCalledWith(
      "/v1/auth/workstation/unlock",
      { password: "Password@123" },
      { skipAuth: false, skipRefresh: true },
    );
  });
});
