// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as encounterModule from "@/services/encounterService";
import type { SubscribeQueueEventsOptions } from "@/services/encounterService";
import { ApiError } from "@/services/apiError";
import * as tokenStore from "@/services/tokenStore";
import { notifyWorkstationUnlockReconnect } from "@/services/workstationLockEvents";
import type { QueueItemResponse } from "@/types/consultation";
import useIntakeQueue, { reconcileEmergencyArrivals } from "./useIntakeQueue";

function makeQueueItem(
  encounterId: string,
  overrides: Partial<QueueItemResponse> = {},
): QueueItemResponse {
  return {
    encounterId,
    patientId: `BN-26-${encounterId}`,
    patientName: `Bệnh nhân ${encounterId}`,
    patientAge: 34,
    patientGender: "MALE",
    chiefComplaint: "Đau đầu",
    priorityLevel: 2,
    queueNumber: 1,
    queueDate: "2026-12-30",
    departmentCode: "DEP_OUTPATIENT",
    status: "WAITING",
    createdAt: "2026-12-30T08:00:00Z",
    ...overrides,
  };
}

describe("useIntakeQueue", () => {
  beforeEach(() => {
    vi.spyOn(tokenStore, "getAccessToken").mockReturnValue("valid-token");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("reconciles emergency arrivals without announcing initial backlog", () => {
    const seen = new Set<string>();
    const emergency = makeQueueItem("PK-1", { priorityLevel: 1 });
    const normal = makeQueueItem("PK-2", { priorityLevel: 2 });

    expect(reconcileEmergencyArrivals([emergency, normal], seen, false)).toEqual(
      [],
    );
    expect(seen.has("PK-1")).toBe(true);

    const emergency2 = makeQueueItem("PK-3", { priorityLevel: 1 });
    expect(
      reconcileEmergencyArrivals([emergency, emergency2], seen, true).map(
        (i) => i.encounterId,
      ),
    ).toEqual(["PK-3"]);
  });

  it("stays closed when disabled or unauthenticated", () => {
    vi.spyOn(tokenStore, "getAccessToken").mockReturnValue(null);
    const subSpy = vi.spyOn(
      encounterModule.encounterService,
      "subscribeQueueEvents",
    );

    const { result } = renderHook(() => useIntakeQueue({ enabled: true }));
    expect(result.current.loading).toBe(false);
    expect(result.current.connectionState).toBe("closed");
    expect(subSpy).not.toHaveBeenCalled();
  });

  it("loads queue, handles SSE events, reconnect backfill, pagination, and local actions", async () => {
    const captured: { current?: SubscribeQueueEventsOptions } = {};
    const closeSpy = vi.fn();
    vi.spyOn(
      encounterModule.encounterService,
      "subscribeQueueEvents",
    ).mockImplementation((h) => {
      captured.current = h;
      return { close: closeSpy, getLastEventId: () => "evt-1" };
    });

    const initialEmergency = makeQueueItem("PK-01", {
      priorityLevel: 1,
      queueNumber: 1,
    });
    const fetchSpy = vi
      .spyOn(encounterModule, "fetchAllWaitingQueuePages")
      .mockResolvedValueOnce({
        items: [initialEmergency],
        totalElements: 2,
        loadedPages: 1,
        totalPages: 2,
        hasMore: true,
      })
      .mockResolvedValueOnce({
        items: [makeQueueItem("PK-02", { queueNumber: 2 })],
        totalElements: 2,
        loadedPages: 1,
        totalPages: 2,
        hasMore: false,
      })
      .mockResolvedValueOnce({
        items: [
          initialEmergency,
          makeQueueItem("PK-03", { priorityLevel: 1, queueNumber: 3 }),
        ],
        totalElements: 2,
        loadedPages: 1,
        totalPages: 1,
        hasMore: false,
      });

    const onEmergencyArrival = vi.fn();
    const { result, unmount } = renderHook(() =>
      useIntakeQueue({
        department: "DEP_OUTPATIENT",
        enabled: true,
        onEmergencyArrival,
      }),
    );

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
      expect(result.current.items).toHaveLength(1);
    });
    // Initial emergency seeded silently
    expect(onEmergencyArrival).not.toHaveBeenCalled();

    // Load more page
    await act(async () => {
      await result.current.loadMore();
    });
    expect(result.current.items).toHaveLength(2);
    expect(result.current.hasMore).toBe(false);

    // SSE queued event (other department ignored; matching emergency announced)
    act(() => {
      captured.current?.onQueued?.(
        makeQueueItem("PK-OTHER", { departmentCode: "DEP_EMERGENCY" }),
      );
      captured.current?.onQueued?.(
        makeQueueItem("PK-04", {
          priorityLevel: 1,
          departmentCode: "DEP_OUTPATIENT",
          queueNumber: 4,
        }),
      );
    });
    expect(result.current.items.some((i) => i.encounterId === "PK-OTHER")).toBe(
      false,
    );
    expect(result.current.recentEmergencyArrivals[0]?.encounterId).toBe(
      "PK-04",
    );
    expect(onEmergencyArrival).toHaveBeenCalledTimes(1);

    // Dismiss emergency arrival
    act(() => {
      result.current.dismissEmergencyArrival("PK-04");
    });
    expect(result.current.recentEmergencyArrivals).toHaveLength(0);

    // SSE called event & clearRecentCall
    act(() => {
      captured.current?.onCalled?.({
        encounterId: "PK-02",
        departmentCode: "DEP_OUTPATIENT",
        queueNumber: 2,
        doctorName: "Dr. John",
        calledAt: "2026-12-30T08:10:00Z",
      });
    });
    expect(result.current.recentCall?.encounterId).toBe("PK-02");
    expect(result.current.items.some((i) => i.encounterId === "PK-02")).toBe(
      false,
    );
    act(() => {
      result.current.clearRecentCall();
    });
    expect(result.current.recentCall).toBeNull();

    // SSE auto-locked removes item
    act(() => {
      captured.current?.onAutoLocked?.({
        encounterId: "PK-04",
        departmentCode: "DEP_OUTPATIENT",
        queueNumber: 4,
        previousStatus: "WAITING",
        lockedAt: "2026-12-30T08:20:00Z",
      });
    });
    expect(result.current.items.some((i) => i.encounterId === "PK-04")).toBe(
      false,
    );

    // Upsert local item
    act(() => {
      result.current.upsertLocalItem(
        makeQueueItem("PK-LOCAL", { priorityLevel: 1, queueNumber: 5 }),
      );
    });
    expect(result.current.items.some((i) => i.encounterId === "PK-LOCAL")).toBe(
      true,
    );

    // SSE error sets error message
    act(() => {
      captured.current?.onError?.(
        new ApiError({ status: 500, errorCode: "SYS_001", message: "SSE fail" }),
      );
    });
    expect(result.current.error).toContain("SSE fail");

    // Reconnecting -> open triggers backfill refresh & announces PK-03
    act(() => {
      captured.current?.onStateChange?.("reconnecting");
      captured.current?.onStateChange?.("open");
    });
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(3);
    });
    expect(onEmergencyArrival).toHaveBeenCalledTimes(2);

    // Workstation unlock reconnect triggers refresh
    fetchSpy.mockRejectedValueOnce(new Error("Refresh error"));
    act(() => {
      notifyWorkstationUnlockReconnect();
    });
    await waitFor(() => {
      expect(result.current.error).toContain("Refresh error");
    });

    unmount();
    expect(closeSpy).toHaveBeenCalledTimes(1);
  });
});
