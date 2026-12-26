import { describe, expect, it } from "vitest";
import { reconcileFetchedAlerts } from "./useWardMonitoring";
import type { MedicalAlertResponse } from "@/types/monitoring";

function sampleAlert(
  alertId: string,
  severity: "RED" | "YELLOW" = "RED",
  detectedAt = "2026-12-20T09:00:00Z",
): MedicalAlertResponse {
  return {
    alertId,
    alertCode: `CB-${alertId}`,
    severity,
    status: "TRIGGERED",
    vitalsId: `vit-${alertId}`,
    inpatientId: "BA-26-0001",
    patientCode: "BN-26-0001",
    patientName: "Nguyễn Văn A",
    department: "DEP_INPATIENT",
    location: "DEP_INPATIENT · 302 · Bed-302A",
    detectedAt,
    eventSequence: 1,
    acknowledgedAt: null,
    acknowledgedByStaffId: null,
    parameters: [{ parameter: "SPO2", value: 86, level: "RED" }],
    sourceVoided: false,
  };
}

describe("reconcileFetchedAlerts (IF-02)", () => {
  it("preserves a newer SSE alert when an earlier in-flight GET resolves without it", () => {
    const newerSse = sampleAlert("ALT-NEW", "RED", "2026-12-20T09:01:00Z");
    const result = reconcileFetchedAlerts([], {
      fetchStartSeq: 1,
      sseAlerts: new Map([["ALT-NEW", { alert: newerSse, seq: 2 }]]),
      acknowledgedIds: new Map(),
    });

    expect(result.map((a) => a.alertId)).toEqual(["ALT-NEW"]);
  });

  it("does not resurrect an alert that was acknowledged while the GET was in flight", () => {
    const staleAcked = sampleAlert("ALT-OLD", "YELLOW", "2026-12-20T08:55:00Z");
    const stillActive = sampleAlert("ALT-LIVE", "RED", "2026-12-20T09:00:00Z");

    const result = reconcileFetchedAlerts([staleAcked, stillActive], {
      fetchStartSeq: 3,
      sseAlerts: new Map(),
      acknowledgedIds: new Map([["ALT-OLD", 4]]),
    });

    expect(result.map((a) => a.alertId)).toEqual(["ALT-LIVE"]);
  });
});
