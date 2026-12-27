import { useState, type FormEvent } from "react"
import Button from "@/components/ui/Button"
import {
  Activity,
  AlertTriangle,
  Check,
  Clock,
  Eye,
  FileText,
  Plus,
  Search,
  ShieldCheck,
} from "@/components/ui/Icon"
import { Notice } from "@/components/ui/Notice"
import { TextArea, TextInput } from "@/components/ui/TextInput"
import { useToast } from "@/components/ui/useToast"
import { getDetailedErrorMessage } from "@/services/apiError"
import { encounterService } from "@/services/encounterService"
import type {
  ExaminationAllergySeverity,
  ExaminationHealthRecordResponse,
  ExaminationMedicalHistoryItem,
  ExaminationMedicalHistoryStatus,
} from "@/types/consultation"
import type { BloodType, RhFactor } from "@/types/patient"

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

const SEVERITY_OPTIONS: ReadonlyArray<{
  value: ExaminationAllergySeverity
  label: string
}> = [
  { value: "MILD", label: "Nhẹ" },
  { value: "MODERATE", label: "Trung bình" },
  { value: "SEVERE", label: "Nặng" },
  { value: "ANAPHYLAXIS", label: "Sốc phản vệ" },
]

const HISTORY_STATUS_OPTIONS: ReadonlyArray<{
  value: ExaminationMedicalHistoryStatus
  label: string
}> = [
  { value: "ONGOING", label: "Đang mắc" },
  { value: "PAST", label: "Tiền sử" },
  { value: "TREATED", label: "Đã điều trị" },
]

const BLOOD_TYPE_OPTIONS: ReadonlyArray<BloodType> = ["A", "B", "AB", "O"]
const RH_FACTOR_OPTIONS: ReadonlyArray<RhFactor> = ["Rh+", "Rh-"]

function formatBloodProfileLabel(
  bloodType?: string | null,
  rhFactor?: string | null,
): string {
  const parts = [bloodType, rhFactor].filter(
    (v): v is string => Boolean(v && v.trim()),
  )
  return parts.length > 0 ? parts.join(" ") : "Chưa ghi nhận"
}

export default function PatientHealthRecordPanel({
  healthRecord,
  loading,
  error,
  editable = false,
  onHealthRecordUpdated,
  recentSignedEncounters = [],
  lookupLoading = false,
  lookupError = null,
  onLookupEncounter,
}: {
  healthRecord: ExaminationHealthRecordResponse | null
  loading: boolean
  error: string | null
  editable?: boolean
  onHealthRecordUpdated?: () => void
  recentSignedEncounters?: readonly RecentSignedEncounterSummary[]
  lookupLoading?: boolean
  lookupError?: string | null
  onLookupEncounter: (encounterId: string) => void
}) {
  const [activeTab, setActiveTab] = useState<HealthTab>("history")
  const [encounterIdQuery, setEncounterIdQuery] = useState("")
  const [panelError, setPanelErrorState] = useState("")
  const toast = useToast()
  const setPanelError = (msg: string) => {
    setPanelErrorState(msg)
    if (msg.trim()) {
      toast.show(msg, "error")
    }
  }
  const setPanelNotice = (msg: string) => {
    if (msg.trim()) {
      toast.show(msg, "success")
    }
  }
  const [submitting, setSubmitting] = useState(false)

  // Add allergy form
  const [showAllergyForm, setShowAllergyForm] = useState(false)
  const [allergyIngredient, setAllergyIngredient] = useState("")
  const [allergySeverity, setAllergySeverity] =
    useState<ExaminationAllergySeverity>("MODERATE")
  const [allergyManifestation, setAllergyManifestation] = useState("")

  // Deactivate allergy state
  const [deactivatingId, setDeactivatingId] = useState<string | null>(null)
  const [deactivateReason, setDeactivateReason] = useState("")

  // Add medical history form
  const [showHistoryForm, setShowHistoryForm] = useState(false)
  const [historyIcd10, setHistoryIcd10] = useState("")
  const [historyCondition, setHistoryCondition] = useState("")
  const [historyDate, setHistoryDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  )
  const [historyStatus, setHistoryStatus] =
    useState<ExaminationMedicalHistoryStatus>("ONGOING")
  const [historyDescription, setHistoryDescription] = useState("")

  // Edit medical history state
  const [editingHistory, setEditingHistory] =
    useState<ExaminationMedicalHistoryItem | null>(null)
  const [editStatus, setEditStatus] =
    useState<ExaminationMedicalHistoryStatus>("ONGOING")
  const [editDescription, setEditDescription] = useState("")

  // Edit blood type / Rh state
  const [editingBlood, setEditingBlood] = useState(false)
  const [bloodTypeDraft, setBloodTypeDraft] = useState<"" | BloodType>("")
  const [rhFactorDraft, setRhFactorDraft] = useState<"" | RhFactor>("")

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

  const allergies = healthRecord.allergies ?? []
  const medicalHistory = healthRecord.medicalHistory ?? []
  const chronicCount = medicalHistory.filter((item) => item.chronicDisease).length
  const historyTotal = medicalHistory.length

  const handleLookupSubmit = (event: FormEvent) => {
    event.preventDefault()
    const clean = encounterIdQuery.trim()
    if (!clean) return
    onLookupEncounter(clean)
  }

  const handleRecordAllergy = async (event: FormEvent) => {
    event.preventDefault()
    if (!allergyIngredient.trim() || submitting) return
    setSubmitting(true)
    setPanelError("")
    setPanelNotice("")
    try {
      const recorded = await encounterService.recordAllergy(
        healthRecord.encounterId,
        {
          activeIngredient: allergyIngredient.trim(),
          severity: allergySeverity,
          clinicalManifestation: allergyManifestation.trim() || null,
        },
      )
      setAllergyIngredient("")
      setAllergyManifestation("")
      setShowAllergyForm(false)
      setPanelNotice(
        recorded.matchesFormulary
          ? `Đã ghi nhận dị ứng hoạt chất ${recorded.activeIngredient}. Đơn thuốc nháp (nếu có) cần kiểm tra an toàn lại.`
          : `Đã ghi nhận dị ứng ${recorded.activeIngredient}. Lưu ý: hoạt chất này chưa khớp danh mục thuốc kê đơn hiện hành.`,
      )
      onHealthRecordUpdated?.()
    } catch (err) {
      setPanelError(getDetailedErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeactivateAllergy = async (allergyId: string) => {
    if (!deactivateReason.trim() || submitting) return
    setSubmitting(true)
    setPanelError("")
    setPanelNotice("")
    try {
      const res = await encounterService.deactivateAllergy(
        healthRecord.encounterId,
        allergyId,
        { reason: deactivateReason.trim() },
      )
      setDeactivatingId(null)
      setDeactivateReason("")
      setPanelNotice(
        `Đã ngưng áp dụng dị ứng ${res.activeIngredient}. Đơn thuốc nháp (nếu có) cần kiểm tra an toàn lại.`,
      )
      onHealthRecordUpdated?.()
    } catch (err) {
      setPanelError(getDetailedErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  const handleRecordHistory = async (event: FormEvent) => {
    event.preventDefault()
    const icd = historyIcd10.trim()
    const cond = historyCondition.trim()
    if ((!icd && !cond) || !historyDate || submitting) {
      setPanelError("Cần nhập mã ICD-10 hoặc tên bệnh và ngày chẩn đoán.")
      return
    }
    setSubmitting(true)
    setPanelError("")
    setPanelNotice("")
    try {
      const saved = await encounterService.recordMedicalHistory(
        healthRecord.encounterId,
        {
          icd10Code: icd || null,
          conditionName: icd ? null : cond,
          diagnosisDate: historyDate,
          status: historyStatus,
          description: historyDescription.trim() || null,
        },
      )
      setHistoryIcd10("")
      setHistoryCondition("")
      setHistoryDescription("")
      setShowHistoryForm(false)
      setPanelNotice(`Đã ghi nhận tiền sử bệnh: ${saved.conditionName}.`)
      onHealthRecordUpdated?.()
    } catch (err) {
      setPanelError(getDetailedErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  const handleUpdateHistory = async (event: FormEvent) => {
    event.preventDefault()
    if (!editingHistory || submitting) return
    setSubmitting(true)
    setPanelError("")
    setPanelNotice("")
    try {
      await encounterService.updateMedicalHistory(
        healthRecord.encounterId,
        editingHistory.historyId,
        {
          status: editStatus,
          description: editDescription.trim(),
        },
      )
      setEditingHistory(null)
      setPanelNotice(`Đã cập nhật tiền sử bệnh: ${editingHistory.conditionName}.`)
      onHealthRecordUpdated?.()
    } catch (err) {
      setPanelError(getDetailedErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  const handleUpdateBloodProfile = async (event: FormEvent) => {
    event.preventDefault()
    if (!healthRecord || submitting) return
    setSubmitting(true)
    setPanelError("")
    try {
      await encounterService.updateBloodProfile(healthRecord.encounterId, {
        bloodType: bloodTypeDraft || null,
        rhFactor: rhFactorDraft || null,
      })
      setEditingBlood(false)
      setPanelNotice("Đã cập nhật nhóm máu và yếu tố Rh trong hồ sơ sức khỏe.")
      onHealthRecordUpdated?.()
    } catch (err) {
      setPanelError(getDetailedErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  const isHealthRecordLocked = healthRecord?.healthRecordStatus === "LOCKED"
  const canEdit = editable && !isHealthRecordLocked
  const bloodProfileLabel = formatBloodProfileLabel(
    healthRecord.bloodType,
    healthRecord.rhFactor,
  )

  return (
    <div className="space-y-5">
      {isHealthRecordLocked && (
        <Notice tone="warning">
          Hồ sơ sức khỏe ({healthRecord.healthRecordId}) đang ở trạng thái{" "}
          <strong>Đã khóa</strong> (chỉ đọc) — không thể thêm/chỉnh sửa dị ứng,
          tiền sử bệnh lý hoặc nhóm máu.
          {healthRecord.healthRecordLockReason
            ? ` Lý do: ${healthRecord.healthRecordLockReason}`
            : ""}
        </Notice>
      )}
      {panelError && <Notice tone="error">{panelError}</Notice>}
      {toast.node}

      <div className="rounded-xl border border-border-subtle bg-subsurface/50 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium text-text-secondary">
              Nhóm máu &amp; Yếu tố Rh:
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${
                healthRecord.bloodType || healthRecord.rhFactor
                  ? "bg-brand-surface text-brand-deep"
                  : "bg-canvas text-text-muted"
              }`}
            >
              {bloodProfileLabel}
            </span>
          </div>
          {canEdit && !editingBlood && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setBloodTypeDraft(
                  (healthRecord.bloodType as BloodType) || "",
                )
                setRhFactorDraft((healthRecord.rhFactor as RhFactor) || "")
                setEditingBlood(true)
              }}
            >
              Cập nhật nhóm máu
            </Button>
          )}
        </div>

        {canEdit && editingBlood && (
          <form
            onSubmit={(e) => void handleUpdateBloodProfile(e)}
            className="mt-3 grid gap-3 border-t border-border-subtle pt-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          >
            <div>
              <label
                htmlFor="health-record-blood-type"
                className="mb-1 block text-xs font-semibold text-text-secondary"
              >
                Nhóm máu (ABO)
              </label>
              <select
                id="health-record-blood-type"
                value={bloodTypeDraft}
                disabled={submitting}
                onChange={(e) =>
                  setBloodTypeDraft(e.target.value as "" | BloodType)
                }
                className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-xs text-text-primary"
              >
                <option value="">Chưa ghi nhận</option>
                {BLOOD_TYPE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    Nhóm {opt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="health-record-rh-factor"
                className="mb-1 block text-xs font-semibold text-text-secondary"
              >
                Yếu tố Rh
              </label>
              <select
                id="health-record-rh-factor"
                value={rhFactorDraft}
                disabled={submitting}
                onChange={(e) =>
                  setRhFactorDraft(e.target.value as "" | RhFactor)
                }
                className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-xs text-text-primary"
              >
                <option value="">Chưa ghi nhận</option>
                {RH_FACTOR_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-1.5">
              <Button size="sm" type="submit" disabled={submitting}>
                {submitting ? "Đang lưu..." : "Lưu"}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={submitting}
                onClick={() => setEditingBlood(false)}
              >
                Hủy
              </Button>
            </div>
          </form>
        )}
      </div>

      {allergies.length > 0 ? (
        <div
          role="alert"
          className="rounded-xl border border-critical-border bg-critical-bg p-4 text-critical"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-critical text-surface">
                <AlertTriangle
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="h-5 w-5"
                />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold">
                  Cảnh báo dị ứng thuốc ({allergies.length})
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {allergies.map((allergy, idx) => {
                    const meta = SEVERITY_META[allergy.severity] ?? {
                      label: allergy.severity,
                      badgeClass: "bg-critical/10 text-critical",
                    }
                    return (
                      <span
                        key={allergy.allergyId ?? `${allergy.activeIngredient}-${idx}`}
                        className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-critical-border bg-surface px-2.5 py-1 text-xs font-medium text-text-primary"
                      >
                        <strong className="text-critical">
                          {allergy.activeIngredient}
                        </strong>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                        {allergy.manifestation && (
                          <span className="text-text-muted">
                            — {allergy.manifestation}
                          </span>
                        )}
                        {canEdit && allergy.allergyId && (
                          <button
                            type="button"
                            onClick={() => {
                              setDeactivatingId(allergy.allergyId)
                              setDeactivateReason("")
                            }}
                            className="ml-1 cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-semibold text-text-muted hover:bg-subsurface hover:text-critical"
                          >
                            Ngưng áp dụng
                          </button>
                        )}
                      </span>
                    )
                  })}
                </div>
              </div>
            </div>
            {canEdit && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setShowAllergyForm((prev) => !prev)}
              >
                <Plus className="h-3.5 w-3.5" />
                Ghi dị ứng
              </Button>
            )}
          </div>

          {deactivatingId && (
            <div className="mt-3 flex flex-wrap items-end gap-2 rounded-lg border border-critical-border bg-surface p-3 text-text-primary">
              <div className="min-w-52 flex-1">
                <label className="mb-1 block text-xs font-semibold">
                  Lý do ngưng áp dụng dị ứng (bắt buộc)
                </label>
                <TextInput
                  value={deactivateReason}
                  onChange={(e) => setDeactivateReason(e.target.value)}
                  maxLength={500}
                  placeholder="Ví dụ: Ghi nhầm hoạt chất từ lời khai trước"
                  className="py-1.5 text-xs"
                />
              </div>
              <Button
                size="sm"
                variant="danger"
                disabled={submitting || !deactivateReason.trim()}
                onClick={() => void handleDeactivateAllergy(deactivatingId)}
              >
                Xác nhận ngưng
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={submitting}
                onClick={() => setDeactivatingId(null)}
              >
                Hủy
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-normal/25 bg-normal-bg px-4 py-3 text-sm text-normal">
          <div className="flex items-center gap-2.5">
            <Check aria-hidden="true" strokeWidth={2} className="h-4 w-4" />
            <span>Chưa ghi nhận tiền sử dị ứng thuốc trong hồ sơ sức khỏe.</span>
          </div>
          {canEdit && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setShowAllergyForm((prev) => !prev)}
            >
              <Plus className="h-3.5 w-3.5" />
              Ghi dị ứng
            </Button>
          )}
        </div>
      )}

      {canEdit && showAllergyForm && (
        <form
          onSubmit={(e) => void handleRecordAllergy(e)}
          className="grid gap-3 rounded-xl border border-border-subtle bg-subsurface/50 p-4 sm:grid-cols-2"
        >
          <TextInput
            label="Hoạt chất dị ứng"
            required
            maxLength={255}
            value={allergyIngredient}
            onChange={(e) => setAllergyIngredient(e.target.value)}
            placeholder="Ví dụ: Penicillin"
            className="py-2 text-xs"
          />
          <div>
            <label className="mb-2 block text-sm font-medium text-text-secondary">
              Mức độ <span className="text-critical">*</span>
            </label>
            <select
              value={allergySeverity}
              onChange={(e) =>
                setAllergySeverity(e.target.value as ExaminationAllergySeverity)
              }
              className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-xs text-text-primary"
            >
              {SEVERITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <TextInput
              label="Biểu hiện lâm sàng"
              maxLength={2000}
              value={allergyManifestation}
              onChange={(e) => setAllergyManifestation(e.target.value)}
              placeholder="Ví dụ: Nổi mề đay, khó thở..."
              className="py-2 text-xs"
            />
          </div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button
              size="sm"
              variant="ghost"
              disabled={submitting}
              onClick={() => setShowAllergyForm(false)}
            >
              Hủy
            </Button>
            <Button
              size="sm"
              type="submit"
              disabled={submitting || !allergyIngredient.trim()}
            >
              {submitting ? "Đang lưu..." : "Lưu dị ứng"}
            </Button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap gap-2 border-b border-border-subtle">
        <button
          type="button"
          onClick={() => setActiveTab("history")}
          className={`cursor-pointer border-b-2 px-3 py-2 text-sm font-semibold transition-colors ${
            activeTab === "history"
              ? "border-brand-primary text-brand-deep"
              : "border-transparent text-text-muted hover:text-text-primary"
          }`}
        >
          Tiền sử bệnh ({historyTotal})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("encounters")}
          className={`cursor-pointer border-b-2 px-3 py-2 text-sm font-semibold transition-colors ${
            activeTab === "encounters"
              ? "border-brand-primary text-brand-deep"
              : "border-transparent text-text-muted hover:text-text-primary"
          }`}
        >
          Phiếu khám đã ký &amp; Phụ lục
          {recentSignedEncounters.length > 0 && (
            <span className="ml-1.5 rounded-full bg-brand-surface px-1.5 py-0.5 text-[11px] font-bold text-brand-deep">
              {recentSignedEncounters.length}
            </span>
          )}
        </button>
      </div>

      {activeTab === "history" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-text-muted">
            <span>
              Tiền sử bệnh ({medicalHistory.length}
              {chronicCount > 0 ? ` · ${chronicCount} bệnh mạn tính` : ""})
            </span>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1 font-normal normal-case">
                <ShieldCheck
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="h-3.5 w-3.5 text-brand-deep"
                />
                Hồ sơ {healthRecord.healthRecordId}
              </span>
              {canEdit && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setShowHistoryForm((prev) => !prev)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Ghi tiền sử bệnh
                </Button>
              )}
            </div>
          </div>

          {canEdit && showHistoryForm && (
            <form
              onSubmit={(e) => void handleRecordHistory(e)}
              className="grid gap-3 rounded-xl border border-border-subtle bg-subsurface/50 p-4 sm:grid-cols-2"
            >
              <TextInput
                label="Mã ICD-10 (tùy chọn)"
                maxLength={20}
                value={historyIcd10}
                onChange={(e) => setHistoryIcd10(e.target.value.toUpperCase())}
                placeholder="Ví dụ: I10"
                className="py-2 font-mono text-xs"
              />
              <TextInput
                label="Tên bệnh (khi không nhập ICD-10)"
                maxLength={255}
                value={historyCondition}
                onChange={(e) => setHistoryCondition(e.target.value)}
                disabled={Boolean(historyIcd10.trim())}
                placeholder="Ví dụ: Phẫu thuật ruột thừa"
                className="py-2 text-xs"
              />
              <TextInput
                label="Ngày chẩn đoán"
                type="date"
                required
                value={historyDate}
                onChange={(e) => setHistoryDate(e.target.value)}
                className="py-2 text-xs"
              />
              <div>
                <label className="mb-2 block text-sm font-medium text-text-secondary">
                  Tình trạng <span className="text-critical">*</span>
                </label>
                <select
                  value={historyStatus}
                  onChange={(e) =>
                    setHistoryStatus(
                      e.target.value as ExaminationMedicalHistoryStatus,
                    )
                  }
                  className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-xs text-text-primary"
                >
                  {HISTORY_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <TextArea
                  rows={2}
                  maxLength={2000}
                  value={historyDescription}
                  onChange={(e) => setHistoryDescription(e.target.value)}
                  placeholder="Ghi chú diễn biến / mô tả (tùy chọn)"
                  className="text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 sm:col-span-2">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={submitting}
                  onClick={() => setShowHistoryForm(false)}
                >
                  Hủy
                </Button>
                <Button size="sm" type="submit" disabled={submitting}>
                  {submitting ? "Đang lưu..." : "Lưu tiền sử"}
                </Button>
              </div>
            </form>
          )}

          {medicalHistory.length > 0 ? (
            <ul className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface">
              {medicalHistory.map((item, idx) => {
                const statusMeta = HISTORY_STATUS_META[item.status] ?? {
                  label: item.status,
                  badgeClass: "bg-subsurface text-text-secondary",
                }
                const isEditing =
                  editingHistory?.historyId === item.historyId &&
                  Boolean(item.historyId)
                return (
                  <li
                    key={item.historyId ?? `${item.conditionName}-${idx}`}
                    className="space-y-3 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-1 gap-4">
                        <span className="w-24 shrink-0 font-mono text-xs font-semibold text-text-muted">
                          {item.diagnosisDate ?? "—"}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            {item.icd10Code && (
                              <span className="rounded bg-brand-surface px-2 py-0.5 font-mono text-xs font-bold text-brand-deep">
                                {item.icd10Code}
                              </span>
                            )}
                            <span className="text-sm font-semibold text-text-primary">
                              {item.conditionName}
                            </span>
                            {item.chronicDisease && (
                              <span className="rounded-full bg-warning-bg px-2 py-0.5 text-[10px] font-bold text-warning">
                                Mạn tính
                              </span>
                            )}
                          </div>
                          {item.description && (
                            <div className="mt-1 text-xs leading-relaxed text-text-muted">
                              {item.description}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                        {canEdit && item.historyId && !isEditing && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setEditingHistory(item)
                              setEditStatus(
                                (item.status as ExaminationMedicalHistoryStatus) ||
                                  "ONGOING",
                              )
                              setEditDescription(item.description ?? "")
                            }}
                          >
                            Cập nhật
                          </Button>
                        )}
                      </div>
                    </div>

                    {isEditing && (
                      <form
                        onSubmit={(e) => void handleUpdateHistory(e)}
                        className="grid gap-2 rounded-lg border border-border-subtle bg-subsurface/50 p-3 sm:grid-cols-[180px_1fr_auto] sm:items-end"
                      >
                        <select
                          value={editStatus}
                          onChange={(e) =>
                            setEditStatus(
                              e.target.value as ExaminationMedicalHistoryStatus,
                            )
                          }
                          aria-label="Cập nhật tình trạng bệnh"
                          className="rounded-lg border border-border-subtle bg-canvas px-2.5 py-2 text-xs text-text-primary"
                        >
                          {HISTORY_STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        <TextInput
                          value={editDescription}
                          onChange={(e) => setEditDescription(e.target.value)}
                          maxLength={2000}
                          placeholder="Cập nhật mô tả..."
                          className="py-2 text-xs"
                        />
                        <div className="flex gap-1.5">
                          <Button size="sm" type="submit" disabled={submitting}>
                            Lưu
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={submitting}
                            onClick={() => setEditingHistory(null)}
                          >
                            Hủy
                          </Button>
                        </div>
                      </form>
                    )}
                  </li>
                )
              })}
            </ul>
          ) : (
            <div className="rounded-xl border border-dashed border-border-subtle p-5 text-center text-sm text-text-muted">
              <Activity
                aria-hidden="true"
                strokeWidth={1.5}
                className="mx-auto mb-1.5 h-5 w-5 opacity-60"
              />
              Chưa ghi nhận tiền sử bệnh lý trong hồ sơ sức khỏe.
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
              <div className="text-xs font-semibold text-text-muted">
                Phiếu khám vừa ký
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
