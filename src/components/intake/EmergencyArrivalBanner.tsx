import { useEffect, useRef, useState } from "react";
import { AlertTriangle, X } from "@/components/ui/Icon";
import { playAlertTone } from "@/hooks/useWardMonitoring";
import {
  encounterService,
  formatDepartmentLabel,
  isEmergencyQueueItem,
} from "@/services/encounterService";
import { getAccessToken } from "@/services/tokenStore";
import { subscribeWorkstationUnlockReconnect } from "@/services/workstationLockEvents";
import type { AuthUser } from "@/types/account";
import type { QueueItemResponse } from "@/types/consultation";

export interface EmergencyArrivalBannerProps {
  user?: AuthUser;
  arrivals?: QueueItemResponse[];
  onDismiss?: (encounterId: string) => void;
  /** Plays the 2-tone emergency arrival chime in standalone mode when an EMERGENCY encounter arrives via SSE. */
  soundEnabled?: boolean;
}

/**
 * Real-time SSE toast stack alerting clinicians and receptionists when an EMERGENCY encounter joins the queue.
 */
export default function EmergencyArrivalBanner({
  arrivals: controlledArrivals,
  onDismiss,
  soundEnabled = false,
}: EmergencyArrivalBannerProps) {
  const [standaloneArrivals, setStandaloneArrivals] = useState<
    QueueItemResponse[]
  >([]);
  const [reconnectTick, setReconnectTick] = useState(0);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const soundEnabledRef = useRef(soundEnabled);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const isControlled = controlledArrivals !== undefined;

  useEffect(() => {
    if (isControlled) {
      return;
    }
    return subscribeWorkstationUnlockReconnect(() => {
      setReconnectTick((tick) => tick + 1);
    });
  }, [isControlled]);

  useEffect(() => {
    if (isControlled || !getAccessToken()) {
      return;
    }

    const subscription = encounterService.subscribeQueueEvents({
      onQueued: (incoming) => {
        if (!isEmergencyQueueItem(incoming)) return;
        if (seenIdsRef.current.has(incoming.encounterId)) return;
        seenIdsRef.current.add(incoming.encounterId);
        setStandaloneArrivals((current) =>
          current.some((item) => item.encounterId === incoming.encounterId)
            ? current
            : [incoming, ...current].slice(0, 3),
        );
        if (soundEnabledRef.current) {
          playAlertTone("emergency");
        }
      },
    });

    return () => {
      subscription.close();
    };
  }, [isControlled, reconnectTick]);

  const activeArrivals = isControlled ? controlledArrivals : standaloneArrivals;

  const handleDismiss = (encounterId: string) => {
    if (isControlled) {
      onDismiss?.(encounterId);
    } else {
      setStandaloneArrivals((current) =>
        current.filter((item) => item.encounterId !== encounterId),
      );
    }
  };

  if (!activeArrivals.length) return null;

  return (
    <div className="pointer-events-none fixed right-4 top-16 z-[var(--z-sse-alert)] flex w-full max-w-sm flex-col gap-2">
      {activeArrivals.map((encounter) => (
        <div
          key={encounter.encounterId}
          role="alert"
          className="animate-fade-in pointer-events-auto rounded-2xl border-2 border-sptt-red-border bg-sptt-red-bg p-4 shadow-clinical-lg"
        >
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-critical text-surface">
              <AlertTriangle
                aria-hidden="true"
                strokeWidth={1.75}
                className="h-5 w-5"
              />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-heading text-sm font-bold text-sptt-red">
                Ca cấp cứu mới · Ưu tiên {encounter.priorityLevel}
              </p>
              <p className="mt-1 font-heading text-sm font-semibold text-text-primary">
                {encounter.patientName} ·{" "}
                <span className="font-mono">{encounter.patientId}</span>
              </p>
              <p className="mt-0.5 text-xs text-text-secondary">
                {encounter.chiefComplaint}
              </p>
              <p className="mt-1.5 font-mono text-xs tabular-nums text-text-muted">
                {formatDepartmentLabel(encounter.departmentCode)} · STT #
                {String(encounter.queueNumber).padStart(2, "0")}
              </p>
            </div>
            <button
              type="button"
              aria-label="Đóng thông báo"
              onClick={() => handleDismiss(encounter.encounterId)}
              className="cursor-pointer rounded-md p-1 text-text-muted hover:bg-surface/60"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
