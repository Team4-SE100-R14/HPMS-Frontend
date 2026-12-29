import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  readingsToSnapshot,
  vitalSignsToSnapshot,
} from "@/components/inpatient/inpatientVitals";
import type { MonitoringStreamEvent } from "@/types/monitoring";
import { ApiError } from "./apiError";
import {
  clinicalAlertEventToMedicalAlert,
  formatParameterValue,
  getParameterLimits,
  isBackfillMeasurement,
  MONITORING_SSE_EVENTS,
  monitoringService,
  parseVitalFormAndValidate,
  resolveEffectiveMeasuredAtLocal,
  toDateTimeLocalValue,
  validateVoidReason,
} from "./monitoringService";
import { resetTokenStoreForTests, setSession } from "./tokenStore";

function encodeBase64Url(value: string): string {
  return Buffer.from(value, "utf-8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function makeNurseJwt(sub = "usr-nurse-1"): string {
  const header = encodeBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = encodeBase64Url(
    JSON.stringify({
      sub,
      role: "NURSE",
      khoaPhongIds: ["DEP_INPATIENT"],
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

function streamFromChunks(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
}

describe("monitoringService HTTP APIs", () => {
  beforeEach(() => {
    resetTokenStoreForTests();
    setSession(makeNurseJwt());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetTokenStoreForTests();
  });

  it("fetches admitted patients and patient vitals-context", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: [
            {
              inpatientId: "inp_seed_001",
              patientCode: "BN-26-9001",
              patientFullName: "Nguyễn Văn An",
              departmentCode: "DEP_INPATIENT",
              roomNumber: "302",
              bedId: "Bed-302A",
              admittedAt: "2026-12-08T02:00:00Z",
              latestMeasuredAt: "2026-12-08T04:00:00Z",
              latestReadings: [
                { parameter: "SPO2", value: "88", level: "RED" },
                { parameter: "PULSE_RATE", value: "82", level: "NORMAL" },
              ],
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            inpatientId: "inp_seed_001",
            patientCode: "BN-26-9001",
            patientFullName: "Nguyễn Văn An",
            departmentCode: "DEP_INPATIENT",
            roomNumber: "302",
            bedId: "Bed-302A",
            admittedAt: "2026-12-08T02:00:00Z",
            limits: [
              { parameter: "SPO2", unit: "%", min: "50", max: "100" },
              { parameter: "PULSE_RATE", unit: "lần/phút", min: "30", max: "250" },
            ],
            latestVitals: null,
          },
        }),
      );

    vi.stubGlobal("fetch", fetchMock);

    const patients = await monitoringService.listAdmittedPatients();
    expect(patients).toHaveLength(1);
    expect(patients[0].inpatientId).toBe("inp_seed_001");
    expect(patients[0].latestMeasuredAt).toBe("2026-12-08T04:00:00Z");
    expect(patients[0].latestReadings).toEqual([
      { parameter: "SPO2", value: 88, level: "RED" },
      { parameter: "PULSE_RATE", value: 82, level: "NORMAL" },
    ]);

    const ctx = await monitoringService.getVitalsContext("inp_seed_001");
    expect(ctx.limits).toHaveLength(2);
    expect(ctx.latestVitals).toBeNull();
  });

  it("fetches paginated vitals history with includeVoided/page/size", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        status: 200,
        success: true,
        data: [
          {
            vitalsId: "vit_1",
            vitalsCode: "SH-26-0001",
            inpatientId: "inp_seed_001",
            measuredAt: "2026-12-10T08:00:00Z",
            recordedAt: "2026-12-10T08:01:00Z",
            recordedByStaffId: "usr_nurse",
            pulseRate: 88,
            temperature: 37.1,
            systolicBp: 120,
            diastolicBp: 80,
            respiratoryRate: 18,
            spo2: 97,
            consciousnessLevel: "A",
            supplementalOxygen: false,
            completeness: "COMPLETE",
            missingParameters: [],
            voided: false,
            voidedAt: null,
            voidedByStaffId: null,
            voidReason: null,
          },
        ],
        pagination: {
          page: 1,
          size: 10,
          totalElements: 11,
          totalPages: 2,
          hasNext: false,
          hasPrevious: true,
        },
      }),
    );

    vi.stubGlobal("fetch", fetchMock);

    const result = await monitoringService.getVitalsHistory("inp_seed_001", {
      includeVoided: true,
      page: 1,
      size: 10,
    });

    const requestedUrl = String(fetchMock.mock.calls[0]?.[0] ?? "");
    expect(requestedUrl).toContain(
      "/api/v1/monitoring/inpatients/inp_seed_001/vitals",
    );
    expect(requestedUrl).toContain("includeVoided=true");
    expect(requestedUrl).toContain("page=1");
    expect(requestedUrl).toContain("size=10");
    expect(result.items).toHaveLength(1);
    expect(result.meta.totalElements).toBe(11);
    expect(result.meta.totalPages).toBe(2);
  });

  it("records vitals, voids a sheet with trimmed reason, and acknowledges alerts", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(
          {
            status: 201,
            success: true,
            data: {
              vitalsId: "vit_2",
              vitalsCode: "SH-26-0002",
              inpatientId: "inp_seed_001",
              measuredAt: "2026-12-10T09:00:00Z",
              recordedAt: "2026-12-10T09:00:02Z",
              recordedByStaffId: "usr_nurse",
              pulseRate: 142,
              temperature: null,
              systolicBp: null,
              diastolicBp: null,
              respiratoryRate: null,
              spo2: 85,
              consciousnessLevel: "A",
              supplementalOxygen: true,
              completeness: "INCOMPLETE_VITAL_SIGNS",
              missingParameters: [
                "TEMPERATURE",
                "SYSTOLIC_BP",
                "DIASTOLIC_BP",
                "RESPIRATORY_RATE",
              ],
              voided: false,
              voidedAt: null,
              voidedByStaffId: null,
              voidReason: null,
            },
          },
          201,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            vitalsId: "vit_2",
            vitalsCode: "SH-26-0002",
            inpatientId: "inp_seed_001",
            measuredAt: "2026-12-10T09:00:00Z",
            recordedAt: "2026-12-10T09:00:02Z",
            recordedByStaffId: "usr_nurse",
            pulseRate: 142,
            temperature: null,
            systolicBp: null,
            diastolicBp: null,
            respiratoryRate: null,
            spo2: 85,
            consciousnessLevel: "A",
            supplementalOxygen: true,
            completeness: "INCOMPLETE_VITAL_SIGNS",
            missingParameters: [
              "TEMPERATURE",
              "SYSTOLIC_BP",
              "DIASTOLIC_BP",
              "RESPIRATORY_RATE",
            ],
            voided: true,
            voidedAt: "2026-12-10T09:05:00Z",
            voidedByStaffId: "usr_nurse",
            voidReason: "Nhập nhầm giường bệnh",
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: [
            {
              alertId: "alt_1",
              alertCode: "CB-26-0001",
              severity: "RED",
              status: "TRIGGERED",
              vitalsId: "vit_2",
              inpatientId: "inp_seed_001",
              patientCode: "BN-26-9001",
              patientName: "Nguyễn Văn An",
              department: "DEP_INPATIENT",
              location: "DEP_INPATIENT · 302 · Bed-302A",
              detectedAt: "2026-12-10T09:00:02Z",
              eventSequence: 12,
              acknowledgedAt: null,
              acknowledgedByStaffId: null,
              parameters: [
                { parameter: "SPO2", value: "85", level: "RED" },
                { parameter: "TEMPERATURE", value: "38.4", level: "YELLOW" },
              ],
              sourceVoided: true,
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            alertId: "alt_1",
            alertCode: "CB-26-0001",
            severity: "RED",
            status: "ACKNOWLEDGED",
            vitalsId: "vit_2",
            inpatientId: "inp_seed_001",
            patientCode: "BN-26-9001",
            patientName: "Nguyễn Văn An",
            department: "DEP_INPATIENT",
            location: "DEP_INPATIENT · 302 · Bed-302A",
            detectedAt: "2026-12-10T09:00:02Z",
            eventSequence: 12,
            acknowledgedAt: "2026-12-10T09:06:00Z",
            acknowledgedByStaffId: "usr_nurse",
            parameters: [{ parameter: "SPO2", value: 85, level: "RED" }],
            sourceVoided: true,
          },
        }),
      );

    vi.stubGlobal("fetch", fetchMock);

    const saved = await monitoringService.recordVitals({
      inpatientId: "inp_seed_001",
      measuredAt: "2026-12-10T09:00:00Z",
      pulseRate: 142,
      spo2: 85,
      consciousnessLevel: "A",
      supplementalOxygen: true,
    });
    expect(saved.vitalsCode).toBe("SH-26-0002");

    const voided = await monitoringService.voidVitals("vit_2", {
      reason: "  Nhập nhầm giường bệnh  ",
    });
    expect(voided.voided).toBe(true);
    const voidBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body));
    expect(voidBody.reason).toBe("Nhập nhầm giường bệnh");

    const unacked = await monitoringService.listUnacknowledgedAlerts();
    expect(unacked).toHaveLength(1);
    expect(unacked[0].sourceVoided).toBe(true);
    expect(unacked[0].parameters[0].value).toBe(85);
    expect(unacked[0].parameters[1].value).toBe(38.4);
    expect(
      formatParameterValue("TEMPERATURE", unacked[0].parameters[1].value),
    ).toBe("38,4 °C");

    const acked = await monitoringService.acknowledgeAlert("alt_1");
    expect(acked.status).toBe("ACKNOWLEDGED");
  });

  it("maps VIT_010 / ALT_001 errors properly", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(
        {
          status: 409,
          success: false,
          errorCode: "VIT_010",
          message: "Phiếu sinh hiệu này đã được hủy trước đó.",
        },
        409,
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      monitoringService.voidVitals("vit_2", { reason: "Lý do hợp lệ" }),
    ).rejects.toMatchObject({
      name: ApiError.name,
      status: 409,
      errorCode: "VIT_010",
    });
  });
});

describe("monitoringService SSE stream", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("parses CLINICAL_ALERT, VITALS_UPDATED, VITALS_VOIDED, ALERT_ACKNOWLEDGED, BED_UPDATED, RESYNC and forwards Last-Event-ID on reconnect", async () => {
    let callCount = 0;
    const seenHeaders: Array<Record<string, string>> = [];
    const received: MonitoringStreamEvent[] = [];

    const fetchMock = vi.fn().mockImplementation(async (_url, init) => {
      callCount += 1;
      seenHeaders.push((init?.headers as Record<string, string>) ?? {});

      if (callCount === 1) {
        return new Response(
          streamFromChunks([
            `id: 41\nevent: ${MONITORING_SSE_EVENTS.CLINICAL_ALERT}\ndata: ${JSON.stringify(
              {
                sequence: 41,
                alertId: "alt_41",
                alertCode: "CB-26-0041",
                severity: "RED",
                vitalsId: "vit_41",
                inpatientId: "inp_seed_001",
                patientCode: "BN-26-9001",
                patientName: "Nguyễn Văn An",
                department: "DEP_INPATIENT",
                room: "302",
                bed: "Bed-302A",
                location: "DEP_INPATIENT · 302 · Bed-302A",
                detectedAt: "2026-12-10T10:00:00Z",
                raisesPriority: true,
                parameters: [
                  { parameter: "SPO2", value: "87", level: "RED" },
                  { parameter: "TEMPERATURE", value: "39.2", level: "RED" },
                ],
              },
            )}\n\n`,
            `event: ${MONITORING_SSE_EVENTS.CLINICAL_ALERT}\ndata: {bad-json\n\n`,
            `event: ${MONITORING_SSE_EVENTS.VITALS_UPDATED}\ndata: ${JSON.stringify(
              {
                vitalsId: "vit_41",
                inpatientId: "inp_seed_001",
                department: "DEP_INPATIENT",
                room: "302",
                bed: "Bed-302A",
                measuredAt: "2026-12-10T10:00:00Z",
                readings: [{ parameter: "SPO2", value: "87", level: "RED" }],
                suppressed: ["PULSE_RATE"],
              },
            )}\n\n`,
          ]),
          { status: 200, headers: { "Content-Type": "text/event-stream" } },
        );
      }

      return new Response(
        streamFromChunks([
          `event: ${MONITORING_SSE_EVENTS.VITALS_VOIDED}\ndata: ${JSON.stringify(
            {
              vitalsId: "vit_41",
              inpatientId: "inp_seed_001",
              department: "DEP_INPATIENT",
              room: "302",
              bed: "Bed-302A",
              voidedAt: "2026-12-10T10:02:00Z",
              alertIds: ["alt_41"],
              current: null,
            },
          )}\n\n`,
          `event: ${MONITORING_SSE_EVENTS.ALERT_ACKNOWLEDGED}\ndata: ${JSON.stringify(
            {
              alertId: "alt_41",
              alertCode: "CB-26-0041",
              department: "DEP_INPATIENT",
              acknowledgedAt: "2026-12-10T10:03:00Z",
              acknowledgedByStaffId: "usr_nurse",
            },
          )}\n\n`,
          `event: ${MONITORING_SSE_EVENTS.BED_UPDATED}\ndata: ${JSON.stringify(
            {
              department: "DEP_INPATIENT",
              card: {
                bedId: "Bed-302A",
                bedLabel: "P.302 - Giường A",
                bedStatus: "OCCUPIED",
                cardStatus: "RED",
                inpatientId: "inp_seed_001",
                patientCode: "BN-26-9001",
                patientName: "Nguyễn Văn An",
                measuredAt: "2026-12-10T10:04:00Z",
                readings: [
                  { parameter: "SPO2", value: 87, level: "RED" },
                  { parameter: "TEMPERATURE", value: "37.2", level: "NORMAL" },
                ],
              },
            },
          )}\n\n`,
          `event: ${MONITORING_SSE_EVENTS.RESYNC}\ndata: ${JSON.stringify({
            reason: "REPLAY_INCOMPLETE",
          })}\n\n`,
        ]),
        { status: 200, headers: { "Content-Type": "text/event-stream" } },
      );
    });

    await new Promise<void>((resolve) => {
      const sub = monitoringService.subscribeAlertEvents({
        fetchImpl: fetchMock as unknown as typeof fetch,
        getAccessToken: () => makeNurseJwt(),
        baseReconnectDelayMs: 5,
        maxReconnectDelayMs: 10,
        onEvent(event) {
          received.push(event);
          if (received.length === 6) {
            sub.close();
            resolve();
          }
        },
      });
    });

    expect(received.map((e) => e.type)).toEqual([
      "CLINICAL_ALERT",
      "VITALS_UPDATED",
      "VITALS_VOIDED",
      "ALERT_ACKNOWLEDGED",
      "BED_UPDATED",
      "RESYNC",
    ]);
    expect(received[4]).toMatchObject({
      type: "BED_UPDATED",
      payload: {
        department: "DEP_INPATIENT",
        card: {
          bedId: "Bed-302A",
          bedStatus: "OCCUPIED",
          cardStatus: "RED",
          readings: [
            { parameter: "SPO2", value: "87", level: "RED" },
            { parameter: "TEMPERATURE", value: "37.2", level: "NORMAL" },
          ],
        },
      },
    });
    expect(seenHeaders[0].Authorization).toContain("Bearer ");
    expect(seenHeaders[1]["Last-Event-ID"]).toBe("41");
    expect(received[0].type).toBe("CLINICAL_ALERT");
    if (received[0].type === "CLINICAL_ALERT") {
      expect(received[0].payload.parameters[0].value).toBe(87);
      expect(received[0].payload.parameters[1].value).toBe(39.2);
    }
  });
});

describe("monitoring validation & snapshot helpers", () => {
  it("validates partial vs complete forms, bounds, BP relationship, decimals and future time", () => {
    const nowMs = Date.parse("2026-12-10T10:00:00.000Z");

    const emptyRes = parseVitalFormAndValidate(
      {
        inpatientId: "inp_1",
        measuredAtLocal: "2026-12-10T09:55:00.000Z",
        values: {},
      },
      null,
      nowMs,
    );
    expect(emptyRes.ok).toBe(false);
    if (!emptyRes.ok) {
      expect(emptyRes.formError).toContain("ít nhất một chỉ số");
    }

    const badBp = parseVitalFormAndValidate(
      {
        inpatientId: "inp_1",
        measuredAtLocal: "2026-12-10T09:55:00.000Z",
        values: {
          SYSTOLIC_BP: "80",
          DIASTOLIC_BP: "90",
          SPO2: "101",
          TEMPERATURE: "37.25",
          PULSE_RATE: "72.5",
        },
      },
      null,
      nowMs,
    );
    expect(badBp.ok).toBe(false);
    if (!badBp.ok) {
      expect(badBp.fieldErrors.SYSTOLIC_BP).toContain("tâm thu phải lớn hơn");
      expect(badBp.fieldErrors.SPO2).toContain("50–100");
      expect(badBp.fieldErrors.TEMPERATURE).toContain("1 chữ số thập phân");
      expect(badBp.fieldErrors.PULSE_RATE).toContain("số nguyên");
    }

    const futureRes = parseVitalFormAndValidate(
      {
        inpatientId: "inp_1",
        measuredAtLocal: "2026-12-10T10:15:00.000Z",
        values: { SPO2: "98" },
      },
      null,
      nowMs,
    );
    expect(futureRes.ok).toBe(false);
    if (!futureRes.ok) {
      expect(futureRes.timeError).toContain("tương lai");
    }

    const partialOk = parseVitalFormAndValidate(
      {
        inpatientId: "inp_1",
        measuredAtLocal: "2026-12-10T09:58:00.000Z",
        values: { TEMPERATURE: "38,5", SPO2: "90" },
        consciousnessLevel: "V",
        supplementalOxygen: true,
      },
      null,
      nowMs,
    );
    expect(partialOk.ok).toBe(true);
    if (partialOk.ok) {
      expect(partialOk.payload.temperature).toBe(38.5);
      expect(partialOk.payload.spo2).toBe(90);
      expect(partialOk.payload.pulseRate).toBeNull();
      expect(partialOk.payload.consciousnessLevel).toBe("V");
      expect(partialOk.payload.supplementalOxygen).toBe(true);
    }
  });

  it("validates void reason bounds, backfill detection, and snapshot mapping", () => {
    expect(validateVoidReason(" abcd ")).toContain("ít nhất 5");
    expect(validateVoidReason("x".repeat(256))).toContain("255");
    expect(validateVoidReason("Nhập nhầm bệnh nhân")).toBeNull();

    const latest = {
      vitalsId: "vit_1",
      vitalsCode: "SH-26-0001",
      inpatientId: "inp_1",
      measuredAt: "2026-12-10T09:00:00Z",
      recordedAt: "2026-12-10T09:01:00Z",
      recordedByStaffId: "usr_1",
      pulseRate: 140,
      temperature: 37.0,
      systolicBp: 120,
      diastolicBp: 80,
      respiratoryRate: 18,
      spo2: 88,
      consciousnessLevel: "A" as const,
      supplementalOxygen: false,
      completeness: "COMPLETE" as const,
      missingParameters: [],
      voided: false,
      voidedAt: null,
      voidedByStaffId: null,
      voidReason: null,
    };

    expect(isBackfillMeasurement("2026-12-10T08:59:00Z", latest)).toBe(true);
    expect(isBackfillMeasurement("2026-12-10T09:01:00Z", latest)).toBe(false);

    const snapshotFromRecord = vitalSignsToSnapshot(latest);
    expect(snapshotFromRecord.status).toBe("red");
    expect(snapshotFromRecord.values.spo2).toBe(88);

    const snapshotFromSse = readingsToSnapshot("2026-12-10T09:10:00Z", [
      { parameter: "PULSE_RATE", value: 112, level: "YELLOW" },
      { parameter: "RESPIRATORY_RATE", value: 22, level: "YELLOW" },
      { parameter: "SPO2", value: 96, level: "NORMAL" },
    ]);
    expect(snapshotFromSse.status).toBe("yellow");
    expect(readingsToSnapshot("2026-12-10T09:10:00Z", []).status).toBe(
      "incomplete",
    );

    const parsedLimits = getParameterLimits([
      { parameter: "TEMPERATURE", unit: "°C", min: "30.0", max: "45.0" },
    ]);
    expect(parsedLimits.TEMPERATURE.min).toBe(30);
    expect(parsedLimits.TEMPERATURE.max).toBe(45);
    expect(
      formatParameterValue(
        "TEMPERATURE",
        "38.4" as unknown as number | null | undefined,
      ),
    ).toBe("38,4 °C");

    const alert = clinicalAlertEventToMedicalAlert({
      sequence: 9,
      alertId: "alt_9",
      alertCode: "CB-26-0009",
      severity: "RED",
      vitalsId: "vit_9",
      inpatientId: "inp_1",
      patientCode: "BN-26-9001",
      patientName: "Nguyễn Văn An",
      department: "DEP_INPATIENT",
      room: "302",
      bed: "Bed-302A",
      location: "DEP_INPATIENT · 302 · Bed-302A",
      detectedAt: "2026-12-10T09:00:02Z",
      raisesPriority: true,
      parameters: [{ parameter: "SPO2", value: 88, level: "RED" }],
    });
    expect(alert.status).toBe("TRIGGERED");
    expect(alert.eventSequence).toBe(9);
    expect(alert.sourceVoided).toBe(false);
  });

  it("refreshes untouched measuredAtLocal to current time on submit while preserving manual backfill edits", () => {
    const staleOpenTabTime = "2026-12-10T08:00:00";
    const submitNow = new Date(2026, 11, 10, 9, 30, 5);

    expect(
      resolveEffectiveMeasuredAtLocal(staleOpenTabTime, false, submitNow),
    ).toBe(toDateTimeLocalValue(submitNow));

    expect(
      resolveEffectiveMeasuredAtLocal("2026-12-10T08:45:00", true, submitNow),
    ).toBe("2026-12-10T08:45:00");

    expect(resolveEffectiveMeasuredAtLocal("", true, submitNow)).toBe("");
  });
});
