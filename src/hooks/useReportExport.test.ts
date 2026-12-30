// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as services from "@/services";
import { useReportExport } from "./useReportExport";

describe("useReportExport", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exports report, triggers download, and invokes onExported callback", async () => {
    const mockFile = {
      blob: new Blob(["pdf-bytes"], { type: "application/pdf" }),
      fileName: "RPT-01.pdf",
      sha256: "abc123",
      contentType: "application/pdf",
    };
    vi.spyOn(services.reportService, "exportReport").mockResolvedValue(
      mockFile,
    );
    const downloadSpy = vi
      .spyOn(services, "downloadExportedReport")
      .mockImplementation(() => {});
    const onExported = vi.fn();
    const onExportError = vi.fn();

    const { result } = renderHook(() =>
      useReportExport("UC-REPORT-01A", onExported, onExportError),
    );

    expect(result.current.exportingFormat).toBeNull();

    await act(async () => {
      await result.current.exportWith({ from: "2026-12-01" }, "PDF");
    });

    expect(downloadSpy).toHaveBeenCalledWith(mockFile);
    expect(onExported).toHaveBeenCalledWith({
      fileName: "RPT-01.pdf",
      sha256: "abc123",
    });
    expect(onExportError).not.toHaveBeenCalled();
    expect(result.current.exportingFormat).toBeNull();
  });

  it("calls onExportError and resets exportingFormat when export fails", async () => {
    vi.spyOn(services.reportService, "exportReport").mockRejectedValue(
      new Error("Server error"),
    );
    const onExported = vi.fn();
    const onExportError = vi.fn();

    const { result } = renderHook(() =>
      useReportExport("UC-REPORT-01B", onExported, onExportError),
    );

    await act(async () => {
      await result.current.exportWith({}, "XLSX");
    });

    expect(onExported).not.toHaveBeenCalled();
    expect(onExportError).toHaveBeenCalledTimes(1);
    expect(result.current.exportingFormat).toBeNull();
  });
});
