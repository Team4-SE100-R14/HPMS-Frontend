import { useEffect, useRef, useState } from "react"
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
  const mountedRef = useRef(true)
  const controllerRef = useRef<AbortController | null>(null)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      controllerRef.current?.abort()
      controllerRef.current = null
    }
  }, [])

  const exportWith = async (
    request: Omit<ExportReportRequest, "format">,
    format: ReportFormat,
  ) => {
    if (exportingFormat !== null) return
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    setExportingFormat(format)
    try {
      const file = await reportService.exportReport(
        code,
        { ...request, format },
        { signal: controller.signal },
      )
      if (!mountedRef.current || controller.signal.aborted) return
      downloadExportedReport(file)
      onExported({ fileName: file.fileName, sha256: file.sha256 })
    } catch (err) {
      if (
        !mountedRef.current ||
        controller.signal.aborted ||
        isAbortError(err)
      ) {
        return
      }
      onExportError(
        formatReportError(
          err,
          "Xuất báo cáo thất bại. Vui lòng thử lại sau.",
        ),
      )
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null
      }
      if (mountedRef.current) {
        setExportingFormat(null)
      }
    }
  }

  return { exportingFormat, exportWith }
}
