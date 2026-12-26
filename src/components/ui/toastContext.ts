import {
  createContext,
  useCallback,
  useEffect,
  useReducer,
  useRef,
} from "react";
import type { ToastStackItem, ToastTone } from "./Toast";

/** Total display duration (including fade-out) for all UI toasts across roles. */
export const DEFAULT_TOAST_DURATION_MS = 6000;
/** Smooth fade-out transition duration matching `.animate-toast-out` in `index.css`. */
export const TOAST_FADE_OUT_MS = 500;
/** Maximum toasts stacked on screen at once; additional toasts wait in a FIFO queue. */
export const MAX_VISIBLE_TOASTS = 3;

export interface ToastEntry extends ToastStackItem {
  ownerId: string;
  durationMs: number;
}

export interface ToastQueueState {
  visible: ToastEntry[];
  queue: ToastEntry[];
}

export type ToastQueueAction =
  | { type: "ENQUEUE"; item: ToastEntry }
  | { type: "BEGIN_CLOSE"; id: number }
  | { type: "BEGIN_CLOSE_LATEST"; ownerId: string }
  | { type: "REMOVE"; id: number }
  | { type: "CLEAR_OWNER"; ownerId: string };

export const INITIAL_TOAST_QUEUE_STATE: ToastQueueState = {
  visible: [],
  queue: [],
};

function promoteFromQueue(
  visible: ToastEntry[],
  queue: ToastEntry[],
): ToastQueueState {
  if (visible.length >= MAX_VISIBLE_TOASTS || queue.length === 0) {
    return { visible, queue };
  }
  const availableSlots = MAX_VISIBLE_TOASTS - visible.length;
  const promoted = queue.slice(0, availableSlots);
  const remaining = queue.slice(availableSlots);
  return {
    visible: [...visible, ...promoted],
    queue: remaining,
  };
}

export function toastQueueReducer(
  state: ToastQueueState,
  action: ToastQueueAction,
): ToastQueueState {
  switch (action.type) {
    case "ENQUEUE": {
      if (state.visible.length < MAX_VISIBLE_TOASTS) {
        return {
          visible: [...state.visible, action.item],
          queue: state.queue,
        };
      }
      return {
        visible: state.visible,
        queue: [...state.queue, action.item],
      };
    }

    case "BEGIN_CLOSE": {
      let changed = false;
      const nextVisible = state.visible.map((item) => {
        if (item.id === action.id && !item.closing) {
          changed = true;
          return { ...item, closing: true };
        }
        return item;
      });
      if (!changed) return state;
      return {
        visible: nextVisible,
        queue: state.queue,
      };
    }

    case "BEGIN_CLOSE_LATEST": {
      for (let idx = state.visible.length - 1; idx >= 0; idx -= 1) {
        const candidate = state.visible[idx];
        if (candidate.ownerId === action.ownerId && !candidate.closing) {
          const nextVisible = [...state.visible];
          nextVisible[idx] = { ...candidate, closing: true };
          return {
            visible: nextVisible,
            queue: state.queue,
          };
        }
      }
      return state;
    }

    case "REMOVE": {
      const nextVisible = state.visible.filter((item) => item.id !== action.id);
      const nextQueue = state.queue.filter((item) => item.id !== action.id);
      if (
        nextVisible.length === state.visible.length &&
        nextQueue.length === state.queue.length
      ) {
        return state;
      }
      return promoteFromQueue(nextVisible, nextQueue);
    }

    case "CLEAR_OWNER": {
      const nextVisible = state.visible.filter(
        (item) => item.ownerId !== action.ownerId,
      );
      const nextQueue = state.queue.filter(
        (item) => item.ownerId !== action.ownerId,
      );
      if (
        nextVisible.length === state.visible.length &&
        nextQueue.length === state.queue.length
      ) {
        return state;
      }
      return promoteFromQueue(nextVisible, nextQueue);
    }
  }
}

export interface ToastContextValue {
  enqueue: (
    ownerId: string,
    message: string,
    tone: ToastTone,
    durationMs: number,
  ) => number | null;
  dismissById: (id: number) => void;
  dismissLatest: (ownerId: string) => void;
  clearOwner: (ownerId: string) => void;
}

export const ToastContext = createContext<ToastContextValue | null>(null);

export function useToastEngine() {
  const [state, dispatch] = useReducer(
    toastQueueReducer,
    INITIAL_TOAST_QUEUE_STATE,
  );
  const nextIdRef = useRef(0);
  const timersRef = useRef<Map<number, { closing: boolean; timerId: number }>>(
    new Map(),
  );

  useEffect(() => {
    const activeTimers = timersRef.current;
    const visibleIds = new Set(state.visible.map((item) => item.id));

    for (const [id, entry] of activeTimers.entries()) {
      if (!visibleIds.has(id)) {
        window.clearTimeout(entry.timerId);
        activeTimers.delete(id);
      }
    }

    for (const item of state.visible) {
      const existing = activeTimers.get(item.id);
      if (existing && existing.closing === item.closing) {
        continue;
      }
      if (existing) {
        window.clearTimeout(existing.timerId);
      }

      const timerId = item.closing
        ? window.setTimeout(
            () => dispatch({ type: "REMOVE", id: item.id }),
            TOAST_FADE_OUT_MS,
          )
        : window.setTimeout(
            () => dispatch({ type: "BEGIN_CLOSE", id: item.id }),
            Math.max(0, item.durationMs - TOAST_FADE_OUT_MS),
          );

      activeTimers.set(item.id, { closing: item.closing, timerId });
    }
  }, [state.visible]);

  useEffect(() => {
    const activeTimers = timersRef.current;
    return () => {
      for (const entry of activeTimers.values()) {
        window.clearTimeout(entry.timerId);
      }
      activeTimers.clear();
    };
  }, []);

  const enqueue = useCallback(
    (
      ownerId: string,
      message: string,
      tone: ToastTone,
      durationMs: number,
    ): number | null => {
      const trimmed = message.trim();
      if (!trimmed) return null;
      nextIdRef.current += 1;
      const id = nextIdRef.current;
      dispatch({
        type: "ENQUEUE",
        item: {
          id,
          ownerId,
          message: trimmed,
          tone,
          durationMs,
          closing: false,
        },
      });
      return id;
    },
    [],
  );

  const dismissById = useCallback((id: number) => {
    dispatch({ type: "BEGIN_CLOSE", id });
  }, []);

  const dismissLatest = useCallback((ownerId: string) => {
    dispatch({ type: "BEGIN_CLOSE_LATEST", ownerId });
  }, []);

  const clearOwner = useCallback((ownerId: string) => {
    dispatch({ type: "CLEAR_OWNER", ownerId });
  }, []);

  return {
    visible: state.visible,
    enqueue,
    dismissById,
    dismissLatest,
    clearOwner,
  };
}
