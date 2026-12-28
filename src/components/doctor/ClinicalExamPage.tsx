import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import type { AuthUser } from "@/components/layout/TopNav"
import Button from "@/components/ui/Button"
import { Check, Clock, FileCheck, Lock, Plus, Search, X } from "@/components/ui/Icon"
import { Notice } from "@/components/ui/Notice"
import { TextArea, TextInput } from "@/components/ui/TextInput"
import Tooltip from "@/components/ui/Tooltip"
import { useToast } from "@/components/ui/useToast"
import {
  encounterService,
  formatDepartmentLabel,
  formatParaclinicalStatusLabel,
  formatPatientGender,
  getDetailedErrorMessage,
  isAbortError,
  paraclinicalService,
  transferService,
} from "@/services"
import type {
  AddendumResponse,
  ExaminationDiagnosis,
  ExaminationHealthRecordResponse,
  ExaminationResponse,
  Icd10SuggestionResponse,
  SaveExaminationRequest,
} from "@/types/consultation"
import type {
  BackendParaclinicalStatus,
  ParaclinicalOrderResponse,
} from "@/types/paraclinical"
import { formatAuditTimestamp } from "@/utils/auditLog"
import { canAdmitInpatient } from "../inpatient/inpatientVitals"
import AdmissionModal from "../inpatient/AdmissionModal"
import ClinicalOrderModal from "./ClinicalOrderModal"
import ClinicalOrderResultModal from "./ClinicalOrderResultModal"
import DoctorEncounterHeader from "./DoctorEncounterHeader"
import HistoricalEncounterDrawer from "./HistoricalEncounterDrawer"
import MedicalRecordAddendumModal from "./MedicalRecordAddendumModal"
import OutpatientTransferModal from "./OutpatientTransferModal"
import PatientHealthRecordPanel, {
  type RecentSignedEncounterSummary,
} from "./PatientHealthRecordPanel"

type SignOffDisposition = "OUTPATIENT_COMPLETED" | "INPATIENT_ADMISSION"

const DISPOSITION_OPTIONS: ReadonlyArray<{
  value: "OUTPATIENT_COMPLETED"
  label: string
}> = [
  { value: "OUTPATIENT_COMPLETED", label: "Điều trị ngoại trú (cho về)" },
]

const STATUS_LABELS: Readonly<Record<string, string>> = {
  WAITING: "Chờ khám",
  IN_PROGRESS: "Đang khám",
  AWAITING_LAB: "Chờ kết quả CLS",
  COMPLETED: "Đã hoàn tất & khóa",
  AUTO_LOCKED: "Kết thúc do quá 24 giờ",
}

const ORDER_STATUS_BADGE: Readonly<
  Record<string, { label: string; badgeClass: string; tooltip: string }>
> = {
  PENDING: {
    label: "Chờ thực hiện",
    badgeClass: "bg-warning-bg text-warning",
    tooltip: "Y lệnh đã gửi sang phòng cận lâm sàng, đang chờ tiếp nhận",
  },
  PROCESSING: {
    label: "Đang thực hiện",
    badgeClass: "bg-info-bg text-info",
    tooltip: "Kỹ thuật viên đang thực hiện xét nghiệm / chụp chiếu",
  },
  COMPLETED: {
    label: "Đã có kết quả",
    badgeClass: "bg-normal-bg text-normal",
    tooltip: "Đã hoàn tất kết quả cận lâm sàng",
  },
}

const MAX_SECONDARY_DIAGNOSES = 10

function diagnosisCodesKey(items: readonly ExaminationDiagnosis[]): string {
  return items.map((d) => d.icd10Code).join(",")
}

function buildExaminationPatch(
  baseline: ExaminationResponse | null,
  draft: {
    chiefComplaint: string
    clinicalSymptoms: string
    preliminaryDiagnosis: ExaminationDiagnosis | null
    finalDiagnosis: ExaminationDiagnosis | null
    secondaryPreliminaryDiagnoses: ExaminationDiagnosis[]
    secondaryFinalDiagnoses: ExaminationDiagnosis[]
  },
): SaveExaminationRequest | null {
  if (!baseline) return null
  const patch: SaveExaminationRequest = {}
  const nextComplaint = draft.chiefComplaint.trim()
  const prevComplaint = (baseline.chiefComplaint ?? "").trim()
  if (nextComplaint && nextComplaint !== prevComplaint) {
    patch.chiefComplaint = nextComplaint
  }

  const nextSymptoms = draft.clinicalSymptoms.trim()
  const prevSymptoms = (baseline.clinicalSymptoms ?? "").trim()
  if (nextSymptoms !== prevSymptoms) {
    patch.clinicalSymptoms = nextSymptoms
  }

  const nextPrelim = draft.preliminaryDiagnosis?.icd10Code ?? ""
  const prevPrelim = baseline.preliminaryDiagnosis?.icd10Code ?? ""
  if (nextPrelim !== prevPrelim) {
    patch.preliminaryIcd10Code = nextPrelim
  }

  const nextFinal = draft.finalDiagnosis?.icd10Code ?? ""
  const prevFinal = baseline.finalDiagnosis?.icd10Code ?? ""
  if (nextFinal !== prevFinal) {
    patch.finalIcd10Code = nextFinal
  }

  const nextSecPrelim = draft.preliminaryDiagnosis
    ? draft.secondaryPreliminaryDiagnoses
        .map((d) => d.icd10Code)
        .filter((code) => code !== nextPrelim)
    : []
  const prevSecPrelim = (baseline.secondaryPreliminaryDiagnoses ?? []).map(
    (d) => d.icd10Code,
  )
  if (nextSecPrelim.join(",") !== prevSecPrelim.join(",")) {
    patch.secondaryPreliminaryIcd10Codes = nextSecPrelim
  }

  const nextSecFinal = draft.finalDiagnosis
    ? draft.secondaryFinalDiagnoses
        .map((d) => d.icd10Code)
        .filter((code) => code !== nextFinal)
    : []
  const prevSecFinal = (baseline.secondaryFinalDiagnoses ?? []).map(
    (d) => d.icd10Code,
  )
  if (nextSecFinal.join(",") !== prevSecFinal.join(",")) {
    patch.secondaryFinalIcd10Codes = nextSecFinal
  }

  return Object.keys(patch).length > 0 ? patch : null
}

export default function ClinicalExamPage({
  user,
  onLogout,
  encounterId,
  onBackToQueue,
  onSignedOff,
  onOpenPrescription,
  onPatientResolved,
  embedded = false,
  onDirtyChange,
  onRegisterSaveDraft,
}: {
  user: AuthUser
  onLogout: () => void
  encounterId: string | null
  onBackToQueue: () => void
  onSignedOff?: () => void
  onOpenPrescription: () => void
  onPatientResolved?: (patientId: string) => void
  embedded?: boolean
  onDirtyChange?: (dirty: boolean) => void
  onRegisterSaveDraft?: (handler: (() => Promise<boolean>) | null) => void
}) {
  const [reloadNonce, setReloadNonce] = useState(0)
  const loadKey = encounterId ? `${encounterId}|${reloadNonce}` : ""

  const [examState, setExamState] = useState<{
    settledKey: string
    examination: ExaminationResponse | null
    healthRecord: ExaminationHealthRecordResponse | null
    healthRecordError: string | null
    orders: ParaclinicalOrderResponse[]
    addenda: AddendumResponse[]
    error: string | null
  }>({
    settledKey: "",
    examination: null,
    healthRecord: null,
    healthRecordError: null,
    orders: [],
    addenda: [],
    error: null,
  })

  const loading = Boolean(encounterId) && examState.settledKey !== loadKey
  const examination = loading ? null : examState.examination
  const healthRecord = loading ? null : examState.healthRecord
  const healthRecordError = loading ? null : examState.healthRecordError
  const orders = useMemo(
    () => (loading ? [] : examState.orders),
    [loading, examState.orders],
  )
  const addenda = loading ? [] : examState.addenda
  const loadError = loading ? null : examState.error

  const [chiefComplaint, setChiefComplaint] = useState("")
  const [clinicalSymptoms, setClinicalSymptoms] = useState("")
  const [preliminaryDiagnosis, setPreliminaryDiagnosis] =
    useState<ExaminationDiagnosis | null>(null)
  const [secondaryPreliminaryDiagnoses, setSecondaryPreliminaryDiagnoses] =
    useState<ExaminationDiagnosis[]>([])
  const [finalDiagnosis, setFinalDiagnosis] =
    useState<ExaminationDiagnosis | null>(null)
  const [secondaryFinalDiagnoses, setSecondaryFinalDiagnoses] = useState<
    ExaminationDiagnosis[]
  >([])
  const [treatmentConclusion, setTreatmentConclusion] = useState("")
  const [disposition, setDisposition] = useState<SignOffDisposition>(
    "OUTPATIENT_COMPLETED",
  )

  const { show: showToast, clear: clearToast, node: toastNode } = useToast()
  const setNotice = useCallback(
    (msg: string) => {
      if (msg.trim()) {
        showToast(msg, "success")
      } else {
        clearToast()
      }
    },
    [clearToast, showToast],
  )
  const [actionError, setActionErrorState] = useState("")
  const setActionError = useCallback(
    (msg: string) => {
      setActionErrorState(msg)
      if (msg.trim()) {
        showToast(msg, "error")
      }
    },
    [showToast],
  )
  const [refreshErrorState, setRefreshErrorState] = useState<{
    key: string
    message: string
  } | null>(null)
  const refreshError =
    refreshErrorState?.key === loadKey ? refreshErrorState.message : ""
  const [savingDraft, setSavingDraft] = useState(false)
  const [signingOff, setSigningOff] = useState(false)
  const [signedSnapshot, setSignedSnapshot] = useState<{
    completedAt: string
    conclusion: string
  } | null>(null)

  const [orderOpen, setOrderOpen] = useState(false)
  const [viewingResultOrderId, setViewingResultOrderId] = useState<string | null>(
    null,
  )
  const [addendumTarget, setAddendumTarget] = useState<{
    encounterId: string
    patientName: string
    source: "current" | "historical"
  } | null>(null)

  const [recentSignedEncounters, setRecentSignedEncounters] = useState<
    RecentSignedEncounterSummary[]
  >([])
  const [historyDrawer, setHistoryDrawer] = useState<{
    examination: ExaminationResponse
    addenda: AddendumResponse[]
    orders: ParaclinicalOrderResponse[]
  } | null>(null)
  const [lookupLoading, setLookupLoading] = useState(false)
  const [lookupError, setLookupError] = useState<string | null>(null)

  const [admissionOpen, setAdmissionOpen] = useState(false)
  const [transferOpen, setTransferOpen] = useState(false)
  const [issuedTransferId, setIssuedTransferId] = useState<string | null>(null)
  const [latestTransferId, setLatestTransferId] = useState<string | null>(null)
  const [admittedRecord, setAdmittedRecord] = useState<{
    encounterId: string
    inpatientId: string
  } | null>(null)
  const admittedRecordId =
    admittedRecord?.encounterId === encounterId ? admittedRecord.inpatientId : null

  const mountedEncounterRef = useRef<string | null>(encounterId)
  useEffect(() => {
    mountedEncounterRef.current = encounterId
    return () => {
      mountedEncounterRef.current = null
    }
  }, [encounterId])

  useEffect(() => {
    if (!encounterId) return
    const controller = new AbortController()
    let active = true

    Promise.all([
      encounterService.getExamination(encounterId, {
        signal: controller.signal,
      }),
      encounterService
        .getExaminationHealthRecord(encounterId, { signal: controller.signal })
        .then((record) => ({ record, error: null as string | null }))
        .catch((err) => {
          if (isAbortError(err)) throw err
          return {
            record: null,
            error: getDetailedErrorMessage(
              err,
              "Không thể tải hồ sơ sức khỏe bệnh nhân.",
            ),
          }
        }),
      paraclinicalService
        .listOrders(encounterId, { signal: controller.signal })
        .catch((err) => {
          if (isAbortError(err)) throw err
          return [] as ParaclinicalOrderResponse[]
        }),
      encounterService
        .listAddenda(encounterId, { signal: controller.signal })
        .catch((err) => {
          if (isAbortError(err)) throw err
          return [] as AddendumResponse[]
        }),
      transferService
        .listByEncounter(encounterId, { signal: controller.signal })
        .catch((err) => {
          if (isAbortError(err)) throw err
          return []
        }),
    ])
      .then(([exam, hrResult, orderList, addendaList, transferList]) => {
        if (!active) return
        setIssuedTransferId(
          transferList.find((item) => item.status === "ISSUED")?.transferId ??
            null,
        )
        setLatestTransferId(transferList[0]?.transferId ?? null)
        setExamState({
          settledKey: loadKey,
          examination: exam,
          healthRecord: hrResult.record,
          healthRecordError: hrResult.error,
          orders: orderList,
          addenda: addendaList,
          error: null,
        })
        setChiefComplaint(exam.chiefComplaint ?? "")
        setClinicalSymptoms(exam.clinicalSymptoms ?? "")
        setPreliminaryDiagnosis(exam.preliminaryDiagnosis)
        setSecondaryPreliminaryDiagnoses(
          exam.secondaryPreliminaryDiagnoses ?? [],
        )
        setFinalDiagnosis(exam.finalDiagnosis)
        setSecondaryFinalDiagnoses(exam.secondaryFinalDiagnoses ?? [])
        if (exam.patient?.patientId) {
          onPatientResolved?.(exam.patient.patientId)
        }
      })
      .catch((err) => {
        if (!active || isAbortError(err)) return
        setExamState({
          settledKey: loadKey,
          examination: null,
          healthRecord: null,
          healthRecordError: null,
          orders: [],
          addenda: [],
          error: getDetailedErrorMessage(
            err,
            "Không thể tải thông tin phiếu khám.",
          ),
        })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [encounterId, loadKey, onPatientResolved])

  useEffect(() => {
    if (!encounterId) return
    let active = true
    let refreshController: AbortController | null = null

    let prevSseState: string | null = null
    const refreshOrdersAndExam = (noticeMessage: string | null) => {
      refreshController?.abort()
      const controller = new AbortController()
      refreshController = controller
      Promise.all([
        paraclinicalService.listOrders(encounterId, {
          signal: controller.signal,
        }),
        encounterService.getExamination(encounterId, {
          signal: controller.signal,
        }),
      ])
        .then(([nextOrders, nextExam]) => {
          if (!active || controller.signal.aborted) return
          setExamState((prev) => ({
            ...prev,
            orders: nextOrders,
            examination: nextExam,
          }))
          setRefreshErrorState(null)
          if (noticeMessage) {
            setNotice(noticeMessage)
          }
        })
        .catch((err) => {
          if (!active || controller.signal.aborted || isAbortError(err)) {
            return
          }
          setRefreshErrorState({
            key: loadKey,
            message: getDetailedErrorMessage(
              err,
              "Đã có kết quả CLS mới nhưng không thể đồng bộ lại phiếu khám. Vui lòng tải lại.",
            ),
          })
        })
    }

    const subscription = paraclinicalService.subscribeOrderCompletedEvents({
      onOrderCompleted: (notification) => {
        if (!active || notification.encounterId !== encounterId) return
        refreshOrdersAndExam(
          `Đã nhận đủ kết quả phiếu ${notification.orderId}. Mở xem và xác nhận kết quả trước khi ký duyệt.`,
        )
      },
      onStateChange: (nextState) => {
        const previous = prevSseState
        prevSseState = nextState
        // Recover any order completion missed while the paraclinical SSE stream was disconnected (IF-09).
        if (active && previous === "reconnecting" && nextState === "open") {
          refreshOrdersAndExam(null)
        }
      },
    })
    return () => {
      active = false
      refreshController?.abort()
      subscription.close()
    }
  }, [encounterId, loadKey, setNotice])

  const editable = Boolean(examination?.editable) && !signedSnapshot
  const locked =
    Boolean(signedSnapshot) ||
    examination?.status === "COMPLETED" ||
    (examination !== null && !examination.editable && examination.status !== "AWAITING_LAB")

  const examPatch = useMemo(
    () =>
      buildExaminationPatch(examination, {
        chiefComplaint,
        clinicalSymptoms,
        preliminaryDiagnosis,
        finalDiagnosis,
        secondaryPreliminaryDiagnoses,
        secondaryFinalDiagnoses,
      }),
    [
      chiefComplaint,
      clinicalSymptoms,
      examination,
      finalDiagnosis,
      preliminaryDiagnosis,
      secondaryFinalDiagnoses,
      secondaryPreliminaryDiagnoses,
    ],
  )

  const draftDirty =
    Boolean(examination) &&
    !locked &&
    (examPatch !== null ||
      (treatmentConclusion.trim().length > 0 && !signedSnapshot))

  useEffect(() => {
    onDirtyChange?.(draftDirty)
  }, [draftDirty, onDirtyChange])

  const saveDraft = useCallback(async () => {
    if (!encounterId) return true
    if (!editable) {
      if (
        !locked &&
        (examPatch !== null ||
          (treatmentConclusion.trim().length > 0 && !signedSnapshot))
      ) {
        setActionError(
          "Phiếu khám đang chờ kết quả cận lâm sàng nên chưa thể lưu nháp lên máy chủ. Vui lòng giữ nguyên trang hoặc xác nhận rời mà không lưu.",
        )
        return false
      }
      return true
    }
    if (savingDraft) return false
    const cleanComplaint = chiefComplaint.trim()
    if (cleanComplaint.length < 3 || cleanComplaint.length > 255) {
      setActionError("Lý do khám phải từ 3 đến 255 ký tự.")
      return false
    }
    const cleanSymptoms = clinicalSymptoms.trim()
    if (cleanSymptoms.length > 0 && (cleanSymptoms.length < 5 || cleanSymptoms.length > 2000)) {
      setActionError("Triệu chứng lâm sàng phải từ 5 đến 2000 ký tự.")
      return false
    }
    if (!examPatch) {
      if (treatmentConclusion.trim().length > 0 && !signedSnapshot) {
        setActionError(
          "Kết luận điều trị chỉ được lưu khi bấm 'Ký duyệt & Hoàn tất khám'. Hãy ký duyệt hoặc chọn rời mà không lưu.",
        )
        return false
      }
      setNotice("Thông tin khám hiện tại đã được đồng bộ với máy chủ.")
      return true
    }

    const sentComplaint = chiefComplaint
    const sentSymptoms = clinicalSymptoms
    const sentPrelimCode = preliminaryDiagnosis?.icd10Code ?? ""
    const sentFinalCode = finalDiagnosis?.icd10Code ?? ""
    const sentSecPrelimKey = diagnosisCodesKey(secondaryPreliminaryDiagnoses)
    const sentSecFinalKey = diagnosisCodesKey(secondaryFinalDiagnoses)

    setActionError("")
    setSavingDraft(true)
    try {
      const saved = await encounterService.saveExamination(
        encounterId,
        examPatch,
      )
      setExamState((prev) => ({ ...prev, examination: saved }))
      setChiefComplaint((curr) =>
        curr === sentComplaint ? (saved.chiefComplaint ?? "") : curr,
      )
      setClinicalSymptoms((curr) =>
        curr === sentSymptoms ? (saved.clinicalSymptoms ?? "") : curr,
      )
      setPreliminaryDiagnosis((curr) =>
        (curr?.icd10Code ?? "") === sentPrelimCode
          ? saved.preliminaryDiagnosis
          : curr,
      )
      setSecondaryPreliminaryDiagnoses((curr) =>
        diagnosisCodesKey(curr) === sentSecPrelimKey
          ? (saved.secondaryPreliminaryDiagnoses ?? [])
          : curr,
      )
      setFinalDiagnosis((curr) =>
        (curr?.icd10Code ?? "") === sentFinalCode ? saved.finalDiagnosis : curr,
      )
      setSecondaryFinalDiagnoses((curr) =>
        diagnosisCodesKey(curr) === sentSecFinalKey
          ? (saved.secondaryFinalDiagnoses ?? [])
          : curr,
      )
      setNotice(
        saved.savedAt
          ? `Đã lưu bản nháp lúc ${formatAuditTimestamp(saved.savedAt)}.`
          : "Đã lưu bản nháp phiếu khám.",
      )
      return true
    } catch (err) {
      setActionError(
        getDetailedErrorMessage(err, "Không thể lưu bản nháp phiếu khám."),
      )
      return false
    } finally {
      setSavingDraft(false)
    }
  }, [
    chiefComplaint,
    clinicalSymptoms,
    editable,
    examPatch,
    encounterId,
    finalDiagnosis,
    locked,
    preliminaryDiagnosis,
    savingDraft,
    secondaryFinalDiagnoses,
    secondaryPreliminaryDiagnoses,
    setActionError,
    setNotice,
    signedSnapshot,
    treatmentConclusion,
  ])

  useEffect(() => {
    onRegisterSaveDraft?.(saveDraft)
    return () => onRegisterSaveDraft?.(null)
  }, [onRegisterSaveDraft, saveDraft])

  const awaitingResults = orders.some((order) => order.status !== "COMPLETED")
  const unacknowledgedCompleted = orders.some(
    (order) => order.status === "COMPLETED" && !order.acknowledgedAt,
  )
  const existingPendingCodes = useMemo(
    () =>
      orders
        .filter((order) => order.status !== "COMPLETED")
        .flatMap((order) => order.details.map((d) => d.serviceCode)),
    [orders],
  )
  const viewingResultOrder = useMemo(
    () => orders.find((order) => order.orderId === viewingResultOrderId) ?? null,
    [orders, viewingResultOrderId],
  )

  const completeExam = async () => {
    if (!encounterId || !examination || signingOff) return
    setActionError("")

    if (clinicalSymptoms.trim().length < 5) {
      setActionError(
        "Từ chối ký duyệt: Cần mô tả triệu chứng lâm sàng (tối thiểu 5 ký tự).",
      )
      return
    }
    if (!finalDiagnosis) {
      setActionError(
        "Từ chối ký duyệt: Cần chọn mã ICD-10 chẩn đoán xác định ở phần Kết luận.",
      )
      return
    }
    if (!treatmentConclusion.trim()) {
      setActionError(
        "Từ chối ký duyệt: Yêu cầu nhập Kết luận điều trị trước khi ký duyệt.",
      )
      return
    }
    if (awaitingResults) {
      setActionError(
        "Chưa thể ký duyệt: đang có chỉ định cận lâm sàng chưa hoàn tất kết quả.",
      )
      return
    }
    if (unacknowledgedCompleted) {
      setActionError(
        "Chưa thể ký duyệt: vui lòng mở xem chi tiết và xác nhận đã xem kết quả cận lâm sàng.",
      )
      return
    }

    setSigningOff(true)
    try {
      if (examPatch) {
        const saved = await encounterService.saveExamination(
          encounterId,
          examPatch,
        )
        setExamState((prev) => ({ ...prev, examination: saved }))
      }
      const signed = await encounterService.signOffEncounter(encounterId, {
        treatmentConclusion: treatmentConclusion.trim(),
        disposition:
          disposition === "INPATIENT_ADMISSION"
            ? "OUTPATIENT_COMPLETED"
            : disposition,
        expectedFinalIcd10Code: finalDiagnosis.icd10Code,
      })
      setSignedSnapshot({
        completedAt: signed.completedAt,
        conclusion: signed.treatmentConclusion,
      })
      setExamState((prev) => ({
        ...prev,
        examination: prev.examination
          ? { ...prev.examination, status: signed.status, editable: false }
          : null,
      }))
      setRecentSignedEncounters((prev) => [
        {
          encounterId: signed.encounterId,
          diagnosisLabel: [
            `${finalDiagnosis.icd10Code} - ${finalDiagnosis.diseaseName}`,
            ...secondaryFinalDiagnoses.map(
              (d) => `${d.icd10Code} - ${d.diseaseName}`,
            ),
          ].join("; "),
          completedAt: formatAuditTimestamp(signed.completedAt),
        },
        ...prev.filter((item) => item.encounterId !== signed.encounterId),
      ])
      setNotice(
        `Đã ký duyệt & hoàn tất phiếu khám ${signed.encounterId}. Phiếu đã được khóa bất biến.`,
      )
      onDirtyChange?.(false)
      if (onSignedOff) {
        onSignedOff()
      } else {
        onBackToQueue()
      }
    } catch (err) {
      setActionError(
        getDetailedErrorMessage(err, "Không thể ký duyệt phiếu khám."),
      )
    } finally {
      setSigningOff(false)
    }
  }

  const handleLookupEncounter = async (targetEncounterId: string) => {
    if (lookupLoading) return
    setLookupError(null)
    setLookupLoading(true)
    try {
      const [exam, addendaList, orderList] = await Promise.all([
        encounterService.getExamination(targetEncounterId),
        encounterService.listAddenda(targetEncounterId).catch(() => []),
        paraclinicalService.listOrders(targetEncounterId).catch(() => []),
      ])
      setHistoryDrawer({
        examination: exam,
        addenda: addendaList,
        orders: orderList,
      })
    } catch (err) {
      setLookupError(
        getDetailedErrorMessage(
          err,
          "Không tìm thấy phiếu khám hoặc bạn không có quyền xem.",
        ),
      )
    } finally {
      setLookupLoading(false)
    }
  }

  if (!encounterId) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div className="rounded-xl border border-dashed border-border-strong bg-surface p-8 text-center">
          <div className="font-display text-xl font-bold text-text-primary">
            Chưa chọn lượt khám
          </div>
          <p className="mt-2 text-sm text-text-muted">
            Vui lòng chọn bệnh nhân từ hàng đợi phòng khám hoặc tiếp tục một
            phiên khám đang mở.
          </p>
          <Button className="mt-5" onClick={onBackToQueue}>
            Về hàng đợi phòng khám
          </Button>
        </div>
      </div>
    )
  }

  const patientSummary = examination?.patient
  const departmentLabel = examination?.departmentCode
    ? formatDepartmentLabel(examination.departmentCode)
    : "—"
  const primaryAllergy = healthRecord?.allergies[0]
    ? `${healthRecord.allergies[0].activeIngredient} (${healthRecord.allergies[0].severity})`
    : undefined

  return (
    <div className={`${embedded ? "min-h-full" : "min-h-screen"} bg-canvas pb-28`}>
      <DoctorEncounterHeader
        user={user}
        onLogout={onLogout}
        patient={
          patientSummary
            ? {
                id: patientSummary.patientId,
                name: patientSummary.fullName,
                age: patientSummary.age,
                gender: formatPatientGender(patientSummary.gender),
                allergy: primaryAllergy,
                citizenIdMasked: patientSummary.citizenIdMasked,
                phoneNumberMasked: patientSummary.phoneNumberMasked,
                healthInsuranceNumber: patientSummary.healthInsuranceNumber,
                emergencyContactName: patientSummary.emergencyContactName,
                emergencyContactPhoneMasked:
                  patientSummary.emergencyContactPhoneMasked,
              }
            : undefined
        }
        canUnmaskPii={
          examination?.status === "IN_PROGRESS" ||
          examination?.status === "AWAITING_LAB"
        }
        status={
          examination
            ? STATUS_LABELS[examination.status] ?? examination.status
            : "Đang tải..."
        }
        embedded={embedded}
      />

      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
        {!embedded && (
          <div className="mb-6 flex flex-wrap items-center gap-1 border-b border-border-subtle">
            <Button
              variant="ghost"
              className="rounded-b-none border-b-2 border-brand-primary bg-brand-surface text-brand-deep shadow-none"
            >
              Phiếu khám
            </Button>
            <Button
              variant="ghost"
              className="rounded-b-none text-text-muted"
              onClick={onOpenPrescription}
            >
              Kê đơn điện tử
            </Button>
            <Button
              variant="ghost"
              className="ml-auto rounded-b-none text-text-muted"
              onClick={onBackToQueue}
            >
              Quay lại hàng đợi
            </Button>
          </div>
        )}

        {loading ? (
          <div className="rounded-xl border border-border-subtle bg-surface p-10 text-center text-sm text-text-muted">
            Đang tải dữ liệu lượt khám {encounterId}...
          </div>
        ) : loadError || !examination ? (
          <Notice tone="error">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>{loadError || "Không tải được thông tin lượt khám."}</span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setReloadNonce((n) => n + 1)}
                >
                  Thử lại
                </Button>
                <Button size="sm" variant="ghost" onClick={onBackToQueue}>
                  Quay lại hàng đợi
                </Button>
              </div>
            </div>
          </Notice>
        ) : (
          <>
            <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="text-xs font-medium text-brand-deep">
                  Phiếu <span className="font-mono">{examination.encounterId}</span>
                  {examination.queueNumber ? ` · STT #${examination.queueNumber}` : ""}
                </div>
                <div className="mt-1 font-display text-3xl font-bold text-text-primary">
                  Phiếu khám: {patientSummary?.fullName ?? "Bệnh nhân"}
                </div>
              </div>
              <Button variant="ghost" onClick={onBackToQueue}>
                Quay lại hàng đợi
              </Button>
            </div>

            {actionError && (
              <div className="mb-5">
                <Notice tone="error">{actionError}</Notice>
              </div>
            )}
            {refreshError && (
              <div className="mb-5">
                <Notice tone="error">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span>{refreshError}</span>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setRefreshErrorState(null)
                        setReloadNonce((n) => n + 1)
                      }}
                    >
                      Tải lại phiếu khám
                    </Button>
                  </div>
                </Notice>
              </div>
            )}
            {examination.status === "AWAITING_LAB" && (
              <div className="mb-5">
                <Notice tone="warning">
                  Phiếu khám đang ở trạng thái <strong>Chờ kết quả CLS</strong>.
                  Khi có kết quả cận lâm sàng, vui lòng mở xem và xác nhận đã xem
                  để tiếp tục chỉnh sửa và ký duyệt.
                </Notice>
              </div>
            )}

            <div className="space-y-6">
              <ClinicalSection title="Thông tin bệnh nhân">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <PatientDatum
                    label="Họ và tên"
                    value={patientSummary?.fullName ?? "—"}
                  />
                  <PatientDatum
                    label="Mã bệnh nhân"
                    value={patientSummary?.patientId ?? "—"}
                    mono
                  />
                  <PatientDatum
                    label="Tuổi & Giới tính"
                    value={
                      patientSummary
                        ? `${patientSummary.age} tuổi · ${formatPatientGender(patientSummary.gender)}`
                        : "—"
                    }
                  />
                  <PatientDatum label="Khoa khám" value={departmentLabel} />
                </div>
              </ClinicalSection>

              <ClinicalSection
                title="Hồ sơ sức khỏe"
                action={
                  !editable ? (
                    <Tooltip content="Phiếu khám đang khóa hoặc chờ CLS nên hồ sơ sức khỏe tạm thời chỉ đọc.">
                      <span className="inline-flex cursor-help items-center gap-1.5 rounded-full border border-border-subtle bg-canvas px-3 py-1 text-xs font-semibold text-text-secondary">
                        <Lock
                          aria-hidden="true"
                          strokeWidth={2}
                          className="h-3.5 w-3.5"
                        />
                        Chỉ đọc
                      </span>
                    </Tooltip>
                  ) : undefined
                }
              >
                <PatientHealthRecordPanel
                  healthRecord={healthRecord}
                  loading={loading}
                  error={healthRecordError}
                  editable={editable}
                  onHealthRecordUpdated={() => {
                    void encounterService
                      .getExaminationHealthRecord(encounterId)
                      .then((record) =>
                        setExamState((prev) => ({
                          ...prev,
                          healthRecord: record,
                          healthRecordError: null,
                        })),
                      )
                      .catch(() => {})
                  }}
                  recentSignedEncounters={recentSignedEncounters}
                  lookupLoading={lookupLoading}
                  lookupError={lookupError}
                  onLookupEncounter={(id) => void handleLookupEncounter(id)}
                />
              </ClinicalSection>

              <ClinicalSection title="Khám lâm sàng">
                <Field label="Lý do khám">
                  <TextInput
                    value={chiefComplaint}
                    disabled={!editable}
                    maxLength={255}
                    onChange={(event) => {
                      setChiefComplaint(event.target.value)
                      setActionError("")
                    }}
                  />
                </Field>
                <Field label="Triệu chứng lâm sàng">
                  <TextArea
                    rows={5}
                    value={clinicalSymptoms}
                    disabled={!editable}
                    maxLength={2000}
                    placeholder="Nhập mô tả triệu chứng lâm sàng (5 - 2000 ký tự)..."
                    onChange={(event) => {
                      setClinicalSymptoms(event.target.value)
                      setActionError("")
                    }}
                  />
                </Field>
                <Field label="Chẩn đoán sơ bộ chính (ICD-10)">
                  <IcdSearchPicker
                    value={preliminaryDiagnosis}
                    disabled={!editable}
                    onChange={(next) => {
                      setPreliminaryDiagnosis(next)
                      if (!next) {
                        setSecondaryPreliminaryDiagnoses([])
                      } else {
                        setSecondaryPreliminaryDiagnoses((curr) =>
                          curr.filter((d) => d.icd10Code !== next.icd10Code),
                        )
                      }
                      setActionError("")
                    }}
                  />
                  <div className="mt-2 text-xs text-text-muted">
                    Chọn từ danh mục ICD-10 chuẩn trước khi chỉ định cận lâm sàng.
                  </div>
                </Field>
                <div className="block">
                  <span className="mb-2 block text-sm font-semibold text-text-secondary">
                    Chẩn đoán sơ bộ kèm theo (ICD-10, tùy chọn)
                  </span>
                  <SecondaryIcdPicker
                    primary={preliminaryDiagnosis}
                    values={secondaryPreliminaryDiagnoses}
                    disabled={!editable}
                    onChange={(next) => {
                      setSecondaryPreliminaryDiagnoses(next)
                      setActionError("")
                    }}
                    onPromoteToPrimary={(item) => {
                      const prevPrimary = preliminaryDiagnosis
                      setPreliminaryDiagnosis(item)
                      setSecondaryPreliminaryDiagnoses((curr) => {
                        const withoutPromoted = curr.filter(
                          (d) => d.icd10Code !== item.icd10Code,
                        )
                        return prevPrimary
                          ? [prevPrimary, ...withoutPromoted]
                          : withoutPromoted
                      })
                      setActionError("")
                    }}
                  />
                </div>
              </ClinicalSection>

              <ClinicalSection
                title="Cận lâm sàng"
                action={
                  <Button
                    variant="ghost"
                    className="border border-brand-primary bg-brand-surface text-brand-deep"
                    disabled={!editable}
                    onClick={() => setOrderOpen(true)}
                  >
                    <Plus
                      aria-hidden="true"
                      strokeWidth={1.75}
                      className="mr-2 inline h-4 w-4"
                    />
                    Chỉ định CLS mới
                  </Button>
                }
              >
                <div className="overflow-hidden rounded-xl border border-border-subtle">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-2xl text-left text-sm">
                      <thead className="bg-subsurface text-xs text-text-muted">
                        <tr>
                          {["Phiếu chỉ định / Dịch vụ", "Trạng thái", "Kết quả"].map(
                            (heading) => (
                              <th
                                key={heading}
                                className="px-4 py-3 font-semibold"
                              >
                                {heading}
                              </th>
                            ),
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {orders.map((order) => {
                          const completedCount = order.details.filter(
                            (d) => d.status === "COMPLETED",
                          ).length
                          const hasAnyResult = completedCount > 0
                          return (
                            <tr
                              key={order.orderId}
                              className="border-t border-border-subtle"
                            >
                              <td className="px-4 py-4">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono font-semibold text-brand-deep">
                                    {order.orderId}
                                  </span>
                                  <span className="text-xs font-semibold text-text-secondary">
                                    · {completedCount}/{order.details.length} dịch vụ xong
                                  </span>
                                </div>
                                <div className="mt-1 text-xs text-text-muted">
                                  CĐ sơ bộ: {order.provisionalDiagnosis}
                                </div>
                                <div className="mt-2.5 space-y-1.5">
                                  {order.details.map((detail) => (
                                    <div
                                      key={detail.detailId}
                                      className="flex flex-wrap items-center gap-2 text-xs text-text-secondary"
                                    >
                                      <span className="rounded bg-subsurface px-1.5 py-0.5 font-mono text-[11px] font-semibold text-brand-deep">
                                        {detail.serviceCode}
                                      </span>
                                      <span>{detail.serviceName}</span>
                                      <OrderStatusBadge status={detail.status} />
                                    </div>
                                  ))}
                                </div>
                              </td>
                              <td className="px-4 py-4 align-top">
                                <div className="flex flex-col items-start gap-2">
                                  <OrderStatusBadge status={order.status} />
                                  {order.status === "COMPLETED" &&
                                    (order.acknowledgedAt ? (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-normal-bg px-2.5 py-0.5 text-[11px] font-semibold text-normal">
                                        <FileCheck
                                          aria-hidden="true"
                                          strokeWidth={2}
                                          className="h-3 w-3"
                                        />
                                        Đã xác nhận xem
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-warning-bg px-2.5 py-0.5 text-[11px] font-semibold text-warning">
                                        <Clock
                                          aria-hidden="true"
                                          strokeWidth={2}
                                          className="h-3 w-3"
                                        />
                                        Chờ BS xác nhận
                                      </span>
                                    ))}
                                </div>
                              </td>
                              <td className="px-4 py-4 align-top">
                                {hasAnyResult ? (
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() =>
                                      setViewingResultOrderId(order.orderId)
                                    }
                                  >
                                    {order.status === "COMPLETED"
                                      ? order.acknowledgedAt
                                        ? "Xem chi tiết KQ"
                                        : "Xem & Xác nhận KQ"
                                      : "Xem KQ từng phần"}
                                  </Button>
                                ) : (
                                  <span className="text-text-muted">
                                    Đang chờ kết quả
                                  </span>
                                )}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                    {!orders.length && (
                      <div className="p-8 text-center text-sm text-text-muted">
                        Chưa có chỉ định cận lâm sàng.
                      </div>
                    )}
                  </div>
                </div>
              </ClinicalSection>

              <ClinicalSection title="Kết luận & ký duyệt">
                <Field label="Chẩn đoán xác định chính (ICD-10)">
                  <IcdSearchPicker
                    value={finalDiagnosis}
                    disabled={!editable}
                    onChange={(next) => {
                      setFinalDiagnosis(next)
                      if (!next) {
                        setSecondaryFinalDiagnoses([])
                      } else {
                        setSecondaryFinalDiagnoses((curr) =>
                          curr.filter((d) => d.icd10Code !== next.icd10Code),
                        )
                      }
                      setActionError("")
                    }}
                  />
                  {preliminaryDiagnosis &&
                    finalDiagnosis &&
                    preliminaryDiagnosis.icd10Code !==
                      finalDiagnosis.icd10Code && (
                      <div className="mt-2 text-xs text-warning">
                        Khác chẩn đoán sơ bộ:{" "}
                        {preliminaryDiagnosis.icd10Code} -{" "}
                        {preliminaryDiagnosis.diseaseName}
                      </div>
                    )}
                </Field>
                <div className="block">
                  <span className="mb-2 block text-sm font-semibold text-text-secondary">
                    Chẩn đoán xác định kèm theo / Bệnh đồng mắc (ICD-10, tùy chọn)
                  </span>
                  <SecondaryIcdPicker
                    primary={finalDiagnosis}
                    values={secondaryFinalDiagnoses}
                    disabled={!editable}
                    onChange={(next) => {
                      setSecondaryFinalDiagnoses(next)
                      setActionError("")
                    }}
                    onPromoteToPrimary={(item) => {
                      const prevPrimary = finalDiagnosis
                      setFinalDiagnosis(item)
                      setSecondaryFinalDiagnoses((curr) => {
                        const withoutPromoted = curr.filter(
                          (d) => d.icd10Code !== item.icd10Code,
                        )
                        return prevPrimary
                          ? [prevPrimary, ...withoutPromoted]
                          : withoutPromoted
                      })
                      setActionError("")
                    }}
                  />
                </div>

                <Field label="Hướng điều trị sau khám">
                  <select
                    value={disposition}
                    disabled={!editable}
                    onChange={(event) =>
                      setDisposition(event.target.value as SignOffDisposition)
                    }
                    className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2.5 text-sm text-text-primary focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20 disabled:cursor-not-allowed disabled:bg-subsurface"
                  >
                    {DISPOSITION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                    {disposition === "INPATIENT_ADMISSION" && (
                      <option value="INPATIENT_ADMISSION">
                        Nhập viện điều trị nội trú
                      </option>
                    )}
                  </select>
                  <div className="mt-2 text-xs text-text-muted">
                    Nếu cần kê đơn thuốc điện tử, vui lòng bấm{" "}
                    <strong>Kê đơn thuốc</strong> ở thanh thao tác bên dưới{" "}
                    <strong>trước khi</strong> ký duyệt. Nếu bệnh nhân cần điều
                    trị nội trú, dùng nút <strong>Chỉ định nhập viện</strong>.
                  </div>
                </Field>

                <Field label="Kết luận điều trị">
                  <TextArea
                    rows={5}
                    value={signedSnapshot?.conclusion ?? treatmentConclusion}
                    disabled={!editable}
                    maxLength={2000}
                    placeholder="Nhập kết luận điều trị và dặn dò bệnh nhân..."
                    onChange={(event) => {
                      setTreatmentConclusion(event.target.value)
                      setActionError("")
                    }}
                  />
                </Field>

                {locked && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-strong border-l-4 border-l-text-secondary bg-subsurface p-4">
                      <div>
                        <div className="font-heading font-semibold text-text-primary">
                          Phiếu khám đã khóa
                        </div>
                        <div className="mt-1 text-xs text-text-secondary">
                          {signedSnapshot
                            ? `Đã ký duyệt lúc ${formatAuditTimestamp(signedSnapshot.completedAt)}. `
                            : ""}
                          Dữ liệu gốc chỉ đọc; có thể bổ sung thông tin bằng
                          phụ lục.
                        </div>
                      </div>
                      <Button
                        onClick={() =>
                          setAddendumTarget({
                            encounterId: examination.encounterId,
                            patientName: patientSummary?.fullName ?? "Bệnh nhân",
                            source: "current",
                          })
                        }
                      >
                        Thêm phụ lục bệnh án
                      </Button>
                    </div>
                    {addenda.map((addendum, index) => (
                      <div
                        key={addendum.addendumId}
                        className="rounded-xl border border-border-subtle border-l-4 border-l-brand-primary bg-surface p-4 shadow-clinical-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-sm font-semibold text-text-primary">
                            Phụ lục {index + 1} · {addendum.createdByName}
                          </div>
                          <div className="font-mono text-xs text-text-muted">
                            {formatAuditTimestamp(addendum.createdAt)}
                          </div>
                        </div>
                        <div className="mt-1 text-xs font-semibold text-brand-deep">
                          Lý do: {addendum.reason}
                        </div>
                        <div className="mt-2 text-sm leading-relaxed text-text-secondary">
                          {addendum.content}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </ClinicalSection>
            </div>
          </>
        )}
      </main>

      {examination && (
        <div
          className={`fixed inset-x-0 bottom-0 z-40 border-t border-border-subtle bg-surface/95 px-4 py-3 shadow-lg backdrop-blur sm:px-6 ${
            embedded ? "lg:left-60" : ""
          }`}
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium text-text-muted">
              <Lock aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" />
              {awaitingResults
                ? "Đang chờ đầy đủ kết quả CLS trước khi ký duyệt."
                : unacknowledgedCompleted
                  ? "Cần xác nhận đã xem kết quả CLS trước khi ký duyệt."
                  : "Sau khi ký duyệt, phiếu khám không thể chỉnh sửa trực tiếp."}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="ghost" onClick={onBackToQueue}>
                Hủy
              </Button>
              {canAdmitInpatient(user.role) && patientSummary && (
                <Button
                  variant="secondary"
                  disabled={
                    !editable ||
                    Boolean(admittedRecordId) ||
                    Boolean(issuedTransferId)
                  }
                  onClick={() => setAdmissionOpen(true)}
                  title={
                    admittedRecordId
                      ? `Đang có bệnh án nội trú ${admittedRecordId}`
                      : issuedTransferId
                        ? `Đang có phiếu chuyển viện ${issuedTransferId}`
                        : undefined
                  }
                >
                  {admittedRecordId
                    ? `Nội trú: ${admittedRecordId}`
                    : "Chỉ định nhập viện"}
                </Button>
              )}
              {patientSummary &&
                examination &&
                (examination.status === "IN_PROGRESS" ||
                  examination.status === "AWAITING_LAB" ||
                  Boolean(issuedTransferId) ||
                  Boolean(latestTransferId)) && (
                  <Button
                    variant="secondary"
                    onClick={() => setTransferOpen(true)}
                  >
                    {issuedTransferId
                      ? `Phiếu chuyển viện: ${issuedTransferId}`
                      : locked && latestTransferId
                        ? "Xem phiếu chuyển viện"
                        : "Chuyển viện"}
                  </Button>
                )}
              <Button
                variant="secondary"
                disabled={!editable && !locked}
                onClick={onOpenPrescription}
                title={
                  !editable && !locked
                    ? "Cần xác nhận đã xem kết quả CLS trước khi kê đơn thuốc"
                    : "Mở màn hình kê đơn thuốc điện tử cho lượt khám này"
                }
              >
                {locked ? "Xem đơn thuốc" : "Kê đơn thuốc"}
              </Button>
              <Button
                variant="ghost"
                className="border border-border-subtle"
                disabled={!editable || savingDraft || examPatch === null}
                onClick={() => void saveDraft()}
              >
                {savingDraft ? "Đang lưu..." : "Lưu nháp"}
              </Button>
              <Button
                variant="success"
                disabled={!editable || signingOff}
                onClick={() => void completeExam()}
              >
                <Check
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="mr-2 inline h-4 w-4"
                />
                {locked
                  ? "Phiếu khám đã khóa"
                  : signingOff
                    ? "Đang ký duyệt..."
                    : "Ký duyệt & Hoàn tất khám"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {orderOpen && examination && patientSummary && (
        <ClinicalOrderModal
          encounterId={examination.encounterId}
          patient={{
            id: patientSummary.patientId,
            name: patientSummary.fullName,
            age: patientSummary.age,
            gender: formatPatientGender(patientSummary.gender),
            departmentLabel,
          }}
          defaultDiagnosis={
            preliminaryDiagnosis
              ? [
                  `${preliminaryDiagnosis.icd10Code} - ${preliminaryDiagnosis.diseaseName}`,
                  ...secondaryPreliminaryDiagnoses.map(
                    (d) => `${d.icd10Code} - ${d.diseaseName}`,
                  ),
                ].join("; ")
              : chiefComplaint
          }
          existingPendingCodes={existingPendingCodes}
          onClose={() => setOrderOpen(false)}
          onCreated={(created) => {
            setExamState((prev) => ({
              ...prev,
              orders: [created, ...prev.orders],
              examination: prev.examination
                ? {
                    ...prev.examination,
                    status: "AWAITING_LAB",
                    editable: false,
                  }
                : null,
            }))
            setOrderOpen(false)
            setNotice(
              `Đã tạo phiếu chỉ định ${created.orderId} gồm ${created.details.length} dịch vụ và gửi sang hàng đợi KTV.`,
            )
          }}
        />
      )}

      {viewingResultOrder && examination && patientSummary && (
        <ClinicalOrderResultModal
          encounterId={examination.encounterId}
          order={viewingResultOrder}
          patientName={patientSummary.fullName}
          patientId={patientSummary.patientId}
          onClose={() => setViewingResultOrderId(null)}
          onAcknowledged={(updatedOrder) => {
            const targetEncounterId = examination.encounterId
            setExamState((prev) => ({
              ...prev,
              orders: prev.orders.map((o) =>
                o.orderId === updatedOrder.orderId ? updatedOrder : o,
              ),
            }))
            setViewingResultOrderId(null)
            setRefreshErrorState(null)
            setNotice(
              `Đã xác nhận xem đầy đủ kết quả phiếu ${updatedOrder.orderId}.`,
            )
            void encounterService
              .getExamination(targetEncounterId)
              .then((refreshedExam) => {
                if (mountedEncounterRef.current !== targetEncounterId) return
                setExamState((prev) => ({
                  ...prev,
                  examination: refreshedExam,
                }))
              })
              .catch((err) => {
                if (
                  mountedEncounterRef.current !== targetEncounterId ||
                  isAbortError(err)
                ) {
                  return
                }
                setRefreshErrorState({
                  key: loadKey,
                  message: getDetailedErrorMessage(
                    err,
                    "Đã xác nhận xem kết quả CLS nhưng không thể tải lại trạng thái phiếu khám. Vui lòng tải lại.",
                  ),
                })
              })
          }}
        />
      )}

      {historyDrawer && (
        <HistoricalEncounterDrawer
          examination={historyDrawer.examination}
          addenda={historyDrawer.addenda}
          orders={historyDrawer.orders}
          onClose={() => setHistoryDrawer(null)}
          onRequestAddendum={(targetId, targetPatientName) =>
            setAddendumTarget({
              encounterId: targetId,
              patientName: targetPatientName,
              source: "historical",
            })
          }
        />
      )}

      {admissionOpen && examination && patientSummary && (
        <AdmissionModal
          patient={{
            code: patientSummary.patientId,
            name: patientSummary.fullName,
            age: patientSummary.age,
            gender: formatPatientGender(patientSummary.gender),
            encounterId: examination.encounterId,
          }}
          user={user}
          defaultIcd={(finalDiagnosis ?? preliminaryDiagnosis)?.icd10Code ?? ""}
          defaultDiagnosis={
            (finalDiagnosis ?? preliminaryDiagnosis)?.diseaseName ?? ""
          }
          onBeforeSubmit={examPatch ? saveDraft : undefined}
          onClose={() => setAdmissionOpen(false)}
          onSuccess={(record) => {
            const admissionConclusion =
              record.sourceEncounter?.treatmentConclusion?.trim() ||
              `Nhập viện điều trị nội trú (${record.inpatientId}) tại khoa ${record.treatmentDepartmentCode}`
            setAdmissionOpen(false)
            setAdmittedRecord({
              encounterId: examination.encounterId,
              inpatientId: record.inpatientId,
            })
            setDisposition("INPATIENT_ADMISSION")
            setTreatmentConclusion(admissionConclusion)
            setSignedSnapshot({
              completedAt:
                record.sourceEncounter?.completedAt ?? record.indicatedAt,
              conclusion: admissionConclusion,
            })
            setExamState((prev) => ({
              ...prev,
              examination: prev.examination
                ? {
                    ...prev.examination,
                    status: record.sourceEncounter?.status ?? "COMPLETED",
                    editable: false,
                  }
                : null,
            }))
            setNotice(
              `Đã tạo bệnh án nội trú ${record.inpatientId}. ${patientSummary.fullName} đã vào hàng chờ xếp giường (${record.treatmentDepartmentCode}).`,
            )
          }}
        />
      )}

      {transferOpen && examination && (
        <OutpatientTransferModal
          encounterId={examination.encounterId}
          readOnly={locked}
          onClose={() => setTransferOpen(false)}
          onChanged={(summary) => {
            setLatestTransferId(summary.transferId)
            if (summary.status === "ISSUED") {
              setIssuedTransferId(summary.transferId)
              setNotice(
                `Đã ký phiếu chuyển viện ${summary.transferId}. Phiếu khám vẫn mở cho đến khi xác nhận rời viện.`,
              )
            } else if (summary.status === "CANCELLED") {
              setIssuedTransferId(null)
              setNotice(
                `Đã hủy phiếu chuyển viện ${summary.transferId}. Bạn có thể tiếp tục khám.`,
              )
            } else if (summary.status === "DEPARTED") {
              setIssuedTransferId(null)
              setExamState((prev) => ({
                ...prev,
                examination: prev.examination
                  ? {
                      ...prev.examination,
                      status: "COMPLETED",
                      editable: false,
                    }
                  : null,
              }))
              setNotice(
                `Bệnh nhân đã rời viện theo phiếu ${summary.transferId}. Phiếu khám đã hoàn tất và khóa.`,
              )
            }
          }}
        />
      )}

      {addendumTarget && (
        <MedicalRecordAddendumModal
          patientName={addendumTarget.patientName}
          encounterId={addendumTarget.encounterId}
          onClose={() => setAddendumTarget(null)}
          onSave={async (payload, idempotencyKey) => {
            const { addendum, replayed } = await encounterService.createAddendum(
              addendumTarget.encounterId,
              payload,
              idempotencyKey,
            )
            if (addendumTarget.source === "current") {
              setExamState((prev) => ({
                ...prev,
                addenda: prev.addenda.some(
                  (item) => item.addendumId === addendum.addendumId,
                )
                  ? prev.addenda
                  : [...prev.addenda, addendum],
              }))
            } else {
              setHistoryDrawer((prev) =>
                prev && prev.examination.encounterId === addendumTarget.encounterId
                  ? {
                      ...prev,
                      addenda: prev.addenda.some(
                        (item) => item.addendumId === addendum.addendumId,
                      )
                        ? prev.addenda
                        : [...prev.addenda, addendum],
                    }
                  : prev,
              )
            }
            setAddendumTarget(null)
            setNotice(
              replayed
                ? `Phụ lục ${addendum.addendumId} đã được ghi nhận trước đó (chống trùng Idempotency-Key).`
                : `Đã lưu phụ lục ${addendum.addendumId}. Nội dung gốc vẫn được giữ nguyên.`,
            )
          }}
        />
      )}

      {toastNode}
    </div>
  )
}

function ClinicalSection({
  number,
  title,
  description,
  action,
  children,
}: {
  number?: string
  title: string
  description?: string
  action?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-sm">
      <div className="flex flex-wrap items-start gap-4 border-b border-border-subtle p-5">
        {number && (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-surface font-mono text-sm font-bold text-brand-deep">
            {number}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="font-display text-lg font-semibold text-text-primary">
            {title}
          </div>
          {description && (
            <div className="mt-1 text-xs text-text-muted">{description}</div>
          )}
        </div>
        {action}
      </div>
      <div className="space-y-5 p-5">{children}</div>
    </section>
  )
}

function OrderStatusBadge({ status }: { status: string }) {
  const meta = ORDER_STATUS_BADGE[status] ?? {
    label: formatParaclinicalStatusLabel(status as BackendParaclinicalStatus),
    badgeClass: "bg-subsurface text-text-secondary",
    tooltip: status,
  }
  return (
    <Tooltip content={meta.tooltip}>
      <span
        className={`inline-flex cursor-help rounded-full px-3 py-1 text-xs font-semibold ${meta.badgeClass}`}
      >
        {meta.label}
      </span>
    </Tooltip>
  )
}

function PatientDatum({
  label,
  value,
  mono = false,
}: {
  label: string
  value: string
  mono?: boolean
}) {
  return (
    <div className="rounded-lg border border-border-subtle bg-canvas p-4">
      <div className="text-xs font-medium text-text-muted">{label}</div>
      <div
        className={`mt-1 font-semibold text-text-primary ${
          mono ? "font-mono" : ""
        }`}
      >
        {value}
      </div>
    </div>
  )
}

function Field({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-semibold text-text-secondary">
        {label}
      </span>
      {children}
    </label>
  )
}

function IcdSearchPicker({
  value,
  onChange,
  disabled,
}: {
  value: ExaminationDiagnosis | null
  onChange: (value: ExaminationDiagnosis | null) => void
  disabled: boolean
}) {
  const [query, setQuery] = useState("")
  const [searchState, setSearchState] = useState<{
    settledQuery: string
    items: Icd10SuggestionResponse[]
    error: string | null
  }>({ settledQuery: "", items: [], error: null })

  const trimmedQuery = query.trim()
  const alnumCount = trimmedQuery.replace(/[^\p{L}\p{N}]/gu, "").length
  const hasMinQuery = !disabled && alnumCount >= 2
  const searching = hasMinQuery && searchState.settledQuery !== trimmedQuery

  useEffect(() => {
    if (!hasMinQuery) return
    const controller = new AbortController()
    let active = true

    const timer = window.setTimeout(() => {
      encounterService
        .searchIcd10(trimmedQuery, 10, { signal: controller.signal })
        .then((items) => {
          if (!active) return
          setSearchState({
            settledQuery: trimmedQuery,
            items,
            error: null,
          })
        })
        .catch((err) => {
          if (!active || isAbortError(err)) return
          setSearchState({
            settledQuery: trimmedQuery,
            items: [],
            error: getDetailedErrorMessage(
              err,
              "Không thể tra cứu danh mục ICD-10.",
            ),
          })
        })
    }, 250)

    return () => {
      active = false
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [hasMinQuery, trimmedQuery])

  return (
    <div className="space-y-2">
      {value && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand-primary/40 bg-brand-surface px-3.5 py-2.5 text-sm">
          <div>
            <span className="font-mono font-bold text-brand-deep">
              {value.icd10Code}
            </span>
            <span className="text-text-primary"> — {value.diseaseName}</span>
          </div>
          {!disabled && (
            <button
              type="button"
              onClick={() => onChange(null)}
              aria-label="Xóa mã chẩn đoán đã chọn"
              className="inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-xs font-semibold text-text-secondary hover:bg-surface hover:text-critical"
            >
              <X aria-hidden="true" className="h-3.5 w-3.5" />
              Bỏ chọn
            </button>
          )}
        </div>
      )}

      {!disabled && (
        <>
          <div className="relative">
            <Search
              aria-hidden="true"
              strokeWidth={1.75}
              className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-text-muted"
            />
            <TextInput
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="pl-10"
              placeholder="Nhập mã hoặc tên bệnh (tối thiểu 2 ký tự) để tìm từ danh mục ICD-10..."
            />
          </div>

          {hasMinQuery && (
            <div className="overflow-hidden rounded-lg border border-border-subtle bg-surface shadow-lg">
              {searching ? (
                <div className="px-4 py-3 text-xs text-text-muted">
                  Đang tra cứu danh mục ICD-10...
                </div>
              ) : searchState.error ? (
                <div className="px-4 py-3 text-xs font-semibold text-critical">
                  {searchState.error}
                </div>
              ) : searchState.items.length === 0 ? (
                <div className="px-4 py-3 text-xs text-text-muted">
                  Không tìm thấy mã bệnh ICD-10 chuẩn. Vui lòng thử từ khóa khác.
                </div>
              ) : (
                searchState.items.map((item, index) => (
                  <button
                    key={item.icd10Code}
                    type="button"
                    onClick={() => {
                      onChange({
                        icd10Code: item.icd10Code,
                        diseaseName: item.diseaseNameVi,
                      })
                      setQuery("")
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left text-sm transition-colors hover:bg-brand-surface/70 ${
                      index > 0 ? "border-t border-border-subtle" : ""
                    }`}
                  >
                    <span>
                      <span className="font-mono font-bold text-brand-deep">
                        {item.icd10Code}
                      </span>
                      <span className="text-text-primary">
                        {" "}
                        - {item.diseaseNameVi}
                      </span>
                    </span>
                    {item.specialtyGroup && (
                      <span className="shrink-0 rounded-full bg-subsurface px-2 py-0.5 text-[11px] text-text-muted">
                        {item.specialtyGroup}
                      </span>
                    )}
                  </button>
                ))
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function SecondaryIcdPicker({
  primary,
  values,
  onChange,
  onPromoteToPrimary,
  disabled,
}: {
  primary: ExaminationDiagnosis | null
  values: ExaminationDiagnosis[]
  onChange: (next: ExaminationDiagnosis[]) => void
  onPromoteToPrimary: (item: ExaminationDiagnosis) => void
  disabled: boolean
}) {
  const [query, setQuery] = useState("")
  const [searchState, setSearchState] = useState<{
    settledQuery: string
    items: Icd10SuggestionResponse[]
    error: string | null
  }>({ settledQuery: "", items: [], error: null })

  const canAddMore =
    !disabled && Boolean(primary) && values.length < MAX_SECONDARY_DIAGNOSES
  const trimmedQuery = query.trim()
  const alnumCount = trimmedQuery.replace(/[^\p{L}\p{N}]/gu, "").length
  const hasMinQuery = canAddMore && alnumCount >= 2
  const searching = hasMinQuery && searchState.settledQuery !== trimmedQuery

  useEffect(() => {
    if (!hasMinQuery) return
    const controller = new AbortController()
    let active = true

    const timer = window.setTimeout(() => {
      encounterService
        .searchIcd10(trimmedQuery, 10, { signal: controller.signal })
        .then((items) => {
          if (!active) return
          setSearchState({
            settledQuery: trimmedQuery,
            items,
            error: null,
          })
        })
        .catch((err) => {
          if (!active || isAbortError(err)) return
          setSearchState({
            settledQuery: trimmedQuery,
            items: [],
            error: getDetailedErrorMessage(
              err,
              "Không thể tra cứu danh mục ICD-10.",
            ),
          })
        })
    }, 250)

    return () => {
      active = false
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [hasMinQuery, trimmedQuery])

  const excludedCodes = useMemo(() => {
    const set = new Set<string>(values.map((v) => v.icd10Code))
    if (primary) set.add(primary.icd10Code)
    return set
  }, [primary, values])

  const availableResults = useMemo(
    () => searchState.items.filter((item) => !excludedCodes.has(item.icd10Code)),
    [excludedCodes, searchState.items],
  )

  return (
    <div className="space-y-2">
      {values.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {values.map((item) => (
            <div
              key={item.icd10Code}
              className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-border-subtle bg-subsurface px-3 py-1.5 text-xs"
            >
              <span className="font-mono font-bold text-brand-deep">
                {item.icd10Code}
              </span>
              <span className="text-text-primary">— {item.diseaseName}</span>
              {!disabled && (
                <>
                  <button
                    type="button"
                    onClick={() => onPromoteToPrimary(item)}
                    className="ml-1 cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-semibold text-brand-deep hover:bg-brand-surface"
                    title="Chuyển thành chẩn đoán chính"
                  >
                    Đặt làm chính
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChange(
                        values.filter((v) => v.icd10Code !== item.icd10Code),
                      )
                    }
                    aria-label={`Gỡ chẩn đoán kèm theo ${item.icd10Code}`}
                    className="cursor-pointer rounded p-0.5 text-text-muted hover:bg-surface hover:text-critical"
                  >
                    <X aria-hidden="true" className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      {!disabled &&
        (!primary ? (
          <div className="text-xs text-text-muted">
            Chọn chẩn đoán chính trước để thêm các chẩn đoán kèm theo (tối đa{" "}
            {MAX_SECONDARY_DIAGNOSES} bệnh).
          </div>
        ) : values.length >= MAX_SECONDARY_DIAGNOSES ? (
          <div className="text-xs text-text-muted">
            Đã đạt giới hạn tối đa {MAX_SECONDARY_DIAGNOSES} chẩn đoán kèm theo.
          </div>
        ) : (
          <>
            <div className="relative">
              <Plus
                aria-hidden="true"
                strokeWidth={1.75}
                className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-text-muted"
              />
              <TextInput
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="pl-10"
                placeholder={`Thêm bệnh kèm theo từ danh mục ICD-10 (${values.length}/${MAX_SECONDARY_DIAGNOSES})...`}
              />
            </div>

            {hasMinQuery && (
              <div className="overflow-hidden rounded-lg border border-border-subtle bg-surface shadow-lg">
                {searching ? (
                  <div className="px-4 py-3 text-xs text-text-muted">
                    Đang tra cứu danh mục ICD-10...
                  </div>
                ) : searchState.error ? (
                  <div className="px-4 py-3 text-xs font-semibold text-critical">
                    {searchState.error}
                  </div>
                ) : availableResults.length === 0 ? (
                  <div className="px-4 py-3 text-xs text-text-muted">
                    Không tìm thấy mã bệnh ICD-10 mới phù hợp.
                  </div>
                ) : (
                  availableResults.map((item, index) => (
                    <button
                      key={item.icd10Code}
                      type="button"
                      onClick={() => {
                        onChange([
                          ...values,
                          {
                            icd10Code: item.icd10Code,
                            diseaseName: item.diseaseNameVi,
                          },
                        ])
                        setQuery("")
                      }}
                      className={`flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left text-sm transition-colors hover:bg-brand-surface/70 ${
                        index > 0 ? "border-t border-border-subtle" : ""
                      }`}
                    >
                      <span>
                        <span className="font-mono font-bold text-brand-deep">
                          {item.icd10Code}
                        </span>
                        <span className="text-text-primary">
                          {" "}
                          - {item.diseaseNameVi}
                        </span>
                      </span>
                      {item.specialtyGroup && (
                        <span className="shrink-0 rounded-full bg-subsurface px-2 py-0.5 text-[11px] text-text-muted">
                          {item.specialtyGroup}
                        </span>
                      )}
                    </button>
                  ))
                )}
              </div>
            )}
          </>
        ))}
    </div>
  )
}
