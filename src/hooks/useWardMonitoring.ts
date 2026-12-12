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
  InpatientVitalsContextResponse,
  MedicalAlertResponse,
  MonitoringStreamEvent,
  RecordVitalsRequest,
  VitalParameterName,
  VitalSignsResponse,
} from "@/types/monitoring";

export interface UseWardMonitoringOptions {
  enabled: boolean;
  soundEnabled: boolean;
  onToast?: (message: string, variant?: "success" | "info" | "error") => void;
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

function playAlertTone(): void {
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
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.32);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start();
    oscillator.stop(ctx.currentTime + 0.32);
    oscillator.onended = () => {
      void ctx.close().catch(() => {});
    };
  } catch {
    // Ignore autoplay / unsupported AudioContext in headless or restricted contexts.
  }
}

export function useWardMonitoring({
  enabled,
  soundEnabled,
  onToast,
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

  const selectedInpatientIdRef = useRef<string | null>(selectedInpatientId);
  const includeVoidedRef = useRef(includeVoided);
  const historyPageRef = useRef(historyPage);
  const soundEnabledRef = useRef(soundEnabled);
  const onToastRef = useRef(onToast);
  const prevSseStateRef = useRef<SseConnectionState>(sseState);
  const subscriptionRef = useRef<SseSubscription | null>(null);
  const bellTimerRef = useRef<number | null>(null);
  const patientRequestControllerRef = useRef<AbortController | null>(null);
  const skipNextPatientEffectRef = useRef(false);

  useEffect(() => {
    selectedInpatientIdRef.current = selectedInpatientId;
  }, [selectedInpatientId]);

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

        if (controller.signal.aborted) return;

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
        setSnapshotsByInpatient((prev) => {
          const next = { ...prev };
          if (latest && !latest.voided) {
            next[inpatientId] = vitalSignsToSnapshot(latest);
          } else {
            delete next[inpatientId];
          }
          return next;
        });
      } catch (err) {
        if (controller.signal.aborted || isAbortError(err)) return;
        const message = getErrorMessage(
          err,
          "Không thể tải dữ liệu sinh hiệu của bệnh nhân.",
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
    async (signal?: AbortSignal, silent = false) => {
      if (!silent) {
        setAlertsLoading(true);
      }
      setAlertsError(null);
      try {
        const list = await monitoringService.listUnacknowledgedAlerts(signal);
        if (signal?.aborted) return;
        setAlerts(sortAlerts(list));
        setAlertsLoading(false);
      } catch (err) {
        if (signal?.aborted || isAbortError(err)) return;
        setAlertsError(
          getErrorMessage(err, "Không thể tải danh sách cảnh báo chưa xác nhận."),
        );
        setAlertsLoading(false);
      }
    },
    [],
  );

  const loadInpatientsAndAlerts = useCallback(
    async (signal?: AbortSignal) => {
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
        const list = inpatientsRes.value;
        setInpatients(list);
        setInpatientsLoading(false);
        const currentSelected = selectedInpatientIdRef.current;
        const stillExists =
          currentSelected !== null &&
          list.some((item) => item.inpatientId === currentSelected);
        if (!stillExists) {
          const nextSelected = list[0]?.inpatientId ?? null;
          setSelectedInpatientId(nextSelected);
          if (!nextSelected) {
            setContext(null);
            setContextError(null);
            setHistoryItems([]);
            setHistoryMeta(null);
            setHistoryError(null);
            setChartRecords([]);
          }
        }
      } else if (!isAbortError(inpatientsRes.reason)) {
        setInpatientsError(
          getErrorMessage(
            inpatientsRes.reason,
            "Không thể tải danh sách bệnh nhân nội trú.",
          ),
        );
        setInpatientsLoading(false);
      }

      if (alertsRes.status === "fulfilled") {
        setAlerts(sortAlerts(alertsRes.value));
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
    [],
  );

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        void loadInpatientsAndAlerts(controller.signal);
      }
    });

    return () => {
      controller.abort();
    };
  }, [enabled, loadInpatientsAndAlerts]);

  useEffect(() => {
    if (!enabled || !selectedInpatientId) return;
    if (skipNextPatientEffectRef.current) {
      skipNextPatientEffectRef.current = false;
      return;
    }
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
          setAlerts((prev) => {
            const withoutSame = prev.filter(
              (item) => item.alertId !== incoming.alertId,
            );
            return sortAlerts([incoming, ...withoutSame]);
          });
          setDismissedBannerIds((prev) =>
            prev.filter((id) => id !== incoming.alertId),
          );
          if (incoming.severity === "RED" || event.payload.raisesPriority) {
            pulseBell();
          }
          break;
        }

        case "ALERT_ACKNOWLEDGED": {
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

        case "RESYNC": {
          setResyncing(true);
          const activeId = selectedInpatientIdRef.current;
          void Promise.all([
            loadUnacknowledgedAlerts(undefined, true),
            activeId ? loadPatientData(activeId, { silent: true }) : Promise.resolve(),
          ]).finally(() => {
            setResyncing(false);
            onToastRef.current?.(
              "Đã đồng bộ lại cảnh báo sau gián đoạn kết nối.",
              "info",
            );
          });
          break;
        }

        case "BED_UPDATED":
          break;
      }
    },
    [loadPatientData, loadUnacknowledgedAlerts, pulseBell],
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
          const activeId = selectedInpatientIdRef.current;
          void Promise.all([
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
  }, [enabled, handleStreamEvent, loadPatientData, loadUnacknowledgedAlerts]);

  const selectInpatient = useCallback((inpatientId: string) => {
    setSelectedInpatientId(inpatientId);
    setHistoryPageState(0);
    setSuppressedNotice(null);
  }, []);

  const setIncludeVoided = useCallback((next: boolean) => {
    setIncludeVoidedState(next);
    setHistoryPageState(0);
  }, []);

  const setHistoryPage = useCallback((page: number) => {
    setHistoryPageState(Math.max(0, page));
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
        if (historyPageRef.current !== 0) {
          skipNextPatientEffectRef.current = true;
          setHistoryPageState(0);
        }
        await loadPatientData(saved.inpatientId, {
          includeVoided: includeVoidedRef.current,
          page: 0,
        });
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
      const activeId = selectedInpatientIdRef.current ?? voided.inpatientId;
      await Promise.all([
        loadPatientData(activeId),
        loadUnacknowledgedAlerts(),
      ]);
      return voided;
    },
    [loadPatientData, loadUnacknowledgedAlerts],
  );

  const submitAcknowledgeAlert = useCallback(
    async (alertId: string): Promise<MedicalAlertResponse> => {
      setAcknowledgingId(alertId);
      try {
        const acked = await monitoringService.acknowledgeAlert(alertId);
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
    () =>
      inpatients.find((item) => item.inpatientId === selectedInpatientId) ?? null,
    [inpatients, selectedInpatientId],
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
