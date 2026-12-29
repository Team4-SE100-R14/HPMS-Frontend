import { useCallback, useEffect, useRef, useState } from "react";
import { getErrorMessage, isAbortError } from "@/services/apiError";
import {
  applyBedUpdatedEvent,
  INPATIENT_NOTES_DEFAULT_PAGE_SIZE,
  INPATIENT_QUEUE_DEFAULT_PAGE_SIZE,
  inpatientCareService,
} from "@/services/inpatientCareService";
import type { PaginationMeta } from "@/types/common";
import type {
  BedCardResponse,
  BedDetailResponse,
  BedFilterDepartmentResponse,
  BedFilterStatus,
  BedStatus,
  DischargeRequest,
  DischargeResponse,
  InpatientQueueItemResponse,
  ProgressNoteResponse,
  RecordProgressNoteRequest,
  TransferBedRequest,
} from "@/types/inpatient";
import type {
  BedUpdatedEvent,
  VitalsUpdatedEvent,
  VitalsVoidedEvent,
} from "@/types/monitoring";

export type SelectedCareTarget =
  | { kind: "bed"; bedId: string; inpatientId: string | null }
  | { kind: "queue"; item: InpatientQueueItemResponse };

export interface BedOccupantChange {
  bedId: string;
  previousInpatientId: string;
  currentInpatientId: string | null;
  currentPatientName: string | null;
  currentBedStatus: BedStatus;
}

/**
 * Detect when a live bed update or reload reports a different occupant than the inpatient record
 * originally opened for a bed. Prevents silently retargeting open notes or discharge forms.
 */
export function detectBedOccupantChange(
  selectedTarget: SelectedCareTarget | null,
  incoming: {
    bedId: string;
    inpatientId: string | null;
    patientName: string | null;
    bedStatus: BedStatus;
  },
): BedOccupantChange | null {
  if (
    selectedTarget?.kind !== "bed" ||
    !selectedTarget.inpatientId ||
    selectedTarget.bedId !== incoming.bedId
  ) {
    return null;
  }
  if (incoming.inpatientId === selectedTarget.inpatientId) {
    return null;
  }
  return {
    bedId: incoming.bedId,
    previousInpatientId: selectedTarget.inpatientId,
    currentInpatientId: incoming.inpatientId,
    currentPatientName: incoming.patientName,
    currentBedStatus: incoming.bedStatus,
  };
}

function cardStatusFromReadings(
  readings: ReadonlyArray<{ level: string }>,
): BedCardResponse["cardStatus"] {
  if (readings.some((r) => r.level === "RED")) return "CRITICAL";
  if (readings.some((r) => r.level === "YELLOW")) return "WARNING";
  if (readings.length === 0 || readings.some((r) => r.level === "MISSING")) {
    return "INCOMPLETE";
  }
  return "STABLE";
}

/**
 * Reconcile a `VITALS_UPDATED` event onto cached bed cards so recording new (e.g. normal) vitals
 * immediately updates card status and readings without waiting for a manual refresh.
 */
export function applyVitalsUpdatedToBeds(
  currentBeds: readonly BedCardResponse[],
  event: VitalsUpdatedEvent,
): BedCardResponse[] {
  const nextReadings = event.readings.map((reading) => ({
    parameter: reading.parameter,
    value: reading.value === null ? null : String(reading.value),
    level: reading.level,
  }));
  const nextCardStatus = cardStatusFromReadings(nextReadings);

  let changed = false;
  const nextBeds = currentBeds.map((card) => {
    if (card.inpatientId !== event.inpatientId) {
      return card;
    }
    changed = true;
    return {
      ...card,
      measuredAt: event.measuredAt,
      readings: nextReadings,
      cardStatus: nextCardStatus,
    };
  });
  return changed ? nextBeds : [...currentBeds];
}

/**
 * Reconcile a `VITALS_VOIDED` event onto cached bed cards so voiding the last valid sheet
 * immediately clears stale vital readings instead of falling back to pre-void bed data.
 */
export function applyVitalsVoidedToBeds(
  currentBeds: readonly BedCardResponse[],
  event: VitalsVoidedEvent,
): BedCardResponse[] {
  const nextReadings = event.current
    ? event.current.readings.map((reading) => ({
        parameter: reading.parameter,
        value: reading.value === null ? null : String(reading.value),
        level: reading.level,
      }))
    : [];
  const nextMeasuredAt = event.current ? event.current.measuredAt : null;
  const nextCardStatus = cardStatusFromReadings(nextReadings);

  let changed = false;
  const nextBeds = currentBeds.map((card) => {
    if (card.inpatientId !== event.inpatientId) {
      return card;
    }
    changed = true;
    return {
      ...card,
      measuredAt: nextMeasuredAt,
      readings: nextReadings,
      cardStatus: nextCardStatus,
    };
  });
  return changed ? nextBeds : [...currentBeds];
}

export interface UseInpatientCareOptions {
  enabled: boolean;
  /** Changing this key (e.g. refreshed `khoaPhongIds`) reloads filters, beds, queue and closes stale detail. */
  scopeKey?: string;
  department?: string;
  room?: string;
  status?: BedFilterStatus | "";
  queueDepartment?: string;
  queuePage?: number;
  queueSize?: number;
  onQueuePageClamp?: (nextPage: number) => void;
}

export function buildDetailFromQueueItem(
  item: InpatientQueueItemResponse,
): BedDetailResponse {
  return {
    bedId: "",
    bedLabel: "Chưa xếp giường",
    bedStatus: "AVAILABLE",
    cardStatus: "AVAILABLE",
    roomNumber: "—",
    departmentCode: item.departmentCode,
    departmentName: item.departmentName,
    inpatientId: item.inpatientId,
    patientCode: item.patientId,
    patientName: item.patientFullName,
    attendingDoctor: item.attendingDoctor,
    admissionDiagnosis: item.admissionDiagnosis,
    admittedAt: item.indicatedAt,
    daysInHospital: null,
    bedOccupiedSince: null,
    measuredAt: null,
    readings: [],
  };
}

export function useInpatientCare({
  enabled,
  scopeKey = "",
  department = "",
  room = "",
  status = "",
  queueDepartment = "",
  queuePage = 0,
  queueSize = INPATIENT_QUEUE_DEFAULT_PAGE_SIZE,
  onQueuePageClamp,
}: UseInpatientCareOptions) {
  const [filters, setFilters] = useState<BedFilterDepartmentResponse[]>([]);
  const [filtersLoading, setFiltersLoading] = useState(enabled);
  const [filtersError, setFiltersError] = useState<string | null>(null);

  const [beds, setBeds] = useState<BedCardResponse[]>([]);
  const [bedsLoading, setBedsLoading] = useState(enabled);
  const [bedsError, setBedsError] = useState<string | null>(null);

  const [queueItems, setQueueItems] = useState<InpatientQueueItemResponse[]>(
    [],
  );
  const [queueMeta, setQueueMeta] = useState<PaginationMeta | null>(null);
  const [queueLoading, setQueueLoading] = useState(enabled);
  const [queueError, setQueueError] = useState<string | null>(null);

  const [selectedTarget, setSelectedTarget] =
    useState<SelectedCareTarget | null>(null);

  const [bedDetail, setBedDetail] = useState<BedDetailResponse | null>(null);
  const [bedDetailLoading, setBedDetailLoading] = useState(false);
  const [bedDetailError, setBedDetailError] = useState<string | null>(null);
  const [bedOccupantChange, setBedOccupantChange] =
    useState<BedOccupantChange | null>(null);

  const [progressNotes, setProgressNotes] = useState<ProgressNoteResponse[]>(
    [],
  );
  const [notesMeta, setNotesMeta] = useState<PaginationMeta | null>(null);
  const [notesPage, setNotesPage] = useState(0);
  const [notesLoading, setNotesLoading] = useState(false);
  const [notesError, setNotesError] = useState<string | null>(null);

  const [flashingBedId, setFlashingBedId] = useState<string | null>(null);

  const filterRef = useRef({ department, room, status });
  const selectedTargetRef = useRef(selectedTarget);
  const bedDetailRef = useRef(bedDetail);
  const notesPageRef = useRef(notesPage);
  const onQueuePageClampRef = useRef(onQueuePageClamp);
  const bedsSeqRef = useRef(0);
  const queueSeqRef = useRef(0);
  const detailSeqRef = useRef(0);
  const notesSeqRef = useRef(0);
  const flashTimerRef = useRef<number | null>(null);
  const prevScopeKeyRef = useRef(scopeKey);

  useEffect(() => {
    filterRef.current = { department, room, status };
  }, [department, room, status]);

  useEffect(() => {
    selectedTargetRef.current = selectedTarget;
  }, [selectedTarget]);

  useEffect(() => {
    bedDetailRef.current = bedDetail;
  }, [bedDetail]);

  useEffect(() => {
    notesPageRef.current = notesPage;
  }, [notesPage]);

  useEffect(() => {
    onQueuePageClampRef.current = onQueuePageClamp;
  }, [onQueuePageClamp]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null && typeof window !== "undefined") {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  const loadFilters = useCallback(async (signal?: AbortSignal) => {
    setFiltersLoading(true);
    setFiltersError(null);
    try {
      const departments = await inpatientCareService.getBedFilters({ signal });
      if (signal?.aborted) return;
      setFilters(departments);
      setFiltersLoading(false);
    } catch (error) {
      if (signal?.aborted || isAbortError(error)) return;
      setFiltersError(
        getErrorMessage(error, "Không thể tải danh mục khoa và phòng bệnh."),
      );
      setFiltersLoading(false);
    }
  }, []);

  const loadBeds = useCallback(
    async (
      query?: {
        department?: string;
        room?: string;
        status?: BedFilterStatus | "";
      },
      signal?: AbortSignal,
      silent = false,
    ) => {
      const reqId = ++bedsSeqRef.current;
      const effective = query ?? filterRef.current;
      if (!silent) {
        setBedsLoading(true);
      }
      setBedsError(null);
      try {
        const list = await inpatientCareService.listBeds({
          department: effective.department,
          room: effective.room,
          status: effective.status,
          signal,
        });
        if (signal?.aborted || reqId !== bedsSeqRef.current) return;
        setBeds(list);
        setBedsLoading(false);
      } catch (error) {
        if (reqId !== bedsSeqRef.current) return;
        if (signal?.aborted || isAbortError(error)) {
          setBedsLoading(false);
          return;
        }
        setBedsError(
          getErrorMessage(error, "Không thể tải sơ đồ giường bệnh."),
        );
        setBedsLoading(false);
      }
    },
    [],
  );

  const loadQueue = useCallback(
    async (
      query?: { department?: string; page?: number; size?: number },
      signal?: AbortSignal,
      silent = false,
    ) => {
      const reqId = ++queueSeqRef.current;
      const requestedPage = query?.page ?? queuePage;
      if (!silent) {
        setQueueLoading(true);
      }
      setQueueError(null);
      try {
        const result = await inpatientCareService.listWaitingQueue({
          department: query?.department ?? queueDepartment,
          page: requestedPage,
          size: query?.size ?? queueSize,
          signal,
        });
        if (signal?.aborted || reqId !== queueSeqRef.current) return;
        if (
          result.items.length === 0 &&
          requestedPage > 0 &&
          onQueuePageClampRef.current
        ) {
          const clampedPage = Math.max(0, result.meta.totalPages - 1);
          if (clampedPage !== requestedPage) {
            onQueuePageClampRef.current(clampedPage);
            return;
          }
        }
        setQueueItems(result.items);
        setQueueMeta(result.meta);
        setQueueLoading(false);
      } catch (error) {
        if (reqId !== queueSeqRef.current) return;
        if (signal?.aborted || isAbortError(error)) {
          setQueueLoading(false);
          return;
        }
        setQueueError(
          getErrorMessage(error, "Không thể tải danh sách chờ xếp giường."),
        );
        setQueueLoading(false);
      }
    },
    [queueDepartment, queuePage, queueSize],
  );

  const loadBedDetail = useCallback(
    async (bedId: string, signal?: AbortSignal, silent = false) => {
      const reqId = ++detailSeqRef.current;
      if (!silent) {
        setBedDetailLoading(true);
      }
      setBedDetailError(null);
      try {
        const detail = await inpatientCareService.getBedDetail(bedId, {
          signal,
        });
        if (signal?.aborted || reqId !== detailSeqRef.current) return;
        const occupantChange = detectBedOccupantChange(
          selectedTargetRef.current,
          detail,
        );
        if (occupantChange) {
          setBedOccupantChange(occupantChange);
          setBedDetailLoading(false);
          return;
        }
        setBedOccupantChange(null);
        setBedDetail(detail);
        setBedDetailLoading(false);
      } catch (error) {
        if (reqId !== detailSeqRef.current) return;
        if (signal?.aborted || isAbortError(error)) {
          setBedDetailLoading(false);
          return;
        }
        setBedDetailError(
          getErrorMessage(error, "Không thể tải chi tiết giường và bệnh án."),
        );
        setBedDetailLoading(false);
      }
    },
    [],
  );

  const loadProgressNotes = useCallback(
    async (
      inpatientId: string,
      page = notesPageRef.current,
      signal?: AbortSignal,
      silent = false,
    ) => {
      const reqId = ++notesSeqRef.current;
      if (!silent) {
        setNotesLoading(true);
      }
      setNotesError(null);
      try {
        const result = await inpatientCareService.listProgressNotes(
          inpatientId,
          {
            page,
            size: INPATIENT_NOTES_DEFAULT_PAGE_SIZE,
            signal,
          },
        );
        if (signal?.aborted || reqId !== notesSeqRef.current) return;
        setProgressNotes(result.items);
        setNotesMeta(result.meta);
        setNotesLoading(false);
      } catch (error) {
        if (reqId !== notesSeqRef.current) return;
        if (signal?.aborted || isAbortError(error)) {
          setNotesLoading(false);
          return;
        }
        setNotesError(
          getErrorMessage(error, "Không thể tải lịch sử diễn biến bệnh."),
        );
        setNotesLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!enabled) return;
    if (prevScopeKeyRef.current !== scopeKey) {
      prevScopeKeyRef.current = scopeKey;
      detailSeqRef.current += 1;
      notesSeqRef.current += 1;
      setSelectedTarget(null);
      setBedDetail(null);
      setBedDetailError(null);
      setBedDetailLoading(false);
      setBedOccupantChange(null);
      setProgressNotes([]);
      setNotesMeta(null);
      setNotesError(null);
      setNotesLoading(false);
      setBeds([]);
      setQueueItems([]);
      setQueueMeta(null);
    }
    const controller = new AbortController();
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        void loadFilters(controller.signal);
      }
    });
    return () => controller.abort();
  }, [enabled, scopeKey, loadFilters]);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        void loadBeds({ department, room, status }, controller.signal);
      }
    });
    return () => controller.abort();
  }, [enabled, scopeKey, department, room, status, loadBeds]);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        void loadQueue(
          { department: queueDepartment, page: queuePage, size: queueSize },
          controller.signal,
        );
      }
    });
    return () => controller.abort();
  }, [enabled, scopeKey, queueDepartment, queuePage, queueSize, loadQueue]);

  useEffect(() => {
    if (!enabled || selectedTarget?.kind !== "bed") return;
    const controller = new AbortController();
    const bedId = selectedTarget.bedId;

    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        void loadBedDetail(bedId, controller.signal);
      }
    });

    return () => controller.abort();
  }, [enabled, selectedTarget, loadBedDetail]);

  useEffect(() => {
    if (!enabled || !selectedTarget) return;
    const inpatientId =
      selectedTarget.kind === "bed"
        ? selectedTarget.inpatientId
        : selectedTarget.item.inpatientId;
    if (!inpatientId) return;

    const controller = new AbortController();
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        void loadProgressNotes(inpatientId, notesPage, controller.signal);
      }
    });

    return () => controller.abort();
  }, [enabled, selectedTarget, notesPage, loadProgressNotes]);

  const openBedRecord = useCallback(
    (bed: BedCardResponse) => {
      setBedDetailError(null);
      setBedOccupantChange(null);
      setNotesError(null);
      setProgressNotes([]);
      setNotesMeta(null);
      setNotesPage(0);
      setBedDetail(null);
      setBedDetailLoading(true);
      if (bed.inpatientId) {
        setNotesLoading(true);
      }
      setSelectedTarget({
        kind: "bed",
        bedId: bed.bedId,
        inpatientId: bed.inpatientId,
      });
    },
    [],
  );

  const openQueueRecord = useCallback((item: InpatientQueueItemResponse) => {
    setBedDetailError(null);
    setBedOccupantChange(null);
    setNotesError(null);
    setProgressNotes([]);
    setNotesMeta(null);
    setNotesPage(0);
    setBedDetail(buildDetailFromQueueItem(item));
    setBedDetailLoading(false);
    setNotesLoading(true);
    setSelectedTarget({ kind: "queue", item });
  }, []);

  const closeRecord = useCallback(() => {
    detailSeqRef.current += 1;
    notesSeqRef.current += 1;
    setSelectedTarget(null);
    setBedDetail(null);
    setBedDetailError(null);
    setBedDetailLoading(false);
    setBedOccupantChange(null);
    setProgressNotes([]);
    setNotesMeta(null);
    setNotesError(null);
    setNotesLoading(false);
  }, []);

  const changeNotesPage = useCallback((nextPage: number) => {
    setNotesLoading(true);
    setNotesError(null);
    setNotesPage(Math.max(0, nextPage));
  }, []);

  const handleBedUpdated = useCallback(
    (event: BedUpdatedEvent) => {
      setBeds((prev) =>
        applyBedUpdatedEvent(prev, event, filterRef.current),
      );
      if (typeof window !== "undefined" && event.card?.bedId) {
        setFlashingBedId(event.card.bedId);
        if (flashTimerRef.current !== null) {
          window.clearTimeout(flashTimerRef.current);
        }
        flashTimerRef.current = window.setTimeout(() => {
          setFlashingBedId(null);
          flashTimerRef.current = null;
        }, 2500);
      }

      void loadQueue(undefined, undefined, true);

      const currentTarget = selectedTargetRef.current;
      if (
        currentTarget?.kind === "bed" &&
        event.card &&
        currentTarget.bedId === event.card.bedId
      ) {
        const occupantChange = detectBedOccupantChange(
          currentTarget,
          event.card,
        );
        if (occupantChange) {
          setBedOccupantChange(occupantChange);
        }
        void loadBedDetail(currentTarget.bedId, undefined, true);
      }
    },
    [loadBedDetail, loadQueue],
  );

  const handleVitalsUpdated = useCallback(
    (event: VitalsUpdatedEvent) => {
      setBeds((prev) => applyVitalsUpdatedToBeds(prev, event));
      const nextReadings = event.readings.map((reading) => ({
        parameter: reading.parameter,
        value: reading.value === null ? null : String(reading.value),
        level: reading.level,
      }));
      const nextCardStatus = cardStatusFromReadings(nextReadings);

      setBedDetail((prev) => {
        if (!prev || prev.inpatientId !== event.inpatientId) return prev;
        return {
          ...prev,
          measuredAt: event.measuredAt,
          readings: nextReadings,
          cardStatus: nextCardStatus,
        };
      });
    },
    [],
  );

  const handleVitalsVoided = useCallback(
    (event: VitalsVoidedEvent) => {
      setBeds((prev) => applyVitalsVoidedToBeds(prev, event));
      const nextReadings = event.current
        ? event.current.readings.map((reading) => ({
            parameter: reading.parameter,
            value: reading.value === null ? null : String(reading.value),
            level: reading.level,
          }))
        : [];
      const nextMeasuredAt = event.current ? event.current.measuredAt : null;
      const nextCardStatus = cardStatusFromReadings(nextReadings);

      setBedDetail((prev) => {
        if (!prev || prev.inpatientId !== event.inpatientId) return prev;
        return {
          ...prev,
          measuredAt: nextMeasuredAt,
          readings: nextReadings,
          cardStatus: nextCardStatus,
        };
      });
      void loadBeds(undefined, undefined, true);
    },
    [loadBeds],
  );

  const refreshCareData = useCallback(async () => {
    const tasks: Promise<unknown>[] = [
      loadBeds(undefined, undefined, false),
      loadQueue(undefined, undefined, false),
    ];
    const currentTarget = selectedTargetRef.current;
    if (currentTarget?.kind === "bed") {
      tasks.push(loadBedDetail(currentTarget.bedId, undefined, true));
    }
    const activeInpatientId =
      currentTarget?.kind === "bed"
        ? (bedDetailRef.current?.inpatientId ?? currentTarget.inpatientId)
        : currentTarget?.item.inpatientId;
    if (activeInpatientId) {
      tasks.push(
        loadProgressNotes(activeInpatientId, notesPageRef.current, undefined, true),
      );
    }
    await Promise.allSettled(tasks);
  }, [loadBedDetail, loadBeds, loadProgressNotes, loadQueue]);

  const allocateBed = useCallback(
    async (inpatientId: string, bedId: string): Promise<BedDetailResponse> => {
      const updated = await inpatientCareService.allocateBed(inpatientId, bedId);
      await Promise.all([
        loadBeds(undefined, undefined, true),
        loadQueue(undefined, undefined, true),
      ]);
      if (selectedTargetRef.current?.kind === "queue" &&
          selectedTargetRef.current.item.inpatientId === inpatientId) {
        setBedOccupantChange(null);
        setBedDetail(updated);
        setSelectedTarget({
          kind: "bed",
          bedId: updated.bedId,
          inpatientId: updated.inpatientId,
        });
      }
      return updated;
    },
    [loadBeds, loadQueue],
  );

  const transferBed = useCallback(
    async (
      inpatientId: string,
      payload: TransferBedRequest,
    ): Promise<BedDetailResponse> => {
      const updated = await inpatientCareService.transferBed(inpatientId, payload);
      await loadBeds(undefined, undefined, true);
      if (selectedTargetRef.current?.kind === "bed") {
        setBedOccupantChange(null);
        setBedDetail(updated);
        setSelectedTarget({
          kind: "bed",
          bedId: updated.bedId,
          inpatientId: updated.inpatientId,
        });
      }
      return updated;
    },
    [loadBeds],
  );

  const markBedReady = useCallback(
    async (bedId: string): Promise<BedDetailResponse> => {
      const updated = await inpatientCareService.markBedReady(bedId);
      await loadBeds(undefined, undefined, true);
      if (
        selectedTargetRef.current?.kind === "bed" &&
        selectedTargetRef.current.bedId === bedId
      ) {
        const occupantChange = detectBedOccupantChange(
          selectedTargetRef.current,
          updated,
        );
        if (occupantChange) {
          setBedOccupantChange(occupantChange);
        } else {
          setBedOccupantChange(null);
          setBedDetail(updated);
        }
      }
      return updated;
    },
    [loadBeds],
  );

  const recordProgressNote = useCallback(
    async (
      inpatientId: string,
      payload: RecordProgressNoteRequest,
      idempotencyKey?: string,
    ): Promise<ProgressNoteResponse> => {
      const created = await inpatientCareService.recordProgressNote(
        inpatientId,
        payload,
        idempotencyKey,
      );
      setNotesPage(0);
      notesPageRef.current = 0;
      await loadProgressNotes(inpatientId, 0, undefined, true);
      return created;
    },
    [loadProgressNotes],
  );

  const dischargeInpatient = useCallback(
    async (
      inpatientId: string,
      payload: DischargeRequest,
    ): Promise<DischargeResponse> => {
      const response = await inpatientCareService.dischargeInpatient(
        inpatientId,
        payload,
      );
      await Promise.all([
        loadBeds(undefined, undefined, true),
        loadQueue(undefined, undefined, true),
      ]);
      closeRecord();
      return response;
    },
    [closeRecord, loadBeds, loadQueue],
  );

  return {
    filters,
    filtersLoading,
    filtersError,
    beds,
    bedsLoading,
    bedsError,
    queueItems,
    queueMeta,
    queueLoading,
    queueError,
    selectedTarget,
    bedDetail,
    bedDetailLoading,
    bedDetailError,
    bedOccupantChange,
    progressNotes,
    notesMeta,
    notesPage,
    notesLoading,
    notesError,
    flashingBedId,
    loadFilters,
    loadBeds,
    loadQueue,
    loadBedDetail,
    loadProgressNotes,
    openBedRecord,
    openQueueRecord,
    closeRecord,
    changeNotesPage,
    handleBedUpdated,
    handleVitalsUpdated,
    handleVitalsVoided,
    refreshCareData,
    allocateBed,
    transferBed,
    markBedReady,
    recordProgressNote,
    dischargeInpatient,
  };
}

export default useInpatientCare;
