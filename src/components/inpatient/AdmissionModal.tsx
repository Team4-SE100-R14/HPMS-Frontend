import { useCallback, useEffect, useState } from "react"
import Button from "@/components/ui/Button"
import FieldLabel from "@/components/ui/FieldLabel"
import NamedIcon from "@/components/ui/NamedIcon"
import { useToast } from "@/components/ui/useToast"
import { getErrorMessage, isAbortError } from "@/services/apiError"
import {
  ADMISSION_DIAGNOSIS_MAX_LENGTH,
  ADMISSION_DIAGNOSIS_MIN_LENGTH,
  createIdempotencyKey,
  inpatientCareService,
  validateAdmissionForm,
} from "@/services/inpatientCareService"
import type { AuthUser } from "@/types/account"
import type {
  AdmissionResponse,
  DoctorSummaryDto,
  InpatientDepartmentResponse,
} from "@/types/inpatient"
import DialogShell, { ErrorBanner } from "./DialogShell"

const ICD10_ADMISSION_SUGGESTIONS: ReadonlyArray<readonly [string, string]> = [
  ["J18.9", "Viêm phổi, không đặc hiệu"],
  ["J00", "Viêm mũi họng cấp"],
  ["I10", "Tăng huyết áp vô căn"],
  ["E11.9", "Đái tháo đường típ 2"],
  ["K35.8", "Viêm ruột thừa cấp khác"],
]

const CONTROL =
  "w-full rounded-lg border border-slate-300 bg-white text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-cyan-600 focus:ring-3 focus:ring-cyan-100"

export interface AdmissionPatient {
  code: string
  name: string
  age?: number
  gender?: string
  encounterId?: string
}

export default function AdmissionModal({
  patient,
  user,
  defaultIcd = "",
  defaultDiagnosis = "",
  departmentsOverride,
  doctorsOverride,
  onBeforeSubmit,
  onClose,
  onSuccess,
}: {
  patient: AdmissionPatient
  user: AuthUser
  defaultIcd?: string
  defaultDiagnosis?: string
  departmentsOverride?: InpatientDepartmentResponse[]
  doctorsOverride?: DoctorSummaryDto[]
  onBeforeSubmit?: () => Promise<boolean>
  onClose: () => void
  onSuccess: (record: AdmissionResponse) => void
}) {
  const [departments, setDepartments] = useState<InpatientDepartmentResponse[]>(
    departmentsOverride ?? [],
  )
  const [departmentsLoading, setDepartmentsLoading] = useState(
    !departmentsOverride,
  )
  const [doctors, setDoctors] = useState<DoctorSummaryDto[]>(
    doctorsOverride ?? [],
  )
  const [doctorsLoading, setDoctorsLoading] = useState(
    Boolean(!doctorsOverride && departmentsOverride?.[0]?.departmentCode),
  )

  const [departmentCode, setDepartmentCode] = useState(
    departmentsOverride?.[0]?.departmentCode ?? "",
  )
  const [doctorId, setDoctorId] = useState(
    doctorsOverride?.[0]?.staffId ?? "",
  )
  const [icd10Code, setIcd10Code] = useState(defaultIcd)
  const [admissionDiagnosis, setAdmissionDiagnosis] = useState(defaultDiagnosis)
  const [submitting, setSubmitting] = useState(false)
  const [error, setErrorState] = useState("")
  const { show: showToast } = useToast()
  const setError = useCallback(
    (msg: string) => {
      setErrorState(msg)
      if (msg.trim()) showToast(msg, "error")
    },
    [showToast],
  )
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    createIdempotencyKey(),
  )

  useEffect(() => {
    if (departmentsOverride) return
    const controller = new AbortController()
    void Promise.resolve().then(async () => {
      if (controller.signal.aborted) return
      try {
        const list = await inpatientCareService.listInpatientDepartments({
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setDepartments(list)
        setDepartmentsLoading(false)
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted) return
        setError(
          getErrorMessage(err, "Không thể tải danh sách khoa điều trị nội trú."),
        )
        setDepartmentsLoading(false)
      }
    })
    return () => controller.abort()
  }, [departmentsOverride, setError])

  useEffect(() => {
    if (doctorsOverride || !departmentCode) return
    const controller = new AbortController()
    void Promise.resolve().then(async () => {
      if (controller.signal.aborted) return
      try {
        const list = await inpatientCareService.listDepartmentDoctors(
          departmentCode,
          { signal: controller.signal },
        )
        if (controller.signal.aborted) return
        setDoctors(list)
        const matchedUser = list.find(
          (item) => item.staffId === user.id || item.fullName === user.name,
        )
        setDoctorId(matchedUser?.staffId ?? list[0]?.staffId ?? "")
        setDoctorsLoading(false)
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted) return
        setDoctors([])
        setDoctorId("")
        setError(
          getErrorMessage(err, "Không thể tải danh sách bác sĩ của khoa."),
        )
        setDoctorsLoading(false)
      }
    })
    return () => controller.abort()
  }, [departmentCode, doctorsOverride, setError, user.id, user.name])

  const validation = validateAdmissionForm({
    treatmentDepartmentCode: departmentCode,
    attendingDoctorId: doctorId,
    admissionDiagnosis,
    icd10Code,
  })
  const hasEncounterId = Boolean(patient.encounterId?.trim())
  const valid =
    hasEncounterId && Boolean(validation.payload) && !submitting

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!valid || !validation.payload || !patient.encounterId) return
    setSubmitting(true)
    setError("")
    try {
      if (onBeforeSubmit) {
        const saved = await onBeforeSubmit()
        if (!saved) {
          setError(
            "Không thể lưu thay đổi trên phiếu khám trước khi nhập viện. Vui lòng kiểm tra lại triệu chứng và chẩn đoán.",
          )
          return
        }
      }
      const created = await inpatientCareService.admitPatient(
        patient.encounterId,
        validation.payload,
        idempotencyKey,
      )
      setIdempotencyKey(createIdempotencyKey())
      onSuccess(created)
    } catch (err) {
      setError(getErrorMessage(err, "Không thể lập bệnh án nhập viện lúc này."))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <DialogShell
      id="admission"
      title="Chỉ định nhập viện"
      onClose={onClose}
      dismissible={!submitting}
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Hủy
          </Button>
          <Button type="submit" form="admission-form" disabled={!valid}>
            {submitting ? "Đang tạo bệnh án..." : "Xác nhận nhập viện"}
          </Button>
        </>
      }
    >
      <form id="admission-form" onSubmit={(e) => void submit(e)} className="space-y-5">
        {!hasEncounterId && (
          <ErrorBanner title="Thiếu mã lượt khám">
            Không thể chỉ định nhập viện vì chưa xác định được mã phiếu khám ngoại trú.
          </ErrorBanner>
        )}
        {error && (
          <ErrorBanner title="Không thể tạo bệnh án mới">{error}</ErrorBanner>
        )}

        <div className="grid gap-4 rounded-xl border border-cyan-100 bg-cyan-50/60 p-4 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <div className="text-xs font-medium text-slate-500">Bệnh nhân</div>
            <div className="mt-1 font-bold text-slate-900">{patient.name}</div>
            <div className="mt-0.5 font-mono text-xs font-semibold text-cyan-700">
              {patient.code}
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Tuổi / giới</div>
            <div className="mt-1 text-sm font-bold text-slate-800">
              {patient.age ?? "—"} · {patient.gender ?? "—"}
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Phiếu khám</div>
            <div className="mt-1 font-mono text-sm font-bold text-slate-800">
              {patient.encounterId ?? "—"}
            </div>
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="admission-department" required>
              Khoa điều trị
            </FieldLabel>
            <select
              id="admission-department"
              value={departmentCode}
              disabled={departmentsLoading || submitting}
              onChange={(event) => {
                const next = event.target.value
                setDepartmentCode(next)
                setDoctorId("")
                if (!doctorsOverride) {
                  setDoctors([])
                  setDoctorsLoading(Boolean(next))
                }
                setIdempotencyKey(createIdempotencyKey())
              }}
              className={`${CONTROL} h-11 px-3`}
            >
              <option value="">
                {departmentsLoading ? "Đang tải khoa..." : "Chọn khoa điều trị"}
              </option>
              {departments.map((item) => (
                <option key={item.departmentCode} value={item.departmentCode}>
                  {item.departmentName} ({item.departmentCode})
                </option>
              ))}
            </select>
          </div>

          <div>
            <FieldLabel htmlFor="admission-doctor" required>
              Bác sĩ phụ trách
            </FieldLabel>
            <select
              id="admission-doctor"
              disabled={!departmentCode || doctorsLoading || submitting}
              value={doctorId}
              onChange={(event) => {
                setDoctorId(event.target.value)
                setIdempotencyKey(createIdempotencyKey())
              }}
              className={`${CONTROL} h-11 px-3 disabled:bg-slate-100 disabled:text-slate-400`}
            >
              <option value="">
                {!departmentCode
                  ? "Chọn khoa điều trị trước"
                  : doctorsLoading
                    ? "Đang tải bác sĩ..."
                    : "Chọn bác sĩ phụ trách"}
              </option>
              {doctors.map((item) => (
                <option key={item.staffId} value={item.staffId}>
                  {item.fullName} ({item.staffId})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="admission-icd" required>
            Mã ICD-10
          </FieldLabel>
          <input
            id="admission-icd"
            list="admission-icd-options"
            value={icd10Code}
            maxLength={20}
            disabled={submitting}
            placeholder="VD: J18.9"
            onChange={(event) => {
              setIcd10Code(event.target.value)
              setIdempotencyKey(createIdempotencyKey())
            }}
            className={`${CONTROL} h-11 px-3 font-mono`}
          />
          <datalist id="admission-icd-options">
            {ICD10_ADMISSION_SUGGESTIONS.map(([code, label]) => (
              <option key={code} value={code}>
                {code} - {label}
              </option>
            ))}
          </datalist>
        </div>

        <div>
          <FieldLabel htmlFor="admission-diagnosis" required>
            Chẩn đoán nhập viện
          </FieldLabel>
          <textarea
            id="admission-diagnosis"
            value={admissionDiagnosis}
            maxLength={ADMISSION_DIAGNOSIS_MAX_LENGTH}
            rows={3}
            disabled={submitting}
            onChange={(event) => {
              setAdmissionDiagnosis(event.target.value)
              setIdempotencyKey(createIdempotencyKey())
            }}
            placeholder="Nhập chẩn đoán chuyên môn khi nhập viện..."
            className={`${CONTROL} resize-none p-3`}
          />
          <div className="mt-1.5 flex justify-between text-xs">
            <span
              className={
                admissionDiagnosis.length > 0 &&
                validation.errors.admissionDiagnosis
                  ? "text-red-600"
                  : "text-slate-500"
              }
            >
              Tối thiểu {ADMISSION_DIAGNOSIS_MIN_LENGTH} ký tự
            </span>
            <span className="font-medium text-slate-500">
              {admissionDiagnosis.trim().length} /{" "}
              {ADMISSION_DIAGNOSIS_MAX_LENGTH}
            </span>
          </div>
        </div>

        <div className="flex gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm leading-6 text-blue-800">
          <NamedIcon name="info" className="mt-0.5 size-5 shrink-0" />
          <p>
            Mã bệnh án nội trú sẽ được hệ thống tự động tạo theo định dạng{" "}
            <strong>BA-YY-xxxx</strong>, khóa phiếu khám ngoại trú và chuyển
            bệnh nhân vào hàng chờ xếp giường của khoa được chọn.
          </p>
        </div>
      </form>
    </DialogShell>
  )
}
