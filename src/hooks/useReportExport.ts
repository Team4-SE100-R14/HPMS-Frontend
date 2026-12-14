import { useState } from "react"
import { downloadExportedReport, isAbortError, reportService } from "@/services"
import type {
  ExportedReportFile,
  ExportReportRequest,
  OperationalReportCode,
  ReportFormat,
} from "@/types/analytics"
import { formatReportError } from "@/utils/reports"

export type ReportExportCallback = (
  file: Pick<ExportedReportFile, "fileName" | "sha256">,
) => void

export function useReportExport(
  code: OperationalReportCode,
  onExported: ReportExportCallback,
  onExportError: (message: string) => void,
) {
  const [exportingFormat, setExportingFormat] = useState<ReportFormat | null>(
    null,
  )

  const exportWith = async (
    request: Omit<ExportReportRequest, "format">,
    format: ReportFormat,
  ) => {
    if (exportingFormat !== null) return
    setExportingFormat(format)
    try {
      const file = await reportService.exportReport(code, { ...request, format })
      downloadExportedReport(file)
      onExported({ fileName: file.fileName, sha256: file.sha256 })
    } catch (err) {
      if (!isAbortError(err)) {
        onExportError(
          formatReportError(
            err,
            "Xuất báo cáo thất bại. Vui lòng thử lại sau.",
          ),
        )
      }
    } finally {
      setExportingFormat(null)
    }
  }

  return { exportingFormat, exportWith }
}

