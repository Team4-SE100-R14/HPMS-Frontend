import type { ReactNode } from "react"
import Button from "@/components/ui/Button"
import { Calendar, Lock, Plus, Stethoscope, User, X } from "@/components/ui/Icon"
import { PatientIdentityStrip } from "@/components/ui/MaskedPiiBadge"
import Modal from "@/components/ui/Modal"
import { formatDepartmentLabel } from "@/services"
import type { AddendumResponse, ExaminationResponse } from "@/types/consultation"
import type { ParaclinicalOrderResponse } from "@/types/paraclinical"
import { formatAuditTimestamp } from "@/utils/auditLog"

export default function HistoricalEncounterDrawer({
  examination,
  addenda,
  orders,
  onClose,
  onRequestAddendum,
}: {
  examination: ExaminationResponse
  addenda: AddendumResponse[]
  orders: ParaclinicalOrderResponse[]
  onClose: () => void
  onRequestAddendum: (encounterId: string, patientName: string) => void
}) {
  const patientName = examination.patient?.fullName ?? "Bệnh nhân"
  const patientId = examination.patient?.patientId ?? "—"
  const departmentName = examination.departmentCode
    ? formatDepartmentLabel(examination.departmentCode)
    : "—"
  const isCompleted = examination.status === "COMPLETED" && !examination.editable

  return (
    <Modal
      titleId="historical-encounter-title"
      descriptionId="historical-encounter-desc"
      widthClass="max-w-4xl"
      onClose={onClose}
    >
      <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-6 py-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-brand-surface px-2.5 py-0.5 font-mono text-xs font-bold text-brand-deep">
              {examination.encounterId}
            </span>
            {isCompleted && (
              <span className="inline-flex items-center gap-1 rounded-full bg-subsurface px-2.5 py-0.5 text-xs font-semibold text-text-secondary">
                <Lock aria-hidden="true" strokeWidth={2} className="h-3 w-3" />
                Đã khóa
              </span>
            )}
          </div>
          <h2
            id="historical-encounter-title"
            className="mt-2 font-display text-xl font-semibold text-text-primary"
          >
            Chi tiết phiếu khám
          </h2>
          <p
            id="historical-encounter-desc"
            className="mt-1 text-sm text-text-muted"
          >
            {patientName} (<span className="font-mono">{patientId}</span>) ·{" "}
            {departmentName}
          </p>
          {examination.patient && (
            <PatientIdentityStrip
              patientId={examination.patient.patientId}
              citizenIdMasked={examination.patient.citizenIdMasked}
              phoneNumberMasked={examination.patient.phoneNumberMasked}
              healthInsuranceNumber={examination.patient.healthInsuranceNumber}
              emergencyContactName={examination.patient.emergencyContactName}
              emergencyContactPhoneMasked={
                examination.patient.emergencyContactPhoneMasked
              }
              canUnmask={false}
            />
          )}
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

      <div className="space-y-5 p-6">
        <div className="grid gap-3 sm:grid-cols-3">
          <MetaCard
            icon={
              <Calendar
                aria-hidden="true"
                strokeWidth={1.75}
                className="h-4 w-4 text-brand-deep"
              />
            }
            label="Bắt đầu khám"
            value={
              examination.startedAt
                ? formatAuditTimestamp(examination.startedAt)
                : "—"
            }
          />
          <MetaCard
            icon={
              <User
                aria-hidden="true"
                strokeWidth={1.75}
                className="h-4 w-4 text-brand-deep"
              />
            }
            label="Trạng thái"
            value={isCompleted ? "Đã hoàn tất" : examination.status}
          />
          <MetaCard
            icon={
              <Stethoscope
                aria-hidden="true"
                strokeWidth={1.75}
                className="h-4 w-4 text-brand-deep"
              />
            }
            label="Chẩn đoán xác định ICD-10"
            value={
              examination.finalDiagnosis
                ? `${examination.finalDiagnosis.icd10Code} - ${examination.finalDiagnosis.diseaseName}`
                : "—"
            }
          />
        </div>

        <div className="space-y-4 rounded-xl border border-border-subtle bg-canvas p-4">
          <div>
            <div className="text-xs font-semibold text-text-muted">
              Lý do khám
            </div>
            <div className="mt-1 text-sm font-medium text-text-primary">
              {examination.chiefComplaint || "—"}
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold text-text-muted">
              Triệu chứng lâm sàng
            </div>
            <div className="mt-1 text-sm leading-relaxed text-text-secondary">
              {examination.clinicalSymptoms || "—"}
            </div>
          </div>
          {examination.preliminaryDiagnosis && (
            <div>
              <div className="text-xs font-semibold text-text-muted">
                Chẩn đoán sơ bộ
              </div>
              <div className="mt-1 text-sm text-text-secondary">
                {examination.preliminaryDiagnosis.icd10Code} -{" "}
                {examination.preliminaryDiagnosis.diseaseName}
              </div>
              {(examination.secondaryPreliminaryDiagnoses?.length ?? 0) > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {examination.secondaryPreliminaryDiagnoses?.map((item) => (
                    <span
                      key={item.icd10Code}
                      className="inline-flex items-center rounded-md bg-subsurface px-2 py-0.5 text-xs text-text-secondary"
                    >
                      <span className="font-mono font-semibold text-brand-deep">
                        {item.icd10Code}
                      </span>
                      <span className="ml-1">— {item.diseaseName}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
          {(examination.secondaryFinalDiagnoses?.length ?? 0) > 0 && (
            <div>
              <div className="text-xs font-semibold text-text-muted">
                Chẩn đoán xác định kèm theo
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {examination.secondaryFinalDiagnoses?.map((item) => (
                  <span
                    key={item.icd10Code}
                    className="inline-flex items-center rounded-md bg-brand-surface/60 px-2 py-0.5 text-xs text-text-primary"
                  >
                    <span className="font-mono font-semibold text-brand-deep">
                      {item.icd10Code}
                    </span>
                    <span className="ml-1">— {item.diseaseName}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {orders.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-semibold text-text-muted">
              Phiếu chỉ định cận lâm sàng ({orders.length})
            </div>
            <div className="space-y-2">
              {orders.map((order) => (
                <div
                  key={order.orderId}
                  className="rounded-xl border border-border-subtle bg-surface p-3.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-brand-deep">
                      {order.orderId}
                    </span>
                    <span className="text-text-muted">{order.status}</span>
                  </div>
                  <div className="mt-1 text-text-secondary">
                    {order.details.map((d) => d.serviceName).join(", ")}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-3 border-t border-border-subtle pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-text-primary">
                Phụ lục bệnh án ({addenda.length})
              </div>
            </div>
            {isCompleted && (
              <Button
                size="sm"
                onClick={() =>
                  onRequestAddendum(examination.encounterId, patientName)
                }
              >
                <Plus aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" />
                Thêm phụ lục
              </Button>
            )}
          </div>

          {addenda.length ? (
            <div className="space-y-2.5">
              {addenda.map((item, idx) => (
                <div
                  key={item.addendumId}
                  className="rounded-xl border border-border-subtle border-l-4 border-l-brand-primary bg-surface p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-text-primary">
                      Phụ lục #{idx + 1} · {item.createdByName}
                    </span>
                    <span className="font-mono text-text-muted">
                      {formatAuditTimestamp(item.createdAt)}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-semibold text-brand-deep">
                    Lý do: {item.reason}
                  </div>
                  <div className="mt-1.5 text-sm leading-relaxed text-text-secondary">
                    {item.content}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-border-subtle p-4 text-center text-xs text-text-muted">
              Chưa có phụ lục nào cho phiếu khám này.
            </div>
          )}
        </div>
      </div>

      <div className="flex justify-end border-t border-border-subtle bg-canvas px-6 py-4">
        <Button variant="secondary" onClick={onClose}>
          Đóng
        </Button>
      </div>
    </Modal>
  )
}

function MetaCard({
  icon,
  label,
  value,
}: {
  icon: ReactNode
  label: string
  value: string
}) {
  return (
    <div className="rounded-xl border border-border-subtle bg-surface p-3.5">
      <div className="flex items-center gap-1.5 text-xs font-medium text-text-muted">
        {icon}
        <span>{label}</span>
      </div>
      <div className="mt-1.5 text-sm font-semibold text-text-primary">
        {value}
      </div>
    </div>
  )
}
