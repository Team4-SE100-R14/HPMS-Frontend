import { useState, type FormEvent } from "react"
import Button from "@/components/ui/Button"
import {
  Activity,
  AlertTriangle,
  Check,
  Clock,
  Eye,
  FileText,
  Search,
  ShieldCheck,
} from "@/components/ui/Icon"
import { Notice } from "@/components/ui/Notice"
import { TextInput } from "@/components/ui/TextInput"
import type { ExaminationHealthRecordResponse } from "@/types/consultation"

type HealthTab = "history" | "encounters"

export interface RecentSignedEncounterSummary {
  encounterId: string
  diagnosisLabel: string
  completedAt: string
}

const SEVERITY_META: Readonly<
  Record<string, { label: string; badgeClass: string }>
> = {
  ANAPHYLAXIS: {
    label: "Sốc phản vệ",
    badgeClass: "bg-critical text-surface",
  },
  SEVERE: {
    label: "Nặng",
    badgeClass: "border border-critical-border bg-critical-bg text-critical",
  },
  MODERATE: {
    label: "Trung bình",
    badgeClass: "bg-warning-bg text-warning",
  },
  MILD: {
    label: "Nhẹ",
    badgeClass: "bg-info-bg text-info",
  },
}

const HISTORY_STATUS_META: Readonly<
  Record<string, { label: string; badgeClass: string }>
> = {
  ONGOING: { label: "Đang mắc", badgeClass: "bg-warning-bg text-warning" },
  PAST: { label: "Tiền sử", badgeClass: "bg-subsurface text-text-secondary" },
  TREATED: { label: "Đã điều trị", badgeClass: "bg-normal-bg text-normal" },
}

export default function PatientHealthRecordPanel({
  healthRecord,
  loading,
  error,
  recentSignedEncounters = [],
  lookupLoading = false,
  lookupError = null,
  onLookupEncounter,
}: {
  healthRecord: ExaminationHealthRecordResponse | null
  loading: boolean
  error: string | null
  recentSignedEncounters?: readonly RecentSignedEncounterSummary[]
  lookupLoading?: boolean
  lookupError?: string | null
  onLookupEncounter: (encounterId: string) => void
}) {
  const [activeTab, setActiveTab] = useState<HealthTab>("history")
  const [encounterIdQuery, setEncounterIdQuery] = useState("")

  if (loading) {
    return (
      <div className="rounded-xl border border-border-subtle bg-canvas p-6 text-sm text-text-muted">
        Đang truy vấn hồ sơ sức khỏe từ hệ thống...
      </div>
    )
  }

  if (error) {
    return <Notice tone="warning">{error}</Notice>
  }

  if (!healthRecord) {
    return (
      <div className="rounded-xl border border-dashed border-border-subtle p-6 text-sm text-text-muted">
        Hồ sơ sức khỏe chỉ hiển thị khi lượt khám đang ở trạng thái Đang khám
        hoặc Chờ kết quả CLS. Bạn vẫn có thể tra cứu phiếu khám đã ký duyệt theo
        mã lượt khám nếu cần.
      </div>
    )
  }

  const allergies = healthRecord.allergies
  const chronicConditions = healthRecord.chronicConditions
  const medicalHistory = healthRecord.medicalHistory
  const historyTotal = chronicConditions.length + medicalHistory.length

  const handleLookupSubmit = (event: FormEvent) => {
    event.preventDefault()
    const clean = encounterIdQuery.trim()
    if (!clean) return
    onLookupEncounter(clean)
  }

  return (
    <div className="space-y-5">
      {allergies.length > 0 ? (
        <div
          role="alert"
          className="rounded-xl border border-critical-border bg-critical-bg p-4 text-critical"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-critical text-surface">
              <AlertTriangle
                aria-hidden="true"
                strokeWidth={1.75}
                className="h-5 w-5"
              />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">
                  Cảnh báo dị ứng thuốc ({allergies.length})
                </span>
                <span className="text-xs font-medium opacity-90">
                  Hệ thống tự động cảnh báo khi kê đơn chứa hoạt chất liên quan
                </span>
              </div>
              <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                {allergies.map((item, idx) => {
                  const meta = SEVERITY_META[item.severity] ?? {
                    label: item.severity,
                    badgeClass: "bg-subsurface text-text-secondary",
                  }
                  return (
                    <div
                      key={`${item.activeIngredient}-${idx}`}
                      className="rounded-lg border border-critical-border/60 bg-surface/90 p-3 text-text-primary"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold text-critical">
                          {item.activeIngredient}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      {item.manifestation && (
                        <div className="mt-1 text-xs text-text-secondary">
                          {item.manifestation}
                        </div>
                      )}
                      {item.recordedDate && (
                        <div className="mt-1 font-mono text-[11px] text-text-muted">
                          Ghi nhận: {item.recordedDate}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-xl border border-normal/20 bg-normal-bg p-4 text-normal">
          <Check aria-hidden="true" strokeWidth={1.75} className="h-5 w-5 shrink-0" />
          <span className="text-sm font-semibold">
            Chưa ghi nhận tiền sử dị ứng thuốc hoặc thực phẩm.
          </span>
        </div>
      )}

      <div className="flex flex-wrap gap-1 border-b border-border-subtle">
        <button
          type="button"
          onClick={() => setActiveTab("history")}
          className={`inline-flex items-center gap-2 rounded-t-lg px-3.5 py-2.5 text-sm font-semibold transition-colors ${
            activeTab === "history"
              ? "border-b-2 border-brand-primary bg-brand-surface text-brand-deep"
              : "text-text-muted hover:bg-subsurface hover:text-text-primary"
          }`}
        >
          <span>Bệnh mạn tính &amp; Tiền sử</span>
          <span
            className={`rounded-full px-2 py-0.5 font-mono text-xs ${
              activeTab === "history"
                ? "bg-brand-primary text-surface"
                : "bg-subsurface text-text-secondary"
            }`}
          >
            {historyTotal}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("encounters")}
          className={`inline-flex items-center gap-2 rounded-t-lg px-3.5 py-2.5 text-sm font-semibold transition-colors ${
            activeTab === "encounters"
              ? "border-b-2 border-brand-primary bg-brand-surface text-brand-deep"
              : "text-text-muted hover:bg-subsurface hover:text-text-primary"
          }`}
        >
          <span>Tra cứu phiếu khám &amp; Phụ lục</span>
          {recentSignedEncounters.length > 0 && (
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-xs ${
                activeTab === "encounters"
                  ? "bg-brand-primary text-surface"
                  : "bg-subsurface text-text-secondary"
              }`}
            >
              {recentSignedEncounters.length}
            </span>
          )}
        </button>
      </div>

      {activeTab === "history" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wide text-text-muted">
            <span>Bệnh mạn tính đã chẩn đoán ({chronicConditions.length})</span>
            <span className="inline-flex items-center gap-1 font-normal normal-case">
              <ShieldCheck
                aria-hidden="true"
                strokeWidth={1.75}
                className="h-3.5 w-3.5 text-brand-deep"
              />
              Hồ sơ {healthRecord.healthRecordId}
            </span>
          </div>

          {chronicConditions.length > 0 ? (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {chronicConditions.map((cond) => (
                <div
                  key={cond.icd10Code}
                  className="rounded-xl border border-border-subtle bg-surface p-3.5"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-brand-surface px-2 py-0.5 font-mono text-xs font-bold text-brand-deep">
                      {cond.icd10Code}
                    </span>
                    <span className="text-sm font-semibold text-text-primary">
                      {cond.diseaseName}
                    </span>
                  </div>
                  <div className="mt-1.5 font-mono text-xs text-text-muted">
                    Chẩn đoán đầu: {cond.firstDiagnosedDate ?? "—"} · Gần nhất:{" "}
                    {cond.lastDiagnosedDate ?? "—"}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-border-subtle p-4 text-center text-sm text-text-muted">
              <Activity
                aria-hidden="true"
                strokeWidth={1.5}
                className="mx-auto mb-1.5 h-5 w-5 opacity-60"
              />
              Chưa ghi nhận bệnh mạn tính từ các lượt khám đã hoàn tất.
            </div>
          )}

          <div className="text-xs font-bold uppercase tracking-wide text-text-muted">
            Tiền sử bệnh lý ghi nhận ({medicalHistory.length})
          </div>
          {medicalHistory.length > 0 ? (
            <ul className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface">
              {medicalHistory.map((item, idx) => {
                const statusMeta = HISTORY_STATUS_META[item.status] ?? {
                  label: item.status,
                  badgeClass: "bg-subsurface text-text-secondary",
                }
                return (
                  <li
                    key={`${item.conditionName}-${idx}`}
                    className="flex flex-wrap items-start justify-between gap-3 p-4"
                  >
                    <div className="flex min-w-0 flex-1 gap-4">
                      <span className="w-24 shrink-0 font-mono text-xs font-semibold text-text-muted">
                        {item.diagnosisDate ?? "—"}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-text-primary">
                          {item.conditionName}
                        </div>
                        {item.description && (
                          <div className="mt-1 text-xs leading-relaxed text-text-muted">
                            {item.description}
                          </div>
                        )}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                    >
                      {statusMeta.label}
                    </span>
                  </li>
                )
              })}
            </ul>
          ) : (
            <div className="rounded-xl border border-dashed border-border-subtle p-5 text-center text-sm text-text-muted">
              Chưa ghi nhận tiền sử bệnh lý trước đó.
            </div>
          )}
        </div>
      )}

      {activeTab === "encounters" && (
        <div className="space-y-4">
          <form
            onSubmit={handleLookupSubmit}
            className="flex flex-wrap items-center gap-2"
          >
            <div className="relative min-w-64 flex-1">
              <Search
                aria-hidden="true"
                strokeWidth={1.75}
                className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-text-muted"
              />
              <TextInput
                value={encounterIdQuery}
                onChange={(event) => setEncounterIdQuery(event.target.value)}
                className="pl-9 font-mono"
                placeholder="Nhập mã lượt khám đã ký (VD: PK-26-0001)..."
              />
            </div>
            <Button
              type="submit"
              variant="secondary"
              disabled={lookupLoading || !encounterIdQuery.trim()}
            >
              <Eye aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" />
              {lookupLoading ? "Đang tải..." : "Xem phiếu & Phụ lục"}
            </Button>
          </form>

          {lookupError && <Notice tone="error">{lookupError}</Notice>}

          {recentSignedEncounters.length > 0 ? (
            <div className="space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wide text-text-muted">
                Phiếu khám vừa ký duyệt trong phiên làm việc
              </div>
              {recentSignedEncounters.map((enc) => (
                <div
                  key={enc.encounterId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface p-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-brand-surface px-2 py-0.5 font-mono text-xs font-bold text-brand-deep">
                        {enc.encounterId}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-xs text-text-muted">
                        <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                        {enc.completedAt}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-text-primary">
                      {enc.diagnosisLabel}
                    </div>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={lookupLoading}
                    onClick={() => onLookupEncounter(enc.encounterId)}
                  >
                    <Eye aria-hidden="true" className="h-4 w-4" />
                    Xem phiếu &amp; Phụ lục
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-border-subtle p-6 text-center text-sm text-text-muted">
              <FileText
                aria-hidden="true"
                strokeWidth={1.5}
                className="mx-auto mb-2 h-6 w-6 opacity-60"
              />
              Nhập mã lượt khám đã ký duyệt của bạn để xem lại thông tin khám,
              kết quả cận lâm sàng và bổ sung phụ lục.
            </div>
          )}
        </div>
      )}
    </div>
  )
}
