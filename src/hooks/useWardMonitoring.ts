import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { WardWorkspaceStatus } from "@/components/inpatient/inpatientVitals";
import {
  readingsToSnapshot,
  vitalSignsToSnapshot,
  type RecordVitalSnapshot,
} from "@/components/inpatient/inpatientVitals";
import { getErrorMessage, isAbortError } from "@/services/apiError";
import {
  clinicalAlertEventToMedicalAlert,
  monitoringService,
} from "@/services/monitoringService";
import type { SseConnectionState, SseSubscription } from "@/services/sseClient";
import type { PaginationMeta } from "@/types/common";
import type {
  AdmittedPatientResponse,
  BedUpdatedEvent,
  InpatientVitalsContextResponse,
  MedicalAlertResponse,
  MonitoringStreamEvent,
  RecordVitalsRequest,
  VitalParameterName,
  VitalSignsResponse,
  VitalsUpdatedEvent,
  VitalsVoidedEvent,
} from "@/types/monitoring";

export interface UseWardMonitoringOptions {
  enabled: boolean;
  soundEnabled: boolean;
  /** Changing this key (e.g. sorted `khoaPhongIds` from refreshed JWT) resets ward data and reconnects SSE. */
  scopeKey?: string;
  onToast?: (message: string, variant?: "success" | "info" | "error") => void;
  onBedUpdated?: (event: BedUpdatedEvent) => void;
  onVitalsUpdated?: (event: VitalsUpdatedEvent) => void;
  onVitalsVoided?: (event: VitalsVoidedEvent) => void;
  onResync?: () => void;
}

export interface AlertReconcileState {
  fetchStartSeq: number;
  sseAlerts: ReadonlyMap<
    string,
    { alert: MedicalAlertResponse; seq: number }
  >;
  acknowledgedIds: ReadonlyMap<string, number>;
}

/**
 * Reconcile a REST unacknowledged-alert snapshot with live SSE arrivals and local/SSE acknowledgements
 * that occurred after the REST request started, preventing stale GETs from erasing new alerts or
 * resurrecting acknowledged ones (IF-02).
 */
export function reconcileFetchedAlerts(
  fetched: readonly MedicalAlertResponse[],
  state: AlertReconcileState,
): MedicalAlertResponse[] {
  const byId = new Map<string, MedicalAlertResponse>();
  for (const item of fetched) {
    const ackSeq = state.acknowledgedIds.get(item.alertId);
    if (ackSeq !== undefined && ackSeq > state.fetchStartSeq) {
      continue;
    }
    byId.set(item.alertId, item);
  }
  for (const [alertId, entry] of state.sseAlerts.entries()) {
    if (entry.seq <= state.fetchStartSeq) {
      continue;
    }
    const ackSeq = state.acknowledgedIds.get(alertId);
    if (ackSeq !== undefined && ackSeq >= entry.seq) {
      continue;
    }
    if (!byId.has(alertId)) {
      byId.set(alertId, entry.alert);
    }
  }
  return sortAlerts(Array.from(byId.values()));
}

export interface SuppressedAlertNotice {
  inpatientId: string;
  parameters: VitalParameterName[];
  measuredAt: string;
}

function sortAlerts(alerts: MedicalAlertResponse[]): MedicalAlertResponse[] {
  return [...alerts].sort((a, b) => {
    if (a.severity !== b.severity) {
      return a.severity === "RED" ? -1 : 1;
    }
    const aMs = Date.parse(a.detectedAt) || 0;
    const bMs = Date.parse(b.detectedAt) || 0;
    return bMs - aMs;
  });
}

export type AlertToneMode = "critical" | "emergency" | "preview";

interface TonePulse {
  frequencyHz: number;
  startOffsetSec: number;
  durationSec: number;
}

const CRITICAL_ALERT_PULSES: readonly TonePulse[] = [
  { frequencyHz: 880, startOffsetSec: 0, durationSec: 0.13 },
  { frequencyHz: 1046.5, startOffsetSec: 0.195, durationSec: 0.13 },
  { frequencyHz: 880, startOffsetSec: 0.39, durationSec: 0.14 },
];

const EMERGENCY_ARRIVAL_PULSES: readonly TonePulse[] = [
  { frequencyHz: 784, startOffsetSec: 0, durationSec: 0.14 },
  { frequencyHz: 1174.7, startOffsetSec: 0.175, durationSec: 0.2 },
];

const PREVIEW_ALERT_PULSES: readonly TonePulse[] = [
  { frequencyHz: 880, startOffsetSec: 0, durationSec: 0.1 },
  { frequencyHz: 1046.5, startOffsetSec: 0.13, durationSec: 0.12 },
];

/**
 * Synthesizes hospital-grade chimes using Web Audio API.
 * - `critical`: crisp 3-pulse IEC 60601-1-8 vital-sign alarm (A5 -> C6 -> A5) at gain 0.32.
 * - `emergency`: bright 2-tone ER arrival chime (G5 -> D6) at gain 0.30, distinct from ICU alarms.
 * - `preview`: softer 2-pulse confirmation chime when toggling sound on (also unlocks browser autoplay).
 */
export function playAlertTone(mode: AlertToneMode = "critical"): void {
  try {
    const AudioContextClass =
      window.AudioContext ||
      (
        window as typeof window & {
          webkitAudioContext?: typeof AudioContext;
        }
      ).webkitAudioContext;
    if (!AudioContextClass) return;

    const ctx = new AudioContextClass();
    if (ctx.state === "suspended" && typeof ctx.resume === "function") {
      void ctx.resume().catch(() => {});
    }

    const pulses =
      mode === "preview"
        ? PREVIEW_ALERT_PULSES
        : mode === "emergency"
          ? EMERGENCY_ARRIVAL_PULSES
          : CRITICAL_ALERT_PULSES;
    const peakGain =
      mode === "preview" ? 0.22 : mode === "emergency" ? 0.3 : 0.32;
    const baseTime = ctx.currentTime;
    let lastOscillator: OscillatorNode | null = null;

    for (const pulse of pulses) {
      const start = baseTime + pulse.startOffsetSec;
      const attackEnd = start + 0.012;
      const sustainEnd = Math.max(attackEnd, start + pulse.durationSec * 0.65);
      const end = start + pulse.durationSec;

      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = "triangle";
      oscillator.frequency.setValueAtTime(pulse.frequencyHz, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(peakGain, attackEnd);
      gain.gain.setValueAtTime(peakGain, sustainEnd);
      gain.gain.exponentialRampToValueAtTime(0.001, end);

      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(start);
      oscillator.stop(end);
      lastOscillator = oscillator;
    }

    if (lastOscillator) {
      lastOscillator.onended = () => {
        void ctx.close().catch(() => {});
      };
    } else {
      void ctx.close().catch(() => {});
    }
  } catch {
    // Ignore autoplay / unsupported AudioContext in headless or restricted contexts.
  }
}

export function resolveSelectedInpatient(
  inpatients: readonly AdmittedPatientResponse[],
  selectedInpatientId: string | null,
  context: InpatientVitalsContextResponse | null,
): AdmittedPatientResponse | null {
  if (!selectedInpatientId) return null;
  const matched = inpatients.find(
    (item) => item.inpatientId === selectedInpatientId,
  );
  if (matched) return matched;
  if (context && context.inpatientId === selectedInpatientId) {
    return {
      inpatientId: context.inpatientId,
      patientCode: context.patientCode,
      patientFullName: context.patientFullName,
      departmentCode: context.departmentCode,
      roomNumber: context.roomNumber,
      bedId: context.bedId,
      admittedAt: context.admittedAt,
    };
  }
  return null;
}

export function useWardMonitoring({
  enabled,
  soundEnabled,
  scopeKey = "",
  onToast,
  onBedUpdated,
  onVitalsUpdated,
  onVitalsVoided,
  onResync,
}: UseWardMonitoringOptions) {
  const [inpatients, setInpatients] = useState<AdmittedPatientResponse[]>([]);
  const [inpatientsLoading, setInpatientsLoading] = useState(enabled);
  const [inpatientsError, setInpatientsError] = useState<string | null>(null);

  const [selectedInpatientId, setSelectedInpatientId] = useState<string | null>(
    null,
  );
  const [context, setContext] = useState<InpatientVitalsContextResponse | null>(
    null,
  );
  const [contextLoading, setContextLoading] = useState(false);
  const [contextError, setContextError] = useState<string | null>(null);

  const [historyItems, setHistoryItems] = useState<VitalSignsResponse[]>([]);
  const [historyMeta, setHistoryMeta] = useState<PaginationMeta | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [includeVoided, setIncludeVoidedState] = useState(false);
  const [historyPage, setHistoryPageState] = useState(0);
  const [chartRecords, setChartRecords] = useState<VitalSignsResponse[]>([]);

  const [alerts, setAlerts] = useState<MedicalAlertResponse[]>([]);
  const [alertsLoading, setAlertsLoading] = useState(enabled);
  const [alertsError, setAlertsError] = useState<string | null>(null);
  const [dismissedBannerIds, setDismissedBannerIds] = useState<string[]>([]);
  const [acknowledgingId, setAcknowledgingId] = useState<string | null>(null);
  const [submittingVitals, setSubmittingVitals] = useState(false);

  const [snapshotsByInpatient, setSnapshotsByInpatient] = useState<
    Record<string, RecordVitalSnapshot>
  >({});
  const [suppressedNotice, setSuppressedNotice] =
    useState<SuppressedAlertNotice | null>(null);

  const [sseState, setSseState] = useState<SseConnectionState>(
    enabled ? "connecting" : "closed",
  );
  const [lastEventId, setLastEventId] = useState<string | null>(null);
  const [resyncing, setResyncing] = useState(false);
  const [bellShake, setBellShake] = useState(false);

  const inpatientsRef = useRef<AdmittedPatientResponse[]>(inpatients);
  const inpatientsRefreshInFlightRef = useRef<Promise<void> | null>(null);
  const selectedInpatientIdRef = useRef<string | null>(selectedInpatientId);
  const contextRef = useRef<InpatientVitalsContextResponse | null>(context);
  const includeVoidedRef = useRef(includeVoided);
  const historyPageRef = useRef(historyPage);
  const soundEnabledRef = useRef(soundEnabled);
  const onToastRef = useRef(onToast);
  const onBedUpdatedRef = useRef(onBedUpdated);
  const onVitalsUpdatedRef = useRef(onVitalsUpdated);
  const onVitalsVoidedRef = useRef(onVitalsVoided);
  const onResyncRef = useRef(onResync);
  const prevSseStateRef = useRef<SseConnectionState>(sseState);
  const subscriptionRef = useRef<SseSubscription | null>(null);
  const bellTimerRef = useRef<number | null>(null);
  const patientRequestControllerRef = useRef<AbortController | null>(null);
  const skipNextPatientEffectKeyRef = useRef<string | null>(null);
  const alertsMutationSeqRef = useRef(0);
  const alertsFetchSeqRef = useRef(0);
  const sseAlertsByIdRef = useRef<
    Map<string, { alert: MedicalAlertResponse; seq: number }>
  >(new Map());
  const acknowledgedAlertSeqRef = useRef<Map<string, number>>(new Map());
  const prevScopeKeyRef = useRef(scopeKey);

  useEffect(() => {
    inpatientsRef.current = inpatients;
  }, [inpatients]);

  useEffect(() => {
    selectedInpatientIdRef.current = selectedInpatientId;
  }, [selectedInpatientId]);

  useEffect(() => {
    contextRef.current = context;
  }, [context]);

  useEffect(() => {
    includeVoidedRef.current = includeVoided;
  }, [includeVoided]);

  useEffect(() => {
    historyPageRef.current = historyPage;
  }, [historyPage]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    onToastRef.current = onToast;
  }, [onToast]);

  useEffect(() => {
    onBedUpdatedRef.current = onBedUpdated;
  }, [onBedUpdated]);

  useEffect(() => {
    onVitalsUpdatedRef.current = onVitalsUpdated;
  }, [onVitalsUpdated]);

  useEffect(() => {
    onVitalsVoidedRef.current = onVitalsVoided;
  }, [onVitalsVoided]);

  useEffect(() => {
    onResyncRef.current = onResync;
  }, [onResync]);

  const pulseBell = useCallback(() => {
    if (bellTimerRef.current !== null) {
      window.clearTimeout(bellTimerRef.current);
    }
    setBellShake(true);
    if (soundEnabledRef.current) {
      playAlertTone();
    }
    bellTimerRef.current = window.setTimeout(() => {
      setBellShake(false);
      bellTimerRef.current = null;
    }, 900);
  }, []);

  useEffect(() => {
    return () => {
      if (bellTimerRef.current !== null) {
        window.clearTimeout(bellTimerRef.current);
      }
    };
  }, []);

  const loadPatientData = useCallback(
    async (
      inpatientId: string,
      opts?: { includeVoided?: boolean; page?: number; silent?: boolean },
    ) => {
      if (selectedInpatientIdRef.current !== inpatientId) {
        return;
      }
      patientRequestControllerRef.current?.abort();
      const controller = new AbortController();
      patientRequestControllerRef.current = controller;

      const nextIncludeVoided = opts?.includeVoided ?? includeVoidedRef.current;
      const nextPage = opts?.page ?? historyPageRef.current;
      const silent = Boolean(opts?.silent);

      if (!silent) {
        setContextLoading(true);
        setHistoryLoading(true);
      }
      setContextError(null);
      setHistoryError(null);

      try {
        const needsSeparateChart = nextIncludeVoided || nextPage > 0;
        const [ctx, historyResult, chartResult] = await Promise.all([
          monitoringService.getVitalsContext(inpatientId, controller.signal),
          monitoringService.getVitalsHistory(
            inpatientId,
            { includeVoided: nextIncludeVoided, page: nextPage, size: 10 },
            controller.signal,
          ),
          needsSeparateChart
            ? monitoringService.getVitalsHistory(
                inpatientId,
                { includeVoided: false, page: 0, size: 12 },
                controller.signal,
              )
            : Promise.resolve(null),
        ]);

        if (
          controller.signal.aborted ||
          selectedInpatientIdRef.current !== inpatientId
        ) {
          return;
        }

        setContext(ctx);
        setHistoryItems(historyResult.items);
        setHistoryMeta(historyResult.meta);
        setChartRecords(
          chartResult
            ? chartResult.items
            : historyResult.items.filter((item) => !item.voided),
        );
        setContextLoading(false);
        setHistoryLoading(false);

        const latest = ctx.latestVitals;
        const evaluatedReadings = ctx.latestReadings ?? [];
        setSnapshotsByInpatient((prev) => {
          const next = { ...prev };
          if (latest && !latest.voided) {
            next[inpatientId] =
              evaluatedReadings.length > 0
                ? readingsToSnapshot(latest.measuredAt, evaluatedReadings)
                : vitalSignsToSnapshot(latest);
          } else {
            delete next[inpatientId];
          }
          return next;
        });
      } catch (err) {
        if (
          controller.signal.aborted ||
          isAbortError(err) ||
          selectedInpatientIdRef.current !== inpatientId
        ) {
          return;
        }
        const message = getErrorMessage(
          err,
          "Không thể tải dữ liệu sinh hiệu của bệnh nhân.",
        );
        setContext((prev) =>
          silent && prev?.inpatientId === inpatientId ? prev : null,
        );
        setHistoryItems((prev) =>
          silent && prev[0]?.inpatientId === inpatientId ? prev : [],
        );
        setHistoryMeta((prev) => (silent ? prev : null));
        setChartRecords((prev) =>
          silent && prev[0]?.inpatientId === inpatientId ? prev : [],
        );
        setContextError(message);
        setHistoryError(message);
        setContextLoading(false);
        setHistoryLoading(false);
      }
    },
    [],
  );

  const loadUnacknowledgedAlerts = useCallback(
    async (signal?: AbortSignal, silent = false): Promise<boolean> => {
      const fetchReqId = ++alertsFetchSeqRef.current;
      const fetchStartSeq = alertsMutationSeqRef.current;
      if (!silent) {
        setAlertsLoading(true);
      }
      setAlertsError(null);
      try {
        const list = await monitoringService.listUnacknowledgedAlerts(signal);
        if (signal?.aborted || fetchReqId !== alertsFetchSeqRef.current) {
          return true;
        }
        setAlerts(
          reconcileFetchedAlerts(list, {
            fetchStartSeq,
            sseAlerts: sseAlertsByIdRef.current,
            acknowledgedIds: acknowledgedAlertSeqRef.current,
          }),
        );
        setAlertsLoading(false);
        return true;
      } catch (err) {
        if (signal?.aborted || isAbortError(err)) return true;
        setAlertsError(
          getErrorMessage(err, "Không thể tải danh sách cảnh báo chưa xác nhận."),
        );
        setAlertsLoading(false);
        return false;
      }
    },
    [],
  );

  const applyInpatientsList = useCallback(
    (list: AdmittedPatientResponse[]) => {
      inpatientsRef.current = list;
      setInpatients(list);
      setInpatientsLoading(false);

      setSnapshotsByInpatient((prev) => {
        const next: Record<string, RecordVitalSnapshot> = {};
        for (const item of list) {
          const readings = item.latestReadings;
          if (readings && readings.length > 0) {
            next[item.inpatientId] = readingsToSnapshot(
              item.latestMeasuredAt ?? "",
              readings,
            );
          } else if (prev[item.inpatientId] && item.latestReadings === undefined) {
            next[item.inpatientId] = prev[item.inpatientId];
          }
        }
        return next;
      });

      const currentSelected = selectedInpatientIdRef.current;
      const stillExists =
        currentSelected !== null &&
        list.some((item) => item.inpatientId === currentSelected);

      if (!currentSelected) {
        const nextSelected = list[0]?.inpatientId ?? null;
        if (nextSelected) {
          selectedInpatientIdRef.current = nextSelected;
          setSelectedInpatientId(nextSelected);
        }
        return;
      }

      if (!stillExists) {
        // If the selected patient is already hydrated or actively loading via context (e.g. from an alert click while list catches up), keep them; otherwise fall back safely.
        if (
          contextRef.current?.inpatientId === currentSelected ||
          patientRequestControllerRef.current !== null
        ) {
          return;
        }
        if (list.length === 0) {
          selectedInpatientIdRef.current = null;
          setSelectedInpatientId(null);
          setContext(null);
          setContextError(null);
          setHistoryItems([]);
          setHistoryMeta(null);
          setHistoryError(null);
          setChartRecords([]);
        }
      }
    },
    [],
  );

  const loadInpatients = useCallback(
    async (signal?: AbortSignal, silent = false): Promise<boolean> => {
      if (inpatientsRefreshInFlightRef.current && silent) {
        await inpatientsRefreshInFlightRef.current;
        return true;
      }

      let ok = true;
      const task = (async () => {
        if (!silent) {
          setInpatientsLoading(true);
        }
        setInpatientsError(null);
        try {
          const list = await monitoringService.listAdmittedPatients(signal);
          if (signal?.aborted) return;
          applyInpatientsList(list);
        } catch (err) {
          if (signal?.aborted || isAbortError(err)) return;
          ok = false;
          setInpatientsError(
            getErrorMessage(
              err,
              "Không thể tải danh sách bệnh nhân nội trú.",
            ),
          );
          setInpatientsLoading(false);
        }
      })();

      if (silent) {
        inpatientsRefreshInFlightRef.current = task.finally(() => {
          inpatientsRefreshInFlightRef.current = null;
        });
        await inpatientsRefreshInFlightRef.current;
        return ok;
      }
      await task;
      return ok;
    },
    [applyInpatientsList],
  );

  const loadInpatientsAndAlerts = useCallback(
    async (signal?: AbortSignal) => {
      const fetchReqId = ++alertsFetchSeqRef.current;
      const fetchStartSeq = alertsMutationSeqRef.current;
      setInpatientsLoading(true);
      setInpatientsError(null);
      setAlertsLoading(true);
      setAlertsError(null);

      const [inpatientsRes, alertsRes] = await Promise.allSettled([
        monitoringService.listAdmittedPatients(signal),
        monitoringService.listUnacknowledgedAlerts(signal),
      ]);

      if (signal?.aborted) return;

      if (inpatientsRes.status === "fulfilled") {
        applyInpatientsList(inpatientsRes.value);
      } else if (!isAbortError(inpatientsRes.reason)) {
        setInpatientsError(
          getErrorMessage(
            inpatientsRes.reason,
            "Không thể tải danh sách bệnh nhân nội trú.",
          ),
        );
        setInpatientsLoading(false);
      }

      if (fetchReqId !== alertsFetchSeqRef.current) {
        return;
      }
      if (alertsRes.status === "fulfilled") {
        setAlerts(
          reconcileFetchedAlerts(alertsRes.value, {
            fetchStartSeq,
            sseAlerts: sseAlertsByIdRef.current,
            acknowledgedIds: acknowledgedAlertSeqRef.current,
          }),
        );
        setAlertsLoading(false);
      } else if (!isAbortError(alertsRes.reason)) {
        setAlertsError(
          getErrorMessage(
            alertsRes.reason,
            "Không thể tải danh sách cảnh báo chưa xác nhận.",
          ),
        );
        setAlertsLoading(false);
      }
    },
    [applyInpatientsList],
  );

  useEffect(() => {
    if (!enabled) return;
    if (prevScopeKeyRef.current !== scopeKey) {
      prevScopeKeyRef.current = scopeKey;
      sseAlertsByIdRef.current.clear();
      acknowledgedAlertSeqRef.current.clear();
      alertsMutationSeqRef.current += 1;
      selectedInpatientIdRef.current = null;
      contextRef.current = null;
      inpatientsRef.current = [];
      setInpatients([]);
      setAlerts([]);
      setSnapshotsByInpatient({});
      setSelectedInpatientId(null);
      setContext(null);
      setHistoryItems([]);
      setHistoryMeta(null);
      setChartRecords([]);
    }
    const controller = new AbortController();
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        void loadInpatientsAndAlerts(controller.signal);
      }
    });

    return () => {
      controller.abort();
    };
  }, [enabled, scopeKey, loadInpatientsAndAlerts]);

  useEffect(() => {
    if (!enabled || !selectedInpatientId) return;
    const effectKey = `${selectedInpatientId}:${historyPage}`;
    if (skipNextPatientEffectKeyRef.current === effectKey) {
      skipNextPatientEffectKeyRef.current = null;
      return;
    }
    skipNextPatientEffectKeyRef.current = null;
    const targetId = selectedInpatientId;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) {
        void loadPatientData(targetId);
      }
    });
    return () => {
      active = false;
      patientRequestControllerRef.current?.abort();
    };
  }, [enabled, selectedInpatientId, includeVoided, historyPage, loadPatientData]);

  const handleStreamEvent = useCallback(
    (event: MonitoringStreamEvent) => {
      const subId = subscriptionRef.current?.getLastEventId() ?? null;
      if (subId) {
        setLastEventId(subId);
      }

      switch (event.type) {
        case "CLINICAL_ALERT": {
          const incoming = clinicalAlertEventToMedicalAlert(event.payload);
          const seq = ++alertsMutationSeqRef.current;
          sseAlertsByIdRef.current.set(incoming.alertId, {
            alert: incoming,
            seq,
          });
          setAlerts((prev) => {
            const withoutSame = prev.filter(
              (item) => item.alertId !== incoming.alertId,
            );
            return sortAlerts([incoming, ...withoutSame]);
          });
          setDismissedBannerIds((prev) =>
            prev.filter((id) => id !== incoming.alertId),
          );
          if (
            !inpatientsRef.current.some(
              (item) => item.inpatientId === incoming.inpatientId,
            )
          ) {
            void loadInpatients(undefined, true);
          }
          if (incoming.severity === "RED" || event.payload.raisesPriority) {
            pulseBell();
          }
          break;
        }

        case "ALERT_ACKNOWLEDGED": {
          const seq = ++alertsMutationSeqRef.current;
          acknowledgedAlertSeqRef.current.set(event.payload.alertId, seq);
          sseAlertsByIdRef.current.delete(event.payload.alertId);
          setAlerts((prev) =>
            prev.filter((item) => item.alertId !== event.payload.alertId),
          );
          break;
        }

        case "VITALS_UPDATED": {
          const { inpatientId, measuredAt, readings, suppressed } = event.payload;
          setSnapshotsByInpatient((prev) => ({
            ...prev,
            [inpatientId]: readingsToSnapshot(measuredAt, readings),
          }));
          onVitalsUpdatedRef.current?.(event.payload);
          if (suppressed.length > 0 && inpatientId === selectedInpatientIdRef.current) {
            setSuppressedNotice({
              inpatientId,
              parameters: suppressed,
              measuredAt,
            });
          }
          if (inpatientId === selectedInpatientIdRef.current) {
            void loadPatientData(inpatientId, { silent: true });
          }
          break;
        }

        case "VITALS_VOIDED": {
          const { inpatientId, alertIds, current } = event.payload;
          setSnapshotsByInpatient((prev) => {
            const next = { ...prev };
            if (current) {
              next[inpatientId] = readingsToSnapshot(
                current.measuredAt,
                current.readings,
              );
            } else {
              delete next[inpatientId];
            }
            return next;
          });
          onVitalsVoidedRef.current?.(event.payload);
          if (alertIds.length > 0) {
            const affected = new Set(alertIds);
            setAlerts((prev) =>
              prev.map((item) =>
                affected.has(item.alertId) ? { ...item, sourceVoided: true } : item,
              ),
            );
          }
          if (inpatientId === selectedInpatientIdRef.current) {
            void loadPatientData(inpatientId, { silent: true });
          }
          break;
        }

        case "BED_UPDATED": {
          onBedUpdatedRef.current?.(event.payload);
          void loadInpatients(undefined, true);
          break;
        }

        case "RESYNC": {
          setResyncing(true);
          onResyncRef.current?.();
          const activeId = selectedInpatientIdRef.current;
          void Promise.all([
            loadInpatients(undefined, true),
            loadUnacknowledgedAlerts(undefined, true),
            activeId ? loadPatientData(activeId, { silent: true }) : Promise.resolve(),
          ])
            .then(([inpatientsOk, alertsOk]) => {
              if (inpatientsOk && alertsOk) {
                onToastRef.current?.(
                  "Đã đồng bộ lại cảnh báo sau gián đoạn kết nối.",
                  "info",
                );
              } else {
                onToastRef.current?.(
                  "Không thể đồng bộ lại đầy đủ cảnh báo sau gián đoạn kết nối. Vui lòng thử tải lại.",
                  "error",
                );
              }
            })
            .finally(() => {
              setResyncing(false);
            });
          break;
        }
      }
    },
    [loadInpatients, loadPatientData, loadUnacknowledgedAlerts, pulseBell],
  );

  useEffect(() => {
    if (!enabled) {
      subscriptionRef.current?.close();
      subscriptionRef.current = null;
      return;
    }

    const subscription = monitoringService.subscribeAlertEvents({
      onEvent: handleStreamEvent,
      onStateChange(nextState) {
        const prev = prevSseStateRef.current;
        prevSseStateRef.current = nextState;
        setSseState(nextState);
        const subLastId = subscriptionRef.current?.getLastEventId();
        if (subLastId) {
          setLastEventId(subLastId);
        }
        if (prev === "reconnecting" && nextState === "open") {
          setResyncing(true);
          onResyncRef.current?.();
          const activeId = selectedInpatientIdRef.current;
          void Promise.all([
            loadInpatients(undefined, true),
            loadUnacknowledgedAlerts(undefined, true),
            activeId ? loadPatientData(activeId, { silent: true }) : Promise.resolve(),
          ]).finally(() => {
            setResyncing(false);
          });
        }
      },
      onError(err) {
        if (err.status === 403) {
          onToastRef.current?.(
            "Tài khoản chưa được phân công khoa phòng để nhận luồng cảnh báo trực tiếp.",
            "error",
          );
        }
      },
    });

    subscriptionRef.current = subscription;

    return () => {
      subscription.close();
      subscriptionRef.current = null;
    };
  }, [enabled, scopeKey, handleStreamEvent, loadInpatients, loadPatientData, loadUnacknowledgedAlerts]);

  const selectInpatient = useCallback(
    (inpatientId: string) => {
      const missingFromList = !inpatientsRef.current.some(
        (item) => item.inpatientId === inpatientId,
      );
      if (missingFromList) {
        void loadInpatients(undefined, true);
      }

      if (inpatientId === selectedInpatientIdRef.current) {
        return;
      }

      patientRequestControllerRef.current?.abort();
      selectedInpatientIdRef.current = inpatientId;
      historyPageRef.current = 0;
      skipNextPatientEffectKeyRef.current = null;
      setSelectedInpatientId(inpatientId);
      setContext(null);
      setContextError(null);
      setHistoryItems([]);
      setHistoryMeta(null);
      setHistoryError(null);
      setChartRecords([]);
      setContextLoading(true);
      setHistoryLoading(true);
      setHistoryPageState(0);
      setSuppressedNotice(null);
    },
    [loadInpatients],
  );

  const setIncludeVoided = useCallback((next: boolean) => {
    historyPageRef.current = 0;
    setIncludeVoidedState(next);
    setHistoryPageState(0);
  }, []);

  const setHistoryPage = useCallback((page: number) => {
    const nextPage = Math.max(0, page);
    historyPageRef.current = nextPage;
    setHistoryPageState(nextPage);
  }, []);

  const submitVitals = useCallback(
    async (payload: RecordVitalsRequest): Promise<VitalSignsResponse> => {
      setSubmittingVitals(true);
      setSuppressedNotice(null);
      try {
        const saved = await monitoringService.recordVitals(payload);
        setSnapshotsByInpatient((prev) => ({
          ...prev,
          [saved.inpatientId]: vitalSignsToSnapshot(saved),
        }));
        if (selectedInpatientIdRef.current === saved.inpatientId) {
          if (historyPageRef.current !== 0) {
            historyPageRef.current = 0;
            skipNextPatientEffectKeyRef.current = `${saved.inpatientId}:0`;
            setHistoryPageState(0);
          }
          await loadPatientData(saved.inpatientId, {
            includeVoided: includeVoidedRef.current,
            page: 0,
          });
        }
        return saved;
      } finally {
        setSubmittingVitals(false);
      }
    },
    [loadPatientData],
  );

  const submitVoidVitals = useCallback(
    async (vitalsId: string, reason: string): Promise<VitalSignsResponse> => {
      const voided = await monitoringService.voidVitals(vitalsId, { reason });
      const activeId = selectedInpatientIdRef.current;
      const alertsPromise = loadUnacknowledgedAlerts(undefined, true);

      if (activeId && activeId === voided.inpatientId) {
        const page = historyPageRef.current;
        const incVoided = includeVoidedRef.current;
        if (!incVoided && page > 0) {
          const check = await monitoringService.getVitalsHistory(activeId, {
            includeVoided: false,
            page,
            size: 10,
          });
          if (selectedInpatientIdRef.current !== activeId) {
            await alertsPromise;
            return voided;
          }
          if (check.items.length === 0) {
            const fallbackPage =
              check.meta.totalPages > 0
                ? Math.max(0, check.meta.totalPages - 1)
                : 0;
            historyPageRef.current = fallbackPage;
            skipNextPatientEffectKeyRef.current = `${activeId}:${fallbackPage}`;
            setHistoryPageState(fallbackPage);
            await Promise.all([
              loadPatientData(activeId, {
                includeVoided: false,
                page: fallbackPage,
              }),
              alertsPromise,
            ]);
            return voided;
          }
        }
        if (selectedInpatientIdRef.current === activeId) {
          await Promise.all([loadPatientData(activeId), alertsPromise]);
        } else {
          await alertsPromise;
        }
      } else {
        await alertsPromise;
      }
      return voided;
    },
    [loadPatientData, loadUnacknowledgedAlerts],
  );

  const submitAcknowledgeAlert = useCallback(
    async (alertId: string): Promise<MedicalAlertResponse> => {
      setAcknowledgingId(alertId);
      try {
        const acked = await monitoringService.acknowledgeAlert(alertId);
        const seq = ++alertsMutationSeqRef.current;
        acknowledgedAlertSeqRef.current.set(alertId, seq);
        sseAlertsByIdRef.current.delete(alertId);
        setAlerts((prev) => prev.filter((item) => item.alertId !== alertId));
        return acked;
      } finally {
        setAcknowledgingId((current) => (current === alertId ? null : current));
      }
    },
    [],
  );

  const dismissBanner = useCallback((alertId: string) => {
    setDismissedBannerIds((prev) =>
      prev.includes(alertId) ? prev : [...prev, alertId],
    );
  }, []);

  const refreshAll = useCallback(async () => {
    setResyncing(true);
    try {
      await loadInpatientsAndAlerts();
      if (selectedInpatientIdRef.current) {
        await loadPatientData(selectedInpatientIdRef.current);
      }
    } finally {
      setResyncing(false);
    }
  }, [loadInpatientsAndAlerts, loadPatientData]);

  const visibleBanners = useMemo(() => {
    const dismissed = new Set(dismissedBannerIds);
    return alerts.filter((item) => !dismissed.has(item.alertId)).slice(0, 3);
  }, [alerts, dismissedBannerIds]);

  const selectedInpatient = useMemo(
    () => resolveSelectedInpatient(inpatients, selectedInpatientId, context),
    [context, inpatients, selectedInpatientId],
  );

  const wardStatus: WardWorkspaceStatus = useMemo(() => {
    const connectionLabel = !enabled
      ? "Chế độ chỉ đọc"
      : sseState === "open"
        ? "Đang kết nối trực tiếp"
        : sseState === "connecting"
          ? "Đang kết nối..."
          : sseState === "reconnecting"
            ? "Đang kết nối lại..."
            : "Mất kết nối trực tiếp";

    return {
      connectionLabel,
      connectionProblem:
        enabled && (sseState === "reconnecting" || sseState === "closed"),
      unread: alerts.length,
      bellShake,
    };
  }, [alerts.length, bellShake, enabled, sseState]);

  return {
    inpatients,
    inpatientsLoading,
    inpatientsError,
    selectedInpatientId,
    selectedInpatient,
    selectInpatient,
    context,
    contextLoading,
    contextError,
    historyItems,
    historyMeta,
    historyLoading,
    historyError,
    includeVoided,
    setIncludeVoided,
    historyPage,
    setHistoryPage,
    chartRecords,
    alerts,
    alertsLoading,
    alertsError,
    visibleBanners,
    acknowledgingId,
    submittingVitals,
    snapshotsByInpatient,
    suppressedNotice,
    sseState,
    lastEventId,
    resyncing,
    wardStatus,
    submitVitals,
    submitVoidVitals,
    submitAcknowledgeAlert,
    dismissBanner,
    refreshAll,
  };
}

export default useWardMonitoring;
