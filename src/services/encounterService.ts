import type { PaginationMeta } from "@/types/common";
import type {
  AcuityCategory,
  AddendumRequest,
  AddendumResponse,
  AddendumSubmitResult,
  BloodProfileResponse,
  CalledEncounterResponse,
  CreateEncounterRequest,
  DeactivateAllergyRequest,
  DeactivatedAllergyResponse,
  EncounterAutoLockedEvent,
  EncounterCalledEvent,
  EncounterQueuedResponse,
  ExaminationHealthRecordResponse,
  ExaminationMedicalHistoryItem,
  ExaminationResponse,
  Icd10SuggestionResponse,
  MyEncounterResponse,
  QueueItemResponse,
  RecordAllergyRequest,
  RecordedAllergyResponse,
  RecordMedicalHistoryRequest,
  SaveExaminationRequest,
  SignedEncounterResponse,
  SignOffRequest,
  UpdateBloodProfileRequest,
  UpdateMedicalHistoryRequest,
} from "@/types/consultation";
import { getDepartmentName } from "@/utils/departments";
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
export const ENCOUNTER_AUTO_LOCKED_EVENT = "ENCOUNTER_AUTO_LOCKED";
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
  onAutoLocked?: (event: EncounterAutoLockedEvent) => void;
  onStateChange?: (state: SseConnectionState) => void;
  onError?: (error: ApiError) => void;
  shared?: boolean;
  fetchImpl?: typeof fetch;
}

export interface WaitingQueueAllPagesResult {
  items: QueueItemResponse[];
  totalElements: number;
  loadedPages: number;
  totalPages: number;
  hasMore: boolean;
}

export const DEFAULT_QUEUE_PAGE_SIZE = 100;
export const DEFAULT_MAX_AUTO_QUEUE_PAGES = 5;

/**
 * Generate a 16-64 character idempotency key matching backend `[A-Za-z0-9_-]{16,64}`.
 */
export { createIdempotencyKey } from "./idempotency";

export function mergeUniqueQueueItems(
  existing: readonly QueueItemResponse[],
  incoming: readonly QueueItemResponse[],
): QueueItemResponse[] {
  const byId = new Map<string, QueueItemResponse>();
  for (const item of existing) {
    byId.set(item.encounterId, item);
  }
  for (const item of incoming) {
    byId.set(item.encounterId, item);
  }
  return sortWaitingQueue(Array.from(byId.values()));
}

export async function fetchAllWaitingQueuePages(params: {
  department?: string;
  startPage?: number;
  maxPages?: number;
  pageSize?: number;
  fetchPage?: (query: WaitingQueueQueryParams) => Promise<WaitingQueuePageResult>;
}): Promise<WaitingQueueAllPagesResult> {
  const pageSize = params.pageSize ?? DEFAULT_QUEUE_PAGE_SIZE;
  const startPage = Math.max(0, params.startPage ?? 0);
  const maxPages = Math.max(1, params.maxPages ?? DEFAULT_MAX_AUTO_QUEUE_PAGES);
  const fetchPage =
    params.fetchPage ??
    ((query: WaitingQueueQueryParams) => encounterService.getWaitingQueue(query));

  const collected: QueueItemResponse[] = [];
  let page = startPage;
  let loadedPages = 0;
  let totalElements = 0;
  let totalPages = 1;
  let hasMore = false;

  while (loadedPages < maxPages) {
    const result = await fetchPage({
      department: params.department || undefined,
      page,
      size: pageSize,
    });
    loadedPages += 1;
    collected.push(...result.items);
    totalElements = Math.max(totalElements, result.meta.totalElements);
    totalPages = Math.max(1, result.meta.totalPages);

    const hasAnotherPage = result.meta.hasNext || page + 1 < totalPages;
    if (!hasAnotherPage) {
      hasMore = false;
      break;
    }
    if (loadedPages >= maxPages) {
      hasMore = true;
      break;
    }
    page += 1;
  }

  const deduped = mergeUniqueQueueItems([], collected);
  return {
    items: deduped,
    totalElements: Math.max(totalElements, deduped.length),
    loadedPages,
    totalPages,
    hasMore,
  };
}

/**
 * Resolve human-readable Vietnamese department name from BE `departmentCode`.
 */
export function formatDepartmentLabel(departmentCode: string): string {
  return getDepartmentName(departmentCode);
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

function parseAutoLockedEvent(
  rawData: string,
): EncounterAutoLockedEvent | null {
  try {
    const parsed: unknown = JSON.parse(rawData);
    if (!isRecord(parsed)) return null;
    if (
      typeof parsed.encounterId !== "string" ||
      typeof parsed.previousStatus !== "string" ||
      typeof parsed.lockedAt !== "string"
    ) {
      return null;
    }
    return {
      encounterId: parsed.encounterId,
      departmentCode:
        typeof parsed.departmentCode === "string" ? parsed.departmentCode : null,
      queueNumber:
        typeof parsed.queueNumber === "number" ? parsed.queueNumber : null,
      previousStatus: parsed.previousStatus,
      lockedAt: parsed.lockedAt,
    };
  } catch {
    return null;
  }
}

interface SharedQueueSubscriber {
  options: SubscribeQueueEventsOptions;
}

interface SharedQueueHub {
  subscribers: Set<SharedQueueSubscriber>;
  subscription: SseSubscription | null;
  currentState: SseConnectionState;
}

const sharedQueueHub: SharedQueueHub = {
  subscribers: new Set(),
  subscription: null,
  currentState: "closed",
};

export function resetSharedQueueStreamForTests(): void {
  sharedQueueHub.subscription?.close();
  sharedQueueHub.subscription = null;
  sharedQueueHub.subscribers.clear();
  sharedQueueHub.currentState = "closed";
}

function attachSharedQueueSubscriber(
  options: SubscribeQueueEventsOptions,
): SseSubscription {
  const subscriber: SharedQueueSubscriber = { options };
  sharedQueueHub.subscribers.add(subscriber);

  if (!sharedQueueHub.subscription) {
    sharedQueueHub.currentState = "connecting";
    sharedQueueHub.subscription = connectSse({
      path: `${ENCOUNTERS_BASE}/queue/stream`,
      fetchImpl: options.fetchImpl,
      onStateChange: (nextState) => {
        sharedQueueHub.currentState = nextState;
        if (nextState === "closed") {
          sharedQueueHub.subscription = null;
        }
        for (const sub of Array.from(sharedQueueHub.subscribers)) {
          sub.options.onStateChange?.(nextState);
        }
      },
      onError: (sseError) => {
        for (const sub of Array.from(sharedQueueHub.subscribers)) {
          sub.options.onError?.(sseError);
        }
      },
      onEvent: (event) => {
        if (event.event === ENCOUNTER_QUEUED_EVENT) {
          const item = parseQueuedEvent(event.data);
          if (item) {
            for (const sub of Array.from(sharedQueueHub.subscribers)) {
              sub.options.onQueued?.(item);
            }
          }
          return;
        }
        if (event.event === ENCOUNTER_CALL_EVENT) {
          const called = parseCalledEvent(event.data);
          if (called) {
            for (const sub of Array.from(sharedQueueHub.subscribers)) {
              sub.options.onCalled?.(called);
            }
          }
          return;
        }
        if (event.event === ENCOUNTER_AUTO_LOCKED_EVENT) {
          const locked = parseAutoLockedEvent(event.data);
          if (locked) {
            for (const sub of Array.from(sharedQueueHub.subscribers)) {
              sub.options.onAutoLocked?.(locked);
            }
          }
        }
      },
    });
  } else {
    options.onStateChange?.(sharedQueueHub.currentState);
  }

  let closed = false;
  return {
    close() {
      if (closed) return;
      closed = true;
      sharedQueueHub.subscribers.delete(subscriber);
      if (sharedQueueHub.subscribers.size === 0) {
        sharedQueueHub.subscription?.close();
        sharedQueueHub.subscription = null;
        sharedQueueHub.currentState = "closed";
      }
    },
    getLastEventId() {
      return sharedQueueHub.subscription?.getLastEventId() ?? null;
    },
  };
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
    const size = params.size ?? DEFAULT_QUEUE_PAGE_SIZE;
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
   * Fetch open encounters assigned to the signed-in doctor (`GET /v1/encounters/mine`).
   */
  async getMyEncounters(
    options?: { signal?: AbortSignal },
  ): Promise<MyEncounterResponse[]> {
    const items = await httpClient.get<MyEncounterResponse[]>(
      `${ENCOUNTERS_BASE}/mine`,
      { signal: options?.signal },
    );
    return Array.isArray(items) ? items : [];
  },

  /**
   * Read clinical examination details for an encounter (`GET /v1/encounters/{encounterId}/examination`).
   */
  getExamination(
    encounterId: string,
    options?: { signal?: AbortSignal },
  ): Promise<ExaminationResponse> {
    return httpClient.get<ExaminationResponse>(
      `${ENCOUNTERS_BASE}/${encodeURIComponent(encounterId.trim())}/examination`,
      { signal: options?.signal },
    );
  },

  /**
   * Save or auto-save examination notes/diagnoses (`PATCH /v1/encounters/{encounterId}/examination`).
   */
  saveExamination(
    encounterId: string,
    payload: SaveExaminationRequest,
    options?: { signal?: AbortSignal },
  ): Promise<ExaminationResponse> {
    return httpClient.patch<ExaminationResponse>(
      `${ENCOUNTERS_BASE}/${encodeURIComponent(encounterId.trim())}/examination`,
      payload,
      { signal: options?.signal },
    );
  },

  /**
   * Read patient lifetime health record for an active encounter (`GET /v1/encounters/{encounterId}/health-record`).
   */
  getExaminationHealthRecord(
    encounterId: string,
    options?: { signal?: AbortSignal },
  ): Promise<ExaminationHealthRecordResponse> {
    return httpClient.get<ExaminationHealthRecordResponse>(
      `${ENCOUNTERS_BASE}/${encodeURIComponent(encounterId.trim())}/health-record`,
      { signal: options?.signal },
    );
  },

  recordAllergy(
    encounterId: string,
    payload: RecordAllergyRequest,
  ): Promise<RecordedAllergyResponse> {
    return httpClient.post<RecordedAllergyResponse>(
      `${ENCOUNTERS_BASE}/${encodeURIComponent(encounterId.trim())}/health-record/allergies`,
      payload,
    );
  },

  deactivateAllergy(
    encounterId: string,
    allergyId: string,
    payload: DeactivateAllergyRequest,
  ): Promise<DeactivatedAllergyResponse> {
    return httpClient.post<DeactivatedAllergyResponse>(
      `${ENCOUNTERS_BASE}/${encodeURIComponent(encounterId.trim())}/health-record/allergies/${encodeURIComponent(allergyId.trim())}/deactivate`,
      payload,
    );
  },

  recordMedicalHistory(
    encounterId: string,
    payload: RecordMedicalHistoryRequest,
  ): Promise<ExaminationMedicalHistoryItem> {
    return httpClient.post<ExaminationMedicalHistoryItem>(
      `${ENCOUNTERS_BASE}/${encodeURIComponent(encounterId.trim())}/health-record/medical-histories`,
      payload,
    );
  },

  updateMedicalHistory(
    encounterId: string,
    historyId: string,
    payload: UpdateMedicalHistoryRequest,
  ): Promise<ExaminationMedicalHistoryItem> {
    return httpClient.patch<ExaminationMedicalHistoryItem>(
      `${ENCOUNTERS_BASE}/${encodeURIComponent(encounterId.trim())}/health-record/medical-histories/${encodeURIComponent(historyId.trim())}`,
      payload,
    );
  },

  updateBloodProfile(
    encounterId: string,
    payload: UpdateBloodProfileRequest,
  ): Promise<BloodProfileResponse> {
    return httpClient.patch<BloodProfileResponse>(
      `${ENCOUNTERS_BASE}/${encodeURIComponent(encounterId.trim())}/health-record/blood-profile`,
      payload,
    );
  },

  /**
   * Search standardized ICD-10 diagnosis catalog (`GET /v1/icd10/search`).
   */
  async searchIcd10(
    query: string,
    limit = 10,
    options?: { signal?: AbortSignal },
  ): Promise<Icd10SuggestionResponse[]> {
    const safeLimit = Number.isFinite(limit)
      ? Math.min(20, Math.max(1, Math.floor(limit)))
      : 10;
    const items = await httpClient.get<Icd10SuggestionResponse[]>(
      "/v1/icd10/search",
      {
        query: {
          q: query.trim(),
          limit: safeLimit,
        },
        signal: options?.signal,
      },
    );
    return Array.isArray(items) ? items : [];
  },

  /**
   * Sign off and lock an encounter (`POST /v1/encounters/{encounterId}/sign-off`).
   */
  signOffEncounter(
    encounterId: string,
    payload: SignOffRequest,
  ): Promise<SignedEncounterResponse> {
    return httpClient.post<SignedEncounterResponse>(
      `${ENCOUNTERS_BASE}/${encodeURIComponent(encounterId.trim())}/sign-off`,
      payload,
    );
  },

  /**
   * List post-lock clinical addenda for an encounter (`GET /v1/encounters/{encounterId}/addenda`).
   */
  async listAddenda(
    encounterId: string,
    options?: { signal?: AbortSignal },
  ): Promise<AddendumResponse[]> {
    const items = await httpClient.get<AddendumResponse[]>(
      `${ENCOUNTERS_BASE}/${encodeURIComponent(encounterId.trim())}/addenda`,
      { signal: options?.signal },
    );
    return Array.isArray(items) ? items : [];
  },

  /**
   * Append a clinical addendum with Idempotency-Key (`POST /v1/encounters/{encounterId}/addenda`).
   */
  async createAddendum(
    encounterId: string,
    payload: AddendumRequest,
    idempotencyKey: string,
  ): Promise<AddendumSubmitResult> {
    const envelope = await httpClient.requestEnvelope<AddendumResponse>(
      `${ENCOUNTERS_BASE}/${encodeURIComponent(encounterId.trim())}/addenda`,
      {
        method: "POST",
        headers: {
          "Idempotency-Key": idempotencyKey.trim(),
        },
        body: payload,
      },
    );
    return {
      addendum: envelope.data as AddendumResponse,
      replayed: envelope.status === 200,
    };
  },

  /**
   * Subscribe to real-time outpatient queue events over fetch-based SSE (`Last-Event-ID` + auto-reconnect).
   * Shares a single ref-counted connection across subscribers in the same tab unless `shared: false` or a custom `fetchImpl` is passed.
   */
  subscribeQueueEvents(
    options: SubscribeQueueEventsOptions,
  ): SseSubscription {
    const useShared = options.shared ?? !options.fetchImpl;
    if (useShared) {
      return attachSharedQueueSubscriber(options);
    }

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
          return;
        }
        if (event.event === ENCOUNTER_AUTO_LOCKED_EVENT) {
          const locked = parseAutoLockedEvent(event.data);
          if (locked) {
            options.onAutoLocked?.(locked);
          }
        }
      },
    });
  },
};

export default encounterService;
