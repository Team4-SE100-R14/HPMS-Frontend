import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { MonitoringThresholdConfigResponse } from "@/services/monitoringThresholdService";
import MonitoringThresholdPanel from "./MonitoringThresholdPanel";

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

describe("MonitoringThresholdPanel", () => {
  it("renders SPTT threshold table, policy inputs, SpO2 upper-bound badge, and save button", () => {
    const html = renderToStaticMarkup(
      <MonitoringThresholdPanel initialConfig={SAMPLE_CONFIG} />,
    );

    expect(html).toContain("Ngưỡng cảnh báo sinh hiệu (SPTT)");
    expect(html).toContain("Nhiệt độ");
    expect(html).toContain("SpO2");
    expect(html).toContain("Không áp dụng");
    expect(html).toContain("Lưu cấu hình ngưỡng");
    expect(html).toContain('value="15"');
    expect(html).toContain('value="38.1"');
  });
});
