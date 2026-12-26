import { useState, type ReactNode } from "react"
import Button from "@/components/ui/Button"
import FieldLabel from "@/components/ui/FieldLabel"
import { ChevronLeft, ChevronRight } from "@/components/ui/Icon"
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
  backLabel = "← Quay lại Nội trú & giường bệnh",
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

  return (
    <div>
      <button
        type="button"
        onClick={onBack}
        className="mb-4 cursor-pointer text-sm font-semibold text-slate-500 hover:text-cyan-700"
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
        <div className="space-y-4">
          <div className="h-44 animate-pulse rounded-xl bg-white" />
          <div className="h-64 animate-pulse rounded-xl bg-white" />
        </div>
      ) : !detail ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          Không tìm thấy thông tin chi tiết bệnh án nội trú.
        </div>
      ) : (
        <>
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col justify-between gap-5 p-6 lg:flex-row lg:items-start">
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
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
                <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                  <strong className="text-base text-slate-900">
                    {detail.patientName ?? "—"}
                  </strong>
                  <span className="font-mono font-bold text-cyan-700">
                    {detail.patientCode ?? "—"}
                  </span>
                  {detail.roomNumber && detail.roomNumber !== "—" && (
                    <span className="text-slate-600">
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

              <div className="flex flex-wrap gap-3">
                {isWaitingForBed && onAllocate && canAllocateBed(role) && (
                  <Button onClick={onAllocate} className="inline-flex items-center gap-2">
                    <NamedIcon name="bed" className="size-5" />
                    Xếp giường ngay
                  </Button>
                )}
                {!isWaitingForBed && (
                  <>
                    <Button
                      variant="secondary"
                      className="inline-flex items-center gap-2"
                      onClick={onTransfer}
                      disabled={!allowTransfer}
                    >
                      <NamedIcon name="bed" className="size-5" />
                      Chuyển giường
                    </Button>
                    <div className="group relative">
                      <Button onClick={onDischarge} disabled={!allowDischarge}>
                        Xuất viện
                      </Button>
                      {!canDischargeInpatient(role) && (
                        <div className="pointer-events-none absolute right-0 top-12 z-20 w-64 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold leading-5 text-white opacity-0 shadow-xl transition group-hover:opacity-100">
                          Chỉ bác sĩ phụ trách của bệnh án mới được xác nhận xuất viện.
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="grid gap-5 border-t border-slate-100 bg-slate-50/60 px-6 py-4 sm:grid-cols-2 lg:grid-cols-5">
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
                  <div className="text-xs font-medium text-slate-500">
                    {label}
                  </div>
                  <div className="mt-1.5 text-sm font-bold leading-5 text-slate-800">
                    {value}
                  </div>
                </div>
              ))}
            </div>

            {effectiveSnapshot && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-white px-6 py-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                  <NamedIcon name="activity" className="size-4 text-cyan-700" />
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
              className="flex overflow-x-auto border-t border-slate-200 px-6"
              role="tablist"
              aria-label="Chi tiết hồ sơ nội trú"
            >
              {TABS.map((tab, index) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  id={`record-tab-${tab}`}
                  aria-selected={activeTab === tab}
                  aria-controls={`record-panel-${tab}`}
                  tabIndex={activeTab === tab ? 0 : -1}
                  onClick={() => setActiveTab(tab)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                  className={`shrink-0 cursor-pointer border-b-2 px-4 py-3.5 text-sm font-bold transition ${
                    activeTab === tab
                      ? "border-cyan-700 text-cyan-800"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {activeTab === "Diễn biến bệnh" ? (
            <div
              role="tabpanel"
              id="record-panel-Diễn biến bệnh"
              aria-labelledby="record-tab-Diễn biến bệnh"
              className="mt-6 space-y-6"
            >
              <VitalChart records={vitalRecords} />

              {allowAddNote && (
                <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="mb-5 flex items-center gap-3">
                    <div className="rounded-lg bg-cyan-50 p-2 text-cyan-700">
                      <NamedIcon name="document" />
                    </div>
                    <div>
                      <h2 className="font-extrabold text-slate-900">
                        Diễn biến điều trị
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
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
                        className="w-full resize-none rounded-lg border border-slate-300 p-3 text-sm leading-6 outline-none placeholder:text-slate-400 focus:border-cyan-600 focus:ring-3 focus:ring-cyan-100"
                      />
                      <div className="mt-1 flex justify-between text-xs text-slate-500">
                        <span
                          className={
                            clinicalNarrative.length > 0 &&
                            noteValidation.errors.clinicalNarrative
                              ? "text-red-600"
                              : ""
                          }
                        >
                          Tối thiểu {NOTE_NARRATIVE_MIN_LENGTH} ký tự
                        </span>
                        <span className="font-semibold">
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
                          className="w-full resize-none rounded-lg border border-slate-300 p-2.5 text-sm outline-none focus:border-cyan-600"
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
                          className="w-full resize-none rounded-lg border border-slate-300 p-2.5 text-sm outline-none focus:border-cyan-600"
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
                          className="w-full resize-none rounded-lg border border-slate-300 p-2.5 text-sm outline-none focus:border-cyan-600"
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

              <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-extrabold text-slate-900">
                    Lịch sử diễn biến
                  </h2>
                  {notesMeta && (
                    <span className="text-xs font-semibold text-slate-500">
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
                      <Button variant="secondary" size="sm" onClick={onRetryNotes}>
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
                        className="h-24 animate-pulse rounded-xl bg-slate-100"
                      />
                    ))}
                  </div>
                ) : progressNotes.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-500">
                    Chưa có diễn biến nào được ghi nhận.
                  </p>
                ) : (
                  <div className="relative">
                    <div className="absolute bottom-3 left-2.5 top-3 w-px bg-slate-200" />
                    <div className="space-y-5">
                      {progressNotes.map((item) => (
                        <article className="relative flex gap-5" key={item.noteId}>
                          <div className="relative z-10 mt-1.5 size-5 shrink-0 rounded-full border-4 border-white bg-cyan-600 ring-1 ring-cyan-200" />
                          <div className="flex-1 rounded-xl border border-slate-200 p-5">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <div className="font-mono text-xs font-bold text-cyan-700">
                                  {item.noteId} ·{" "}
                                  {formatInpatientDateTime(item.recordedAt)}
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-bold text-slate-800">
                                    {item.doctor?.fullName ?? "Bác sĩ điều trị"}
                                  </span>
                                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                                    Đã ghi nhận
                                  </span>
                                </div>
                              </div>
                              <NamedIcon
                                name="lock"
                                className="size-4 text-slate-400"
                              />
                            </div>
                            <p className="mt-3 whitespace-pre-line text-sm leading-7 text-slate-700">
                              {item.clinicalNarrative}
                            </p>
                            {(item.assessment ||
                              item.examinationFindings ||
                              item.treatmentAdjustments) && (
                              <dl className="mt-3 grid gap-2 rounded-lg bg-slate-50 p-3 text-xs sm:grid-cols-3">
                                {item.assessment && (
                                  <div>
                                    <dt className="font-semibold text-slate-500">
                                      Nhận định
                                    </dt>
                                    <dd className="mt-0.5 text-slate-700">
                                      {item.assessment}
                                    </dd>
                                  </div>
                                )}
                                {item.examinationFindings && (
                                  <div>
                                    <dt className="font-semibold text-slate-500">
                                      Thăm khám
                                    </dt>
                                    <dd className="mt-0.5 text-slate-700">
                                      {item.examinationFindings}
                                    </dd>
                                  </div>
                                )}
                                {item.treatmentAdjustments && (
                                  <div>
                                    <dt className="font-semibold text-slate-500">
                                      Điều chỉnh điều trị
                                    </dt>
                                    <dd className="mt-0.5 text-slate-700">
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
                  <div className="mt-5 flex items-center justify-between border-t border-slate-200 pt-4 text-xs text-slate-600">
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
              role="tabpanel"
              id="record-panel-Sinh hiệu"
              aria-labelledby="record-tab-Sinh hiệu"
              className="mt-6"
            >
              {vitalSection ?? (
                <div className="space-y-6">
                  <VitalChart records={vitalRecords} />
                </div>
              )}
            </div>
          ) : (
            <section
              role="tabpanel"
              id="record-panel-Thông tin nhập viện"
              aria-labelledby="record-tab-Thông tin nhập viện"
              className="mt-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <h2 className="mb-5 font-extrabold text-slate-900">
                Thông tin nhập viện
              </h2>
              <dl className="grid gap-5 sm:grid-cols-2">
                {[
                  ["Mã bệnh án", detail.inpatientId ?? "—"],
                  ["Mã bệnh nhân", detail.patientCode ?? "—"],
                  ["Khoa điều trị", detail.departmentName || detail.departmentCode],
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
                  <div key={label}>
                    <dt className="text-xs font-medium text-slate-500">
                      {label}
                    </dt>
                    <dd className="mt-1 text-sm font-bold text-slate-800">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </>
      )}
    </div>
  )
}
