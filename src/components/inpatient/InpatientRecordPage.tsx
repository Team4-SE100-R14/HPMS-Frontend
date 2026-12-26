import { useState, type ReactNode } from "react"
import Button from "@/components/ui/Button"
import FieldLabel from "@/components/ui/FieldLabel"
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FileText,
} from "@/components/ui/Icon"
import NamedIcon from "@/components/ui/NamedIcon"
import { PatientIdentityStrip } from "@/components/ui/MaskedPiiBadge"
import type { BedOccupantChange } from "@/hooks/useInpatientCare"
import {
  createIdempotencyKey,
  formatInpatientDateTime,
  NOTE_NARRATIVE_MIN_LENGTH,
  NOTE_TEXT_MAX_LENGTH,
  validateProgressNoteForm,
} from "@/services/inpatientCareService"
import { formatMonitoringDateTime } from "@/services/monitoringService"
import type { UserRole } from "@/types/account"
import type { PaginationMeta } from "@/types/common"
import type {
  BedDetailResponse,
  ProgressNoteResponse,
  RecordProgressNoteRequest,
} from "@/types/inpatient"
import type { VitalSignsResponse } from "@/types/monitoring"
import VitalChart from "./VitalChart"
import {
  bedReadingsToSnapshot,
  canAllocateBed,
  canDischargeInpatient,
  canRecordProgressNote,
  canTransferBed,
  classify,
  formatValue,
  METRICS,
  type RecordVitalSnapshot,
} from "./inpatientVitals"

const TABS = [
  "Diễn biến bệnh",
  "Sinh hiệu",
  "Thông tin nhập viện",
] as const

export type RecordDetailTab = (typeof TABS)[number]

export default function InpatientRecordPage({
  detail,
  detailLoading = false,
  detailError = null,
  occupantChange = null,
  onRetryDetail,
  isWaitingForBed = false,
  progressNotes,
  notesMeta,
  notesLoading = false,
  notesError = null,
  onNotesPageChange,
  onRetryNotes,
  role,
  initialTab = "Diễn biến bệnh",
  vitalSection,
  vitalSnapshot,
  vitalRecords = [],
  backLabel = "← Quay lại Điều trị & giường bệnh",
  onBack,
  onAllocate,
  onTransfer,
  onDischarge,
  onAddNote,
}: {
  detail: BedDetailResponse | null
  detailLoading?: boolean
  detailError?: string | null
  occupantChange?: BedOccupantChange | null
  onRetryDetail?: () => void
  isWaitingForBed?: boolean
  progressNotes: ProgressNoteResponse[]
  notesMeta?: PaginationMeta | null
  notesLoading?: boolean
  notesError?: string | null
  onNotesPageChange?: (nextPage: number) => void
  onRetryNotes?: () => void
  role: UserRole
  initialTab?: RecordDetailTab
  vitalSection?: ReactNode
  vitalSnapshot?: RecordVitalSnapshot
  vitalRecords?: VitalSignsResponse[]
  backLabel?: string
  onBack: () => void
  onAllocate?: () => void
  onTransfer: () => void
  onDischarge: () => void
  onAddNote: (
    payload: RecordProgressNoteRequest,
    idempotencyKey: string,
    targetInpatientId?: string,
  ) => Promise<boolean>
}) {
  const [activeTab, setActiveTab] = useState<RecordDetailTab>(initialTab)
  const [lastInitialTab, setLastInitialTab] = useState(initialTab)
  if (lastInitialTab !== initialTab) {
    setLastInitialTab(initialTab)
    setActiveTab(initialTab)
  }

  const [clinicalNarrative, setClinicalNarrative] = useState("")
  const [assessment, setAssessment] = useState("")
  const [examinationFindings, setExaminationFindings] = useState("")
  const [treatmentAdjustments, setTreatmentAdjustments] = useState("")
  const [draftKey, setDraftKey] = useState(() => createIdempotencyKey())
  const [savingNote, setSavingNote] = useState(false)

  const handleFieldChange =
    (setter: (value: string) => void) =>
    (event: React.ChangeEvent<HTMLTextAreaElement>) => {
      setter(event.target.value)
      setDraftKey(createIdempotencyKey())
    }

  const noteValidation = validateProgressNoteForm({
    clinicalNarrative,
    assessment,
    examinationFindings,
    treatmentAdjustments,
  })

  const effectiveSnapshot =
    vitalSnapshot ?? bedReadingsToSnapshot(detail?.measuredAt, detail?.readings)

  const lockedByOccupantChange = Boolean(occupantChange)
  const underTreatment = Boolean(detail?.inpatientId) && !isWaitingForBed
  const allowAddNote = underTreatment && canRecordProgressNote(role)
  const allowTransfer =
    underTreatment && !lockedByOccupantChange && canTransferBed(role)
  const allowDischarge =
    underTreatment && !lockedByOccupantChange && canDischargeInpatient(role)

  const handleSubmitNote = async () => {
    if (
      lockedByOccupantChange ||
      !detail?.inpatientId ||
      !noteValidation.payload ||
      savingNote
    ) {
      return
    }
    const targetInpatientId = detail.inpatientId
    setSavingNote(true)
    try {
      const ok = await onAddNote(
        noteValidation.payload,
        draftKey,
        targetInpatientId,
      )
      if (ok) {
        setClinicalNarrative("")
        setAssessment("")
        setExaminationFindings("")
        setTreatmentAdjustments("")
        setDraftKey(createIdempotencyKey())
      }
    } finally {
      setSavingNote(false)
    }
  }

  const handleTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return
    event.preventDefault()
    const nextIndex =
      event.key === "ArrowRight"
        ? (index + 1) % TABS.length
        : (index - 1 + TABS.length) % TABS.length
    const nextTab = TABS[nextIndex]
    setActiveTab(nextTab)
    if (typeof document !== "undefined") {
      document.getElementById(`record-tab-${nextTab}`)?.focus()
    }
  }

  const validVitalCount = vitalRecords.filter((item) => !item.voided).length
  const totalNotesCount = notesMeta?.totalElements ?? progressNotes.length

  const tabMeta: Record<
    RecordDetailTab,
    { icon: typeof FileText; count?: number }
  > = {
    "Diễn biến bệnh": {
      icon: FileText,
      count: totalNotesCount > 0 ? totalNotesCount : undefined,
    },
    "Sinh hiệu": {
      icon: Activity,
      count: validVitalCount > 0 ? validVitalCount : undefined,
    },
    "Thông tin nhập viện": {
      icon: ClipboardList,
    },
  }

  return (
    <div>
      <button
        type="button"
        onClick={onBack}
        className="mb-4 inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-semibold text-text-muted transition-colors hover:bg-subsurface hover:text-brand-deep"
      >
        {backLabel}
      </button>

      {occupantChange && (
        <div
          role="alert"
          className="mb-4 flex flex-col gap-3 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="space-y-1">
            <p className="font-bold">
              Giường {detail?.bedLabel || occupantChange.bedId} đã thay đổi bệnh
              nhân
            </p>
            <p className="text-xs leading-5 text-red-700">
              {occupantChange.currentInpatientId
                ? `Giường này hiện thuộc bệnh nhân ${occupantChange.currentPatientName ?? occupantChange.currentInpatientId} (${occupantChange.currentInpatientId}), không còn thuộc bệnh án ${occupantChange.previousInpatientId}. `
                : `Giường này không còn gắn với bệnh án ${occupantChange.previousInpatientId}. `}
              Các thao tác ghi diễn biến, chuyển giường và xuất viện đã bị khóa
              để tránh ghi nhầm sang bệnh án khác.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={onBack}>
            Quay lại sơ đồ giường
          </Button>
        </div>
      )}

      {detailError && (
        <div
          role="alert"
          className="mb-4 flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{detailError}</span>
          {onRetryDetail && (
            <Button variant="secondary" size="sm" onClick={onRetryDetail}>
              Thử lại
            </Button>
          )}
        </div>
      )}

      {detailLoading && !detail ? (
        <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-clinical-sm">
          <div className="h-44 animate-pulse bg-subsurface/60" />
          <div className="h-64 animate-pulse border-t border-border-subtle bg-surface" />
        </div>
      ) : !detail ? (
        <div className="rounded-2xl border border-dashed border-border-strong bg-surface p-10 text-center text-sm text-text-muted">
          Không tìm thấy thông tin chi tiết bệnh án nội trú.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-clinical-sm">
          <div className="flex flex-col justify-between gap-4 p-6 lg:flex-row lg:items-start">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="font-display text-2xl font-extrabold tracking-tight text-text-primary">
                  Bệnh án nội trú {detail.inpatientId ?? "—"}
                </h1>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-inset ${
                    isWaitingForBed
                      ? "bg-amber-50 text-amber-700 ring-amber-200"
                      : detail.inpatientId
                        ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                        : "bg-slate-100 text-slate-600 ring-slate-200"
                  }`}
                >
                  <span
                    className={`size-1.5 rounded-full ${
                      isWaitingForBed
                        ? "bg-amber-500"
                        : detail.inpatientId
                          ? "bg-emerald-500"
                          : "bg-slate-400"
                    }`}
                  />
                  {isWaitingForBed
                    ? "Chờ xếp giường"
                    : detail.inpatientId
                      ? "Đang điều trị"
                      : "Giường trống / Đã trả"}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm">
                <strong className="text-base text-text-primary">
                  {detail.patientName ?? "—"}
                </strong>
                <span className="font-mono font-bold text-brand-deep">
                  {detail.patientCode ?? "—"}
                </span>
                {detail.roomNumber && detail.roomNumber !== "—" && (
                  <span className="text-text-secondary">
                    Phòng {detail.roomNumber}
                  </span>
                )}
              </div>
              {detail.patientCode && (
                <PatientIdentityStrip
                  patientId={detail.patientCode}
                  citizenIdMasked={detail.citizenIdMasked}
                  phoneNumberMasked={detail.phoneNumberMasked}
                  healthInsuranceNumber={detail.healthInsuranceNumber}
                  emergencyContactName={detail.emergencyContactName}
                  emergencyContactPhoneMasked={
                    detail.emergencyContactPhoneMasked
                  }
                  canUnmask={role === "physician" && underTreatment}
                />
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              {isWaitingForBed && onAllocate && canAllocateBed(role) && (
                <Button
                  onClick={onAllocate}
                  className="inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <NamedIcon name="bed" className="size-4" />
                  Xếp giường ngay
                </Button>
              )}
              {!isWaitingForBed && (
                <>
                  <Button
                    variant="secondary"
                    className="inline-flex items-center gap-2 whitespace-nowrap"
                    onClick={onTransfer}
                    disabled={!allowTransfer}
                  >
                    <NamedIcon name="bed" className="size-4" />
                    Chuyển giường
                  </Button>
                  <div className="group relative">
                    <Button
                      onClick={onDischarge}
                      disabled={!allowDischarge}
                      className="whitespace-nowrap"
                    >
                      Xuất viện
                    </Button>
                    {!canDischargeInpatient(role) && (
                      <div className="pointer-events-none absolute right-0 top-12 z-20 w-64 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold leading-5 text-white opacity-0 shadow-xl transition group-hover:opacity-100">
                        Chỉ bác sĩ phụ trách của bệnh án mới được xác nhận xuất
                        viện.
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="grid gap-5 border-t border-border-subtle bg-subsurface/45 px-6 py-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              ["Khoa điều trị", detail.departmentName || detail.departmentCode],
              [
                "Giường bệnh",
                detail.bedId
                  ? `${detail.bedLabel || detail.bedId} (${detail.bedId})`
                  : "Chưa xếp giường",
              ],
              [
                "Bác sĩ phụ trách",
                detail.attendingDoctor?.fullName ?? "Chưa phân công",
              ],
              ["Ngày nhập viện", formatInpatientDateTime(detail.admittedAt)],
              ["Chẩn đoán nhập viện", detail.admissionDiagnosis ?? "—"],
            ].map(([label, value]) => (
              <div key={label}>
                <div className="text-xs font-medium text-text-muted">
                  {label}
                </div>
                <div className="mt-1 text-sm font-bold leading-5 text-text-primary">
                  {value}
                </div>
              </div>
            ))}
          </div>

          {effectiveSnapshot && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle bg-surface px-6 py-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-text-secondary">
                <NamedIcon name="activity" className="size-4 text-brand-deep" />
                <span>
                  Sinh hiệu gần nhất (
                  {formatMonitoringDateTime(effectiveSnapshot.measuredAt)}):
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {METRICS.map((item) => {
                  const val = effectiveSnapshot.values[item.key]
                  const level = classify(item.key, val)
                  const badgeClass =
                    level === "red"
                      ? "border-sptt-red-border bg-sptt-red-bg text-sptt-red"
                      : level === "yellow"
                        ? "border-sptt-yellow-border bg-sptt-yellow-bg text-sptt-yellow"
                        : level === "missing"
                          ? "border-dashed border-sptt-incomplete-border bg-sptt-incomplete-bg text-sptt-incomplete"
                          : "border-emerald-200 bg-emerald-50 text-emerald-700"
                  return (
                    <span
                      key={item.key}
                      className={`rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold ${badgeClass}`}
                    >
                      {item.short}: {formatValue(item.key, val, true)}
                    </span>
                  )
                })}
              </div>
            </div>
          )}

          <div
            className="flex gap-1 overflow-x-auto border-t border-border-subtle bg-subsurface/60 px-4 pt-2.5 sm:px-6"
            role="tablist"
            aria-label="Chi tiết hồ sơ nội trú"
          >
            {TABS.map((tab, index) => {
              const isActive = activeTab === tab
              const meta = tabMeta[tab]
              const TabIcon = meta.icon
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  id={`record-tab-${tab}`}
                  aria-selected={isActive}
                  aria-controls={`record-panel-${tab}`}
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => setActiveTab(tab)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                  className={`relative -mb-px inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-t-xl border px-4 py-2.5 font-heading text-sm font-semibold transition-all duration-150 ${
                    isActive
                      ? "border-border-subtle border-b-surface bg-surface text-brand-deep shadow-[0_-1px_3px_rgba(15,23,42,0.04)]"
                      : "border-transparent text-text-muted hover:bg-surface/60 hover:text-text-primary"
                  }`}
                >
                  <TabIcon
                    aria-hidden="true"
                    className={`h-4 w-4 ${
                      isActive ? "text-brand-primary" : "text-text-muted"
                    }`}
                  />
                  <span>{tab}</span>
                  {meta.count !== undefined && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[11px] font-bold leading-none ${
                        isActive
                          ? "bg-brand-surface text-brand-deep"
                          : "bg-border-subtle/70 text-text-secondary"
                      }`}
                    >
                      {meta.count}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          <div className="border-t border-border-subtle bg-surface p-5 sm:p-6">
            {activeTab === "Diễn biến bệnh" ? (
              <div
                key="tab-progress"
                role="tabpanel"
                id="record-panel-Diễn biến bệnh"
                aria-labelledby="record-tab-Diễn biến bệnh"
                className="animate-tab-panel space-y-6"
              >
                <VitalChart records={vitalRecords} />

                {allowAddNote && (
                  <section className="rounded-xl border border-border-subtle bg-canvas/55 p-5 sm:p-6">
                    <div className="mb-5 flex items-center gap-3">
                      <div className="rounded-lg bg-brand-surface p-2 text-brand-deep">
                        <NamedIcon name="document" />
                      </div>
                      <div>
                        <h2 className="font-heading font-bold text-text-primary">
                          Diễn biến điều trị
                        </h2>
                        <p className="mt-0.5 text-xs text-text-muted">
                          Chỉ bác sĩ phụ trách được ghi nhận.
                        </p>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <FieldLabel htmlFor="progress-note" required>
                          Diễn biến bệnh lâm sàng
                        </FieldLabel>
                        <textarea
                          id="progress-note"
                          value={clinicalNarrative}
                          onChange={handleFieldChange(setClinicalNarrative)}
                          maxLength={NOTE_TEXT_MAX_LENGTH}
                          rows={4}
                          readOnly={lockedByOccupantChange}
                          disabled={savingNote}
                          placeholder="Nhập diễn biến bệnh, triệu chứng lâm sàng và đáp ứng điều trị..."
                          className="w-full resize-none rounded-lg border border-border-strong bg-surface p-3 text-sm leading-6 text-text-primary outline-none placeholder:text-text-muted focus:border-brand-primary focus:ring-3 focus:ring-brand-primary/15"
                        />
                        <div className="mt-1 flex justify-between text-xs text-text-muted">
                          <span
                            className={
                              clinicalNarrative.length > 0 &&
                              noteValidation.errors.clinicalNarrative
                                ? "text-critical"
                                : ""
                            }
                          >
                            Tối thiểu {NOTE_NARRATIVE_MIN_LENGTH} ký tự
                          </span>
                          <span className="font-mono font-semibold tabular-nums">
                            {clinicalNarrative.trim().length} /{" "}
                            {NOTE_TEXT_MAX_LENGTH}
                          </span>
                        </div>
                      </div>

                      <div className="grid gap-4 md:grid-cols-3">
                        <div>
                          <FieldLabel htmlFor="progress-assessment">
                            Nhận định lâm sàng (tùy chọn)
                          </FieldLabel>
                          <textarea
                            id="progress-assessment"
                            value={assessment}
                            onChange={handleFieldChange(setAssessment)}
                            maxLength={NOTE_TEXT_MAX_LENGTH}
                            rows={2}
                            readOnly={lockedByOccupantChange}
                            disabled={savingNote}
                            placeholder="Đánh giá tiến triển..."
                            className="w-full resize-none rounded-lg border border-border-strong bg-surface p-2.5 text-sm text-text-primary outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15"
                          />
                        </div>
                        <div>
                          <FieldLabel htmlFor="progress-findings">
                            Kết quả thăm khám (tùy chọn)
                          </FieldLabel>
                          <textarea
                            id="progress-findings"
                            value={examinationFindings}
                            onChange={handleFieldChange(setExaminationFindings)}
                            maxLength={NOTE_TEXT_MAX_LENGTH}
                            rows={2}
                            readOnly={lockedByOccupantChange}
                            disabled={savingNote}
                            placeholder="Khám phổi, tim mạch, vết mổ..."
                            className="w-full resize-none rounded-lg border border-border-strong bg-surface p-2.5 text-sm text-text-primary outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15"
                          />
                        </div>
                        <div>
                          <FieldLabel htmlFor="progress-adjustments">
                            Điều chỉnh điều trị (tùy chọn)
                          </FieldLabel>
                          <textarea
                            id="progress-adjustments"
                            value={treatmentAdjustments}
                            onChange={handleFieldChange(setTreatmentAdjustments)}
                            maxLength={NOTE_TEXT_MAX_LENGTH}
                            rows={2}
                            readOnly={lockedByOccupantChange}
                            disabled={savingNote}
                            placeholder="Thay đổi thuốc hoặc chế độ theo dõi..."
                            className="w-full resize-none rounded-lg border border-border-strong bg-surface p-2.5 text-sm text-text-primary outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex justify-end">
                      <Button
                        disabled={
                          lockedByOccupantChange ||
                          !noteValidation.payload ||
                          savingNote
                        }
                        onClick={() => void handleSubmitNote()}
                      >
                        {savingNote ? "Đang lưu diễn biến..." : "Lưu diễn biến"}
                      </Button>
                    </div>
                  </section>
                )}

                <section className="rounded-xl border border-border-subtle bg-canvas/40 p-5 sm:p-6">
                  <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-heading font-bold text-text-primary">
                      Lịch sử diễn biến
                    </h2>
                    {notesMeta && (
                      <span className="text-xs font-semibold text-text-muted">
                        Tổng {notesMeta.totalElements} ghi nhận
                      </span>
                    )}
                  </div>

                  {notesError && (
                    <div
                      role="alert"
                      className="mb-4 flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span>{notesError}</span>
                      {onRetryNotes && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={onRetryNotes}
                        >
                          Thử lại
                        </Button>
                      )}
                    </div>
                  )}

                  {notesLoading && progressNotes.length === 0 ? (
                    <div className="space-y-3">
                      {[0, 1].map((item) => (
                        <div
                          key={item}
                          className="h-24 animate-pulse rounded-xl bg-subsurface"
                        />
                      ))}
                    </div>
                  ) : progressNotes.length === 0 ? (
                    <p className="py-6 text-center text-sm text-text-muted">
                      Chưa có diễn biến nào được ghi nhận.
                    </p>
                  ) : (
                    <div className="relative">
                      <div className="absolute bottom-3 left-2.5 top-3 w-px bg-border-subtle" />
                      <div className="space-y-4">
                        {progressNotes.map((item) => (
                          <article
                            className="relative flex gap-4"
                            key={item.noteId}
                          >
                            <div className="relative z-10 mt-1.5 size-5 shrink-0 rounded-full border-4 border-surface bg-brand-primary ring-1 ring-brand-primary/30" />
                            <div className="flex-1 rounded-xl border border-border-subtle bg-surface p-5 shadow-clinical-xs">
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                  <div className="font-mono text-xs font-bold text-brand-deep">
                                    {item.noteId} ·{" "}
                                    {formatInpatientDateTime(item.recordedAt)}
                                  </div>
                                  <div className="mt-1 flex flex-wrap items-center gap-2">
                                    <span className="text-sm font-bold text-text-primary">
                                      {item.doctor?.fullName ??
                                        "Bác sĩ điều trị"}
                                    </span>
                                    <span className="rounded-full bg-normal-bg px-2 py-0.5 text-[11px] font-bold text-normal">
                                      Đã ghi nhận
                                    </span>
                                  </div>
                                </div>
                                <NamedIcon
                                  name="lock"
                                  className="size-4 text-text-muted"
                                />
                              </div>
                              <p className="mt-3 whitespace-pre-line text-sm leading-7 text-text-secondary">
                                {item.clinicalNarrative}
                              </p>
                              {(item.assessment ||
                                item.examinationFindings ||
                                item.treatmentAdjustments) && (
                                <dl className="mt-3 grid gap-2 rounded-lg bg-subsurface/60 p-3 text-xs sm:grid-cols-3">
                                  {item.assessment && (
                                    <div>
                                      <dt className="font-semibold text-text-muted">
                                        Nhận định
                                      </dt>
                                      <dd className="mt-0.5 text-text-secondary">
                                        {item.assessment}
                                      </dd>
                                    </div>
                                  )}
                                  {item.examinationFindings && (
                                    <div>
                                      <dt className="font-semibold text-text-muted">
                                        Thăm khám
                                      </dt>
                                      <dd className="mt-0.5 text-text-secondary">
                                        {item.examinationFindings}
                                      </dd>
                                    </div>
                                  )}
                                  {item.treatmentAdjustments && (
                                    <div>
                                      <dt className="font-semibold text-text-muted">
                                        Điều chỉnh điều trị
                                      </dt>
                                      <dd className="mt-0.5 text-text-secondary">
                                        {item.treatmentAdjustments}
                                      </dd>
                                    </div>
                                  )}
                                </dl>
                              )}
                            </div>
                          </article>
                        ))}
                      </div>
                    </div>
                  )}

                  {notesMeta && notesMeta.totalPages > 1 && onNotesPageChange && (
                    <div className="mt-5 flex items-center justify-between border-t border-border-subtle pt-4 text-xs text-text-secondary">
                      <span>
                        Trang {notesMeta.page + 1} /{" "}
                        {Math.max(1, notesMeta.totalPages)}
                      </span>
                      <div className="flex gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={!notesMeta.hasPrevious || notesLoading}
                          onClick={() =>
                            onNotesPageChange(Math.max(0, notesMeta.page - 1))
                          }
                        >
                          <ChevronLeft className="h-4 w-4" />
                          Trước
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={!notesMeta.hasNext || notesLoading}
                          onClick={() => onNotesPageChange(notesMeta.page + 1)}
                        >
                          Sau
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  )}
                </section>
              </div>
            ) : activeTab === "Sinh hiệu" ? (
              <div
                key="tab-vitals"
                role="tabpanel"
                id="record-panel-Sinh hiệu"
                aria-labelledby="record-tab-Sinh hiệu"
                className="animate-tab-panel"
              >
                {vitalSection ?? (
                  <div className="space-y-6">
                    <VitalChart records={vitalRecords} />
                  </div>
                )}
              </div>
            ) : (
              <section
                key="tab-admission"
                role="tabpanel"
                id="record-panel-Thông tin nhập viện"
                aria-labelledby="record-tab-Thông tin nhập viện"
                className="animate-tab-panel"
              >
                <div className="mb-5">
                  <h2 className="font-heading text-base font-bold text-text-primary">
                    Thông tin nhập viện
                  </h2>
                  <p className="mt-0.5 text-xs text-text-muted">
                    Chi tiết hành chính và điều trị gắn với hồ sơ nội trú hiện
                    tại.
                  </p>
                </div>
                <dl className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    ["Mã bệnh án", detail.inpatientId ?? "—"],
                    ["Mã bệnh nhân", detail.patientCode ?? "—"],
                    [
                      "Khoa điều trị",
                      detail.departmentName || detail.departmentCode,
                    ],
                    [
                      "Phòng / Giường",
                      detail.bedId
                        ? `Phòng ${detail.roomNumber || "—"} · ${detail.bedLabel || detail.bedId}`
                        : "Chưa xếp giường",
                    ],
                    [
                      "Thời điểm nhập viện",
                      formatInpatientDateTime(detail.admittedAt),
                    ],
                    [
                      "Xếp vào giường hiện tại",
                      formatInpatientDateTime(detail.bedOccupiedSince),
                    ],
                    [
                      "Thời gian điều trị",
                      detail.daysInHospital != null
                        ? `${detail.daysInHospital} ngày`
                        : "—",
                    ],
                    [
                      "Bác sĩ phụ trách",
                      detail.attendingDoctor?.fullName ?? "Chưa phân công",
                    ],
                    ["Chẩn đoán nhập viện", detail.admissionDiagnosis ?? "—"],
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      className="rounded-xl border border-border-subtle/80 bg-canvas/55 px-4 py-3.5"
                    >
                      <dt className="text-xs font-medium text-text-muted">
                        {label}
                      </dt>
                      <dd className="mt-1 text-sm font-bold text-text-primary">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
