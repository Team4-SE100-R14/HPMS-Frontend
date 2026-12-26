import { useRef, useState } from "react"
import Button from "@/components/ui/Button"
import { AlertTriangle, X } from "@/components/ui/Icon"
import Modal from "@/components/ui/Modal"
import { TextArea, TextInput } from "@/components/ui/TextInput"
import { useToast } from "@/components/ui/useToast"
import { createIdempotencyKey, getDetailedErrorMessage } from "@/services"
import type { AddendumRequest } from "@/types/consultation"

const REASON_MIN = 5
const REASON_MAX = 255
const CONTENT_MIN = 10
const CONTENT_MAX = 2000

const QUICK_REASONS = [
  "Cập nhật phản hồi dung nạp thuốc của bệnh nhân",
  "Bổ sung kết quả cận lâm sàng trả muộn",
  "Hiệu chỉnh thông tin diễn tiến lâm sàng",
]

export default function MedicalRecordAddendumModal({
  patientName,
  encounterId,
  onClose,
  onSave,
}: {
  patientName: string
  encounterId: string
  onClose: () => void
  onSave: (payload: AddendumRequest, idempotencyKey: string) => Promise<void>
}) {
  const [reason, setReason] = useState("")
  const [content, setContent] = useState("")
  const [error, setErrorState] = useState("")
  const toast = useToast()
  const setError = (msg: string) => {
    setErrorState(msg)
    if (msg.trim()) toast.show(msg, "error")
  }
  const [submitting, setSubmitting] = useState(false)
  const idempotencyRef = useRef<{ signature: string; key: string } | null>(null)

  const trimmedReason = reason.trim()
  const trimmedContent = content.trim()
  const reasonValid =
    trimmedReason.length >= REASON_MIN && trimmedReason.length <= REASON_MAX
  const contentValid =
    trimmedContent.length >= CONTENT_MIN && trimmedContent.length <= CONTENT_MAX

  const handleSubmit = async () => {
    if (submitting) return
    if (!reasonValid) {
      setError(
        `Lý do bổ sung phải dài từ ${REASON_MIN} đến ${REASON_MAX} ký tự.`,
      )
      return
    }
    if (!contentValid) {
      setError(
        `Nội dung phụ lục phải dài từ ${CONTENT_MIN} đến ${CONTENT_MAX} ký tự.`,
      )
      return
    }

    const signature = `${trimmedReason}\0${trimmedContent}`
    if (
      !idempotencyRef.current ||
      idempotencyRef.current.signature !== signature
    ) {
      idempotencyRef.current = {
        signature,
        key: createIdempotencyKey("add"),
      }
    }

    setError("")
    setSubmitting(true)
    try {
      await onSave(
        { reason: trimmedReason, content: trimmedContent },
        idempotencyRef.current.key,
      )
    } catch (err) {
      setError(
        getDetailedErrorMessage(
          err,
          "Không thể lưu phụ lục bệnh án. Vui lòng thử lại.",
        ),
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      titleId="medical-record-addendum-title"
      descriptionId="medical-record-addendum-warning"
      panelClass="animate-modal-in overscroll-contain flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-clinical-xl"
      onClose={onClose}
    >
      <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border-subtle px-6 py-5">
        <div>
          <div
            id="medical-record-addendum-title"
            className="font-display text-xl font-semibold text-text-primary"
          >
            Thêm phụ lục bệnh án
          </div>
          <div className="mt-1 text-sm text-text-muted">
            Phiếu khám <span className="font-mono">{encounterId}</span> ·{" "}
            {patientName}
          </div>
        </div>
        <Button
          variant="ghost"
          className="shrink-0 px-2"
          onClick={onClose}
          aria-label="Đóng hộp thoại"
        >
          <X aria-hidden="true" strokeWidth={1.75} className="h-5 w-5" />
        </Button>
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-6">
        <div
          id="medical-record-addendum-warning"
          className="flex items-start gap-3 rounded-lg border border-warning/30 bg-warning-bg p-4 text-sm leading-relaxed text-warning"
        >
          <AlertTriangle
            aria-hidden="true"
            strokeWidth={1.75}
            className="mt-0.5 h-5 w-5 shrink-0"
          />
          <div>
            Phiếu khám gốc đã khóa. Nội dung bổ sung sẽ được lưu thành phụ lục
            riêng kèm lý do.
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <label
              htmlFor="addendum-reason-input"
              className="font-semibold text-text-secondary"
            >
              Lý do bổ sung <span className="text-critical">*</span>
            </label>
            <span className="font-mono text-xs text-text-muted">
              {trimmedReason.length}/{REASON_MAX} ký tự (tối thiểu {REASON_MIN})
            </span>
          </div>
          <TextInput
            id="addendum-reason-input"
            data-initial-focus
            maxLength={REASON_MAX}
            value={reason}
            placeholder="Ví dụ: Cập nhật phản hồi sau dùng thuốc hoặc kết quả CLS trả muộn"
            onChange={(event) => {
              setReason(event.target.value)
              setError("")
            }}
          />
          <div className="flex flex-wrap gap-1.5 pt-1">
            {QUICK_REASONS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setReason(preset)
                  setError("")
                }}
                className="rounded-full border border-border-subtle bg-canvas px-2.5 py-1 text-xs text-text-secondary transition-colors hover:border-brand-primary hover:bg-brand-surface hover:text-brand-deep"
              >
                + {preset}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <label
              htmlFor="addendum-content-input"
              className="font-semibold text-text-secondary"
            >
              Nội dung bổ sung <span className="text-critical">*</span>
            </label>
            <span className="font-mono text-xs text-text-muted">
              {trimmedContent.length}/{CONTENT_MAX} ký tự (tối thiểu{" "}
              {CONTENT_MIN})
            </span>
          </div>
          <TextArea
            id="addendum-content-input"
            rows={6}
            maxLength={CONTENT_MAX}
            value={content}
            placeholder="Nhập diễn tiến lâm sàng, kết quả bổ sung hoặc hướng điều chỉnh cụ thể..."
            onChange={(event) => {
              setContent(event.target.value)
              setError("")
            }}
          />
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-critical-border bg-critical-bg p-3 text-sm font-semibold text-critical"
          >
            {error}
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center justify-between border-t border-border-subtle bg-canvas px-6 py-4">
        <Button variant="ghost" onClick={onClose}>
          Hủy
        </Button>
        <Button
          disabled={submitting || !reasonValid || !contentValid}
          onClick={() => void handleSubmit()}
        >
          {submitting ? "Đang lưu phụ lục..." : "Lưu phụ lục"}
        </Button>
      </div>
    </Modal>
  )
}
