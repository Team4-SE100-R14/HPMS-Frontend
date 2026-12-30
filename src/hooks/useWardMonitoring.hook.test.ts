// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/services/apiError";
import {
  monitoringService,
  type SubscribeAlertEventsOptions,
} from "@/services/monitoringService";
import type {
  AdmittedPatientResponse,
  InpatientVitalsContextResponse,
  MedicalAlertResponse,
  VitalSignsResponse,
} from "@/types/monitoring";
import {
  resolveSelectedInpatient,
  useWardMonitoring,
} from "./useWardMonitoring";

function makePatient(
  inpatientId = "BA-26-0001",
): AdmittedPatientResponse {
  return {
    inpatientId,
    patientCode: "BN-26-0001",
    patientFullName: "Nguyễn Văn A",
    departmentCode: "DEP_INPATIENT",
    roomNumber: "305",
    bedId: "Bed-305B",
    admittedAt: "2026-12-29T08:00:00Z",
    latestMeasuredAt: "2026-12-30T08:00:00Z",
    latestReadings: [{ parameter: "SPO2", value: 98, level: "NORMAL" }],
  };
}

function makeVital(
  overrides: Partial<VitalSignsResponse> = {},
): VitalSignsResponse {
  return {
    vitalsId: "SH-26-0001",
    vitalsCode: "SH-26-0001",
    inpatientId: "BA-26-0001",
    measuredAt: "2026-12-30T08:00:00Z",
    recordedAt: "2026-12-30T08:01:00Z",
    recordedByStaffId: "stf_nurse_001",
    pulseRate: 78,
    temperature: 36.8,
    systolicBp: 120,
    diastolicBp: 78,
    respiratoryRate: 16,
    spo2: 98,
    consciousnessLevel: "A",
    supplementalOxygen: false,
    completeness: "COMPLETE",
    missingParameters: [],
    voided: false,
    voidedAt: null,
    voidedByStaffId: null,
    voidReason: null,
    ...overrides,
  };
}

function makeContext(
  inpatientId = "BA-26-0001",
): InpatientVitalsContextResponse {
  return {
    inpatientId,
    patientCode: "BN-26-0001",
    patientFullName: "Nguyễn Văn A",
    departmentCode: "DEP_INPATIENT",
    roomNumber: "305",
    bedId: "Bed-305B",
    admittedAt: "2026-12-29T08:00:00Z",
    limits: [],
    latestVitals: makeVital({ inpatientId }),
    latestReadings: [{ parameter: "SPO2", value: 98, level: "NORMAL" }],
  };
}

function makeAlert(
  overrides: Partial<MedicalAlertResponse> = {},
): MedicalAlertResponse {
  return {
    alertId: "ALT-1",
    alertCode: "CB-26-0001",
    severity: "YELLOW",
    status: "TRIGGERED",
    vitalsId: "SH-26-0001",
    inpatientId: "BA-26-0001",
    patientCode: "BN-26-0001",
    patientName: "Nguyễn Văn A",
    department: "DEP_INPATIENT",
    location: "DEP_INPATIENT · 305 · Bed-305B",
    detectedAt: "2026-12-30T08:05:00Z",
    eventSequence: 1,
    acknowledgedAt: null,
    acknowledgedByStaffId: null,
    parameters: [{ parameter: "TEMPERATURE", value: 38.5, level: "YELLOW" }],
    sourceVoided: false,
    ...overrides,
  };
}

describe("useWardMonitoring hook lifecycle & SSE", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("resolves selected inpatient from list or fallback context", () => {
    const ctx = makeContext("BA-26-0099");
    expect(resolveSelectedInpatient([], null, ctx)).toBeNull();
    expect(resolveSelectedInpatient([], "BA-26-0099", ctx)?.patientCode).toBe(
      "BN-26-0001",
    );
  });

  it("returns read-only ward status when disabled", () => {
    const subSpy = vi.spyOn(monitoringService, "subscribeAlertEvents");
    const { result } = renderHook(() =>
      useWardMonitoring({ enabled: false, soundEnabled: false }),
    );
    expect(result.current.wardStatus.connectionLabel).toBe("Chế độ chỉ đọc");
    expect(subSpy).not.toHaveBeenCalled();
  });

  it("loads ward data, handles all SSE events, and executes vitals/void/ack actions", async () => {
    const captured: { current?: SubscribeAlertEventsOptions } = {};
    const closeSpy = vi.fn();
    vi.spyOn(monitoringService, "subscribeAlertEvents").mockImplementation(
      (h) => {
        captured.current = h;
        return { close: closeSpy, getLastEventId: () => "evt-99" };
      },
    );

    const p1 = makePatient("BA-26-0001");
    const p2 = makePatient("BA-26-0002");
    vi.spyOn(monitoringService, "listAdmittedPatients").mockResolvedValue([
      p1,
      p2,
    ]);
    vi.spyOn(monitoringService, "listUnacknowledgedAlerts").mockResolvedValue([
      makeAlert(),
    ]);
    vi.spyOn(monitoringService, "getVitalsContext").mockResolvedValue(
      makeContext("BA-26-0001"),
    );
    vi.spyOn(monitoringService, "getVitalsHistory").mockResolvedValue({
      items: [makeVital()],
      meta: { page: 0, size: 10, totalElements: 1, totalPages: 1 },
    });

    const onToast = vi.fn();
    const onBedUpdated = vi.fn();
    const onVitalsUpdated = vi.fn();
    const onVitalsVoided = vi.fn();
    const onResync = vi.fn();

    const { result, rerender, unmount } = renderHook(
      ({ scopeKey }) =>
        useWardMonitoring({
          enabled: true,
          soundEnabled: false,
          scopeKey,
          onToast,
          onBedUpdated,
          onVitalsUpdated,
          onVitalsVoided,
          onResync,
        }),
      { initialProps: { scopeKey: "DEP_INPATIENT" } },
    );

    await waitFor(() => {
      expect(result.current.inpatientsLoading).toBe(false);
      expect(result.current.alertsLoading).toBe(false);
      expect(result.current.context?.inpatientId).toBe("BA-26-0001");
    });

    // SSE state transitions & 403 toast
    act(() => {
      captured.current?.onStateChange?.("reconnecting");
      captured.current?.onStateChange?.("open");
      captured.current?.onError?.(
        new ApiError({ status: 403, errorCode: "SYS_009", message: "Forbidden" }),
      );
    });
    expect(result.current.wardStatus.connectionLabel).toBe(
      "Đang kết nối trực tiếp",
    );
    expect(onResync).toHaveBeenCalled();
    expect(onToast).toHaveBeenCalledWith(
      expect.stringContaining("chưa được phân công khoa phòng"),
      "error",
    );

    // SSE CLINICAL_ALERT (RED)
    act(() => {
      captured.current?.onEvent({
        type: "CLINICAL_ALERT",
        id: "evt-100",
        payload: {
          sequence: 2,
          alertId: "ALT-RED",
          alertCode: "CB-26-0002",
          severity: "RED",
          vitalsId: "SH-26-0002",
          inpatientId: "BA-26-0001",
          patientCode: "BN-26-0001",
          patientName: "Nguyễn Văn A",
          department: "DEP_INPATIENT",
          room: "305",
          bed: "Bed-305B",
          location: "DEP_INPATIENT · 305 · Bed-305B",
          detectedAt: "2026-12-30T08:10:00Z",
          raisesPriority: true,
          parameters: [{ parameter: "SPO2", value: 87, level: "RED" }],
        },
      });
    });
    expect(result.current.alerts[0]?.alertId).toBe("ALT-RED");
    expect(result.current.wardStatus.bellShake).toBe(true);

    // Dismiss banner
    act(() => {
      result.current.dismissBanner("ALT-RED");
    });
    expect(
      result.current.visibleBanners.some((b) => b.alertId === "ALT-RED"),
    ).toBe(false);

    // SSE VITALS_UPDATED with suppressed notice
    act(() => {
      captured.current?.onEvent({
        type: "VITALS_UPDATED",
        payload: {
          vitalsId: "SH-26-0003",
          inpatientId: "BA-26-0001",
          department: "DEP_INPATIENT",
          room: "305",
          bed: "Bed-305B",
          measuredAt: "2026-12-30T08:15:00Z",
          readings: [{ parameter: "SPO2", value: 86, level: "RED" }],
          suppressed: ["SPO2"],
        },
      });
    });
    expect(onVitalsUpdated).toHaveBeenCalledTimes(1);
    expect(result.current.suppressedNotice?.parameters).toEqual(["SPO2"]);

    // SSE VITALS_VOIDED marks affected alert sourceVoided
    act(() => {
      captured.current?.onEvent({
        type: "VITALS_VOIDED",
        payload: {
          vitalsId: "SH-26-0003",
          inpatientId: "BA-26-0001",
          department: "DEP_INPATIENT",
          room: "305",
          bed: "Bed-305B",
          voidedAt: "2026-12-30T08:16:00Z",
          alertIds: ["ALT-RED"],
          current: null,
        },
      });
    });
    expect(onVitalsVoided).toHaveBeenCalledTimes(1);
    expect(
      result.current.alerts.find((a) => a.alertId === "ALT-RED")?.sourceVoided,
    ).toBe(true);

    // SSE BED_UPDATED & RESYNC
    act(() => {
      captured.current?.onEvent({
        type: "BED_UPDATED",
        payload: {
          department: "DEP_INPATIENT",
          card: {
            bedId: "Bed-305B",
            bedLabel: "305B",
            bedStatus: "OCCUPIED",
            cardStatus: "STABLE",
            inpatientId: "BA-26-0001",
            patientCode: "BN-26-0001",
            patientName: "Nguyễn Văn A",
            measuredAt: null,
            readings: [],
          },
        },
      });
      captured.current?.onEvent({ type: "RESYNC", payload: { reason: "gap" } });
    });
    expect(onBedUpdated).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(onToast).toHaveBeenCalledWith(
        expect.stringContaining("Đã đồng bộ lại cảnh báo"),
        "info",
      );
    });

    // SSE ALERT_ACKNOWLEDGED removes alert
    act(() => {
      captured.current?.onEvent({
        type: "ALERT_ACKNOWLEDGED",
        payload: {
          alertId: "ALT-1",
          alertCode: "CB-26-0001",
          department: "DEP_INPATIENT",
          acknowledgedAt: "2026-12-30T08:20:00Z",
          acknowledgedByStaffId: "stf_doc_1",
        },
      });
    });
    expect(result.current.alerts.some((a) => a.alertId === "ALT-1")).toBe(
      false,
    );

    // Submit vitals, void vitals, acknowledge alert, includeVoided & page change
    vi.spyOn(monitoringService, "recordVitals").mockResolvedValue(
      makeVital({ vitalsId: "SH-NEW" }),
    );
    vi.spyOn(monitoringService, "voidVitals").mockResolvedValue(
      makeVital({ vitalsId: "SH-NEW", voided: true, voidReason: "Nhập nhầm" }),
    );
    vi.spyOn(monitoringService, "acknowledgeAlert").mockResolvedValue(
      makeAlert({ alertId: "ALT-RED", status: "ACKNOWLEDGED" }),
    );

    act(() => {
      result.current.setHistoryPage(1);
      result.current.setIncludeVoided(true);
    });
    await act(async () => {
      await result.current.submitVitals({
        inpatientId: "BA-26-0001",
        measuredAt: "2026-12-30T08:25:00Z",
        spo2: 98,
      });
      await result.current.submitVoidVitals("SH-NEW", "Nhập nhầm");
      await result.current.submitAcknowledgeAlert("ALT-RED");
      await result.current.refreshAll();
    });
    expect(result.current.alerts.some((a) => a.alertId === "ALT-RED")).toBe(
      false,
    );

    // Select another inpatient & scope change
    act(() => {
      result.current.selectInpatient("BA-26-0002");
    });
    expect(result.current.selectedInpatientId).toBe("BA-26-0002");

    rerender({ scopeKey: "DEP_EMERGENCY" });
    await waitFor(() => {
      expect(result.current.inpatientsLoading).toBe(false);
    });

    unmount();
    expect(closeSpy).toHaveBeenCalled();
  });
});
