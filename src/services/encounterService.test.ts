import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./apiError";
import {
  createIdempotencyKey,
  encounterService,
  fetchAllWaitingQueuePages,
  formatDepartmentLabel,
  formatWaitSince,
  removeQueueItem,
  resetSharedQueueStreamForTests,
  sortWaitingQueue,
  upsertQueueItem,
  validateCreateEncounterInput,
} from "./encounterService";
import { reconcileEmergencyArrivals } from "@/hooks/useIntakeQueue";
import { resetTokenStoreForTests, setSession } from "./tokenStore";
import type { QueueItemResponse } from "@/types/consultation";

function encodeBase64Url(value: string): string {
  return Buffer.from(value, "utf-8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function makeStaffJwt(role = "RECEPTIONIST"): string {
  const header = encodeBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = encodeBase64Url(
    JSON.stringify({
      sub: "usr_staff_001",
      role,
      token_type: "access",
      exp: Math.floor(Date.now() / 1000) + 900,
    }),
  );
  return `${header}.${payload}.sig`;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function sampleQueueItem(
  overrides: Partial<QueueItemResponse> = {},
): QueueItemResponse {
  return {
    encounterId: "PK-26-0001",
    patientId: "BN-26-0001",
    patientName: "Nguyễn Văn A",
    patientAge: 34,
    patientGender: "MALE",
    chiefComplaint: "Sốt cao",
    priorityLevel: 2,
    queueNumber: 1,
    queueDate: "2026-12-10",
    departmentCode: "DEP_OUTPATIENT",
    status: "WAITING",
    createdAt: "2026-12-10T08:00:00Z",
    ...overrides,
  };
}

describe("encounterService helpers", () => {
  it("validates encounter intake payloads matching CreateEncounterRequest", () => {
    expect(
      validateCreateEncounterInput({
        patientId: "BN-26-0004",
        chiefComplaint: "  Đau ngực dữ dội  ",
        acuityCategory: "EMERGENCY",
      }),
    ).toEqual({
      errors: {},
      payload: {
        patientId: "BN-26-0004",
        chiefComplaint: "Đau ngực dữ dội",
        acuityCategory: "EMERGENCY",
      },
    });

    const invalid = validateCreateEncounterInput({
      patientId: "",
      chiefComplaint: "ab",
      acuityCategory: "",
    });
    expect(invalid.payload).toBeUndefined();
    expect(invalid.errors.patientId).toBeTruthy();
    expect(invalid.errors.complaint).toBeTruthy();
    expect(invalid.errors.acuity).toBeTruthy();
  });

  it("sorts emergency priority before outpatient and deduplicates on upsert/remove", () => {
    const out1 = sampleQueueItem({
      encounterId: "PK-1",
      priorityLevel: 2,
      queueNumber: 1,
    });
    const em2 = sampleQueueItem({
      encounterId: "PK-2",
      priorityLevel: 1,
      queueNumber: 2,
      departmentCode: "DEP_EMERGENCY",
    });
    const em1 = sampleQueueItem({
      encounterId: "PK-3",
      priorityLevel: 1,
      queueNumber: 1,
      departmentCode: "DEP_EMERGENCY",
    });

    const sorted = sortWaitingQueue([out1, em2, em1]);
    expect(sorted.map((x) => x.encounterId)).toEqual(["PK-3", "PK-2", "PK-1"]);

    const updated = upsertQueueItem(sorted, {
      ...out1,
      chiefComplaint: "Sốt cao liên tục",
    });
    expect(updated).toHaveLength(3);
    expect(updated.find((x) => x.encounterId === "PK-1")?.chiefComplaint).toBe(
      "Sốt cao liên tục",
    );

    expect(removeQueueItem(updated, "PK-2").map((x) => x.encounterId)).toEqual([
      "PK-3",
      "PK-1",
    ]);
    expect(formatDepartmentLabel("DEP_EMERGENCY")).toBe("Khoa Cấp cứu");
    expect(formatDepartmentLabel("DEP_OUTPATIENT")).toBe("Phòng khám Ngoại trú");
  });
});

describe("encounterService HTTP and SSE contracts", () => {
  beforeEach(() => {
    resetSharedQueueStreamForTests();
    resetTokenStoreForTests();
    setSession(makeStaffJwt("RECEPTIONIST"));
  });

  afterEach(() => {
    resetSharedQueueStreamForTests();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetTokenStoreForTests();
  });

  it("creates an encounter and queries paginated waiting queue", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(
          {
            status: 201,
            success: true,
            data: {
              encounterId: "PK-26-0010",
              patientId: "BN-26-0004",
              departmentCode: "DEP_EMERGENCY",
              departmentName: "Emergency Department",
              acuityCategory: "EMERGENCY",
              priorityLevel: 1,
              queueNumber: 3,
              status: "WAITING",
              createdAt: "2026-12-10T08:15:00Z",
              notifyFailed: false,
            },
          },
          201,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: [sampleQueueItem()],
          pagination: {
            page: 0,
            size: 50,
            totalElements: 1,
            totalPages: 1,
            hasNext: false,
            hasPrevious: false,
          },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const queued = await encounterService.createEncounter({
      patientId: "BN-26-0004",
      chiefComplaint: "Khó thở cấp",
      acuityCategory: "EMERGENCY",
    });
    expect(queued.encounterId).toBe("PK-26-0010");
    expect(queued.queueNumber).toBe(3);

    const page = await encounterService.getWaitingQueue({
      department: "DEP_OUTPATIENT",
      page: 0,
      size: 50,
    });
    expect(page.items).toHaveLength(1);
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      "/api/v1/encounters/queue?department=DEP_OUTPATIENT&page=0&size=50",
    );
  });

  it("calls POST /v1/encounters/{id}/call and surfaces ENC_006 conflicts", async () => {
    setSession(makeStaffJwt("DOCTOR"));
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            encounterId: "PK-26-0010",
            status: "IN_PROGRESS",
            patientId: "BN-26-0004",
            departmentCode: "DEP_OUTPATIENT",
            queueNumber: 2,
            doctor: { staffId: "stf_doctor_001", fullName: "Dr. Johnathan Doe" },
            startedAt: "2026-12-10T08:20:00Z",
            notifyFailed: false,
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            status: 409,
            success: false,
            errorCode: "ENC_006",
            message: "Bệnh nhân này đã được bác sĩ khác tiếp nhận.",
          },
          409,
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const called = await encounterService.callPatient("PK-26-0010");
    expect(called.doctor.fullName).toBe("Dr. Johnathan Doe");
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/encounters/PK-26-0010/call");

    await expect(encounterService.callPatient("PK-26-0010")).rejects.toMatchObject({
      errorCode: "ENC_006",
    } satisfies Partial<ApiError>);
  });

  it("streams ENCOUNTER_QUEUED and ENCOUNTER_CALL events and forwards Last-Event-ID on reconnect", async () => {
    const encoder = new TextEncoder();
    const firstStream = new ReadableStream<Uint8Array>({
      start(ctrl) {
        ctrl.enqueue(
          encoder.encode(
            `id: 41\nevent: ENCOUNTER_QUEUED\ndata: ${JSON.stringify(sampleQueueItem({ encounterId: "PK-26-0041" }))}\n\n`,
          ),
        );
        ctrl.close();
      },
    });
    const secondStream = new ReadableStream<Uint8Array>({
      start(ctrl) {
        ctrl.enqueue(
          encoder.encode(
            'id: 42\nevent: ENCOUNTER_CALL\ndata: {"encounterId":"PK-26-0041","departmentCode":"DEP_OUTPATIENT","queueNumber":1,"doctorName":"Dr. Johnathan Doe","calledAt":"2026-12-10T08:22:00Z"}\n\n',
          ),
        );
      },
    });

    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(firstStream, {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(secondStream, {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        }),
      );

    const queuedEvents: QueueItemResponse[] = [];
    const calledEvents: unknown[] = [];

    const sub = encounterService.subscribeQueueEvents({
      fetchImpl,
      onQueued: (item) => queuedEvents.push(item),
      onCalled: (ev) => calledEvents.push(ev),
    });

    await vi.waitFor(
      () => {
        expect(calledEvents).toHaveLength(1);
      },
      { timeout: 3000 },
    );

    expect(queuedEvents[0]?.encounterId).toBe("PK-26-0041");
    expect(sub.getLastEventId()).toBe("42");

    const [, secondInit] = fetchImpl.mock.calls[1] as [string, RequestInit];
    expect((secondInit.headers as Record<string, string>)["Last-Event-ID"]).toBe(
      "41",
    );

    sub.close();
  });

  it("formats relative wait durations and safely ignores malformed SSE payloads", async () => {
    const now = Date.parse("2026-12-10T10:00:00Z");
    expect(formatWaitSince("2026-12-10T09:59:30Z", now)).toBe("Vừa tiếp nhận");
    expect(formatWaitSince("2026-12-10T09:45:00Z", now)).toBe("15 phút trước");
    expect(formatWaitSince("2026-12-10T07:00:00Z", now)).toBe("3 giờ trước");
    expect(formatWaitSince("2026-12-08T10:00:00Z", now)).toBe("2 ngày trước");
    expect(formatWaitSince("not-a-date", now)).toBe("—");

    const encoder = new TextEncoder();
    const malformedStream = new ReadableStream<Uint8Array>({
      start(ctrl) {
        ctrl.enqueue(
          encoder.encode(
            "id: 99\nevent: ENCOUNTER_QUEUED\ndata: {broken-json\n\nid: 100\nevent: ENCOUNTER_CALL\ndata: {\"encounterId\":123}\n\n",
          ),
        );
      },
    });
    const fetchImpl = vi.fn().mockResolvedValueOnce(
      new Response(malformedStream, {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      }),
    );

    const queued: QueueItemResponse[] = [];
    const called: unknown[] = [];
    const sub = encounterService.subscribeQueueEvents({
      fetchImpl,
      onQueued: (item) => queued.push(item),
      onCalled: (ev) => called.push(ev),
    });

    await vi.waitFor(() => {
      expect(sub.getLastEventId()).toBe("100");
    });
    expect(queued).toHaveLength(0);
    expect(called).toHaveLength(0);
    sub.close();
  });

  it("shares one ref-counted SSE stream across multiple subscribers until all close", async () => {
    const encoder = new TextEncoder();
    const sharedStream = new ReadableStream<Uint8Array>({
      start(ctrl) {
        ctrl.enqueue(
          encoder.encode(
            `id: 77\nevent: ENCOUNTER_QUEUED\ndata: ${JSON.stringify(sampleQueueItem({ encounterId: "PK-26-0077", priorityLevel: 1, departmentCode: "DEP_EMERGENCY" }))}\n\n`,
          ),
        );
      },
    });
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(sharedStream, {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      }),
    );

    const sub1Events: QueueItemResponse[] = [];
    const sub2Events: QueueItemResponse[] = [];
    const sub2States: string[] = [];

    const sub1 = encounterService.subscribeQueueEvents({
      shared: true,
      fetchImpl,
      onQueued: (item) => sub1Events.push(item),
    });

    await vi.waitFor(() => {
      expect(sub1Events).toHaveLength(1);
    });

    const sub2 = encounterService.subscribeQueueEvents({
      shared: true,
      fetchImpl,
      onQueued: (item) => sub2Events.push(item),
      onStateChange: (state) => sub2States.push(state),
    });

    // Only one physical SSE connection opened; second subscriber immediately receives current "open" state.
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(sub2States[0]).toBe("open");

    sub1.close();
    expect(sub2Events).toHaveLength(0);
    sub2.close();
  });

  it("fetches multi-page queues >100 items without silent truncation and flags hasMore beyond maxPages", async () => {
    const makeItems = (start: number, count: number) =>
      Array.from({ length: count }, (_, idx) =>
        sampleQueueItem({
          encounterId: `PK-26-${String(start + idx).padStart(4, "0")}`,
          queueNumber: start + idx,
        }),
      );

    const fetchPage = vi
      .fn()
      .mockResolvedValueOnce({
        items: makeItems(1, 100),
        meta: {
          page: 0,
          size: 100,
          totalElements: 125,
          totalPages: 2,
          hasNext: true,
          hasPrevious: false,
        },
      })
      .mockResolvedValueOnce({
        items: makeItems(101, 25),
        meta: {
          page: 1,
          size: 100,
          totalElements: 125,
          totalPages: 2,
          hasNext: false,
          hasPrevious: true,
        },
      });

    const full = await fetchAllWaitingQueuePages({ fetchPage });
    expect(fetchPage).toHaveBeenCalledTimes(2);
    expect(full.items).toHaveLength(125);
    expect(full.totalElements).toBe(125);
    expect(full.hasMore).toBe(false);

    const cappedFetch = vi.fn().mockResolvedValueOnce({
      items: makeItems(1, 100),
      meta: {
        page: 0,
        size: 100,
        totalElements: 230,
        totalPages: 3,
        hasNext: true,
        hasPrevious: false,
      },
    });
    const capped = await fetchAllWaitingQueuePages({
      fetchPage: cappedFetch,
      maxPages: 1,
    });
    expect(capped.items).toHaveLength(100);
    expect(capped.totalElements).toBe(230);
    expect(capped.hasMore).toBe(true);
  });

  it("surfaces missed EMERGENCY arrivals on reconnect reconciliation without duplicating SSE replay", () => {
    const seenIds = new Set<string>();
    const initialEmergency = sampleQueueItem({
      encounterId: "PK-26-0001",
      priorityLevel: 1,
      departmentCode: "DEP_EMERGENCY",
    });
    const missedWhileOffline = sampleQueueItem({
      encounterId: "PK-26-0009",
      priorityLevel: 1,
      departmentCode: "DEP_EMERGENCY",
    });

    // Initial page load seeds backlog silently without popping banners
    expect(
      reconcileEmergencyArrivals([initialEmergency], seenIds, false),
    ).toEqual([]);
    expect(seenIds.has("PK-26-0001")).toBe(true);

    // Reconnect DB backfill discovers emergency added while disconnected
    const recovered = reconcileEmergencyArrivals(
      [initialEmergency, missedWhileOffline],
      seenIds,
      true,
    );
    expect(recovered.map((x) => x.encounterId)).toEqual(["PK-26-0009"]);

    // Subsequent SSE replay of the same ID does not emit duplicate alert
    expect(
      reconcileEmergencyArrivals([missedWhileOffline], seenIds, true),
    ).toEqual([]);
  });

  it("fetches /v1/encounters/mine, examination draft, health-record, and ICD-10 suggestions", async () => {
    setSession(makeStaffJwt("DOCTOR"));
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: [
            {
              encounterId: "PK-26-0100",
              status: "IN_PROGRESS",
              patient: {
                patientId: "BN-26-0010",
                fullName: "Trần Thị B",
                age: 29,
                gender: "FEMALE",
              },
              chiefComplaint: "Đau đầu",
              queueNumber: 4,
              departmentCode: "DEP_OUTPATIENT",
              startedAt: "2026-12-14T08:00:00Z",
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            encounterId: "PK-26-0100",
            status: "IN_PROGRESS",
            editable: true,
            patient: {
              patientId: "BN-26-0010",
              fullName: "Trần Thị B",
              age: 29,
              gender: "FEMALE",
            },
            queueNumber: 4,
            departmentCode: "DEP_OUTPATIENT",
            startedAt: "2026-12-14T08:00:00Z",
            chiefComplaint: "Đau đầu",
            clinicalSymptoms: "Đau đầu âm ỉ 2 ngày",
            preliminaryDiagnosis: { icd10Code: "R51", diseaseName: "Đau đầu" },
            finalDiagnosis: null,
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            encounterId: "PK-26-0100",
            status: "IN_PROGRESS",
            editable: true,
            patient: null,
            queueNumber: 4,
            departmentCode: "DEP_OUTPATIENT",
            startedAt: "2026-12-14T08:00:00Z",
            chiefComplaint: "Đau đầu",
            clinicalSymptoms: "Đau đầu âm ỉ 2 ngày, không sốt",
            preliminaryDiagnosis: { icd10Code: "R51", diseaseName: "Đau đầu" },
            finalDiagnosis: { icd10Code: "G43.9", diseaseName: "Đau nửa đầu" },
            savedAt: "2026-12-14T08:10:00Z",
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            encounterId: "PK-26-0100",
            patientId: "BN-26-0010",
            healthRecordId: "HS-26-0010",
            allergies: [],
            medicalHistory: [],
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: [
            {
              icd10Code: "G43.9",
              diseaseNameVi: "Đau nửa đầu, không đặc hiệu",
              diseaseNameEn: "Migraine",
              specialtyGroup: "Thần kinh",
            },
          ],
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const mine = await encounterService.getMyEncounters();
    expect(mine).toHaveLength(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/encounters/mine");

    const exam = await encounterService.getExamination("PK-26-0100");
    expect(exam.editable).toBe(true);

    const saved = await encounterService.saveExamination("PK-26-0100", {
      clinicalSymptoms: "Đau đầu âm ỉ 2 ngày, không sốt",
      finalIcd10Code: "G43.9",
    });
    expect(fetchMock.mock.calls[2]?.[1]).toMatchObject({ method: "PATCH" });
    expect(saved.finalDiagnosis?.icd10Code).toBe("G43.9");

    const hr = await encounterService.getExaminationHealthRecord("PK-26-0100");
    expect(hr.healthRecordId).toBe("HS-26-0010");

    const icd = await encounterService.searchIcd10("  G43 ", 10);
    expect(fetchMock.mock.calls[4]?.[0]).toBe(
      "/api/v1/icd10/search?q=G43&limit=10",
    );
    expect(icd[0]?.icd10Code).toBe("G43.9");
  });

  it("signs off encounter and submits idempotent addenda (201 fresh vs 200 replay)", async () => {
    setSession(makeStaffJwt("DOCTOR"));
    const key = createIdempotencyKey("add");
    expect(key).toMatch(/^[A-Za-z0-9_-]{16,64}$/);

    const sampleAddendum = {
      addendumId: "ADD-26-0001",
      encounterId: "PK-26-0100",
      content: "Bệnh nhân đáp ứng tốt sau liều đầu tiên",
      reason: "Cập nhật diễn tiến lâm sàng",
      createdAt: "2026-12-14T09:00:00Z",
      createdByStaffId: "NV-BS-01",
      createdByName: "BS. Minh",
      locked: true,
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            encounterId: "PK-26-0100",
            status: "COMPLETED",
            locked: true,
            treatmentConclusion: "Theo dõi ngoại trú",
            completedAt: "2026-12-14T08:30:00Z",
            signedByStaffId: "NV-BS-01",
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            status: 201,
            success: true,
            data: sampleAddendum,
          },
          201,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            status: 200,
            success: true,
            data: sampleAddendum,
          },
          200,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: [sampleAddendum],
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const signed = await encounterService.signOffEncounter("PK-26-0100", {
      treatmentConclusion: "Theo dõi ngoại trú",
      disposition: "OUTPATIENT_COMPLETED",
      expectedFinalIcd10Code: "I10",
    });
    expect(signed.locked).toBe(true);
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      treatmentConclusion: "Theo dõi ngoại trú",
      disposition: "OUTPATIENT_COMPLETED",
      expectedFinalIcd10Code: "I10",
    });

    const fresh = await encounterService.createAddendum(
      "PK-26-0100",
      {
        reason: "Cập nhật diễn tiến lâm sàng",
        content: "Bệnh nhân đáp ứng tốt sau liều đầu tiên",
      },
      key,
    );
    expect(fresh.replayed).toBe(false);
    const headers = fetchMock.mock.calls[1]?.[1]?.headers as
      | Record<string, string>
      | undefined
    expect(headers?.["Idempotency-Key"]).toBe(key);

    const replayed = await encounterService.createAddendum(
      "PK-26-0100",
      {
        reason: "Cập nhật diễn tiến lâm sàng",
        content: "Bệnh nhân đáp ứng tốt sau liều đầu tiên",
      },
      key,
    );
    expect(replayed.replayed).toBe(true);

    const list = await encounterService.listAddenda("PK-26-0100");
    expect(list).toHaveLength(1);
  });

  it("updates ABO blood type and Rh factor via PATCH /v1/encounters/{id}/health-record/blood-profile", async () => {
    setSession(makeStaffJwt("DOCTOR"));
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse({
        status: 200,
        success: true,
        data: {
          healthRecordId: "HSSK-26-0001",
          bloodType: "O",
          rhFactor: "Rh+",
        },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const updated = await encounterService.updateBloodProfile("PK-26-0100", {
      bloodType: "O",
      rhFactor: "Rh+",
    });

    expect(updated).toEqual({
      healthRecordId: "HSSK-26-0001",
      bloodType: "O",
      rhFactor: "Rh+",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/v1/encounters/PK-26-0100/health-record/blood-profile",
    );
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe("PATCH");
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      bloodType: "O",
      rhFactor: "Rh+",
    });
  });
});
