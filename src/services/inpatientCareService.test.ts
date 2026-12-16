import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bedReadingsToSnapshot } from "@/components/inpatient/inpatientVitals";
import { buildDetailFromQueueItem } from "@/hooks/useInpatientCare";
import type { BedCardResponse } from "@/types/inpatient";
import {
  applyBedUpdatedEvent,
  formatInpatientDateTime,
  formatWaitingDuration,
  inpatientCareService,
  isMaintenanceBedStatus,
  validateAdmissionForm,
  validateDischargeForm,
  validateProgressNoteForm,
  validateTransferReason,
} from "./inpatientCareService";
import { resetTokenStoreForTests, setSession } from "./tokenStore";

function encodeBase64Url(value: string): string {
  return Buffer.from(value, "utf-8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function makeStaffJwt(role: "NURSE" | "DOCTOR" = "DOCTOR"): string {
  const header = encodeBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = encodeBase64Url(
    JSON.stringify({
      sub: "USR-STAFF-1",
      role,
      khoaPhongIds: ["DEP_INPATIENT"],
      token_type: "access",
      exp: Math.floor(Date.now() / 1000) + 900,
    }),
  );
  return `${header}.${payload}.sig`;
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("inpatientCareService HTTP contracts", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    resetTokenStoreForTests();
    setSession(makeStaffJwt("DOCTOR"));
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    resetTokenStoreForTests();
    vi.restoreAllMocks();
  });

  it("loads bed filters, filtered beds, bed detail, available beds, and marks bed ready", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            departments: [
              {
                departmentCode: "DEP_INPATIENT",
                departmentName: "Khoa Nội trú",
                rooms: ["301", "302"],
              },
            ],
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: [
            {
              bedId: "BED-301-1",
              bedLabel: "P.301 - G1",
              bedStatus: "AVAILABLE",
              cardStatus: "AVAILABLE",
              inpatientId: null,
              patientCode: null,
              patientName: null,
              measuredAt: null,
              readings: [],
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            bedId: "BED/301",
            bedLabel: "P.301 - G1",
            bedStatus: "OCCUPIED",
            cardStatus: "NORMAL",
            roomNumber: "301",
            departmentCode: "DEP_INPATIENT",
            departmentName: "Khoa Nội trú",
            inpatientId: "BA-26-0001",
            patientCode: "BN-26-0001",
            patientName: "Trần Văn A",
            attendingDoctor: { staffId: "BS01", fullName: "BS. Minh" },
            admissionDiagnosis: "Viêm phổi",
            admittedAt: "2026-12-10T02:00:00Z",
            daysInHospital: 4,
            bedOccupiedSince: "2026-12-10T03:00:00Z",
            measuredAt: null,
            readings: [],
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: [],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            bedId: "BED-301-2",
            bedLabel: "P.301 - G2",
            bedStatus: "AVAILABLE",
            cardStatus: "AVAILABLE",
            roomNumber: "301",
            departmentCode: "DEP_INPATIENT",
            departmentName: "Khoa Nội trú",
            inpatientId: null,
            patientCode: null,
            patientName: null,
            attendingDoctor: null,
            admissionDiagnosis: null,
            admittedAt: null,
            daysInHospital: null,
            bedOccupiedSince: null,
            measuredAt: null,
            readings: [],
          },
        }),
      );

    globalThis.fetch = fetchMock as typeof fetch;

    const filters = await inpatientCareService.getBedFilters();
    expect(filters[0]?.rooms).toEqual(["301", "302"]);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/v1/beds/filters");

    const beds = await inpatientCareService.listBeds({
      department: "DEP_INPATIENT",
      room: "301",
      status: "AVAILABLE",
    });
    expect(beds).toHaveLength(1);
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain(
      "/v1/beds?department=DEP_INPATIENT&room=301&status=AVAILABLE",
    );

    const detail = await inpatientCareService.getBedDetail("BED/301");
    expect(detail.inpatientId).toBe("BA-26-0001");
    expect(String(fetchMock.mock.calls[2]?.[0])).toContain(
      "/v1/beds/BED%2F301",
    );

    await inpatientCareService.listAvailableBeds("BA-26-0001");
    expect(String(fetchMock.mock.calls[3]?.[0])).toContain(
      "/v1/beds/available?inpatientId=BA-26-0001",
    );

    const ready = await inpatientCareService.markBedReady("BED-301-2");
    expect(ready.bedStatus).toBe("AVAILABLE");
    expect(String(fetchMock.mock.calls[4]?.[0])).toContain(
      "/v1/beds/BED-301-2/ready",
    );
  });

  it("handles queue, bed allocation, bed transfer, progress notes with Idempotency-Key, discharge, and admission", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: [
            {
              inpatientId: "BA-26-0010",
              patientId: "BN-26-0010",
              patientFullName: "Lê Thị C",
              departmentCode: "DEP_INPATIENT",
              departmentName: "Khoa Nội trú",
              admissionDiagnosis: "Theo dõi sốt xuất huyết",
              icd10Code: "A97",
              attendingDoctor: { staffId: "BS01", fullName: "BS. Minh" },
              indicatedAt: "2026-12-14T08:00:00Z",
              waitingMinutes: 45,
            },
          ],
          pagination: {
            page: 0,
            size: 20,
            totalElements: 1,
            totalPages: 1,
            hasNext: false,
            hasPrevious: false,
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 201,
          success: true,
          data: {
            bedId: "BED-301-1",
            bedLabel: "P.301 - G1",
            bedStatus: "OCCUPIED",
            cardStatus: "INCOMPLETE",
            roomNumber: "301",
            departmentCode: "DEP_INPATIENT",
            departmentName: "Khoa Nội trú",
            inpatientId: "BA-26-0010",
            patientCode: "BN-26-0010",
            patientName: "Lê Thị C",
            attendingDoctor: { staffId: "BS01", fullName: "BS. Minh" },
            admissionDiagnosis: "Theo dõi sốt xuất huyết",
            admittedAt: "2026-12-14T08:00:00Z",
            daysInHospital: 1,
            bedOccupiedSince: "2026-12-14T08:45:00Z",
            measuredAt: null,
            readings: [],
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 201,
          success: true,
          data: {
            bedId: "BED-301-2",
            bedLabel: "P.301 - G2",
            bedStatus: "OCCUPIED",
            cardStatus: "NORMAL",
            roomNumber: "301",
            departmentCode: "DEP_INPATIENT",
            departmentName: "Khoa Nội trú",
            inpatientId: "BA-26-0010",
            patientCode: "BN-26-0010",
            patientName: "Lê Thị C",
            attendingDoctor: { staffId: "BS01", fullName: "BS. Minh" },
            admissionDiagnosis: "Theo dõi sốt xuất huyết",
            admittedAt: "2026-12-14T08:00:00Z",
            daysInHospital: 1,
            bedOccupiedSince: "2026-12-14T09:00:00Z",
            measuredAt: null,
            readings: [],
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: [],
          pagination: {
            page: 0,
            size: 20,
            totalElements: 0,
            totalPages: 0,
            hasNext: false,
            hasPrevious: false,
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 201,
          success: true,
          data: {
            noteId: "PN-26-0001",
            inpatientId: "BA-26-0010",
            recordedAt: "2026-12-14T09:10:00Z",
            doctor: { staffId: "BS01", fullName: "BS. Minh" },
            clinicalNarrative: "Bệnh nhân tỉnh táo, hết sốt, tiếp xúc tốt.",
            assessment: null,
            examinationFindings: null,
            treatmentAdjustments: null,
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            inpatientId: "BA-26-0010",
            status: "DISCHARGED",
            admissionDateTime: "2026-12-14T08:00:00Z",
            dischargeDateTime: "2026-12-14T10:00:00Z",
            lockedAt: "2026-12-14T10:00:00Z",
            releasedBed: { bedId: "BED-301-2", bedStatus: "MAINTENANCE" },
            conclusion: "Điều trị ổn định, đủ điều kiện xuất viện.",
            dischargeCondition: "Tỉnh táo, sinh hiệu ổn định trong giới hạn.",
            followUpInstructions: "Uống thuốc theo toa và tái khám sau 7 ngày.",
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: [
            { departmentCode: "DEP_INPATIENT", departmentName: "Khoa Nội trú" },
          ],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: [{ staffId: "BS01", fullName: "BS. Minh" }],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 201,
          success: true,
          data: {
            inpatientId: "BA-26-0099",
            status: "INITIALIZED",
            patientId: "BN-26-0099",
            treatmentDepartmentCode: "DEP_INPATIENT",
            attendingDoctor: { staffId: "BS01", fullName: "BS. Minh" },
            admissionDiagnosis: "Viêm phổi cộng đồng mức độ trung bình",
            icd10: { icd10Code: "J18.9", diseaseName: "Viêm phổi" },
            indicatedAt: "2026-12-14T11:00:00Z",
            sourceEncounter: {
              encounterId: "PK-26-0099",
              status: "COMPLETED",
              completedAt: "2026-12-14T11:00:00Z",
            },
          },
        }),
      );

    globalThis.fetch = fetchMock as typeof fetch;

    const queue = await inpatientCareService.listWaitingQueue({
      department: "DEP_INPATIENT",
      page: 0,
      size: 20,
    });
    expect(queue.items).toHaveLength(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      "/v1/inpatient-records/queue?department=DEP_INPATIENT&page=0&size=20",
    );

    const allocated = await inpatientCareService.allocateBed(
      "BA-26-0010",
      "BED-301-1",
    );
    expect(allocated.bedId).toBe("BED-301-1");
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain(
      "/v1/inpatient-records/BA-26-0010/bed-allocation",
    );

    await inpatientCareService.transferBed("BA-26-0010", {
      targetBedId: "BED-301-2",
      reason: "Chuyển sang giường gần trạm trực",
    });
    expect(String(fetchMock.mock.calls[2]?.[0])).toContain(
      "/v1/inpatient-records/BA-26-0010/bed-transfer",
    );

    const notes = await inpatientCareService.listProgressNotes("BA-26-0010");
    expect(notes.items).toEqual([]);

    const note = await inpatientCareService.recordProgressNote(
      "BA-26-0010",
      {
        clinicalNarrative: "Bệnh nhân tỉnh táo, hết sốt, tiếp xúc tốt.",
      },
      "key-note-1",
    );
    expect(note.noteId).toBe("PN-26-0001");
    const noteInit = fetchMock.mock.calls[4]?.[1] as RequestInit;
    expect((noteInit.headers as Record<string, string>)["Idempotency-Key"]).toBe(
      "key-note-1",
    );

    const discharged = await inpatientCareService.dischargeInpatient(
      "BA-26-0010",
      {
        conclusion: "Điều trị ổn định, đủ điều kiện xuất viện.",
        dischargeCondition: "Tỉnh táo, sinh hiệu ổn định trong giới hạn.",
        followUpInstructions: "Uống thuốc theo toa và tái khám sau 7 ngày.",
      },
    );
    expect(discharged.releasedBed?.bedStatus).toBe("MAINTENANCE");

    const depts = await inpatientCareService.listInpatientDepartments();
    expect(depts[0]?.departmentCode).toBe("DEP_INPATIENT");

    const doctors =
      await inpatientCareService.listDepartmentDoctors("DEP_INPATIENT");
    expect(doctors[0]?.staffId).toBe("BS01");

    const admitted = await inpatientCareService.admitPatient(
      "PK-26-0099",
      {
        treatmentDepartmentCode: "DEP_INPATIENT",
        attendingDoctorId: "BS01",
        admissionDiagnosis: "Viêm phổi cộng đồng mức độ trung bình",
        icd10Code: "J18.9",
      },
      "key-admit-1",
    );
    expect(admitted.inpatientId).toBe("BA-26-0099");
    const admitInit = fetchMock.mock.calls[8]?.[1] as RequestInit;
    expect(
      (admitInit.headers as Record<string, string>)["Idempotency-Key"],
    ).toBe("key-admit-1");
  });
});

describe("inpatientCareService validators & SSE reconciliation", () => {
  it("validates transfer reason, progress note, discharge, and admission bounds matching BE constants", () => {
    expect(validateTransferReason("  abc  ").valid).toBe(false);
    expect(validateTransferReason("  Chuyển phòng theo dõi  ").valid).toBe(
      true,
    );

    expect(
      validateProgressNoteForm({ clinicalNarrative: "   quá ngắn  " }).payload,
    ).toBeUndefined();
    expect(
      validateProgressNoteForm({
        clinicalNarrative: "Diễn biến bệnh ổn định, hết sốt.",
        assessment: "   ",
      }).payload,
    ).toEqual({
      clinicalNarrative: "Diễn biến bệnh ổn định, hết sốt.",
      assessment: null,
      examinationFindings: null,
      treatmentAdjustments: null,
    });

    expect(
      validateDischargeForm({
        conclusion: "ngắn",
        dischargeCondition: "Ổn định đủ 10 ký tự",
        followUpInstructions: "Tái khám sau 7 ngày theo lịch",
      }).payload,
    ).toBeUndefined();
    expect(
      validateDischargeForm({
        conclusion: "Kết luận điều trị đủ mười ký tự trở lên.",
        dischargeCondition: "Tình trạng xuất viện ổn định hoàn toàn.",
        followUpInstructions: "Tái khám sau 7 ngày và uống thuốc đúng giờ.",
      }).payload,
    ).toBeTruthy();

    expect(
      validateAdmissionForm({
        treatmentDepartmentCode: "DEP_INPATIENT",
        attendingDoctorId: "BS01",
        admissionDiagnosis: "1234",
        icd10Code: "J18.9",
      }).payload,
    ).toBeUndefined();
  });

  it("reconciles BED_UPDATED events across department/room/status filters", () => {
    const initialCard: BedCardResponse = {
      bedId: "BED-301-1",
      bedLabel: "P.301 - G1",
      bedStatus: "AVAILABLE",
      cardStatus: "AVAILABLE",
      inpatientId: null,
      patientCode: null,
      patientName: null,
      measuredAt: null,
      readings: [],
    };
    const occupiedCard: BedCardResponse = {
      ...initialCard,
      bedStatus: "OCCUPIED",
      cardStatus: "YELLOW",
      inpatientId: "BA-26-0050",
      patientCode: "BN-26-0050",
      patientName: "Ngô Văn D",
    };

    // Updates in place when unfiltered
    const updatedUnfiltered = applyBedUpdatedEvent(
      [initialCard],
      { department: "DEP_INPATIENT", card: occupiedCard },
      {},
    );
    expect(updatedUnfiltered[0]?.bedStatus).toBe("OCCUPIED");

    // Removes card when active status filter no longer matches
    const removedWhenFiltered = applyBedUpdatedEvent(
      [initialCard],
      { department: "DEP_INPATIENT", card: occupiedCard },
      { status: "AVAILABLE" },
    );
    expect(removedWhenFiltered).toEqual([]);

    // Ignores events from unrelated department filter
    const ignoredOtherDept = applyBedUpdatedEvent(
      [initialCard],
      { department: "DEP_EMERGENCY", card: occupiedCard },
      { department: "DEP_INPATIENT" },
    );
    expect(ignoredOtherDept[0]?.bedStatus).toBe("AVAILABLE");

    // Matches PENDING_DISINFECTION when status filter is MAINTENANCE
    const disinfectionCard: BedCardResponse = {
      ...initialCard,
      bedStatus: "PENDING_DISINFECTION",
      cardStatus: "MAINTENANCE",
    };
    const keptDisinfection = applyBedUpdatedEvent(
      [initialCard],
      { department: "DEP_INPATIENT", card: disinfectionCard },
      { status: "MAINTENANCE" },
    );
    expect(keptDisinfection[0]?.bedStatus).toBe("PENDING_DISINFECTION");

    // Converts blank reading string to null instead of 0
    const snap = bedReadingsToSnapshot("2026-12-14T10:00:00Z", [
      { parameter: "SPO2", value: "   ", level: "MISSING" },
      { parameter: "TEMPERATURE", value: "37,2", level: "NORMAL" },
    ]);
    expect(snap?.values.spo2).toBeNull();
    expect(snap?.values.temp).toBe(37.2);

    // Builds INITIALIZED detail view from queue item
    const queueDetail = buildDetailFromQueueItem({
      inpatientId: "BA-26-0777",
      patientId: "BN-26-0777",
      patientFullName: "Nguyễn Văn Z",
      departmentCode: "DEP_INPATIENT",
      departmentName: "Khoa Nội",
      admissionDiagnosis: "Viêm phế quản cấp",
      icd10Code: "J20.9",
      attendingDoctor: { staffId: "BS-01", fullName: "BS. A" },
      indicatedAt: "2026-12-14T10:00:00Z",
      waitingMinutes: 20,
    });
    expect(queueDetail.inpatientId).toBe("BA-26-0777");
    expect(queueDetail.bedId).toBe("");

    expect(isMaintenanceBedStatus("PENDING_DISINFECTION")).toBe(true);
    expect(isMaintenanceBedStatus("MAINTENANCE")).toBe(true);
    expect(isMaintenanceBedStatus("OCCUPIED")).toBe(false);
    expect(formatWaitingDuration(75)).toBe("1 giờ 15 phút");
    expect(formatInpatientDateTime(null)).toBe("—");
  });
});
