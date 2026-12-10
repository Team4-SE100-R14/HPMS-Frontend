import type { PaginationMeta } from "@/types/common";
import type {
  AcuityCategory,
  CalledEncounterResponse,
  CreateEncounterRequest,
  EncounterCalledEvent,
  EncounterQueuedResponse,
  QueueItemResponse,
} from "@/types/consultation";
import { HOSPITAL_DEPARTMENTS } from "@/utils/departments";
import type { ApiError } from "./apiError";
import { httpClient } from "./httpClient";
import {
  connectSse,
  type SseConnectionState,
  type SseSubscription,
} from "./sseClient";

const ENCOUNTERS_BASE = "/v1/encounters";

export const ENCOUNTER_QUEUED_EVENT = "ENCOUNTER_QUEUED";
export const ENCOUNTER_CALL_EVENT = "ENCOUNTER_CALL";
export const DEPARTMENT_EMERGENCY_CODE = "DEP_EMERGENCY";
export const DEPARTMENT_OUTPATIENT_CODE = "DEP_OUTPATIENT";

export interface WaitingQueueQueryParams {
  department?: string;
  page?: number;
  size?: number;
}

export interface WaitingQueuePageResult {
  items: QueueItemResponse[];
  meta: PaginationMeta;
}

export interface SubscribeQueueEventsOptions {
  onQueued?: (item: QueueItemResponse) => void;
  onCalled?: (event: EncounterCalledEvent) => void;
  onStateChange?: (state: SseConnectionState) => void;
  onError?: (error: ApiError) => void;
  fetchImpl?: typeof fetch;
}

const DEPARTMENT_NAME_MAP: ReadonlyMap<string, string> = new Map(
  HOSPITAL_DEPARTMENTS.map((dept) => [dept.code, dept.name]),
);

/**
 * Resolve human-readable Vietnamese department name from BE `departmentCode`.
 */
export function formatDepartmentLabel(departmentCode: string): string {
  return DEPARTMENT_NAME_MAP.get(departmentCode) ?? departmentCode;
}

/**
 * Determine whether a queue entry belongs to emergency priority routing.
 */
export function isEmergencyQueueItem(
  item: Pick<QueueItemResponse, "priorityLevel" | "departmentCode">,
): boolean {
  return (
    item.priorityLevel === 1 || item.departmentCode === DEPARTMENT_EMERGENCY_CODE
  );
}

/**
 * Sort waiting visits by clinical priority ascending, then queue ticket number, then creation time.
 */
export function sortWaitingQueue(
  items: readonly QueueItemResponse[],
): QueueItemResponse[] {
  return [...items].sort((a, b) => {
    if (a.priorityLevel !== b.priorityLevel) {
      return a.priorityLevel - b.priorityLevel;
    }
    if (a.queueNumber !== b.queueNumber) {
      return a.queueNumber - b.queueNumber;
    }
    return a.createdAt.localeCompare(b.createdAt);
  });
}

/**
 * Insert or update a waiting queue row by `encounterId` and maintain deterministic queue order.
 */
export function upsertQueueItem(
  items: readonly QueueItemResponse[],
  incoming: QueueItemResponse,
): QueueItemResponse[] {
  const next = items.some((item) => item.encounterId === incoming.encounterId)
    ? items.map((item) =>
        item.encounterId === incoming.encounterId ? incoming : item,
      )
    : [...items, incoming];
  return sortWaitingQueue(next);
}

/**
 * Remove a called/completed encounter from the waiting queue list.
 */
export function removeQueueItem(
  items: readonly QueueItemResponse[],
  encounterId: string,
): QueueItemResponse[] {
  return items.filter((item) => item.encounterId !== encounterId);
}

/**
 * Format relative elapsed wait duration from an ISO timestamp.
 */
export function formatWaitSince(
  createdAtIso: string,
  nowMs = Date.now(),
): string {
  const parsedMs = Date.parse(createdAtIso);
  if (Number.isNaN(parsedMs)) return "—";
  const seconds = Math.floor(Math.max(0, nowMs - parsedMs) / 1000);
  if (seconds < 60) return "Vừa tiếp nhận";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  return `${days} ngày trước`;
}

/**
 * Validate encounter intake form fields against BE `CreateEncounterRequest`.
 */
export function validateCreateEncounterInput(input: {
  patientId: string;
  chiefComplaint: string;
  acuityCategory: AcuityCategory | "";
}): { payload?: CreateEncounterRequest; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const patientId = input.patientId.trim();
  const chiefComplaint = input.chiefComplaint.trim();

  if (!patientId) {
    errors.patientId = "Vui lòng chọn bệnh nhân.";
  }
  if (!chiefComplaint || chiefComplaint.length < 3) {
    errors.complaint = "Vui lòng nhập lý do khám (tối thiểu 3 ký tự).";
  } else if (chiefComplaint.length > 255) {
    errors.complaint = "Lý do khám tối đa 255 ký tự.";
  }

  if (
    input.acuityCategory !== "EMERGENCY" &&
    input.acuityCategory !== "NON_EMERGENCY"
  ) {
    errors.acuity =
      "Vui lòng chọn mức độ ưu tiên: Cấp cứu hoặc Không cấp cứu.";
  }

  if (Object.keys(errors).length > 0 || !input.acuityCategory) {
    return { errors };
  }

  return {
    errors,
    payload: {
      patientId,
      chiefComplaint,
      acuityCategory: input.acuityCategory,
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseQueuedEvent(rawData: string): QueueItemResponse | null {
  try {
    const parsed: unknown = JSON.parse(rawData);
    if (!isRecord(parsed)) return null;
    if (
      typeof parsed.encounterId !== "string" ||
      typeof parsed.patientId !== "string" ||
      typeof parsed.patientName !== "string" ||
      typeof parsed.patientAge !== "number" ||
      typeof parsed.patientGender !== "string" ||
      typeof parsed.chiefComplaint !== "string" ||
      typeof parsed.priorityLevel !== "number" ||
      typeof parsed.queueNumber !== "number" ||
      typeof parsed.queueDate !== "string" ||
      typeof parsed.departmentCode !== "string" ||
      typeof parsed.status !== "string" ||
      typeof parsed.createdAt !== "string"
    ) {
      return null;
    }
    return {
      encounterId: parsed.encounterId,
      patientId: parsed.patientId,
      patientName: parsed.patientName,
      patientAge: parsed.patientAge,
      patientGender: parsed.patientGender,
      chiefComplaint: parsed.chiefComplaint,
      priorityLevel: parsed.priorityLevel,
      queueNumber: parsed.queueNumber,
      queueDate: parsed.queueDate,
      departmentCode: parsed.departmentCode,
      status: parsed.status,
      createdAt: parsed.createdAt,
    };
  } catch {
    return null;
  }
}

function parseCalledEvent(rawData: string): EncounterCalledEvent | null {
  try {
    const parsed: unknown = JSON.parse(rawData);
    if (!isRecord(parsed)) return null;
    if (
      typeof parsed.encounterId !== "string" ||
      typeof parsed.departmentCode !== "string" ||
      typeof parsed.queueNumber !== "number" ||
      typeof parsed.doctorName !== "string" ||
      typeof parsed.calledAt !== "string"
    ) {
      return null;
    }
    return {
      encounterId: parsed.encounterId,
      departmentCode: parsed.departmentCode,
      queueNumber: parsed.queueNumber,
      doctorName: parsed.doctorName,
      calledAt: parsed.calledAt,
    };
  } catch {
    return null;
  }
}

export const encounterService = {
  /**
   * Register a patient encounter into the department queue (`POST /v1/encounters`).
   */
  createEncounter(
    payload: CreateEncounterRequest,
  ): Promise<EncounterQueuedResponse> {
    return httpClient.post<EncounterQueuedResponse>(ENCOUNTERS_BASE, payload);
  },

  /**
   * Fetch waiting encounters for readable departments (`GET /v1/encounters/queue`).
   */
  async getWaitingQueue(
    params: WaitingQueueQueryParams = {},
  ): Promise<WaitingQueuePageResult> {
    const size = params.size ?? 100;
    const page = params.page ?? 0;
    const envelope = await httpClient.requestEnvelope<QueueItemResponse[]>(
      `${ENCOUNTERS_BASE}/queue`,
      {
        query: {
          department: params.department || undefined,
          page,
          size,
        },
      },
    );

    const items = Array.isArray(envelope.data) ? envelope.data : [];
    const meta: PaginationMeta = envelope.pagination ?? {
      page,
      size,
      totalElements: items.length,
      totalPages: Math.max(1, Math.ceil(items.length / size)),
      hasNext: false,
      hasPrevious: false,
    };

    return { items: sortWaitingQueue(items), meta };
  },

  /**
   * Call a waiting patient into examination (`POST /v1/encounters/{encounterId}/call`, doctor-only in BE).
   */
  callPatient(encounterId: string): Promise<CalledEncounterResponse> {
    return httpClient.post<CalledEncounterResponse>(
      `${ENCOUNTERS_BASE}/${encodeURIComponent(encounterId)}/call`,
    );
  },

  /**
   * Subscribe to real-time outpatient queue events over fetch-based SSE (`Last-Event-ID` + auto-reconnect).
   */
  subscribeQueueEvents(
    options: SubscribeQueueEventsOptions,
  ): SseSubscription {
    return connectSse({
      path: `${ENCOUNTERS_BASE}/queue/stream`,
      onStateChange: options.onStateChange,
      onError: options.onError,
      fetchImpl: options.fetchImpl,
      onEvent: (event) => {
        if (event.event === ENCOUNTER_QUEUED_EVENT) {
          const item = parseQueuedEvent(event.data);
          if (item) {
            options.onQueued?.(item);
          }
          return;
        }
        if (event.event === ENCOUNTER_CALL_EVENT) {
          const called = parseCalledEvent(event.data);
          if (called) {
            options.onCalled?.(called);
          }
        }
      },
    });
  },
};

export default encounterService;
