import type { AuthUser } from "@/types/account"
import { appendAudit } from "@/utils/inpatient"

export type CsvCell = string | number

function escapeCell(cell: CsvCell) {
  const text = String(cell)
  return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** Downloads rows as a UTF-8 (BOM) CSV so Excel opens Vietnamese text correctly. */
export function exportReportCsv(
  filePrefix: string,
  title: string,
  rows: CsvCell[][],
  actor: AuthUser,
): string {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "")
  const fileName = `${filePrefix}_${stamp}.csv`
  const body = [[title], [], ...rows]
    .map((row) => row.map(escapeCell).join(","))
    .join("\r\n")
  const blob = new Blob(["\uFEFF" + body], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  appendAudit(actor, "Xuất báo cáo", `${fileName} · ${rows.length} dòng`)
  return fileName
}

