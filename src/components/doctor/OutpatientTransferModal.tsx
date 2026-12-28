import { useEffect, useId, useState, type FormEvent } from "react"
import Button from "@/components/ui/Button"
import FieldLabel from "@/components/ui/FieldLabel"
import { X } from "@/components/ui/Icon"
import Modal from "@/components/ui/Modal"
import { Notice } from "@/components/ui/Notice"
import { TextArea, TextInput } from "@/components/ui/TextInput"
import { useToast } from "@/components/ui/useToast"
import { getDetailedErrorMessage, isAbortError } from "@/services/apiError"
import { createIdempotencyKey } from "@/services/idempotency"
import {
  ESCORT_TITLE_OPTIONS,
  getEscortTitleLabel,
  getTransferReasonLabel,
  getTransferValidityLabel,
  getTransportLabel,
  TRANSFER_CANCEL_REASON_MAX_LENGTH,
  TRANSFER_CANCEL_REASON_MIN_LENGTH,
  TRANSFER_REASON_OPTIONS,
  TRANSFER_STATUS_META,
  TRANSFER_TEXT_MAX_LENGTH,
  TRANSFER_TEXT_MIN_LENGTH,
  TRANSFER_VALIDITY_OPTIONS,
  transferService,
  TRANSPORT_OPTIONS,
  validateSignTransferRequest,
} from "@/services/transferService"
import type { AcuityCategory } from "@/types/consultation"
import type {
  EscortTitle,
  HospitalTransferResponse,
  SignTransferRequest,
  TransferDraftResponse,
  TransferReason,
  TransferSummaryResponse,
  TransferValidity,
  TransportMeans,
} from "@/types/transfer"
import { formatAuditTimestamp } from "@/utils/auditLog"

export interface OutpatientTransferModalProps {
  encounterId: string
  readOnly?: boolean
  onClose: () => void
  onChanged: (summary: TransferSummaryResponse) => void
}

const SIGN_FORM_ID = "outpatient-transfer-sign-form"

export default function OutpatientTransferModal({
  encounterId,
  readOnly = false,
  onClose,
  onChanged,
}: OutpatientTransferModalProps) {
  const titleId = useId()
  const [reloadTick, setReloadTick] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [actionError, setActionErrorState] = useState("")
  const toast = useToast()
  const setActionError = (msg: string) => {
    setActionErrorState(msg)
    if (msg.trim()) toast.show(msg, "error")
  }
  const [notice, setNotice] = useState("")
  const [busy, setBusy] = useState(false)

  const [draft, setDraft] = useState<TransferDraftResponse | null>(null)
  const [transfers, setTransfers] = useState<TransferSummaryResponse[]>([])
  const [selectedDetail, setSelectedDetail] =
    useState<HospitalTransferResponse | null>(null)

  // Sign form state
  const [idempotencyKey] = useState(() => createIdempotencyKey("trf"))
  const [destinationName, setDestinationName] = useState("")
  const [destinationAddress, setDestinationAddress] = useState("")
  const [contactName, setContactName] = useState("")
  const [contactPhone, setContactPhone] = useState("")
  const [urgency, setUrgency] = useState<AcuityCategory>("NON_EMERGENCY")
  const [reason, setReason] = useState<TransferReason>("PROFESSIONAL_LEVEL")
  const [consultationOpinion, setConsultationOpinion] = useState("")
  const [requestedBy, setRequestedBy] = useState("")
  const [insuranceNoticeConfirmed, setInsuranceNoticeConfirmed] =
    useState(false)
  const [conditionAtTransfer, setConditionAtTransfer] = useState("")
  const [treatmentPlan, setTreatmentPlan] = useState("")
  const [proceduresPerformed, setProceduresPerformed] = useState("")
  const [transport, setTransport] = useState<TransportMeans>("PRIVATE_VEHICLE")
  const [escortName, setEscortName] = useState("")
  const [escortTitle, setEscortTitle] = useState<EscortTitle>("NURSE")
  const [escortQualification, setEscortQualification] = useState("")
  const [explainedTo, setExplainedTo] = useState("")
  const [insuranceValidity, setInsuranceValidity] =
    useState<TransferValidity>("TEN_WORKING_DAYS")
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  // Cancel & departure state
  const [cancelReason, setCancelReason] = useState("")
  const [formHandedOver, setFormHandedOver] = useState(false)
  const [finalCondition, setFinalCondition] = useState("")
  const [equipmentConfirmed, setEquipmentConfirmed] = useState(false)

  const issuedTransfer =
    transfers.find((item) => item.status === "ISSUED") ?? null

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    async function load() {
      setLoading(true)
      setLoadError("")
      try {
        const list = await transferService.listByEncounter(encounterId, {
          signal: controller.signal,
        })
        if (!active) return
        setTransfers(list)

        const activeIssued = list.find((item) => item.status === "ISSUED")
        const departedTransfer = list.find((item) => item.status === "DEPARTED")
        const autoOpen = activeIssued ?? departedTransfer ?? (readOnly ? list[0] : undefined)
        if (autoOpen) {
          const detail = await transferService.viewTransfer(
            autoOpen.transferId,
            { signal: controller.signal },
          )
          if (!active) return
          setSelectedDetail(detail)
          setDraft(null)
        } else if (!readOnly) {
          setSelectedDetail(null)
          const draftData = await transferService.prepareDraft(encounterId, {
            signal: controller.signal,
          })
          if (!active) return
          setDraft(draftData)
          setExplainedTo((prev) => prev || draftData.patient.fullName)
        } else {
          setSelectedDetail(null)
          setDraft(null)
        }
      } catch (err) {
        if (!active || isAbortError(err)) return
        setLoadError(getDetailedErrorMessage(err))
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()
    return () => {
      active = false
      controller.abort()
    }
  }, [encounterId, readOnly, reloadTick])

  const hasInsurance = Boolean(
    draft?.patient.healthInsuranceNumber ||
      selectedDetail?.patient.healthInsuranceNumber,
  )

  const handleSign = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || !draft) return

    const payload: SignTransferRequest = {
      destinationName: destinationName.trim(),
      destinationAddress: destinationAddress.trim() || null,
      destinationContact:
        contactName.trim() || contactPhone.trim()
          ? { fullName: contactName.trim(), phone: contactPhone.trim() }
          : null,
      urgency,
      reason,
      consultationOpinion:
        reason === "BEYOND_CAPABILITY" ? consultationOpinion.trim() : null,
      requestedBy: reason === "PATIENT_REQUEST" ? requestedBy.trim() : null,
      insuranceNoticeConfirmed:
        reason === "PATIENT_REQUEST" && hasInsurance
          ? insuranceNoticeConfirmed
          : undefined,
      conditionAtTransfer: conditionAtTransfer.trim(),
      treatmentPlan: treatmentPlan.trim(),
      proceduresPerformed: proceduresPerformed.trim() || null,
      transport,
      escort:
        escortName.trim() || escortQualification.trim()
          ? {
              fullName: escortName.trim(),
              title: escortTitle,
              qualification: escortQualification.trim(),
            }
          : null,
      explainedTo: explainedTo.trim(),
      insuranceValidity: hasInsurance ? insuranceValidity : null,
    }

    const errors = validateSignTransferRequest(payload, hasInsurance)
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      setActionError("Vui lòng kiểm tra lại các trường thông tin được đánh dấu.")
      return
    }

    setBusy(true)
    setActionError("")
    setFieldErrors({})
    setNotice("")
    try {
      const signed = await transferService.signTransfer(
        encounterId,
        payload,
        idempotencyKey,
      )
      setNotice(
        `Đã ký phiếu chuyển viện ${signed.transferId}. Phiếu khám vẫn mở cho đến khi xác nhận rời viện.`,
      )
      setReloadTick((t) => t + 1)
      onChanged(signed)
    } catch (err) {
      setActionError(getDetailedErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const handleConfirmDeparture = async () => {
    if (!selectedDetail || busy) return
    const isEmergency = selectedDetail.transfer.urgency === "EMERGENCY"
    if (!formHandedOver) {
      setActionError("Vui lòng xác nhận đã giao phiếu chuyển viện.")
      return
    }
    if (isEmergency) {
      if (finalCondition.trim().length < TRANSFER_TEXT_MIN_LENGTH) {
        setActionError(
          `Chuyển viện cấp cứu cần kết quả kiểm tra cuối tối thiểu ${TRANSFER_TEXT_MIN_LENGTH} ký tự.`,
        )
        return
      }
      if (!equipmentConfirmed) {
        setActionError(
          "Chuyển viện cấp cứu bắt buộc xác nhận phương tiện đủ thiết bị và thuốc cấp cứu.",
        )
        return
      }
    }

    setBusy(true)
    setActionError("")
    setNotice("")
    try {
      const departed = await transferService.confirmDeparture(
        selectedDetail.transfer.transferId,
        {
          formHandedOver: true,
          finalCondition: finalCondition.trim() || null,
          equipmentConfirmed: isEmergency ? equipmentConfirmed : undefined,
        },
      )
      setNotice(
        `Đã xác nhận bệnh nhân rời viện (${departed.transferId}). Phiếu khám đã hoàn tất và khóa.`,
      )
      onChanged(departed)
      onClose()
    } catch (err) {
      setActionError(getDetailedErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const handleCancel = async () => {
    if (!selectedDetail || busy) return
    const trimmed = cancelReason.trim()
    if (
      trimmed.length < TRANSFER_CANCEL_REASON_MIN_LENGTH ||
      trimmed.length > TRANSFER_CANCEL_REASON_MAX_LENGTH
    ) {
      setActionError(
        `Lý do hủy phiếu phải từ ${TRANSFER_CANCEL_REASON_MIN_LENGTH} đến ${TRANSFER_CANCEL_REASON_MAX_LENGTH} ký tự.`,
      )
      return
    }

    setBusy(true)
    setActionError("")
    setNotice("")
    try {
      const cancelled = await transferService.cancelTransfer(
        selectedDetail.transfer.transferId,
        { reason: trimmed },
      )
      setCancelReason("")
      setNotice(
        `Đã hủy phiếu ${cancelled.transferId}. Bạn có thể tiếp tục khám hoặc lập phiếu mới.`,
      )
      setReloadTick((t) => t + 1)
      onChanged(cancelled)
    } catch (err) {
      setActionError(getDetailedErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const handleViewHistoryDetail = async (transferId: string) => {
    setBusy(true)
    setActionError("")
    try {
      const detail = await transferService.viewTransfer(transferId)
      setSelectedDetail(detail)
    } catch (err) {
      setActionError(getDetailedErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      titleId={titleId}
      onClose={onClose}
      dismissible={!busy}
      widthClass="max-w-4xl"
    >
      <div className="flex max-h-[88vh] flex-col">
        <div className="flex shrink-0 items-start justify-between border-b border-border-subtle bg-surface px-6 py-4">
          <div>
            <h2
              id={titleId}
              className="font-display text-lg font-bold text-text-primary"
            >
              Phiếu chuyển viện ngoại trú
            </h2>
            <p className="mt-0.5 font-mono text-xs text-text-muted">
              Lượt khám: {encounterId}
            </p>
          </div>
          <button
            aria-label="Đóng hộp thoại"
            className="cursor-pointer rounded-lg p-1.5 text-text-muted transition-colors hover:bg-subsurface hover:text-text-primary disabled:opacity-40"
            onClick={onClose}
            disabled={busy}
            type="button"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-6">
        {loading && (
          <div className="rounded-xl border border-border-subtle bg-canvas p-6 text-sm text-text-muted">
            Đang tải thông tin phiếu chuyển viện...
          </div>
        )}
        {loadError && <Notice tone="error">{loadError}</Notice>}
        {actionError && <Notice tone="error">{actionError}</Notice>}
        {notice && <Notice tone="success">{notice}</Notice>}

        {!loading && selectedDetail && (
          <div className="space-y-4">
            <div className="rounded-xl border border-border-subtle bg-subsurface/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-brand-surface px-2 py-0.5 font-mono text-xs font-bold text-brand-deep">
                    {selectedDetail.transfer.transferId}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      TRANSFER_STATUS_META[selectedDetail.transfer.status]
                        ?.badgeClass ?? "bg-subsurface text-text-secondary"
                    }`}
                  >
                    {TRANSFER_STATUS_META[selectedDetail.transfer.status]
                      ?.label ?? selectedDetail.transfer.status}
                  </span>
                </div>
                <span className="font-mono text-xs text-text-muted">
                  Ký lúc: {formatAuditTimestamp(selectedDetail.transfer.signedAt)}
                </span>
              </div>

              <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
                <div>
                  <dt className="text-text-muted">Bệnh nhân</dt>
                  <dd className="font-semibold text-text-primary">
                    {selectedDetail.patient.fullName} (
                    {selectedDetail.patient.patientId})
                  </dd>
                </div>
                <div>
                  <dt className="text-text-muted">Cơ sở tiếp nhận</dt>
                  <dd className="font-semibold text-text-primary">
                    {selectedDetail.transfer.destinationName}
                    {selectedDetail.destinationAddress
                      ? ` — ${selectedDetail.destinationAddress}`
                      : ""}
                  </dd>
                </div>
                <div>
                  <dt className="text-text-muted">Mức độ / Lý do</dt>
                  <dd className="text-text-primary">
                    {selectedDetail.transfer.urgency === "EMERGENCY"
                      ? "Cấp cứu"
                      : "Thường quy"}{" "}
                    · {getTransferReasonLabel(selectedDetail.transfer.reason)}
                  </dd>
                </div>
                <div>
                  <dt className="text-text-muted">Phương tiện / Hiệu lực BHYT</dt>
                  <dd className="text-text-primary">
                    {getTransportLabel(selectedDetail.transport)}
                    {selectedDetail.insuranceValidity
                      ? ` · ${getTransferValidityLabel(selectedDetail.insuranceValidity)}`
                      : ""}
                    {selectedDetail.transfer.validUntil
                      ? ` (đến ${selectedDetail.transfer.validUntil})`
                      : ""}
                  </dd>
                </div>
                {selectedDetail.escort && (
                  <div className="sm:col-span-2">
                    <dt className="text-text-muted">Người hộ tống</dt>
                    <dd className="text-text-primary">
                      {selectedDetail.escort.fullName} (
                      {getEscortTitleLabel(selectedDetail.escort.title)} —{" "}
                      {selectedDetail.escort.qualification})
                    </dd>
                  </div>
                )}
                {selectedDetail.clinicalSummary?.diagnosis && (
                  <div className="sm:col-span-2">
                    <dt className="text-text-muted">Chẩn đoán chuyển viện</dt>
                    <dd className="text-text-primary">
                      <span className="font-mono font-semibold text-brand-deep">
                        {selectedDetail.clinicalSummary.diagnosis.icd10Code}
                      </span>{" "}
                      — {selectedDetail.clinicalSummary.diagnosis.diseaseName}
                      {(selectedDetail.clinicalSummary.secondaryDiagnoses?.length ??
                        0) > 0 && (
                        <span className="mt-1 block text-text-secondary">
                          Kèm theo:{" "}
                          {selectedDetail.clinicalSummary.secondaryDiagnoses
                            ?.map((d) => `${d.icd10Code} — ${d.diseaseName}`)
                            .join("; ")}
                        </span>
                      )}
                    </dd>
                  </div>
                )}
                <div className="sm:col-span-2">
                  <dt className="text-text-muted">Tình trạng lúc chuyển</dt>
                  <dd className="whitespace-pre-line text-text-primary">
                    {selectedDetail.conditionAtTransfer}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-text-muted">Hướng điều trị</dt>
                  <dd className="whitespace-pre-line text-text-primary">
                    {selectedDetail.treatmentPlan}
                  </dd>
                </div>
                {selectedDetail.transfer.cancelReason && (
                  <div className="sm:col-span-2">
                    <dt className="text-critical">Lý do hủy phiếu</dt>
                    <dd className="font-semibold text-critical">
                      {selectedDetail.transfer.cancelReason}
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            {selectedDetail.transfer.status === "ISSUED" && (
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="space-y-3 rounded-xl border border-brand-primary/30 bg-brand-surface/30 p-4">
                  <h3 className="font-heading text-sm font-bold text-brand-deep">
                    Xác nhận bệnh nhân rời viện
                  </h3>
                  {selectedDetail.draftPrescriptionPending && (
                    <Notice tone="warning">
                      Lượt khám đang có đơn thuốc nháp — xác nhận rời viện sẽ tự
                      động hủy đơn nháp và khóa phiếu khám với kết quả chuyển
                      viện.
                    </Notice>
                  )}
                  <label className="flex cursor-pointer items-start gap-2 text-xs text-text-primary">
                    <input
                      type="checkbox"
                      checked={formHandedOver}
                      disabled={busy}
                      onChange={(e) => setFormHandedOver(e.target.checked)}
                      className="mt-0.5 h-3.5 w-3.5"
                    />
                    <span>
                      Đã bàn giao phiếu chuyển viện cho người hộ tống / người
                      bệnh / người nhà.
                    </span>
                  </label>
                  <div>
                    <FieldLabel
                      htmlFor="transfer-final-condition"
                      required={selectedDetail.transfer.urgency === "EMERGENCY"}
                    >
                      Kết quả kiểm tra cuối trước khi rời viện
                    </FieldLabel>
                    <TextArea
                      id="transfer-final-condition"
                      rows={2}
                      maxLength={TRANSFER_TEXT_MAX_LENGTH}
                      disabled={busy}
                      value={finalCondition}
                      onChange={(e) => setFinalCondition(e.target.value)}
                      placeholder="Sinh hiệu, tri giác, tình trạng ổn định trước khi chuyển..."
                      className="text-xs"
                    />
                  </div>
                  {selectedDetail.transfer.urgency === "EMERGENCY" && (
                    <label className="flex cursor-pointer items-start gap-2 text-xs text-text-primary">
                      <input
                        type="checkbox"
                        checked={equipmentConfirmed}
                        disabled={busy}
                        onChange={(e) =>
                          setEquipmentConfirmed(e.target.checked)
                        }
                        className="mt-0.5 h-3.5 w-3.5"
                      />
                      <span>
                        Xác nhận phương tiện vận chuyển đủ thiết bị và thuốc cấp
                        cứu.
                      </span>
                    </label>
                  )}
                </div>

                <div className="space-y-3 rounded-xl border border-critical-border bg-critical-bg/40 p-4">
                  <h3 className="font-heading text-sm font-bold text-critical">
                    Hủy phiếu chuyển viện
                  </h3>
                  <p className="text-xs text-text-secondary">
                    Phiếu đã ký không sửa được. Hủy phiếu sẽ cho phép tiếp tục
                    khám hoặc lập phiếu chuyển viện mới.
                  </p>
                  <TextArea
                    rows={3}
                    maxLength={TRANSFER_CANCEL_REASON_MAX_LENGTH}
                    disabled={busy}
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Nhập lý do hủy (tối thiểu 5 ký tự)..."
                    className="text-xs"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {!loading && !issuedTransfer && !readOnly && draft && (
          <form
            id={SIGN_FORM_ID}
            onSubmit={(e) => void handleSign(e)}
            noValidate
            className="space-y-4"
          >
            <div className="rounded-xl border border-border-subtle bg-subsurface/40 p-4 text-xs">
              <div className="font-semibold text-text-primary">
                Thông tin điền sẵn: {draft.patient.fullName} (
                {draft.patient.patientId})
                {draft.patient.healthInsuranceNumber
                  ? ` · BHYT: ${draft.patient.healthInsuranceNumber}`
                  : " · Không có BHYT"}
              </div>
              <div className="mt-1 text-text-secondary">
                Chẩn đoán:{" "}
                {draft.clinicalSummary.diagnosis
                  ? `${draft.clinicalSummary.diagnosis.icd10Code} — ${draft.clinicalSummary.diagnosis.diseaseName}`
                  : "Chưa có"}
                {(draft.clinicalSummary.secondaryDiagnoses?.length ?? 0) > 0 && (
                  <span className="mt-0.5 block">
                    Kèm theo:{" "}
                    {draft.clinicalSummary.secondaryDiagnoses
                      ?.map((d) => `${d.icd10Code} — ${d.diseaseName}`)
                      .join("; ")}
                  </span>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <TextInput
                label="Cơ sở tiếp nhận"
                required
                disabled={busy}
                maxLength={255}
                value={destinationName}
                error={fieldErrors.destinationName}
                onChange={(e) => setDestinationName(e.target.value)}
                placeholder="Ví dụ: Bệnh viện Chợ Rẫy"
                className="py-2 text-xs"
              />
              <TextInput
                label="Địa chỉ cơ sở tiếp nhận"
                disabled={busy}
                maxLength={500}
                value={destinationAddress}
                onChange={(e) => setDestinationAddress(e.target.value)}
                placeholder="Địa chỉ (tùy chọn)"
                className="py-2 text-xs"
              />

              <div>
                <FieldLabel htmlFor="transfer-urgency" required>
                  Mức độ chuyển viện
                </FieldLabel>
                <select
                  id="transfer-urgency"
                  value={urgency}
                  disabled={busy}
                  onChange={(e) => setUrgency(e.target.value as AcuityCategory)}
                  className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-xs text-text-primary"
                >
                  <option value="NON_EMERGENCY">Thường quy</option>
                  <option value="EMERGENCY">Cấp cứu</option>
                </select>
              </div>

              <div>
                <FieldLabel htmlFor="transfer-reason" required>
                  Lý do chuyển viện
                </FieldLabel>
                <select
                  id="transfer-reason"
                  value={reason}
                  disabled={busy}
                  onChange={(e) => setReason(e.target.value as TransferReason)}
                  className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-xs text-text-primary"
                >
                  {TRANSFER_REASON_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {reason === "BEYOND_CAPABILITY" && (
                <div className="sm:col-span-2">
                  <FieldLabel htmlFor="transfer-consultation" required>
                    Ý kiến hội chẩn
                  </FieldLabel>
                  <TextArea
                    id="transfer-consultation"
                    rows={2}
                    disabled={busy}
                    maxLength={TRANSFER_TEXT_MAX_LENGTH}
                    value={consultationOpinion}
                    onChange={(e) => setConsultationOpinion(e.target.value)}
                    placeholder="Ghi rõ lý do chuyên môn và kết luận hội chẩn (10–2000 ký tự)..."
                    className="text-xs"
                  />
                  {fieldErrors.consultationOpinion && (
                    <p className="mt-1 text-xs text-critical">
                      {fieldErrors.consultationOpinion}
                    </p>
                  )}
                </div>
              )}

              {reason === "PATIENT_REQUEST" && (
                <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
                  <TextInput
                    label="Người yêu cầu chuyển viện"
                    required
                    disabled={busy}
                    maxLength={100}
                    value={requestedBy}
                    error={fieldErrors.requestedBy}
                    onChange={(e) => setRequestedBy(e.target.value)}
                    placeholder="Họ tên người bệnh hoặc người nhà"
                    className="py-2 text-xs"
                  />
                  {hasInsurance && (
                    <label className="flex cursor-pointer items-start gap-2 self-end rounded-lg border border-border-subtle bg-canvas p-2.5 text-xs">
                      <input
                        type="checkbox"
                        checked={insuranceNoticeConfirmed}
                        disabled={busy}
                        onChange={(e) =>
                          setInsuranceNoticeConfirmed(e.target.checked)
                        }
                        className="mt-0.5 h-3.5 w-3.5"
                      />
                      <span>
                        Đã thông báo mức hưởng BHYT khi tự yêu cầu chuyển viện.
                      </span>
                    </label>
                  )}
                  {fieldErrors.insuranceNoticeConfirmed && (
                    <p className="text-xs text-critical sm:col-span-2">
                      {fieldErrors.insuranceNoticeConfirmed}
                    </p>
                  )}
                </div>
              )}

              <div className="sm:col-span-2">
                <FieldLabel htmlFor="transfer-condition" required>
                  Tình trạng người bệnh lúc chuyển
                </FieldLabel>
                <TextArea
                  id="transfer-condition"
                  rows={2}
                  disabled={busy}
                  maxLength={TRANSFER_TEXT_MAX_LENGTH}
                  value={conditionAtTransfer}
                  onChange={(e) => setConditionAtTransfer(e.target.value)}
                  placeholder="Mô tả tri giác, sinh hiệu và diễn biến hiện tại (10–2000 ký tự)..."
                  className="text-xs"
                />
                {fieldErrors.conditionAtTransfer && (
                  <p className="mt-1 text-xs text-critical">
                    {fieldErrors.conditionAtTransfer}
                  </p>
                )}
              </div>

              <div className="sm:col-span-2">
                <FieldLabel htmlFor="transfer-plan" required>
                  Hướng điều trị
                </FieldLabel>
                <TextArea
                  id="transfer-plan"
                  rows={2}
                  disabled={busy}
                  maxLength={TRANSFER_TEXT_MAX_LENGTH}
                  value={treatmentPlan}
                  onChange={(e) => setTreatmentPlan(e.target.value)}
                  placeholder="Hướng theo dõi và xử trí đề nghị tại nơi nhận (10–2000 ký tự)..."
                  className="text-xs"
                />
                {fieldErrors.treatmentPlan && (
                  <p className="mt-1 text-xs text-critical">
                    {fieldErrors.treatmentPlan}
                  </p>
                )}
              </div>

              <div className="sm:col-span-2">
                <FieldLabel htmlFor="transfer-procedures">
                  Phương pháp, thủ thuật đã thực hiện
                </FieldLabel>
                <TextArea
                  id="transfer-procedures"
                  rows={2}
                  disabled={busy}
                  maxLength={TRANSFER_TEXT_MAX_LENGTH}
                  value={proceduresPerformed}
                  onChange={(e) => setProceduresPerformed(e.target.value)}
                  placeholder="Tùy chọn"
                  className="text-xs"
                />
              </div>

              <div>
                <FieldLabel htmlFor="transfer-transport" required>
                  Phương tiện vận chuyển
                </FieldLabel>
                <select
                  id="transfer-transport"
                  value={transport}
                  disabled={busy}
                  onChange={(e) =>
                    setTransport(e.target.value as TransportMeans)
                  }
                  className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-xs text-text-primary"
                >
                  {TRANSPORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <TextInput
                label="Người được giải thích"
                required
                disabled={busy}
                maxLength={100}
                value={explainedTo}
                error={fieldErrors.explainedTo}
                onChange={(e) => setExplainedTo(e.target.value)}
                className="py-2 text-xs"
              />

              {hasInsurance && (
                <div>
                  <FieldLabel htmlFor="transfer-validity">
                    Thời hạn hiệu lực BHYT
                  </FieldLabel>
                  <select
                    id="transfer-validity"
                    value={insuranceValidity}
                    disabled={busy}
                    onChange={(e) =>
                      setInsuranceValidity(e.target.value as TransferValidity)
                    }
                    className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-xs text-text-primary"
                  >
                    {TRANSFER_VALIDITY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid gap-3 rounded-xl border border-border-subtle bg-subsurface/30 p-3 sm:col-span-2 sm:grid-cols-2">
                <div className="text-xs font-semibold text-text-primary sm:col-span-2">
                  Liên hệ nơi nhận{" "}
                  {urgency === "EMERGENCY"
                    ? "(bắt buộc với cấp cứu)"
                    : "(tùy chọn)"}
                </div>
                <TextInput
                  placeholder="Họ tên người tiếp nhận liên hệ"
                  disabled={busy}
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  className="py-2 text-xs"
                />
                <TextInput
                  placeholder="Số điện thoại nơi nhận"
                  disabled={busy}
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="py-2 font-mono text-xs"
                />
                {fieldErrors.destinationContact && (
                  <p className="text-xs text-critical sm:col-span-2">
                    {fieldErrors.destinationContact}
                  </p>
                )}
              </div>

              <div className="grid gap-3 rounded-xl border border-border-subtle bg-subsurface/30 p-3 sm:col-span-2 sm:grid-cols-3">
                <div className="text-xs font-semibold text-text-primary sm:col-span-3">
                  Người hộ tống{" "}
                  {urgency === "EMERGENCY"
                    ? "(bắt buộc với cấp cứu)"
                    : "(tùy chọn)"}
                </div>
                <TextInput
                  placeholder="Họ tên người hộ tống"
                  disabled={busy}
                  value={escortName}
                  onChange={(e) => setEscortName(e.target.value)}
                  className="py-2 text-xs"
                />
                <select
                  value={escortTitle}
                  disabled={busy}
                  onChange={(e) =>
                    setEscortTitle(e.target.value as EscortTitle)
                  }
                  aria-label="Chức danh người hộ tống"
                  className="rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-xs text-text-primary"
                >
                  {ESCORT_TITLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <TextInput
                  placeholder="Trình độ chuyên môn"
                  disabled={busy}
                  value={escortQualification}
                  onChange={(e) => setEscortQualification(e.target.value)}
                  className="py-2 text-xs"
                />
                {fieldErrors.escort && (
                  <p className="text-xs text-critical sm:col-span-3">
                    {fieldErrors.escort}
                  </p>
                )}
              </div>
            </div>
          </form>
        )}

        {!loading && transfers.length > 0 && (
          <div className="border-t border-border-subtle pt-4">
            <h3 className="mb-2 text-xs font-semibold text-text-muted">
              Lịch sử phiếu chuyển viện của lượt khám ({transfers.length})
            </h3>
            <ul className="space-y-1.5">
              {transfers.map((item) => (
                <li
                  key={item.transferId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface px-3 py-2 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-brand-deep">
                      {item.transferId}
                    </span>
                    <span>{item.destinationName}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        TRANSFER_STATUS_META[item.status]?.badgeClass ??
                        "bg-subsurface text-text-secondary"
                      }`}
                    >
                      {TRANSFER_STATUS_META[item.status]?.label ?? item.status}
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void handleViewHistoryDetail(item.transferId)}
                  >
                    Xem chi tiết
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border-subtle bg-surface px-6 py-3.5">
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Đóng
          </Button>
          {!loading && selectedDetail?.transfer.status === "ISSUED" && (
            <>
              <Button
                variant="danger"
                disabled={busy}
                onClick={() => void handleCancel()}
              >
                Hủy phiếu chuyển viện
              </Button>
              <Button
                disabled={busy}
                onClick={() => void handleConfirmDeparture()}
              >
                {busy ? "Đang xử lý..." : "Xác nhận rời viện & khóa phiếu"}
              </Button>
            </>
          )}
          {!loading && !issuedTransfer && !readOnly && draft && (
            <Button type="submit" form={SIGN_FORM_ID} disabled={busy}>
              {busy ? "Đang ký phiếu..." : "Ký phiếu chuyển viện"}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  )
}
