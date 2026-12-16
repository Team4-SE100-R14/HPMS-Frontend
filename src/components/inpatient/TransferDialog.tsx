import { useEffect, useState } from "react"
import Button from "@/components/ui/Button"
import FieldLabel from "@/components/ui/FieldLabel"
import NamedIcon from "@/components/ui/NamedIcon"
import { getErrorMessage, isAbortError } from "@/services/apiError"
import {
  inpatientCareService,
  TRANSFER_REASON_MAX_LENGTH,
  TRANSFER_REASON_MIN_LENGTH,
  validateTransferReason,
} from "@/services/inpatientCareService"
import type { BedCardResponse, TransferBedRequest } from "@/types/inpatient"
import DialogShell, { ErrorBanner } from "./DialogShell"

const SELECT =
  "h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-cyan-600"
const TEXTAREA =
  "w-full resize-none rounded-lg border border-slate-300 bg-white p-3 text-sm leading-6 text-slate-800 outline-none placeholder:text-slate-400 focus:border-cyan-600 focus:ring-3 focus:ring-cyan-100"

export default function TransferDialog({
  inpatientId,
  patientName,
  patientCode,
  departmentName,
  currentBedId,
  currentBedLabel,
  availableBedsOverride,
  error,
  submitting = false,
  onClose,
  onConfirm,
}: {
  inpatientId: string
  patientName: string
  patientCode?: string | null
  departmentName: string
  currentBedId: string
  currentBedLabel?: string | null
  availableBedsOverride?: BedCardResponse[]
  error?: string
  submitting?: boolean
  onClose: () => void
  onConfirm: (payload: TransferBedRequest) => void
}) {
  const [freeBeds, setFreeBeds] = useState<BedCardResponse[]>(
    () =>
      availableBedsOverride?.filter((b) => b.bedId !== currentBedId) ?? [],
  )
  const [loadingBeds, setLoadingBeds] = useState(!availableBedsOverride)
  const [loadError, setLoadError] = useState("")
  const [reloadNonce, setReloadNonce] = useState(0)
  const [targetBedId, setTargetBedId] = useState(
    () =>
      availableBedsOverride?.find((b) => b.bedId !== currentBedId)?.bedId ?? "",
  )
  const [reason, setReason] = useState("")

  useEffect(() => {
    if (availableBedsOverride) return
    const controller = new AbortController()
    void Promise.resolve().then(async () => {
      if (controller.signal.aborted) return
      try {
        const list = await inpatientCareService.listAvailableBeds(inpatientId, {
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        const filtered = list.filter((b) => b.bedId !== currentBedId)
        setFreeBeds(filtered)
        setTargetBedId((prev) =>
          prev && filtered.some((b) => b.bedId === prev)
            ? prev
            : (filtered[0]?.bedId ?? ""),
        )
        setLoadError("")
        setLoadingBeds(false)
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted) return
        setLoadError(
          getErrorMessage(err, "Không thể tải danh sách giường trống cùng khoa."),
        )
        setLoadingBeds(false)
      }
    })
    return () => controller.abort()
  }, [availableBedsOverride, currentBedId, inpatientId, reloadNonce])

  const reasonValidation = validateTransferReason(reason)
  const valid = Boolean(targetBedId) && reasonValidation.valid && !submitting

  return (
    <DialogShell
      id="transfer"
      title="Chuyển giường điều trị"
      eyebrow="Điều phối nội trú cùng khoa"
      onClose={onClose}
      dismissible={!submitting}
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Hủy
          </Button>
          <Button
            disabled={!valid || loadingBeds}
            onClick={() =>
              valid &&
              onConfirm({
                targetBedId,
                reason: reasonValidation.trimmed,
              })
            }
          >
            {submitting ? "Đang chuyển giường..." : "Xác nhận chuyển giường"}
          </Button>
        </>
      }
    >
      {error && (
        <ErrorBanner title="Không thể chuyển giường">{error}</ErrorBanner>
      )}
      {loadError && (
        <ErrorBanner title="Không thể tải giường trống">
          <div className="space-y-2">
            <p>{loadError}</p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setLoadingBeds(true)
                setLoadError("")
                setReloadNonce((n) => n + 1)
              }}
            >
              Thử lại
            </Button>
          </div>
        </ErrorBanner>
      )}

      <div className="grid items-stretch gap-4 md:grid-cols-[1fr_auto_1fr]">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
          <div className="text-xs font-bold uppercase tracking-wide text-slate-400">
            Giường hiện tại
          </div>
          <div className="mt-4 flex gap-3">
            <div className="rounded-lg bg-blue-100 p-2 text-blue-700">
              <NamedIcon name="bed" />
            </div>
            <div>
              <div className="font-mono font-extrabold text-slate-900">
                {currentBedLabel || currentBedId}
              </div>
              <div className="mt-1 text-xs font-semibold text-slate-600">
                {departmentName}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {patientName}
                {patientCode ? ` · ${patientCode}` : ""} ({inpatientId})
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-center text-cyan-700">
          <div className="rounded-full bg-cyan-50 p-2">
            <NamedIcon name="arrowRight" />
          </div>
        </div>

        <div className="rounded-xl border border-cyan-200 bg-cyan-50/40 p-5">
          <div className="text-xs font-bold uppercase tracking-wide text-cyan-700">
            Giường mới trong {departmentName}
          </div>
          <div className="mt-4">
            <FieldLabel htmlFor="transfer-bed" required>
              Giường trống
            </FieldLabel>
            {loadingBeds ? (
              <div className="h-10 animate-pulse rounded-lg bg-slate-200/70" />
            ) : (
              <select
                id="transfer-bed"
                value={targetBedId}
                disabled={submitting || freeBeds.length === 0}
                onChange={(event) => setTargetBedId(event.target.value)}
                className={SELECT}
              >
                <option value="">Chọn giường trống</option>
                {freeBeds.map((bed) => (
                  <option key={bed.bedId} value={bed.bedId}>
                    {bed.bedLabel || bed.bedId} ({bed.bedId})
                  </option>
                ))}
              </select>
            )}
            {!loadingBeds && freeBeds.length === 0 && (
              <p className="mt-2 text-xs text-red-700">
                {departmentName} hiện không còn giường trống khác.
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="mt-5">
        <FieldLabel htmlFor="transfer-reason" required>
          Lý do chuyển giường
        </FieldLabel>
        <textarea
          id="transfer-reason"
          value={reason}
          maxLength={TRANSFER_REASON_MAX_LENGTH}
          rows={3}
          disabled={submitting}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Nhập lý do chuyên môn (VD: Chuyển sang phòng theo dõi sát)..."
          className={TEXTAREA}
        />
        <div className="mt-1.5 flex justify-between text-xs">
          <span
            className={
              reason.length > 0 && !reasonValidation.valid
                ? "text-red-600"
                : "text-slate-500"
            }
          >
            Tối thiểu {TRANSFER_REASON_MIN_LENGTH} ký tự
          </span>
          <span className="font-medium text-slate-500">
            {reason.trim().length} / {TRANSFER_REASON_MAX_LENGTH}
          </span>
        </div>
      </div>

      <div className="mt-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-800">
        <NamedIcon name="alert" className="mt-0.5 size-5 shrink-0" />
        <p>
          Hệ thống chỉ cho phép chuyển giường{" "}
          <strong>cùng khoa điều trị</strong>. Giường cũ sẽ tự động chuyển sang{" "}
          <strong>Bảo trì / Chờ khử khuẩn</strong>.
        </p>
      </div>
    </DialogShell>
  )
}
