import { useState } from "react"
import { useToast } from "@/components/ui/useToast"
import { useInpatientCare } from "@/hooks/useInpatientCare"
import { getDetailedErrorMessage, getErrorMessage } from "@/services/apiError"
import { inpatientCareService } from "@/services/inpatientCareService"
import type { AuthUser } from "@/types/account"
import type {
  BedCardResponse,
  BedFilterStatus,
  DischargeRequest,
  InpatientQueueItemResponse,
  RecordProgressNoteRequest,
  TransferBedRequest,
} from "@/types/inpatient"
import AllocationDialog from "./AllocationDialog"
import BedBoardPage from "./BedBoardPage"
import DischargeModal from "./DischargeModal"
import InpatientRecordPage from "./InpatientRecordPage"
import TransferDialog from "./TransferDialog"
import { canAllocateBed, canMarkBedReady, canRecordVitals } from "./inpatientVitals"

type Dialog =
  | {
      kind: "allocate"
      queueItem: InpatientQueueItemResponse
      initialBedId?: string
    }
  | {
      kind: "transfer"
      inpatientId: string
      patientName: string
      patientCode: string | null
      departmentName: string
      currentBedId: string
      currentBedLabel: string
    }
  | { kind: "discharge" }

export default function InpatientWorkspace({ user }: { user: AuthUser }) {
  const canUseCare = canRecordVitals(user.role)
  const [department, setDepartment] = useState("")
  const [room, setRoom] = useState("")
  const [status, setStatus] = useState<BedFilterStatus | "">("")
  const [search, setSearch] = useState("")
  const [queuePage, setQueuePage] = useState(0)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [dialogError, setDialogError] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [markingBedId, setMarkingBedId] = useState<string | null>(null)
  const { show, node } = useToast()

  const care = useInpatientCare({
    enabled: canUseCare,
    department,
    room,
    status,
    queueDepartment: department,
    queuePage,
    onQueuePageClamp: setQueuePage,
  })

  const openDialog = (next: Dialog | null) => {
    setDialogError("")
    setSubmitting(false)
    setDialog(next)
  }

  const handlePickEmptyBed = async (bed: BedCardResponse) => {
    if (!canAllocateBed(user.role)) {
      show("Bạn không có quyền xếp giường (403).", "error")
      return
    }
    let deptCode = department
    if (!deptCode) {
      try {
        const detail = await inpatientCareService.getBedDetail(bed.bedId)
        deptCode = detail.departmentCode
      } catch (err) {
        show(getErrorMessage(err, "Không thể kiểm tra khoa của giường."), "error")
        return
      }
    }
    let candidate = care.queueItems.find(
      (item) => item.departmentCode === deptCode,
    )
    if (!candidate) {
      try {
        const pageZero = await inpatientCareService.listWaitingQueue({
          department: deptCode,
          page: 0,
          size: 1,
        })
        candidate = pageZero.items[0]
      } catch (err) {
        show(
          getErrorMessage(err, "Không thể kiểm tra hàng chờ xếp giường."),
          "error",
        )
        return
      }
    }
    if (!candidate) {
      show(`Không có người bệnh nào đang chờ xếp giường tại khoa ${deptCode}.`, "error")
      return
    }
    openDialog({ kind: "allocate", queueItem: candidate, initialBedId: bed.bedId })
  }

  const handleMarkReady = async (bed: BedCardResponse) => {
    if (!canMarkBedReady(user.role)) {
      show("Bạn không có quyền thay đổi trạng thái giường (403).", "error")
      return
    }
    if (markingBedId) return
    setMarkingBedId(bed.bedId)
    try {
      await care.markBedReady(bed.bedId)
      show(`Giường ${bed.bedLabel || bed.bedId} đã sẵn sàng tiếp nhận người bệnh.`)
    } catch (err) {
      show(getDetailedErrorMessage(err, "Không thể cập nhật trạng thái giường."), "error")
    } finally {
      setMarkingBedId(null)
    }
  }

  const handleAllocate = async (bedId: string) => {
    if (dialog?.kind !== "allocate" || submitting) return
    setSubmitting(true)
    setDialogError("")
    try {
      await care.allocateBed(dialog.queueItem.inpatientId, bedId)
      setDialog(null)
      show(
        `Đã xếp giường ${bedId} cho ${dialog.queueItem.patientFullName} (${dialog.queueItem.inpatientId}) thành công.`,
      )
    } catch (err) {
      setDialogError(getDetailedErrorMessage(err, "Không thể xếp giường."))
    } finally {
      setSubmitting(false)
    }
  }

  const handleTransfer = async (payload: TransferBedRequest) => {
    if (dialog?.kind !== "transfer" || submitting) return
    setSubmitting(true)
    setDialogError("")
    try {
      await care.transferBed(dialog.inpatientId, payload)
      setDialog(null)
      show(`Đã chuyển ${dialog.patientName} sang giường ${payload.targetBedId} thành công.`)
    } catch (err) {
      setDialogError(getDetailedErrorMessage(err, "Không thể chuyển giường."))
    } finally {
      setSubmitting(false)
    }
  }

  const handleDischarge = async (payload: DischargeRequest) => {
    if (dialog?.kind !== "discharge" || !care.bedDetail?.inpatientId || submitting) return
    const targetId = care.bedDetail.inpatientId
    setSubmitting(true)
    setDialogError("")
    try {
      await care.dischargeInpatient(targetId, payload)
      setDialog(null)
      show(`Đã hoàn tất xuất viện cho bệnh án ${targetId}.`)
    } catch (err) {
      setDialogError(getDetailedErrorMessage(err, "Không thể hoàn tất xuất viện."))
    } finally {
      setSubmitting(false)
    }
  }

  const handleAddNote = async (
    payload: RecordProgressNoteRequest,
    idempotencyKey: string,
  ): Promise<boolean> => {
    const inpatientId = care.bedDetail?.inpatientId
    if (!inpatientId) return false
    try {
      await care.recordProgressNote(inpatientId, payload, idempotencyKey)
      show("Đã lưu diễn biến bệnh thành công.")
      return true
    } catch (err) {
      show(getDetailedErrorMessage(err, "Không thể lưu diễn biến."), "error")
      return false
    }
  }

  return (
    <main className="mx-auto max-w-[1600px] p-5 lg:p-8">
      {care.selectedTarget ? (
        <InpatientRecordPage
          key={
            care.selectedTarget.kind === "bed"
              ? `bed-${care.selectedTarget.bedId}`
              : `queue-${care.selectedTarget.item.inpatientId}`
          }
          detail={care.bedDetail}
          detailLoading={care.bedDetailLoading}
          detailError={care.bedDetailError}
          onRetryDetail={() => {
            if (care.selectedTarget?.kind === "bed") {
              void care.loadBedDetail(care.selectedTarget.bedId)
            }
          }}
          isWaitingForBed={care.selectedTarget.kind === "queue"}
          progressNotes={care.progressNotes}
          notesMeta={care.notesMeta}
          notesLoading={care.notesLoading}
          notesError={care.notesError}
          onNotesPageChange={care.changeNotesPage}
          onRetryNotes={() => {
            if (care.bedDetail?.inpatientId) {
              void care.loadProgressNotes(
                care.bedDetail.inpatientId,
                care.notesPage,
              )
            }
          }}
          role={user.role}
          onBack={care.closeRecord}
          onTransfer={() => {
            if (!care.bedDetail?.inpatientId || !care.bedDetail.bedId) return
            openDialog({
              kind: "transfer",
              inpatientId: care.bedDetail.inpatientId,
              patientName: care.bedDetail.patientName ?? "Người bệnh",
              patientCode: care.bedDetail.patientCode,
              departmentName:
                care.bedDetail.departmentName || care.bedDetail.departmentCode,
              currentBedId: care.bedDetail.bedId,
              currentBedLabel: care.bedDetail.bedLabel || care.bedDetail.bedId,
            })
          }}
          onDischarge={() => openDialog({ kind: "discharge" })}
          onAddNote={handleAddNote}
        />
      ) : (
        <BedBoardPage
          beds={care.beds}
          bedsLoading={care.bedsLoading}
          bedsError={care.bedsError}
          onRetryBeds={() => void care.loadBeds()}
          filters={care.filters}
          queueItems={care.queueItems}
          queueMeta={care.queueMeta}
          queueLoading={care.queueLoading}
          queueError={care.queueError}
          onRetryQueue={() => void care.loadQueue()}
          onQueuePageChange={setQueuePage}
          department={department}
          onDepartmentChange={(next) => {
            setDepartment(next)
            setQueuePage(0)
          }}
          room={room}
          onRoomChange={setRoom}
          status={status}
          onStatusChange={setStatus}
          search={search}
          onSearchChange={setSearch}
          role={user.role}
          markingBedId={markingBedId}
          onAllocate={(target) =>
            openDialog({ kind: "allocate", queueItem: target })
          }
          onPickEmptyBed={(bed) => void handlePickEmptyBed(bed)}
          onTransfer={(card) => {
            void inpatientCareService
              .getBedDetail(card.bedId)
              .then((detail) => {
                if (!detail.inpatientId) return
                openDialog({
                  kind: "transfer",
                  inpatientId: detail.inpatientId,
                  patientName: detail.patientName ?? "Người bệnh",
                  patientCode: detail.patientCode,
                  departmentName:
                    detail.departmentName || detail.departmentCode,
                  currentBedId: detail.bedId,
                  currentBedLabel: detail.bedLabel || detail.bedId,
                })
              })
              .catch((err) => {
                show(getErrorMessage(err, "Không thể tải chi tiết giường."), "error")
              })
          }}
          onViewRecord={care.openBedRecord}
          onViewQueueRecord={care.openQueueRecord}
          onMarkReady={(bed) => void handleMarkReady(bed)}
        />
      )}

      {dialog?.kind === "allocate" && (
        <AllocationDialog
          queueItem={dialog.queueItem}
          initialBedId={dialog.initialBedId}
          error={dialogError}
          submitting={submitting}
          onClose={() => openDialog(null)}
          onConfirm={(bedId) => void handleAllocate(bedId)}
        />
      )}
      {dialog?.kind === "transfer" && (
        <TransferDialog
          inpatientId={dialog.inpatientId}
          patientName={dialog.patientName}
          patientCode={dialog.patientCode}
          departmentName={dialog.departmentName}
          currentBedId={dialog.currentBedId}
          currentBedLabel={dialog.currentBedLabel}
          error={dialogError}
          submitting={submitting}
          onClose={() => openDialog(null)}
          onConfirm={(payload) => void handleTransfer(payload)}
        />
      )}
      {dialog?.kind === "discharge" && care.bedDetail && (
        <DischargeModal
          detail={care.bedDetail}
          error={dialogError}
          submitting={submitting}
          onClose={() => openDialog(null)}
          onConfirm={(payload) => void handleDischarge(payload)}
        />
      )}
      {node}
    </main>
  )
}
