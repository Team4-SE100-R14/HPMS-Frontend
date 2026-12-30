// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { inpatientCareService } from "@/services/inpatientCareService";
import type {
  BedCardResponse,
  BedDetailResponse,
  DischargeResponse,
  InpatientQueueItemResponse,
  ProgressNoteResponse,
} from "@/types/inpatient";
import {
  applyVitalsUpdatedToBeds,
  applyVitalsVoidedToBeds,
  buildDetailFromQueueItem,
  detectBedOccupantChange,
  useInpatientCare,
} from "./useInpatientCare";

function makeBedCard(overrides: Partial<BedCardResponse> = {}): BedCardResponse {
  return {
    bedId: "Bed-305A",
    bedLabel: "Giường 305A",
    bedStatus: "OCCUPIED",
    cardStatus: "STABLE",
    inpatientId: "BA-26-0001",
    patientCode: "BN-26-0001",
    patientName: "Nguyễn Văn A",
    measuredAt: "2026-12-30T08:00:00Z",
    readings: [{ parameter: "SPO2", value: "98", level: "NORMAL" }],
    ...overrides,
  };
}

function makeBedDetail(
  overrides: Partial<BedDetailResponse> = {},
): BedDetailResponse {
  return {
    bedId: "Bed-305A",
    bedLabel: "Giường 305A",
    bedStatus: "OCCUPIED",
    cardStatus: "STABLE",
    roomNumber: "305",
    departmentCode: "DEP_INPATIENT",
    departmentName: "Khoa Nội tổng hợp",
    inpatientId: "BA-26-0001",
    patientCode: "BN-26-0001",
    patientName: "Nguyễn Văn A",
    attendingDoctor: { staffId: "stf_doc_1", fullName: "BS. John" },
    admissionDiagnosis: "Viêm phổi",
    admittedAt: "2026-12-29T08:00:00Z",
    daysInHospital: 2,
    bedOccupiedSince: "2026-12-29T09:00:00Z",
    measuredAt: "2026-12-30T08:00:00Z",
    readings: [{ parameter: "SPO2", value: "98", level: "NORMAL" }],
    ...overrides,
  };
}

function makeQueueItem(
  overrides: Partial<InpatientQueueItemResponse> = {},
): InpatientQueueItemResponse {
  return {
    inpatientId: "BA-26-0002",
    patientId: "BN-26-0002",
    patientFullName: "Lê Minh Anh",
    departmentCode: "DEP_INPATIENT",
    departmentName: "Khoa Nội tổng hợp",
    admissionDiagnosis: "Sốt xuất huyết",
    icd10Code: "A97",
    attendingDoctor: { staffId: "stf_doc_1", fullName: "BS. John" },
    indicatedAt: "2026-12-30T07:00:00Z",
    waitingMinutes: 45,
    ...overrides,
  };
}

function makeNote(id = "PN-26-0001"): ProgressNoteResponse {
  return {
    noteId: id,
    inpatientId: "BA-26-0001",
    recordedAt: "2026-12-30T08:30:00Z",
    doctor: { staffId: "stf_doc_1", fullName: "BS. John" },
    clinicalNarrative: "Bệnh nhân tỉnh táo, đỡ sốt.",
    assessment: "Tiến triển tốt",
    examinationFindings: "Phổi trong",
    treatmentAdjustments: "Giữ phác đồ cũ",
  };
}

describe("useInpatientCare", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("handles helper functions for occupant change, vitals void/update, and queue detail", () => {
    expect(
      detectBedOccupantChange(
        { kind: "bed", bedId: "Bed-305A", inpatientId: "BA-1" },
        {
          bedId: "Bed-305A",
          inpatientId: "BA-2",
          patientName: "Patient B",
          bedStatus: "OCCUPIED",
        },
      ),
    ).toEqual({
      bedId: "Bed-305A",
      previousInpatientId: "BA-1",
      currentInpatientId: "BA-2",
      currentPatientName: "Patient B",
      currentBedStatus: "OCCUPIED",
    });

    expect(
      detectBedOccupantChange(
        { kind: "bed", bedId: "Bed-305A", inpatientId: "BA-1" },
        {
          bedId: "Bed-305A",
          inpatientId: "BA-1",
          patientName: "Patient A",
          bedStatus: "OCCUPIED",
        },
      ),
    ).toBeNull();

    const beds = [makeBedCard()];
    const updated = applyVitalsUpdatedToBeds(beds, {
      vitalsId: "SH-1",
      inpatientId: "BA-26-0001",
      department: "DEP_INPATIENT",
      room: "305",
      bed: "Bed-305A",
      measuredAt: "2026-12-30T09:00:00Z",
      readings: [{ parameter: "SPO2", value: 88, level: "RED" }],
      suppressed: [],
    });
    expect(updated[0]?.cardStatus).toBe("CRITICAL");

    const voidedEmpty = applyVitalsVoidedToBeds(updated, {
      vitalsId: "SH-1",
      inpatientId: "BA-26-0001",
      department: "DEP_INPATIENT",
      room: "305",
      bed: "Bed-305A",
      voidedAt: "2026-12-30T09:05:00Z",
      alertIds: [],
      current: null,
    });
    expect(voidedEmpty[0]?.cardStatus).toBe("INCOMPLETE");
    expect(voidedEmpty[0]?.readings).toEqual([]);

    const queueDetail = buildDetailFromQueueItem(makeQueueItem());
    expect(queueDetail.bedLabel).toBe("Chưa xếp giường");
    expect(queueDetail.patientName).toBe("Lê Minh Anh");
  });

  it("loads filters/beds/queue, opens records, handles SSE events, and executes care mutations", async () => {
    const bedA = makeBedCard();
    const detailA = makeBedDetail();
    const queueItem = makeQueueItem();

    vi.spyOn(inpatientCareService, "getBedFilters").mockResolvedValue([
      {
        departmentCode: "DEP_INPATIENT",
        departmentName: "Khoa Nội",
        rooms: ["305"],
      },
    ]);
    vi.spyOn(inpatientCareService, "listBeds").mockResolvedValue([bedA]);
    vi.spyOn(inpatientCareService, "listWaitingQueue").mockResolvedValue({
      items: [queueItem],
      meta: { page: 0, size: 10, totalElements: 1, totalPages: 1 },
    });
    const detailSpy = vi
      .spyOn(inpatientCareService, "getBedDetail")
      .mockResolvedValue(detailA);
    vi.spyOn(inpatientCareService, "listProgressNotes").mockResolvedValue({
      items: [makeNote()],
      meta: { page: 0, size: 10, totalElements: 1, totalPages: 1 },
    });

    const { result, rerender } = renderHook(
      ({ scopeKey }) =>
        useInpatientCare({
          enabled: true,
          scopeKey,
          department: "DEP_INPATIENT",
        }),
      { initialProps: { scopeKey: "DEP_INPATIENT" } },
    );

    await waitFor(() => {
      expect(result.current.filtersLoading).toBe(false);
      expect(result.current.bedsLoading).toBe(false);
      expect(result.current.queueLoading).toBe(false);
    });
    expect(result.current.beds).toHaveLength(1);
    expect(result.current.queueItems).toHaveLength(1);

    // Open bed record -> loads detail + notes
    act(() => {
      result.current.openBedRecord(bedA);
    });
    await waitFor(() => {
      expect(result.current.bedDetail?.bedId).toBe("Bed-305A");
      expect(result.current.progressNotes).toHaveLength(1);
    });

    // Change notes page
    act(() => {
      result.current.changeNotesPage(1);
    });
    expect(result.current.notesPage).toBe(1);

    // Handle live vitals updated + voided on open bed detail
    act(() => {
      result.current.handleVitalsUpdated({
        vitalsId: "SH-2",
        inpatientId: "BA-26-0001",
        department: "DEP_INPATIENT",
        room: "305",
        bed: "Bed-305A",
        measuredAt: "2026-12-30T09:10:00Z",
        readings: [{ parameter: "TEMPERATURE", value: 38.5, level: "YELLOW" }],
        suppressed: [],
      });
    });
    expect(result.current.bedDetail?.cardStatus).toBe("WARNING");

    act(() => {
      result.current.handleVitalsVoided({
        vitalsId: "SH-2",
        inpatientId: "BA-26-0001",
        department: "DEP_INPATIENT",
        room: "305",
        bed: "Bed-305A",
        voidedAt: "2026-12-30T09:12:00Z",
        alertIds: [],
        current: {
          vitalsId: "SH-1",
          measuredAt: "2026-12-30T08:00:00Z",
          readings: [{ parameter: "SPO2", value: 98, level: "NORMAL" }],
        },
      });
    });
    expect(result.current.bedDetail?.cardStatus).toBe("STABLE");

    // Handle live bed update with occupant change
    detailSpy.mockResolvedValueOnce(
      makeBedDetail({ inpatientId: "BA-9999", patientName: "New Occupant" }),
    );
    act(() => {
      result.current.handleBedUpdated({
        department: "DEP_INPATIENT",
        card: makeBedCard({
          inpatientId: "BA-9999",
          patientName: "New Occupant",
        }),
      });
    });
    expect(result.current.flashingBedId).toBe("Bed-305A");
    await waitFor(() => {
      expect(result.current.bedOccupantChange?.currentInpatientId).toBe(
        "BA-9999",
      );
    });

    // Transfer bed updates selectedTarget and bedDetail
    const transferred = makeBedDetail({
      bedId: "Bed-305B",
      bedLabel: "Giường 305B",
    });
    vi.spyOn(inpatientCareService, "transferBed").mockResolvedValue(transferred);
    await act(async () => {
      await result.current.transferBed("BA-26-0001", {
        targetBedId: "Bed-305B",
        reason: "Gần trạm điều dưỡng",
      });
    });
    expect(result.current.bedDetail?.bedId).toBe("Bed-305B");

    // Mark bed ready
    vi.spyOn(inpatientCareService, "markBedReady").mockResolvedValue(
      makeBedDetail({
        bedId: "Bed-305B",
        bedStatus: "AVAILABLE",
        inpatientId: "BA-26-0001",
      }),
    );
    await act(async () => {
      await result.current.markBedReady("Bed-305B");
    });
    expect(result.current.bedDetail?.bedStatus).toBe("AVAILABLE");

    // Record progress note
    vi.spyOn(inpatientCareService, "recordProgressNote").mockResolvedValue(
      makeNote("PN-26-0002"),
    );
    await act(async () => {
      await result.current.recordProgressNote("BA-26-0001", {
        clinicalNarrative: "Ổn định",
      });
    });
    expect(result.current.notesPage).toBe(0);

    // Refresh care data
    detailSpy.mockResolvedValueOnce(transferred);
    await act(async () => {
      await result.current.refreshCareData();
    });

    // Discharge closes record
    const dischargeResp: DischargeResponse = {
      inpatientId: "BA-26-0001",
      status: "DISCHARGED",
      admissionDateTime: "2026-12-29T08:00:00Z",
      dischargeDateTime: "2026-12-30T10:00:00Z",
      lockedAt: "2026-12-30T10:00:00Z",
      releasedBed: { bedId: "Bed-305B", bedStatus: "MAINTENANCE" },
      conclusion: "Ổn định",
      dischargeCondition: "Khỏi",
      followUpInstructions: "Tái khám 7 ngày",
    };
    vi.spyOn(inpatientCareService, "dischargeInpatient").mockResolvedValue(
      dischargeResp,
    );
    await act(async () => {
      await result.current.dischargeInpatient("BA-26-0001", {
        conclusion: "Ổn định",
        dischargeCondition: "Khỏi",
        followUpInstructions: "Tái khám 7 ngày",
      });
    });
    expect(result.current.selectedTarget).toBeNull();

    // Open queue record + allocate bed converts target to bed
    act(() => {
      result.current.openQueueRecord(queueItem);
    });
    expect(result.current.selectedTarget?.kind).toBe("queue");

    vi.spyOn(inpatientCareService, "allocateBed").mockResolvedValue(
      makeBedDetail({ bedId: "Bed-306A", inpatientId: "BA-26-0002" }),
    );
    await act(async () => {
      await result.current.allocateBed("BA-26-0002", "Bed-306A");
    });
    expect(result.current.selectedTarget).toEqual({
      kind: "bed",
      bedId: "Bed-306A",
      inpatientId: "BA-26-0002",
    });

    // Scope key change resets selection and reloads
    rerender({ scopeKey: "DEP_CARDIOLOGY" });
    await waitFor(() => {
      expect(result.current.selectedTarget).toBeNull();
    });
  });

  it("handles API errors and clamps out-of-range queue pages", async () => {
    const onQueuePageClamp = vi.fn();
    vi.spyOn(inpatientCareService, "getBedFilters").mockRejectedValue(
      new Error("Filter err"),
    );
    vi.spyOn(inpatientCareService, "listBeds").mockRejectedValue(
      new Error("Bed err"),
    );
    vi.spyOn(inpatientCareService, "listWaitingQueue").mockResolvedValue({
      items: [],
      meta: { page: 2, size: 10, totalElements: 1, totalPages: 1 },
    });
    vi.spyOn(inpatientCareService, "getBedDetail").mockRejectedValue(
      new Error("Detail err"),
    );
    vi.spyOn(inpatientCareService, "listProgressNotes").mockRejectedValue(
      new Error("Notes err"),
    );

    const { result } = renderHook(() =>
      useInpatientCare({
        enabled: true,
        queuePage: 2,
        onQueuePageClamp,
      }),
    );

    await waitFor(() => {
      expect(result.current.filtersError).toContain("Filter err");
      expect(result.current.bedsError).toContain("Bed err");
      expect(onQueuePageClamp).toHaveBeenCalledWith(0);
    });

    act(() => {
      result.current.openBedRecord(makeBedCard());
    });
    await waitFor(() => {
      expect(result.current.bedDetailError).toContain("Detail err");
      expect(result.current.notesError).toContain("Notes err");
    });
  });
});
