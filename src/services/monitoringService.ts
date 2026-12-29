import type { PaginationMeta } from "@/types/common";
import type { BedStatus } from "@/types/inpatient";
import type {
  AdmittedPatientResponse,
  AlertAcknowledgedEvent,
  AlertParameterResponse,
  AlertResyncEvent,
  BedUpdatedEvent,
  ClinicalAlertEvent,
  ConsciousnessLevel,
  InpatientVitalsContextResponse,
  MedicalAlertResponse,
  MedicalAlertSeverity,
  MonitoringStreamEvent,
  ParameterLimitResponse,
  RecordVitalsRequest,
  VitalLevelName,
  VitalParameterName,
  VitalSignsResponse,
  VitalsUpdatedEvent,
  VitalsVoidedEvent,
  VoidVitalsRequest,
} from "@/types/monitoring";
import type { ApiError } from "./apiError";
import { httpClient } from "./httpClient";
import {
  connectSse,
  type SseConnectionState,
  type SseSubscription,
} from "./sseClient";

const MONITORING_BASE = "/v1/monitoring";

export const MONITORING_SSE_EVENTS = {
  CLINICAL_ALERT: "CLINICAL_ALERT",
  ALERT_ACKNOWLEDGED: "ALERT_ACKNOWLEDGED",
  VITALS_UPDATED: "VITALS_UPDATED",
  VITALS_VOIDED: "VITALS_VOIDED",
  BED_UPDATED: "BED_UPDATED",
  RESYNC: "RESYNC",
} as const;

export const MIN_VOID_REASON_LENGTH = 5;
export const MAX_VOID_REASON_LENGTH = 255;

export const VITAL_PARAMETER_ORDER: readonly VitalParameterName[] = [
  "RESPIRATORY_RATE",
  "SPO2",
  "PULSE_RATE",
  "SYSTOLIC_BP",
  "DIASTOLIC_BP",
  "TEMPERATURE",
] as const;

export interface VitalParameterMeta {
  parameter: VitalParameterName;
  label: string;
  shortLabel: string;
  unit: string;
  defaultMin: number;
  defaultMax: number;
  step: string;
  allowDecimal: boolean;
  normalGuide: string;
}

export const VITAL_PARAMETER_META: Readonly<
  Record<VitalParameterName, VitalParameterMeta>
> = {
  RESPIRATORY_RATE: {
    parameter: "RESPIRATORY_RATE",
    label: "Nhịp thở",
    shortLabel: "NT",
    unit: "lần/phút",
    defaultMin: 8,
    defaultMax: 60,
    step: "1",
    allowDecimal: false,
    normalGuide: "Bình thường 12–20",
  },
  SPO2: {
    parameter: "SPO2",
    label: "SpO2",
    shortLabel: "SpO2",
    unit: "%",
    defaultMin: 50,
    defaultMax: 100,
    step: "1",
    allowDecimal: false,
    normalGuide: "Bình thường 94–100",
  },
  PULSE_RATE: {
    parameter: "PULSE_RATE",
    label: "Mạch",
    shortLabel: "Mạch",
    unit: "lần/phút",
    defaultMin: 30,
    defaultMax: 250,
    step: "1",
    allowDecimal: false,
    normalGuide: "Bình thường 51–100",
  },
  SYSTOLIC_BP: {
    parameter: "SYSTOLIC_BP",
    label: "Huyết áp tâm thu",
    shortLabel: "HATT",
    unit: "mmHg",
    defaultMin: 50,
    defaultMax: 260,
    step: "1",
    allowDecimal: false,
    normalGuide: "Bình thường 101–140",
  },
  DIASTOLIC_BP: {
    parameter: "DIASTOLIC_BP",
    label: "Huyết áp tâm trương",
    shortLabel: "HATTr",
    unit: "mmHg",
    defaultMin: 30,
    defaultMax: 160,
    step: "1",
    allowDecimal: false,
    normalGuide: "Bình thường 60–89",
  },
  TEMPERATURE: {
    parameter: "TEMPERATURE",
    label: "Nhiệt độ",
    shortLabel: "Nhiệt",
    unit: "°C",
    defaultMin: 30.0,
    defaultMax: 45.0,
    step: "0.1",
    allowDecimal: true,
    normalGuide: "Bình thường 36,1–38,0",
  },
};

export const CONSCIOUSNESS_OPTIONS: ReadonlyArray<{
  value: ConsciousnessLevel;
  label: string;
}> = [
  { value: "A", label: "A — Tỉnh táo (Alert)" },
  { value: "V", label: "V — Đáp ứng lời nói (Voice)" },
  { value: "P", label: "P — Đáp ứng kích thích đau (Pain)" },
  { value: "U", label: "U — Không đáp ứng (Unresponsive)" },
];

export interface VitalsHistoryQuery {
  includeVoided?: boolean;
  page?: number;
  size?: number;
}

export interface VitalsHistoryPageResult {
  items: VitalSignsResponse[];
  meta: PaginationMeta;
}

export interface SubscribeAlertEventsOptions {
  initialLastEventId?: string | null;
  onEvent: (event: MonitoringStreamEvent) => void;
  onStateChange?: (state: SseConnectionState) => void;
  onError?: (error: ApiError) => void;
  getAccessToken?: () => string | null;
  refreshAccessToken?: () => Promise<string | null>;
  baseReconnectDelayMs?: number;
  maxReconnectDelayMs?: number;
  fetchImpl?: typeof fetch;
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isVitalParameterName(value: unknown): value is VitalParameterName {
  return (
    value === "PULSE_RATE" ||
    value === "TEMPERATURE" ||
    value === "SYSTOLIC_BP" ||
    value === "DIASTOLIC_BP" ||
    value === "RESPIRATORY_RATE" ||
    value === "SPO2"
  );
}

function isVitalLevelName(value: unknown): value is VitalLevelName {
  return (
    value === "NORMAL" ||
    value === "YELLOW" ||
    value === "RED" ||
    value === "MISSING"
  );
}

function isMedicalAlertSeverity(value: unknown): value is MedicalAlertSeverity {
  return value === "RED" || value === "YELLOW";
}

function parseNumericValue(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed.replace(",", "."));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function parseAlertParameters(value: unknown): AlertParameterResponse[] {
  if (!Array.isArray(value)) return [];
  const parsed: AlertParameterResponse[] = [];
  for (const item of value) {
    if (!isObjectRecord(item) || !isVitalParameterName(item.parameter)) {
      continue;
    }
    parsed.push({
      parameter: item.parameter,
      value: parseNumericValue(item.value),
      level: isVitalLevelName(item.level) ? item.level : "MISSING",
    });
  }
  return parsed;
}

function normalizeMedicalAlert(alert: MedicalAlertResponse): MedicalAlertResponse {
  return {
    ...alert,
    parameters: parseAlertParameters(alert.parameters),
  };
}

function parseMonitoringSsePayload(
  eventName: string,
  rawData: string,
  eventId?: string,
): MonitoringStreamEvent | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawData);
  } catch {
    return null;
  }

  if (!isObjectRecord(parsed)) {
    return null;
  }

  switch (eventName) {
    case MONITORING_SSE_EVENTS.CLINICAL_ALERT: {
      if (
        typeof parsed.alertId !== "string" ||
        !parsed.alertId ||
        typeof parsed.inpatientId !== "string" ||
        !parsed.inpatientId ||
        !isMedicalAlertSeverity(parsed.severity)
      ) {
        return null;
      }
      const payload: ClinicalAlertEvent = {
        sequence: typeof parsed.sequence === "number" ? parsed.sequence : 0,
        alertId: parsed.alertId,
        alertCode: typeof parsed.alertCode === "string" ? parsed.alertCode : parsed.alertId,
        severity: parsed.severity,
        vitalsId: typeof parsed.vitalsId === "string" ? parsed.vitalsId : "",
        inpatientId: parsed.inpatientId,
        patientCode: typeof parsed.patientCode === "string" ? parsed.patientCode : "",
        patientName: typeof parsed.patientName === "string" ? parsed.patientName : "",
        department: typeof parsed.department === "string" ? parsed.department : "",
        room: typeof parsed.room === "string" ? parsed.room : "",
        bed: typeof parsed.bed === "string" ? parsed.bed : "",
        location: typeof parsed.location === "string" ? parsed.location : "",
        detectedAt: typeof parsed.detectedAt === "string" ? parsed.detectedAt : "",
        raisesPriority: Boolean(parsed.raisesPriority),
        parameters: parseAlertParameters(parsed.parameters),
      };
      return { type: MONITORING_SSE_EVENTS.CLINICAL_ALERT, id: eventId, payload };
    }

    case MONITORING_SSE_EVENTS.ALERT_ACKNOWLEDGED: {
      if (typeof parsed.alertId !== "string" || !parsed.alertId) {
        return null;
      }
      const payload: AlertAcknowledgedEvent = {
        alertId: parsed.alertId,
        alertCode: typeof parsed.alertCode === "string" ? parsed.alertCode : parsed.alertId,
        department: typeof parsed.department === "string" ? parsed.department : "",
        acknowledgedAt: typeof parsed.acknowledgedAt === "string" ? parsed.acknowledgedAt : "",
        acknowledgedByStaffId:
          typeof parsed.acknowledgedByStaffId === "string" ? parsed.acknowledgedByStaffId : "",
      };
      return { type: MONITORING_SSE_EVENTS.ALERT_ACKNOWLEDGED, id: eventId, payload };
    }

    case MONITORING_SSE_EVENTS.VITALS_UPDATED: {
      if (
        typeof parsed.vitalsId !== "string" ||
        !parsed.vitalsId ||
        typeof parsed.inpatientId !== "string" ||
        !parsed.inpatientId
      ) {
        return null;
      }
      const suppressed = Array.isArray(parsed.suppressed)
        ? parsed.suppressed.filter(isVitalParameterName)
        : [];
      const payload: VitalsUpdatedEvent = {
        vitalsId: parsed.vitalsId,
        inpatientId: parsed.inpatientId,
        department: typeof parsed.department === "string" ? parsed.department : "",
        room: typeof parsed.room === "string" ? parsed.room : "",
        bed: typeof parsed.bed === "string" ? parsed.bed : "",
        measuredAt: typeof parsed.measuredAt === "string" ? parsed.measuredAt : "",
        readings: parseAlertParameters(parsed.readings),
        suppressed,
      };
      return { type: MONITORING_SSE_EVENTS.VITALS_UPDATED, id: eventId, payload };
    }

    case MONITORING_SSE_EVENTS.VITALS_VOIDED: {
      if (
        typeof parsed.vitalsId !== "string" ||
        !parsed.vitalsId ||
        typeof parsed.inpatientId !== "string" ||
        !parsed.inpatientId
      ) {
        return null;
      }
      const alertIds = Array.isArray(parsed.alertIds)
        ? parsed.alertIds.filter((id): id is string => typeof id === "string" && id.length > 0)
        : [];
      let current: VitalsVoidedEvent["current"] = null;
      if (isObjectRecord(parsed.current) && typeof parsed.current.vitalsId === "string") {
        current = {
          vitalsId: parsed.current.vitalsId,
          measuredAt:
            typeof parsed.current.measuredAt === "string" ? parsed.current.measuredAt : "",
          readings: parseAlertParameters(parsed.current.readings),
        };
      }
      const payload: VitalsVoidedEvent = {
        vitalsId: parsed.vitalsId,
        inpatientId: parsed.inpatientId,
        department: typeof parsed.department === "string" ? parsed.department : "",
        room: typeof parsed.room === "string" ? parsed.room : "",
        bed: typeof parsed.bed === "string" ? parsed.bed : "",
        voidedAt: typeof parsed.voidedAt === "string" ? parsed.voidedAt : "",
        alertIds,
        current,
      };
      return { type: MONITORING_SSE_EVENTS.VITALS_VOIDED, id: eventId, payload };
    }

    case MONITORING_SSE_EVENTS.BED_UPDATED: {
      if (
        typeof parsed.department !== "string" ||
        !isObjectRecord(parsed.card)
      ) {
        return null;
      }
      const rawCard = parsed.card;
      const bedId = rawCard.bedId;
      const bedStatus = rawCard.bedStatus;
      if (typeof bedId !== "string" || typeof bedStatus !== "string") {
        return null;
      }
      const rawReadings = Array.isArray(rawCard.readings)
        ? rawCard.readings.filter(isObjectRecord).map((r) => ({
            parameter: typeof r.parameter === "string" ? r.parameter : "",
            value:
              typeof r.value === "string"
                ? r.value
                : typeof r.value === "number" && Number.isFinite(r.value)
                  ? String(r.value)
                  : null,
            level: typeof r.level === "string" ? r.level : "MISSING",
          }))
        : [];
      const payload: BedUpdatedEvent = {
        department: parsed.department,
        card: {
          bedId,
          bedLabel:
            typeof rawCard.bedLabel === "string" ? rawCard.bedLabel : bedId,
          bedStatus: bedStatus as BedStatus,
          cardStatus:
            typeof rawCard.cardStatus === "string"
              ? rawCard.cardStatus
              : bedStatus,
          inpatientId:
            typeof rawCard.inpatientId === "string"
              ? rawCard.inpatientId
              : null,
          patientCode:
            typeof rawCard.patientCode === "string"
              ? rawCard.patientCode
              : null,
          patientName:
            typeof rawCard.patientName === "string"
              ? rawCard.patientName
              : null,
          measuredAt:
            typeof rawCard.measuredAt === "string" ? rawCard.measuredAt : null,
          readings: rawReadings,
        },
      };
      return { type: MONITORING_SSE_EVENTS.BED_UPDATED, id: eventId, payload };
    }

    case MONITORING_SSE_EVENTS.RESYNC: {
      const payload: AlertResyncEvent = {
        reason: typeof parsed.reason === "string" ? parsed.reason : "REPLAY_INCOMPLETE",
      };
      return { type: MONITORING_SSE_EVENTS.RESYNC, id: eventId, payload };
    }

    default:
      return null;
  }
}

export function getParameterLimits(
  limits?: ParameterLimitResponse[] | null,
): Record<VitalParameterName, { min: number; max: number; unit: string }> {
  const byParam = new Map<VitalParameterName, ParameterLimitResponse>();
  if (limits) {
    for (const limit of limits) {
      byParam.set(limit.parameter, limit);
    }
  }

  return Object.fromEntries(
    VITAL_PARAMETER_ORDER.map((parameter) => {
      const meta = VITAL_PARAMETER_META[parameter];
      const serverLimit = byParam.get(parameter);
      const min = parseNumericValue(serverLimit?.min) ?? meta.defaultMin;
      const max = parseNumericValue(serverLimit?.max) ?? meta.defaultMax;
      return [
        parameter,
        {
          min,
          max,
          unit: serverLimit?.unit || meta.unit,
        },
      ];
    }),
  ) as Record<VitalParameterName, { min: number; max: number; unit: string }>;
}

function padTwo(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * Format a `Date` into `YYYY-MM-DDTHH:mm:ss` for `<input type="datetime-local" step="1">`.
 * Defaults to 1 second in the past so client/server clock skew never trips BE `VIT_008`.
 */
export function toDateTimeLocalValue(date?: Date): string {
  const target = date ?? new Date(Date.now() - 1000);
  return (
    `${target.getFullYear()}-${padTwo(target.getMonth() + 1)}-${padTwo(target.getDate())}` +
    `T${padTwo(target.getHours())}:${padTwo(target.getMinutes())}:${padTwo(target.getSeconds())}`
  );
}

/**
 * Resolve the effective `measuredAtLocal` string on submit: if the user did not manually edit
 * the time field, refresh to current wall-clock time so stale open tabs do not submit backfill timestamps.
 */
export function resolveEffectiveMeasuredAtLocal(
  measuredAtLocal: string,
  touched: boolean,
  now?: Date,
): string {
  if (touched) {
    return measuredAtLocal;
  }
  return toDateTimeLocalValue(now);
}

export function fromDateTimeLocalToIso(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

export function formatMonitoringDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function formatMonitoringShortTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatParameterValue(
  parameter: VitalParameterName,
  value: number | string | null | undefined,
): string {
  const numeric = parseNumericValue(value);
  if (numeric === null) {
    return "Thiếu";
  }
  const unit = VITAL_PARAMETER_META[parameter].unit;
  const formatted =
    parameter === "TEMPERATURE"
      ? numeric.toFixed(1).replace(".", ",")
      : String(Math.round(numeric));
  return `${formatted} ${unit}`;
}

export interface VitalEntryFormInput {
  inpatientId: string;
  measuredAtLocal: string;
  values: Partial<Record<VitalParameterName, string>>;
  consciousnessLevel?: ConsciousnessLevel | "";
  supplementalOxygen?: boolean;
}

export type VitalFormValidationResult =
  | {
      ok: true;
      payload: RecordVitalsRequest;
    }
  | {
      ok: false;
      fieldErrors: Partial<Record<VitalParameterName, string>>;
      timeError?: string;
      formError?: string;
    };

export function parseVitalFormAndValidate(
  input: VitalEntryFormInput,
  limits?: ParameterLimitResponse[] | null,
  nowMs = Date.now(),
): VitalFormValidationResult {
  const fieldErrors: Partial<Record<VitalParameterName, string>> = {};
  let timeError: string | undefined;
  let formError: string | undefined;

  const measuredIso = fromDateTimeLocalToIso(input.measuredAtLocal);
  if (!measuredIso) {
    timeError = "Vui lòng chọn thời điểm đo hợp lệ.";
  } else if (Date.parse(measuredIso) > nowMs + 1000) {
    timeError = "Thời điểm đo sinh hiệu không được ở trong tương lai.";
  }

  const limitMap = getParameterLimits(limits);
  const parsedValues: Partial<Record<VitalParameterName, number | null>> = {};
  let hasAtLeastOneValue = false;

  for (const parameter of VITAL_PARAMETER_ORDER) {
    const raw = (input.values[parameter] ?? "").trim();
    if (!raw) {
      parsedValues[parameter] = null;
      continue;
    }

    const meta = VITAL_PARAMETER_META[parameter];
    const normalized = meta.allowDecimal ? raw.replace(",", ".") : raw;

    if (!/^-?\d+(\.\d+)?$/.test(normalized)) {
      fieldErrors[parameter] = `${meta.label} phải là số hợp lệ.`;
      continue;
    }

    const numeric = Number(normalized);
    if (!Number.isFinite(numeric)) {
      fieldErrors[parameter] = `${meta.label} phải là số hợp lệ.`;
      continue;
    }

    if (!meta.allowDecimal && !Number.isInteger(numeric)) {
      fieldErrors[parameter] = `${meta.label} phải là số nguyên.`;
      continue;
    }

    if (meta.allowDecimal && !/^\d+(\.\d)?$/.test(normalized)) {
      fieldErrors[parameter] = `${meta.label} chỉ nhận tối đa 1 chữ số thập phân.`;
      continue;
    }

    const { min, max, unit } = limitMap[parameter];
    if (numeric < min || numeric > max) {
      fieldErrors[parameter] = `${meta.label} phải nằm trong khoảng ${min}–${max} ${unit}.`;
      continue;
    }

    parsedValues[parameter] = numeric;
    hasAtLeastOneValue = true;
  }

  if (
    !fieldErrors.SYSTOLIC_BP &&
    !fieldErrors.DIASTOLIC_BP &&
    typeof parsedValues.SYSTOLIC_BP === "number" &&
    typeof parsedValues.DIASTOLIC_BP === "number" &&
    parsedValues.SYSTOLIC_BP <= parsedValues.DIASTOLIC_BP
  ) {
    fieldErrors.SYSTOLIC_BP = "Huyết áp tâm thu phải lớn hơn huyết áp tâm trương.";
  }

  if (!hasAtLeastOneValue && Object.keys(fieldErrors).length === 0) {
    formError = "Vui lòng nhập ít nhất một chỉ số sinh hiệu.";
  }

  if (timeError || formError || Object.keys(fieldErrors).length > 0 || !measuredIso) {
    return {
      ok: false,
      fieldErrors,
      timeError,
      formError,
    };
  }

  return {
    ok: true,
    payload: {
      inpatientId: input.inpatientId,
      measuredAt: measuredIso,
      respiratoryRate: parsedValues.RESPIRATORY_RATE ?? null,
      spo2: parsedValues.SPO2 ?? null,
      pulseRate: parsedValues.PULSE_RATE ?? null,
      systolicBp: parsedValues.SYSTOLIC_BP ?? null,
      diastolicBp: parsedValues.DIASTOLIC_BP ?? null,
      temperature: parsedValues.TEMPERATURE ?? null,
      consciousnessLevel: input.consciousnessLevel || null,
      supplementalOxygen:
        input.supplementalOxygen !== undefined ? input.supplementalOxygen : null,
    },
  };
}

export function validateVoidReason(reason: string): string | null {
  const trimmed = reason.trim();
  if (trimmed.length < MIN_VOID_REASON_LENGTH) {
    return `Lý do hủy phiếu phải có ít nhất ${MIN_VOID_REASON_LENGTH} ký tự.`;
  }
  if (trimmed.length > MAX_VOID_REASON_LENGTH) {
    return `Lý do hủy phiếu không được vượt quá ${MAX_VOID_REASON_LENGTH} ký tự.`;
  }
  return null;
}

export function isBackfillMeasurement(
  measuredAtIso: string | null,
  latestVitals: VitalSignsResponse | null | undefined,
): boolean {
  if (!measuredAtIso || !latestVitals || latestVitals.voided) {
    return false;
  }
  const candidateMs = Date.parse(measuredAtIso);
  const latestMs = Date.parse(latestVitals.measuredAt);
  if (Number.isNaN(candidateMs) || Number.isNaN(latestMs)) {
    return false;
  }
  return candidateMs < latestMs;
}

export function clinicalAlertEventToMedicalAlert(
  event: ClinicalAlertEvent,
): MedicalAlertResponse {
  return {
    alertId: event.alertId,
    alertCode: event.alertCode,
    severity: event.severity,
    status: "TRIGGERED",
    vitalsId: event.vitalsId,
    inpatientId: event.inpatientId,
    patientCode: event.patientCode,
    patientName: event.patientName,
    department: event.department,
    location: event.location,
    detectedAt: event.detectedAt,
    eventSequence: event.sequence,
    acknowledgedAt: null,
    acknowledgedByStaffId: null,
    parameters: event.parameters,
    sourceVoided: false,
  };
}

export const monitoringService = {
  async listAdmittedPatients(
    signal?: AbortSignal,
  ): Promise<AdmittedPatientResponse[]> {
    const items = await httpClient.get<AdmittedPatientResponse[]>(
      `${MONITORING_BASE}/inpatients`,
      { signal },
    );
    if (!Array.isArray(items)) return [];
    return items.map((item) => ({
      ...item,
      latestMeasuredAt: item.latestMeasuredAt ?? null,
      latestReadings: parseAlertParameters(item.latestReadings),
    }));
  },

  async getVitalsContext(
    inpatientId: string,
    signal?: AbortSignal,
  ): Promise<InpatientVitalsContextResponse> {
    const ctx = await httpClient.get<InpatientVitalsContextResponse>(
      `${MONITORING_BASE}/inpatients/${encodeURIComponent(inpatientId)}/vitals-context`,
      { signal },
    );
    return {
      ...ctx,
      latestReadings: parseAlertParameters(ctx.latestReadings),
    };
  },

  async getVitalsHistory(
    inpatientId: string,
    params: VitalsHistoryQuery = {},
    signal?: AbortSignal,
  ): Promise<VitalsHistoryPageResult> {
    const page = params.page ?? 0;
    const size = params.size ?? 10;
    const includeVoided = params.includeVoided ?? false;

    const envelope = await httpClient.requestEnvelope<VitalSignsResponse[]>(
      `${MONITORING_BASE}/inpatients/${encodeURIComponent(inpatientId)}/vitals`,
      {
        method: "GET",
        query: { includeVoided, page, size },
        signal,
      },
    );

    const items = Array.isArray(envelope.data) ? envelope.data : [];
    const meta: PaginationMeta = envelope.pagination ?? {
      page,
      size,
      totalElements: items.length,
      totalPages: items.length > 0 ? 1 : 0,
      hasNext: false,
      hasPrevious: page > 0,
    };

    return { items, meta };
  },

  async recordVitals(payload: RecordVitalsRequest): Promise<VitalSignsResponse> {
    return httpClient.post<VitalSignsResponse>(`${MONITORING_BASE}/vitals`, payload);
  },

  async voidVitals(
    vitalsId: string,
    payload: VoidVitalsRequest,
  ): Promise<VitalSignsResponse> {
    return httpClient.post<VitalSignsResponse>(
      `${MONITORING_BASE}/vitals/${encodeURIComponent(vitalsId)}/void`,
      { reason: payload.reason.trim() },
    );
  },

  async listUnacknowledgedAlerts(
    signal?: AbortSignal,
  ): Promise<MedicalAlertResponse[]> {
    const items = await httpClient.get<MedicalAlertResponse[]>(
      `${MONITORING_BASE}/alerts/unacknowledged`,
      { signal },
    );
    return Array.isArray(items) ? items.map(normalizeMedicalAlert) : [];
  },

  async acknowledgeAlert(alertId: string): Promise<MedicalAlertResponse> {
    const acked = await httpClient.post<MedicalAlertResponse>(
      `${MONITORING_BASE}/alerts/${encodeURIComponent(alertId)}/acknowledge`,
    );
    return normalizeMedicalAlert(acked);
  },

  subscribeAlertEvents(
    options: SubscribeAlertEventsOptions,
  ): SseSubscription {
    return connectSse({
      path: `${MONITORING_BASE}/alerts/stream`,
      initialLastEventId: options.initialLastEventId,
      onStateChange: options.onStateChange,
      onError: options.onError,
      getAccessToken: options.getAccessToken,
      refreshAccessToken: options.refreshAccessToken,
      baseReconnectDelayMs: options.baseReconnectDelayMs,
      maxReconnectDelayMs: options.maxReconnectDelayMs,
      fetchImpl: options.fetchImpl,
      onEvent(sseEvent) {
        const parsed = parseMonitoringSsePayload(
          sseEvent.event,
          sseEvent.data,
          sseEvent.id,
        );
        if (parsed) {
          options.onEvent(parsed);
        }
      },
    });
  },
};

export default monitoringService;
