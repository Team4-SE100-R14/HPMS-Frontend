import { useCallback, useEffect, useRef, useState } from "react";
import { getDetailedErrorMessage } from "@/services/apiError";
import {
  DEFAULT_MAX_AUTO_QUEUE_PAGES,
  DEFAULT_QUEUE_PAGE_SIZE,
  encounterService,
  fetchAllWaitingQueuePages,
  isEmergencyQueueItem,
  mergeUniqueQueueItems,
  removeQueueItem,
  upsertQueueItem,
} from "@/services/encounterService";
import type { SseConnectionState } from "@/services/sseClient";
import { getAccessToken } from "@/services/tokenStore";
import { subscribeWorkstationUnlockReconnect } from "@/services/workstationLockEvents";
import type {
  EncounterCalledEvent,
  QueueItemResponse,
} from "@/types/consultation";

export interface UseIntakeQueueOptions {
  department?: string;
  enabled?: boolean;
  onEmergencyArrival?: (arrivals: QueueItemResponse[]) => void;
}

export interface UseIntakeQueueResult {
  items: QueueItemResponse[];
  totalElements: number;
  hasMore: boolean;
  loading: boolean;
  loadingMore: boolean;
  refreshing: boolean;
  error: string;
  connectionState: SseConnectionState;
  recentCall: EncounterCalledEvent | null;
  recentEmergencyArrivals: QueueItemResponse[];
  refresh: () => Promise<void>;
  loadMore: () => Promise<void>;
  upsertLocalItem: (item: QueueItemResponse) => void;
  dismissEmergencyArrival: (encounterId: string) => void;
  clearRecentCall: () => void;
}

/**
 * Reconcile fetched queue snapshots with seen emergency IDs.
 * On initial load (`announceNew = false`), seeds existing backlog without popping banners;
 * on reconnect/refresh (`announceNew = true`), surfaces newly arrived emergency encounters.
 */
export function reconcileEmergencyArrivals(
  items: readonly QueueItemResponse[],
  seenIds: Set<string>,
  announceNew: boolean,
): QueueItemResponse[] {
  const discovered: QueueItemResponse[] = [];
  for (const item of items) {
    if (!isEmergencyQueueItem(item)) continue;
    if (seenIds.has(item.encounterId)) continue;
    seenIds.add(item.encounterId);
    if (announceNew) {
      discovered.push(item);
    }
  }
  return discovered;
}

function mergeEmergencyArrivals(
  current: readonly QueueItemResponse[],
  incoming: readonly QueueItemResponse[],
): QueueItemResponse[] {
  if (incoming.length === 0) return [...current];
  const next = [...current];
  for (let i = incoming.length - 1; i >= 0; i -= 1) {
    const item = incoming[i];
    if (!next.some((existing) => existing.encounterId === item.encounterId)) {
      next.unshift(item);
    }
  }
  return next.slice(0, 3);
}

/**
 * Subscribe to the BE outpatient waiting queue and SSE stream (`Last-Event-ID` + reconnect resync).
 */
export default function useIntakeQueue(
  options: UseIntakeQueueOptions = {},
): UseIntakeQueueResult {
  const { department, enabled = true, onEmergencyArrival } = options;

  const canConnect = Boolean(enabled && getAccessToken());
  const onEmergencyArrivalRef = useRef(onEmergencyArrival);
  useEffect(() => {
    onEmergencyArrivalRef.current = onEmergencyArrival;
  }, [onEmergencyArrival]);

  const [queueState, setQueueState] = useState<{
    items: QueueItemResponse[];
    totalElements: number;
    loadedPages: number;
    hasMore: boolean;
  }>({ items: [], totalElements: 0, loadedPages: 0, hasMore: false });
  const [loading, setLoading] = useState(canConnect);
  const [loadingMore, setLoadingMore] = useState(false);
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
  const hasCompletedInitialLoadRef = useRef(false);
  const loadSeqRef = useRef(0);
  const loadedPagesRef = useRef(0);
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

  useEffect(() => {
    hasCompletedInitialLoadRef.current = false;
    loadedPagesRef.current = 0;
  }, [canConnect, department]);

  const loadQueue = useCallback(
    async (silent = false) => {
      if (!enabled || !getAccessToken()) {
        if (isMountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
        return;
      }

      const seq = ++loadSeqRef.current;
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError("");

      try {
        const result = await fetchAllWaitingQueuePages({
          department: department || undefined,
          startPage: 0,
          maxPages: DEFAULT_MAX_AUTO_QUEUE_PAGES,
          pageSize: DEFAULT_QUEUE_PAGE_SIZE,
        });
        if (!isMountedRef.current || loadSeqRef.current !== seq) return;

        loadedPagesRef.current = result.loadedPages;
        setQueueState({
          items: result.items,
          totalElements: result.totalElements,
          loadedPages: result.loadedPages,
          hasMore: result.hasMore,
        });

        const newlyDiscoveredEmergencies = reconcileEmergencyArrivals(
          result.items,
          seenEmergencyIdsRef.current,
          hasCompletedInitialLoadRef.current,
        );
        hasCompletedInitialLoadRef.current = true;
        if (newlyDiscoveredEmergencies.length > 0) {
          setRecentEmergencyArrivals((current) =>
            mergeEmergencyArrivals(current, newlyDiscoveredEmergencies),
          );
          onEmergencyArrivalRef.current?.(newlyDiscoveredEmergencies);
        }
      } catch (err) {
        if (!isMountedRef.current || loadSeqRef.current !== seq) return;
        setError(getDetailedErrorMessage(err));
      } finally {
        if (isMountedRef.current && loadSeqRef.current === seq) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [department, enabled],
  );

  const loadMore = useCallback(async () => {
    if (!enabled || !getAccessToken() || loadingMore) return;
    const nextStartPage = Math.max(1, loadedPagesRef.current);
    const seq = loadSeqRef.current;
    setLoadingMore(true);
    setError("");
    try {
      const result = await fetchAllWaitingQueuePages({
        department: department || undefined,
        startPage: nextStartPage,
        maxPages: DEFAULT_MAX_AUTO_QUEUE_PAGES,
        pageSize: DEFAULT_QUEUE_PAGE_SIZE,
      });
      if (!isMountedRef.current || loadSeqRef.current !== seq) return;

      const totalLoadedPages = nextStartPage + result.loadedPages;
      loadedPagesRef.current = totalLoadedPages;
      setQueueState((current) => {
        const mergedItems = mergeUniqueQueueItems(current.items, result.items);
        return {
          items: mergedItems,
          totalElements: Math.max(result.totalElements, mergedItems.length),
          loadedPages: totalLoadedPages,
          hasMore: result.hasMore,
        };
      });

      // Older backlog pages fetched via "Tải thêm" should seed seen IDs without triggering new-arrival banners.
      reconcileEmergencyArrivals(
        result.items,
        seenEmergencyIdsRef.current,
        false,
      );
    } catch (err) {
      if (!isMountedRef.current || loadSeqRef.current !== seq) return;
      setError(getDetailedErrorMessage(err));
    } finally {
      if (isMountedRef.current) {
        setLoadingMore(false);
      }
    }
  }, [department, enabled, loadingMore]);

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
          return {
            ...current,
            items: nextItems,
            totalElements: nextTotal,
          };
        });

        const newlyDiscovered = reconcileEmergencyArrivals(
          [incoming],
          seenEmergencyIdsRef.current,
          true,
        );
        if (newlyDiscovered.length > 0) {
          setRecentEmergencyArrivals((current) =>
            mergeEmergencyArrivals(current, newlyDiscovered),
          );
          onEmergencyArrivalRef.current?.(newlyDiscovered);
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
          return {
            ...current,
            items: nextItems,
            totalElements: nextTotal,
          };
        });
      },
      onAutoLocked: (lockedEvent) => {
        if (!isMountedRef.current) return;
        if (
          department &&
          lockedEvent.departmentCode &&
          lockedEvent.departmentCode !== department
        ) {
          return;
        }
        setQueueState((current) => {
          const hadItem = current.items.some(
            (row) => row.encounterId === lockedEvent.encounterId,
          );
          const nextItems = removeQueueItem(
            current.items,
            lockedEvent.encounterId,
          );
          const nextTotal = hadItem
            ? Math.max(0, current.totalElements - 1)
            : current.totalElements;
          return {
            ...current,
            items: nextItems,
            totalElements: nextTotal,
          };
        });
      },
    });

    const unsubscribeUnlock = subscribeWorkstationUnlockReconnect(() => {
      if (!isMountedRef.current) return;
      void loadQueue(true);
    });

    // Keep relative wait times current without polling the backend.
    const tickTimer = globalThis.setInterval(() => {
      setClockTick((tick) => tick + 1);
    }, 30_000);

    return () => {
      globalThis.clearTimeout(initialFetchTimer);
      subscription.close();
      unsubscribeUnlock();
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
      return {
        ...current,
        items: nextItems,
        totalElements: nextTotal,
      };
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
    hasMore: queueState.hasMore,
    loading: canConnect ? loading : false,
    loadingMore,
    refreshing,
    error,
    connectionState: canConnect ? connectionState : "closed",
    recentCall,
    recentEmergencyArrivals,
    refresh,
    loadMore,
    upsertLocalItem,
    dismissEmergencyArrival,
    clearRecentCall,
  };
}
