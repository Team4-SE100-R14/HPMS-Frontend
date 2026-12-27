import { afterEach, describe, expect, it, vi } from "vitest";
import {
  monitoringThresholdService,
  validateMonitoringThresholdsDraft,
  type MonitoringThresholdConfigResponse,
  type ThresholdDraftRow,
} from "./monitoringThresholdService";

const SAMPLE_CONFIG: MonitoringThresholdConfigResponse = {
  parameters: [
    {
      parameterName: "TEMPERATURE",
      unit: "°C",
      physiologicalMin: 30,
      physiologicalMax: 45,
      supportsUpperBound: true,
      redLowMax: 35,
      yellowLowMax: 36,
      yellowHighMin: 38.1,
      redHighMin: 39.1,
      updatedAt: "2026-12-27T14:30:00Z",
    },
    {
      parameterName: "SPO2",
      unit: "%",
      physiologicalMin: 50,
      physiologicalMax: 100,
      supportsUpperBound: false,
      redLowMax: 91,
      yellowLowMax: 93,
      yellowHighMin: null,
      redHighMin: null,
      updatedAt: "2026-12-27T14:30:00Z",
    },
  ],
  yellowParameterCount: 2,
  alertSuppressionMinutes: 15,
};

const VALID_ROWS: ThresholdDraftRow[] = [
  {
    parameterName: "TEMPERATURE",
    unit: "°C",
    physiologicalMin: 30,
    physiologicalMax: 45,
    supportsUpperBound: true,
    redLowMax: "35.0",
    yellowLowMax: "36.0",
    yellowHighMin: "38.1",
    redHighMin: "39.1",
  },
  {
    parameterName: "SPO2",
    unit: "%",
    physiologicalMin: 50,
    physiologicalMax: 100,
    supportsUpperBound: false,
    redLowMax: "91",
    yellowLowMax: "93",
    yellowHighMin: "",
    redHighMin: "",
  },
];

describe("monitoringThresholdService & validator", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("calls GET and PUT /api/v1/admin/monitoring-thresholds", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ status: 200, success: true, data: SAMPLE_CONFIG }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ status: 200, success: true, data: SAMPLE_CONFIG }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const loaded = await monitoringThresholdService.getConfig();
    expect(loaded.parameters).toHaveLength(2);

    const saved = await monitoringThresholdService.updateConfig({
      parameters: [
        {
          parameterName: "SPO2",
          redLowMax: 92,
          yellowLowMax: 94,
          yellowHighMin: null,
          redHighMin: null,
        },
      ],
      yellowParameterCount: 2,
      alertSuppressionMinutes: 20,
    });
    expect(saved.alertSuppressionMinutes).toBe(15);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/v1/admin/monitoring-thresholds",
    );
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      "/api/v1/admin/monitoring-thresholds",
    );
    expect(fetchMock.mock.calls[1]?.[1]?.method).toBe("PUT");
  });

  it("validates threshold ordering, physiological bounds, and policy settings", () => {
    const ok = validateMonitoringThresholdsDraft({
      rows: VALID_ROWS,
      yellowParameterCount: "2",
      alertSuppressionMinutes: "15",
    });
    expect(ok.error).toBeUndefined();
    expect(ok.payload?.parameters[1]).toEqual({
      parameterName: "SPO2",
      redLowMax: 91,
      yellowLowMax: 93,
      yellowHighMin: null,
      redHighMin: null,
    });

    const badOrder = validateMonitoringThresholdsDraft({
      rows: [{ ...VALID_ROWS[0], redLowMax: "36.5", yellowLowMax: "36.0" }],
      yellowParameterCount: "2",
      alertSuppressionMinutes: "15",
    });
    expect(badOrder.error).toContain("Đỏ thấp phải nhỏ hơn");

    const outOfBounds = validateMonitoringThresholdsDraft({
      rows: [{ ...VALID_ROWS[1], redLowMax: "40" }],
      yellowParameterCount: "2",
      alertSuppressionMinutes: "15",
    });
    expect(outOfBounds.error).toContain("ngoài miền sinh lý");

    const badSuppression = validateMonitoringThresholdsDraft({
      rows: VALID_ROWS,
      yellowParameterCount: "2",
      alertSuppressionMinutes: "0",
    });
    expect(badSuppression.error).toContain("Thời gian nén");
  });
});
