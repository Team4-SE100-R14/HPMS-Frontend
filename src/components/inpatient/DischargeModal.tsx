import { useState } from "react"
import Button from "@/components/ui/Button"
import FieldLabel from "@/components/ui/FieldLabel"
import NamedIcon from "@/components/ui/NamedIcon"
import type { BedOccupantChange } from "@/hooks/useInpatientCare"
import {
  DISCHARGE_TEXT_MAX_LENGTH,
  DISCHARGE_TEXT_MIN_LENGTH,
  formatInpatientDateTime,
  validateDischargeForm,
} from "@/services/inpatientCareService"
import type { BedDetailResponse, DischargeRequest } from "@/types/inpatient"
import DialogShell, { ErrorBanner } from "./DialogShell"

const CONTROL =
  "w-full rounded-lg border border-slate-300 bg-white text-sm text-slate-800 outline-none focus:border-cyan-600 focus:ring-3 focus:ring-cyan-100"

export default function DischargeModal({
  detail,
  occupantChange = null,
  error,
  submitting = false,
  onClose,
  onConfirm,
}: {
  detail: BedDetailResponse
  occupantChange?: BedOccupantChange | null
  error?: string
  submitting?: boolean
  onClose: () => void
  onConfirm: (input: DischargeRequest) => void
}) {
  const [dischargeCondition, setDischargeCondition] = useState("")
  const [conclusion, setConclusion] = useState("")
  const [followUpInstructions, setFollowUpInstructions] = useState("")
  const [confirmed, setConfirmed] = useState(false)

  const validation = validateDischargeForm({
    conclusion,
    dischargeCondition,
    followUpInstructions,
  })
  const blockedByOccupantChange = Boolean(occupantChange)
  const valid =
    !blockedByOccupantChange &&
    confirmed &&
    Boolean(validation.payload) &&
    !submitting

  const occupantChangeDescription = occupantChange
    ? occupantChange.currentInpatientId
      ? `Giường ${detail.bedLabel || detail.bedId} hiện đã được phân cho bệnh nhân ${occupantChange.currentPatientName ?? occupantChange.currentInpatientId} (${occupantChange.currentInpatientId}) thay vì bệnh án ${occupantChange.previousInpatientId}.`
      : `Giường ${detail.bedLabel || detail.bedId} không còn gắn với bệnh án ${occupantChange.previousInpatientId}.`
    : null

  return (
    <DialogShell
      id="discharge"
      title="Xuất viện"
      onClose={onClose}
      dismissible={!submitting}
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Hủy
          </Button>
          <Button
            disabled={!valid}
            onClick={() => validation.payload && onConfirm(validation.payload)}
          >
            {submitting ? "Đang xử lý xuất viện..." : "Xác nhận xuất viện"}
          </Button>
        </>
      }
    >
      {occupantChangeDescription && (
        <ErrorBanner title="Giường bệnh đã thay đổi bệnh nhân">
          {occupantChangeDescription} Thao tác xuất viện bị khóa để tránh ghi
          nhầm bệnh án — vui lòng đóng hộp thoại và mở lại đúng bệnh án cần xuất
          viện.
        </ErrorBanner>
      )}
      {error && <ErrorBanner title="Không thể xuất viện">{error}</ErrorBanner>}
      <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-5">
        {[
          ["Bệnh án", detail.inpatientId ?? "—"],
          ["Bệnh nhân", detail.patientName ?? "—"],
          ["Giường bệnh", detail.bedLabel || detail.bedId || "—"],
          ["Nhập viện", formatInpatientDateTime(detail.admittedAt)],
          [
            "Thời gian điều trị",
            detail.daysInHospital != null ? `${detail.daysInHospital} ngày` : "—",
          ],
        ].map(([label, value]) => (
          <div key={label}>
            <div className="text-xs font-medium text-slate-500">{label}</div>
            <div className="mt-1.5 text-sm font-bold leading-5 text-slate-800">
              {value}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-5 space-y-4">
        <div>
          <FieldLabel htmlFor="discharge-conclusion" required>
            Kết luận điều trị
          </FieldLabel>
          <textarea
            id="discharge-conclusion"
            value={conclusion}
            maxLength={DISCHARGE_TEXT_MAX_LENGTH}
            disabled={submitting}
            onChange={(event) => setConclusion(event.target.value)}
            rows={3}
            placeholder="Tóm tắt chẩn đoán cuối, diễn biến chính và kết quả điều trị..."
            className={`${CONTROL} resize-none p-3 leading-6 placeholder:text-slate-400`}
          />
          <div className="mt-1 flex justify-between text-xs">
            <span
              className={
                conclusion.length > 0 && validation.errors.conclusion
                  ? "text-red-600"
                  : "text-slate-500"
              }
            >
              Từ {DISCHARGE_TEXT_MIN_LENGTH} đến {DISCHARGE_TEXT_MAX_LENGTH} ký tự
            </span>
            <span className="font-medium text-slate-500">
              {conclusion.trim().length} / {DISCHARGE_TEXT_MAX_LENGTH}
            </span>
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="discharge-condition" required>
            Tình trạng bệnh nhân khi xuất viện
          </FieldLabel>
          <textarea
            id="discharge-condition"
            value={dischargeCondition}
            maxLength={DISCHARGE_TEXT_MAX_LENGTH}
            disabled={submitting}
            onChange={(event) => setDischargeCondition(event.target.value)}
            rows={2}
            placeholder="Mô tả rõ tình trạng lâm sàng và sinh hiệu lúc ra viện (tối thiểu 10 ký tự)..."
            className={`${CONTROL} resize-none p-3 leading-6 placeholder:text-slate-400`}
          />
          <div className="mt-1 flex justify-between text-xs">
            <span
              className={
                dischargeCondition.length > 0 &&
                validation.errors.dischargeCondition
                  ? "text-red-600"
                  : "text-slate-500"
              }
            >
              Từ {DISCHARGE_TEXT_MIN_LENGTH} đến {DISCHARGE_TEXT_MAX_LENGTH} ký tự
            </span>
            <span className="font-medium text-slate-500">
              {dischargeCondition.trim().length} / {DISCHARGE_TEXT_MAX_LENGTH}
            </span>
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="discharge-instructions" required>
            Hướng dẫn theo dõi &amp; tái khám sau xuất viện
          </FieldLabel>
          <textarea
            id="discharge-instructions"
            value={followUpInstructions}
            maxLength={DISCHARGE_TEXT_MAX_LENGTH}
            disabled={submitting}
            onChange={(event) => setFollowUpInstructions(event.target.value)}
            rows={3}
            placeholder="Hướng dẫn dùng thuốc, chế độ chăm sóc, dấu hiệu cảnh báo và lịch hẹn tái khám..."
            className={`${CONTROL} resize-none p-3 leading-6 placeholder:text-slate-400`}
          />
          <div className="mt-1 flex justify-between text-xs">
            <span
              className={
                followUpInstructions.length > 0 &&
                validation.errors.followUpInstructions
                  ? "text-red-600"
                  : "text-slate-500"
              }
            >
              Từ {DISCHARGE_TEXT_MIN_LENGTH} đến {DISCHARGE_TEXT_MAX_LENGTH} ký tự
            </span>
            <span className="font-medium text-slate-500">
              {followUpInstructions.trim().length} / {DISCHARGE_TEXT_MAX_LENGTH}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-5 flex items-start gap-3 rounded-xl border border-red-300 bg-red-50/60 p-4 text-sm leading-6 text-red-800">
        <NamedIcon name="alert" className="mt-0.5 size-5 shrink-0" />
        <p>
          Chỉ <strong>bác sĩ phụ trách</strong> của bệnh án mới được hoàn tất
          xuất viện. Sau khi xác nhận, bệnh án sẽ bị khóa và giường chuyển sang{" "}
          <strong>Bảo trì / Chờ khử khuẩn</strong>.
        </p>
      </div>

      <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-4 transition hover:border-cyan-300">
        <input
          type="checkbox"
          checked={confirmed}
          disabled={submitting}
          onChange={(event) => setConfirmed(event.target.checked)}
          className="mt-0.5 size-4 accent-cyan-700"
        />
        <span className="text-sm font-semibold leading-5 text-slate-700">
          Tôi xác nhận thông tin xuất viện là chính xác
        </span>
      </label>
    </DialogShell>
  )
}
