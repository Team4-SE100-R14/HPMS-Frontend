import type { ISODateTimeString } from "@/types/common";
import { httpClient } from "./httpClient";

const BASE = "/v1/admin/monitoring-thresholds";

export type VitalThresholdParameterName =
  | "TEMPERATURE"
  | "SYSTOLIC_BP"
  | "DIASTOLIC_BP"
  | "PULSE_RATE"
  | "RESPIRATORY_RATE"
  | "SPO2";

export interface ParameterThresholdItem {
  parameterName: VitalThresholdParameterName | string;
  unit: string;
  physiologicalMin: number;
  physiologicalMax: number;
  supportsUpperBound: boolean;
  redLowMax: number | null;
  yellowLowMax: number | null;
  yellowHighMin: number | null;
  redHighMin: number | null;
  updatedAt: ISODateTimeString | null;
}

export interface MonitoringThresholdConfigResponse {
  parameters: ParameterThresholdItem[];
  yellowParameterCount: number;
  alertSuppressionMinutes: number;
}

export interface ParameterThresholdUpdateInput {
  parameterName: string;
  redLowMax: number | null;
  yellowLowMax: number | null;
  yellowHighMin: number | null;
  redHighMin: number | null;
}

export interface UpdateMonitoringThresholdsRequest {
  parameters: ParameterThresholdUpdateInput[];
  yellowParameterCount: number;
  alertSuppressionMinutes: number;
}

export const VITAL_PARAMETER_LABELS: Readonly<Record<string, string>> = {
  TEMPERATURE: "Nhiệt độ",
  SYSTOLIC_BP: "Huyết áp tâm thu",
  DIASTOLIC_BP: "Huyết áp tâm trương",
  PULSE_RATE: "Mạch",
  RESPIRATORY_RATE: "Nhịp thở",
  SPO2: "SpO2",
};

export interface ThresholdDraftRow {
  parameterName: string;
  unit: string;
  physiologicalMin: number;
  physiologicalMax: number;
  supportsUpperBound: boolean;
  redLowMax: string;
  yellowLowMax: string;
  yellowHighMin: string;
  redHighMin: string;
}

function parseFinite(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : Number.NaN;
}

export function validateMonitoringThresholdsDraft(draft: {
  rows: readonly ThresholdDraftRow[];
  yellowParameterCount: string;
  alertSuppressionMinutes: string;
}): { payload?: UpdateMonitoringThresholdsRequest; error?: string } {
  const yellowCount = parseFinite(draft.yellowParameterCount);
  if (
    yellowCount === null ||
    Number.isNaN(yellowCount) ||
    !Number.isInteger(yellowCount) ||
    yellowCount < 1 ||
    yellowCount > 6
  ) {
    return {
      error: "Số chỉ số mức Vàng kích hoạt cảnh báo phải là số nguyên từ 1 đến 6.",
    };
  }

  const suppression = parseFinite(draft.alertSuppressionMinutes);
  if (
    suppression === null ||
    Number.isNaN(suppression) ||
    !Number.isInteger(suppression) ||
    suppression < 1 ||
    suppression > 1440
  ) {
    return {
      error: "Thời gian nén cảnh báo lặp phải là số nguyên từ 1 đến 1440 phút.",
    };
  }

  const parameters: ParameterThresholdUpdateInput[] = [];
  for (const row of draft.rows) {
    const label = VITAL_PARAMETER_LABELS[row.parameterName] ?? row.parameterName;
    const redLow = parseFinite(row.redLowMax);
    const yellowLow = parseFinite(row.yellowLowMax);
    const yellowHigh = row.supportsUpperBound
      ? parseFinite(row.yellowHighMin)
      : null;
    const redHigh = row.supportsUpperBound ? parseFinite(row.redHighMin) : null;

    if (
      redLow === null ||
      yellowLow === null ||
      Number.isNaN(redLow) ||
      Number.isNaN(yellowLow)
    ) {
      return {
        error: `${label}: cần nhập số hợp lệ cho ngưỡng Đỏ thấp và Vàng thấp.`,
      };
    }

    if (
      row.supportsUpperBound &&
      (yellowHigh === null ||
        redHigh === null ||
        Number.isNaN(yellowHigh) ||
        Number.isNaN(redHigh))
    ) {
      return {
        error: `${label}: cần nhập số hợp lệ cho ngưỡng Vàng cao và Đỏ cao.`,
      };
    }

    const bounds = [redLow, yellowLow, yellowHigh, redHigh].filter(
      (v): v is number => v !== null,
    );
    for (const bound of bounds) {
      if (bound < row.physiologicalMin || bound > row.physiologicalMax) {
        return {
          error: `${label}: giá trị ${bound} nằm ngoài miền sinh lý ${row.physiologicalMin} – ${row.physiologicalMax} ${row.unit}.`,
        };
      }
    }

    if (redLow >= yellowLow) {
      return {
        error: `${label}: ngưỡng Đỏ thấp phải nhỏ hơn ngưỡng Vàng thấp.`,
      };
    }
    if (yellowHigh !== null && yellowLow >= yellowHigh) {
      return {
        error: `${label}: ngưỡng Vàng thấp phải nhỏ hơn ngưỡng Vàng cao.`,
      };
    }
    if (yellowHigh !== null && redHigh !== null && yellowHigh >= redHigh) {
      return {
        error: `${label}: ngưỡng Vàng cao phải nhỏ hơn ngưỡng Đỏ cao.`,
      };
    }

    parameters.push({
      parameterName: row.parameterName,
      redLowMax: redLow,
      yellowLowMax: yellowLow,
      yellowHighMin: yellowHigh,
      redHighMin: redHigh,
    });
  }

  return {
    payload: {
      parameters,
      yellowParameterCount: yellowCount,
      alertSuppressionMinutes: suppression,
    },
  };
}

export const monitoringThresholdService = {
  getConfig(options?: {
    signal?: AbortSignal;
  }): Promise<MonitoringThresholdConfigResponse> {
    return httpClient.get<MonitoringThresholdConfigResponse>(BASE, {
      signal: options?.signal,
    });
  },

  updateConfig(
    payload: UpdateMonitoringThresholdsRequest,
  ): Promise<MonitoringThresholdConfigResponse> {
    return httpClient.put<MonitoringThresholdConfigResponse>(BASE, payload);
  },
};

export default monitoringThresholdService;
