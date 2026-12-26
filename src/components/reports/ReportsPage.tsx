import { useState } from "react"
import { useToast } from "@/components/ui/useToast"
import type { AuthUser } from "@/types/account"
import type { ExportedReportFile } from "@/types/analytics"
import AiReportPanel from "./AiReportPanel"
import BedCapacityReport from "./BedCapacityReport"
import IcdPatternReport from "./IcdPatternReport"
import MedicationSafetyReport from "./MedicationSafetyReport"
import PatientVolumeReport from "./PatientVolumeReport"
import VitalTrendReport from "./VitalTrendReport"

const REPORT_ITEMS = [
  { id: "rpt01", label: "Lượng bệnh nhân" },
  { id: "rpt02", label: "Công suất giường" },
  { id: "rpt03", label: "Bệnh tật ICD-10" },
  { id: "rpt04", label: "Xu hướng sinh hiệu" },
  { id: "rpt06", label: "An toàn dùng thuốc" },
  { id: "rpt07", label: "Báo cáo AI" },
] as const

export type ReportId = (typeof REPORT_ITEMS)[number]["id"]

export type ReportExportSuccess = Pick<ExportedReportFile, "fileName" | "sha256">

export default function ReportsPage({
  user,
  activeReport,
  onSelectReport,
  hideTabs = false,
}: {
  user: AuthUser
  activeReport?: ReportId
  onSelectReport?: (id: ReportId) => void
  hideTabs?: boolean
}) {
  const [internalActive, setInternalActive] = useState<ReportId>(
    user.role === "physician" ? "rpt04" : "rpt01",
  )
  const active = activeReport ?? internalActive
  const [visitedReports, setVisitedReports] = useState<ReadonlySet<ReportId>>(
    () => new Set<ReportId>([active]),
  )
  const effectiveVisited = visitedReports.has(active)
    ? visitedReports
    : new Set<ReportId>([...visitedReports, active])
  const setActive = (id: ReportId) => {
    setVisitedReports((prev) => {
      if (prev.has(id)) return prev
      const next = new Set(prev)
      next.add(id)
      return next
    })
    if (onSelectReport) {
      onSelectReport(id)
    } else {
      setInternalActive(id)
    }
  }
  const { show, node } = useToast()

  const onExported = ({ fileName, sha256 }: ReportExportSuccess) => {
    const hashNote = sha256 ? ` · SHA-256: ${sha256.slice(0, 12)}...` : ""
    show(
      `Đã tải tệp ${fileName}${hashNote}. Bản ghi xuất báo cáo đã được lưu vào Nhật ký kiểm toán.`,
      "success",
    )
  }

  const onExportError = (message: string) => show(message, "error")

  return (
    <div>
      {!hideTabs && (
        <div
          className="mb-6 flex gap-2 overflow-x-auto"
          role="tablist"
          aria-label="Danh mục báo cáo"
        >
          {REPORT_ITEMS.filter((report) => {
            if (report.id === "rpt04") return user.role === "physician"
            if (
              report.id === "rpt01" ||
              report.id === "rpt02" ||
              report.id === "rpt07"
            ) {
              return user.role === "admin"
            }
            return true
          }).map((report) => (
            <button
              key={report.id}
              type="button"
              role="tab"
              aria-selected={active === report.id}
              onClick={() => setActive(report.id)}
              className={`shrink-0 cursor-pointer rounded-lg border px-3.5 py-2 text-left transition-colors duration-150 ${
                active === report.id
                  ? "border-brand-primary bg-brand-surface text-brand-deep"
                  : "border-border-strong bg-surface text-text-secondary hover:bg-subsurface"
              }`}
            >
              <span className="block font-heading text-xs font-bold">
                {report.label}
              </span>
            </button>
          ))}
        </div>
      )}

      {effectiveVisited.has("rpt01") && (
        <div
          className={active === "rpt01" ? "animate-fade-in" : "hidden"}
          aria-hidden={active !== "rpt01"}
        >
          <PatientVolumeReport
            onExported={onExported}
            onExportError={onExportError}
          />
        </div>
      )}
      {effectiveVisited.has("rpt02") && (
        <div
          className={active === "rpt02" ? "animate-fade-in" : "hidden"}
          aria-hidden={active !== "rpt02"}
        >
          <BedCapacityReport
            onExported={onExported}
            onExportError={onExportError}
          />
        </div>
      )}
      {effectiveVisited.has("rpt03") && (
        <div
          className={active === "rpt03" ? "animate-fade-in" : "hidden"}
          aria-hidden={active !== "rpt03"}
        >
          <IcdPatternReport
            onExported={onExported}
            onExportError={onExportError}
          />
        </div>
      )}
      {effectiveVisited.has("rpt04") && user.role === "physician" && (
        <div
          className={active === "rpt04" ? "animate-fade-in" : "hidden"}
          aria-hidden={active !== "rpt04"}
        >
          <VitalTrendReport
            onExported={onExported}
            onExportError={onExportError}
          />
        </div>
      )}
      {effectiveVisited.has("rpt06") && (
        <div
          className={active === "rpt06" ? "animate-fade-in" : "hidden"}
          aria-hidden={active !== "rpt06"}
        >
          <MedicationSafetyReport
            user={user}
            onExported={onExported}
            onExportError={onExportError}
          />
        </div>
      )}
      {effectiveVisited.has("rpt07") && user.role === "admin" && (
        <div
          className={active === "rpt07" ? "animate-fade-in" : "hidden"}
          aria-hidden={active !== "rpt07"}
        >
          <AiReportPanel user={user} onNotify={show} />
        </div>
      )}
      {node}
    </div>
  )
}
