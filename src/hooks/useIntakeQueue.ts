import { useCallback, useEffect, useRef, useState } from "react";
import { getDetailedErrorMessage } from "@/services/apiError";
import {
  encounterService,
  isEmergencyQueueItem,
  removeQueueItem,
  upsertQueueItem,
} from "@/services/encounterService";
import type { SseConnectionState } from "@/services/sseClient";
import { getAccessToken } from "@/services/tokenStore";
import type {
  EncounterCalledEvent,
  QueueItemResponse,
} from "@/types/consultation";

export interface UseIntakeQueueOptions {
  department?: string;
  enabled?: boolean;
}

export interface UseIntakeQueueResult {
  items: QueueItemResponse[];
  totalElements: number;
  loading: boolean;
  refreshing: boolean;
  error: string;
  connectionState: SseConnectionState;
  recentCall: EncounterCalledEvent | null;
  recentEmergencyArrivals: QueueItemResponse[];
  refresh: () => Promise<void>;
  upsertLocalItem: (item: QueueItemResponse) => void;
  dismissEmergencyArrival: (encounterId: string) => void;
  clearRecentCall: () => void;
}

/**
 * Subscribe to the BE outpatient waiting queue and SSE stream (`Last-Event-ID` + reconnect resync).
 */
export default function useIntakeQueue(
  options: UseIntakeQueueOptions = {},
): UseIntakeQueueResult {
  const { department, enabled = true } = options;

  const canConnect = Boolean(enabled && getAccessToken());

  const [queueState, setQueueState] = useState<{
    items: QueueItemResponse[];
    totalElements: number;
  }>({ items: [], totalElements: 0 });
  const [loading, setLoading] = useState(canConnect);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [connectionState, setConnectionState] = useState<SseConnectionState>(
    () => (canConnect ? "connecting" : "closed"),
  );
  const [recentCall, setRecentCall] = useState<EncounterCalledEvent | null>(
    null,
  );
  const [recentEmergencyArrivals, setRecentEmergencyArrivals] = useState<
    QueueItemResponse[]
  >([]);
  const [, setClockTick] = useState(0);

  const seenEmergencyIdsRef = useRef<Set<string>>(new Set());
  const prevConnectionStateRef = useRef<SseConnectionState>(
    canConnect ? "connecting" : "closed",
  );
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadQueue = useCallback(
    async (silent = false) => {
      if (!enabled || !getAccessToken()) {
        if (isMountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
        return;
      }

      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError("");

      try {
        const result = await encounterService.getWaitingQueue({
          department: department || undefined,
          page: 0,
          size: 100,
        });
        if (!isMountedRef.current) return;
        setQueueState({
          items: result.items,
          totalElements: result.meta.totalElements,
        });
        for (const item of result.items) {
          if (isEmergencyQueueItem(item)) {
            seenEmergencyIdsRef.current.add(item.encounterId);
          }
        }
      } catch (err) {
        if (!isMountedRef.current) return;
        setError(getDetailedErrorMessage(err));
      } finally {
        if (isMountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [department, enabled],
  );

  useEffect(() => {
    if (!canConnect) {
      return;
    }

    const initialFetchTimer = globalThis.setTimeout(() => {
      void loadQueue(false);
    }, 0);

    const subscription = encounterService.subscribeQueueEvents({
      onStateChange: (nextState) => {
        if (!isMountedRef.current) return;
        const prevState = prevConnectionStateRef.current;
        prevConnectionStateRef.current = nextState;
        setConnectionState(nextState);
        // Backfill from DB when SSE reconnects in case missed events fell outside the 5-minute replay window.
        if (prevState === "reconnecting" && nextState === "open") {
          void loadQueue(true);
        }
      },
      onError: (sseErr) => {
        if (!isMountedRef.current) return;
        setError(getDetailedErrorMessage(sseErr));
      },
      onQueued: (incoming) => {
        if (!isMountedRef.current) return;
        if (department && incoming.departmentCode !== department) {
          return;
        }
        setQueueState((current) => {
          const existed = current.items.some(
            (row) => row.encounterId === incoming.encounterId,
          );
          const nextItems = upsertQueueItem(current.items, incoming);
          const nextTotal = existed
            ? current.totalElements
            : Math.max(current.totalElements + 1, nextItems.length);
          return { items: nextItems, totalElements: nextTotal };
        });

        if (
          isEmergencyQueueItem(incoming) &&
          !seenEmergencyIdsRef.current.has(incoming.encounterId)
        ) {
          seenEmergencyIdsRef.current.add(incoming.encounterId);
          setRecentEmergencyArrivals((current) =>
            current.some((item) => item.encounterId === incoming.encounterId)
              ? current
              : [incoming, ...current].slice(0, 3),
          );
        }
      },
      onCalled: (calledEvent) => {
        if (!isMountedRef.current) return;
        if (department && calledEvent.departmentCode !== department) {
          return;
        }
        setRecentCall(calledEvent);
        setQueueState((current) => {
          const hadItem = current.items.some(
            (row) => row.encounterId === calledEvent.encounterId,
          );
          const nextItems = removeQueueItem(
            current.items,
            calledEvent.encounterId,
          );
          const nextTotal = hadItem
            ? Math.max(0, current.totalElements - 1)
            : current.totalElements;
          return { items: nextItems, totalElements: nextTotal };
        });
      },
    });

    // Keep relative wait times current without polling the backend.
    const tickTimer = globalThis.setInterval(() => {
      setClockTick((tick) => tick + 1);
    }, 30_000);

    return () => {
      globalThis.clearTimeout(initialFetchTimer);
      subscription.close();
      globalThis.clearInterval(tickTimer);
    };
  }, [canConnect, department, loadQueue]);

  const upsertLocalItem = useCallback((item: QueueItemResponse) => {
    if (isEmergencyQueueItem(item)) {
      seenEmergencyIdsRef.current.add(item.encounterId);
    }
    setQueueState((current) => {
      const existed = current.items.some(
        (row) => row.encounterId === item.encounterId,
      );
      const nextItems = upsertQueueItem(current.items, item);
      const nextTotal = existed
        ? current.totalElements
        : Math.max(current.totalElements + 1, nextItems.length);
      return { items: nextItems, totalElements: nextTotal };
    });
  }, []);

  const dismissEmergencyArrival = useCallback((encounterId: string) => {
    setRecentEmergencyArrivals((current) =>
      current.filter((item) => item.encounterId !== encounterId),
    );
  }, []);

  const clearRecentCall = useCallback(() => {
    setRecentCall(null);
  }, []);

  const refresh = useCallback(() => loadQueue(true), [loadQueue]);

  return {
    items: queueState.items,
    totalElements: queueState.totalElements,
    loading: canConnect ? loading : false,
    refreshing,
    error,
    connectionState: canConnect ? connectionState : "closed",
    recentCall,
    recentEmergencyArrivals,
    refresh,
    upsertLocalItem,
    dismissEmergencyArrival,
    clearRecentCall,
  };
}
