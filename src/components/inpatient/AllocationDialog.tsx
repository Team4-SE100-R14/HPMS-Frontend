import { useEffect, useState } from "react"
import Button from "@/components/ui/Button"
import FieldLabel from "@/components/ui/FieldLabel"
import NamedIcon from "@/components/ui/NamedIcon"
import { getErrorMessage, isAbortError } from "@/services/apiError"
import { inpatientCareService } from "@/services/inpatientCareService"
import type {
  BedCardResponse,
  InpatientQueueItemResponse,
} from "@/types/inpatient"
import DialogShell, { ErrorBanner } from "./DialogShell"

const SELECT =
  "h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-cyan-600"

export default function AllocationDialog({
  queueItem,
  initialBedId,
  availableBedsOverride,
  error,
  submitting = false,
  onClose,
  onConfirm,
}: {
  queueItem: InpatientQueueItemResponse
  initialBedId?: string
  availableBedsOverride?: BedCardResponse[]
  error?: string
  submitting?: boolean
  onClose: () => void
  onConfirm: (bedId: string) => void
}) {
  const [freeBeds, setFreeBeds] = useState<BedCardResponse[]>(
    availableBedsOverride ?? [],
  )
  const [loadingBeds, setLoadingBeds] = useState(!availableBedsOverride)
  const [loadError, setLoadError] = useState("")
  const [reloadNonce, setReloadNonce] = useState(0)
  const [bedId, setBedId] = useState(
    initialBedId ?? availableBedsOverride?.[0]?.bedId ?? "",
  )

  useEffect(() => {
    if (availableBedsOverride) return
    const controller = new AbortController()
    void Promise.resolve().then(async () => {
      if (controller.signal.aborted) return
      try {
        const list = await inpatientCareService.listAvailableBeds(
          queueItem.inpatientId,
          { signal: controller.signal },
        )
        if (controller.signal.aborted) return
        setFreeBeds(list)
        setBedId((prev) => {
          if (initialBedId && list.some((b) => b.bedId === initialBedId)) {
            return initialBedId
          }
          if (prev && list.some((b) => b.bedId === prev)) {
            return prev
          }
          return list[0]?.bedId ?? ""
        })
        setLoadError("")
        setLoadingBeds(false)
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted) return
        setLoadError(
          getErrorMessage(err, "Không thể tải danh sách giường trống của khoa."),
        )
        setLoadingBeds(false)
      }
    })
    return () => controller.abort()
  }, [
    availableBedsOverride,
    initialBedId,
    queueItem.inpatientId,
    reloadNonce,
  ])

  const chosen = freeBeds.find((bed) => bed.bedId === bedId)

  return (
    <DialogShell
      id="allocation"
      title="Xác nhận xếp giường"
      eyebrow="Xếp giường nội trú"
      onClose={onClose}
      dismissible={!submitting}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Hủy
          </Button>
          <Button
            disabled={!chosen || loadingBeds || submitting}
            onClick={() => chosen && onConfirm(chosen.bedId)}
          >
            {submitting ? "Đang xếp giường..." : "Xác nhận xếp giường"}
          </Button>
        </>
      }
    >
      {error && <ErrorBanner title="Không thể xếp giường">{error}</ErrorBanner>}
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
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <div className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-400">
              Người bệnh
            </div>
            <div className="flex items-center gap-3">
              <div className="flex size-11 items-center justify-center rounded-full bg-cyan-100 font-bold text-cyan-800">
                {queueItem.patientFullName
                  .split(" ")
                  .slice(-2)
                  .map((word) => word[0] ?? "")
                  .join("")}
              </div>
              <div>
                <div className="font-extrabold text-slate-900">
                  {queueItem.patientFullName}
                </div>
                <div className="mt-1 font-mono text-sm font-bold text-cyan-700">
                  {queueItem.inpatientId} · {queueItem.patientId}
                </div>
                <div className="text-xs text-slate-500">
                  {queueItem.departmentName}
                </div>
              </div>
            </div>
          </div>

          <div className="border-slate-200 sm:border-l sm:pl-5">
            <div className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-400">
              Giường chỉ định
            </div>
            {loadingBeds ? (
              <div className="h-16 animate-pulse rounded-lg bg-slate-200/70" />
            ) : freeBeds.length === 0 ? (
              <p className="text-sm text-red-700">
                {queueItem.departmentName} hiện không còn giường trống.
              </p>
            ) : (
              <div className="flex items-start gap-3">
                <div className="rounded-lg bg-emerald-100 p-2 text-emerald-700">
                  <NamedIcon name="bed" />
                </div>
                <div className="min-w-0 flex-1">
                  <FieldLabel htmlFor="allocation-bed" required>
                    Giường trống
                  </FieldLabel>
                  <select
                    id="allocation-bed"
                    value={bedId}
                    disabled={submitting}
                    onChange={(event) => setBedId(event.target.value)}
                    className={SELECT}
                  >
                    {freeBeds.map((bed) => (
                      <option key={bed.bedId} value={bed.bedId}>
                        {bed.bedLabel || bed.bedId} ({bed.bedId})
                      </option>
                    ))}
                  </select>
                  <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2 py-1 text-xs font-bold text-emerald-700">
                    <span className="size-1.5 rounded-full bg-emerald-500" />
                    Sẵn sàng tiếp nhận
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      <p className="mt-4 text-sm leading-6 text-slate-500">
        Sau khi xác nhận, giường sẽ chuyển sang trạng thái Đang sử dụng và bệnh
        án chuyển sang Đang điều trị.
      </p>
    </DialogShell>
  )
}
