import { describe, expect, it } from "vitest";
import { ApiError, ERROR_CODE_MESSAGES } from "@/services/apiError";
import {
  formatBedReleaseReason,
  formatDaysVi,
  formatIntegerVi,
  formatPercentVi,
  formatReportError,
  parseContentDispositionFileName,
  validateReportDateRange,
} from "./reports";

describe("report utilities", () => {
  it("validates date range against hospital today (RPT_001 & RPT_002)", () => {
    expect(validateReportDateRange("2026-12-01", "2026-12-14", "2026-12-14")).toBeNull();
    expect(validateReportDateRange("2026-12-15", "2026-12-14", "2026-12-15")).toBe(
      ERROR_CODE_MESSAGES.RPT_001,
    );
    expect(validateReportDateRange("2026-12-01", "2026-12-15", "2026-12-14")).toBe(
      ERROR_CODE_MESSAGES.RPT_002,
    );
  });

  it("distinguishes null from zero when formatting medical report metrics", () => {
    expect(formatIntegerVi(null)).toBe("—");
    expect(formatIntegerVi(0)).toBe("0");
    expect(formatPercentVi(null)).toBe("—");
    expect(formatPercentVi(0)).toBe("0,0%");
    expect(formatPercentVi(85.5)).toBe("85,5%");
    expect(formatDaysVi(null)).toBe("—");
    expect(formatDaysVi(0)).toBe("0,0 ngày");
    expect(formatDaysVi(4.25)).toBe("4,3 ngày");
  });

  it("translates bed release reasons cleanly", () => {
    expect(formatBedReleaseReason("DISCHARGE")).toBe("Xuất viện");
    expect(formatBedReleaseReason("BED_TRANSFER")).toBe("Chuyển giường");
    expect(formatBedReleaseReason(null)).toBe("—");
  });

  it("extracts filename from Content-Disposition headers safely", () => {
    expect(
      parseContentDispositionFileName(
        'attachment; filename="UC-REPORT-02_20261214.pdf"',
        "fallback.pdf",
      ),
    ).toBe("UC-REPORT-02_20261214.pdf");
    expect(
      parseContentDispositionFileName(
        "attachment; filename*=UTF-8''b%C3%A1o%20c%C3%A1o.xlsx",
        "fallback.xlsx",
      ),
    ).toBe("báo cáo.xlsx");
    expect(parseContentDispositionFileName(null, "fallback.pdf")).toBe(
      "fallback.pdf",
    );
  });

  it("prioritizes Vietnamese ERROR_CODE_MESSAGES for RPT_001 and RPT_002 over English backend messages", () => {
    const rpt001 = new ApiError({
      status: 400,
      errorCode: "RPT_001",
      message: "Start date cannot exceed end date.",
    });
    const rpt002 = new ApiError({
      status: 400,
      errorCode: "RPT_002",
      message: "End date cannot be in the future.",
    });

    expect(formatReportError(rpt001)).toBe(ERROR_CODE_MESSAGES.RPT_001);
    expect(formatReportError(rpt002)).toBe(ERROR_CODE_MESSAGES.RPT_002);
  });
});

