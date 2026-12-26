import type { AuthUser } from "@/components/layout/TopNav"
import { TopNav } from "@/components/layout/TopNav"
import { PatientIdentityStrip } from "@/components/ui/MaskedPiiBadge"

export interface EncounterHeaderPatient {
  id: string
  name: string
  age: number
  gender: string
  allergy?: string | null
  citizenIdMasked?: string | null
  phoneNumberMasked?: string | null
  healthInsuranceNumber?: string | null
  emergencyContactName?: string | null
  emergencyContactPhoneMasked?: string | null
}

const DEFAULT_HEADER_PATIENT: EncounterHeaderPatient = {
  id: "—",
  name: "Chưa chọn bệnh nhân",
  age: 0,
  gender: "—",
}

export default function DoctorEncounterHeader({
  user,
  onLogout,
  status,
  patient = DEFAULT_HEADER_PATIENT,
  canUnmaskPii = false,
  embedded = false,
}: {
  user: AuthUser
  onLogout: () => void
  status: string
  patient?: EncounterHeaderPatient
  canUnmaskPii?: boolean
  embedded?: boolean
}) {
  return (
    <>
      {!embedded && (
        <TopNav
          user={user}
          onLogout={onLogout}
          title="Bác sĩ"
        />
      )}
      <div className="sticky top-14 z-[var(--z-sticky)] border-b border-border-subtle bg-surface px-4 py-3 shadow-sm sm:px-6">
        <div className="flex flex-wrap items-center gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span className="font-display text-lg font-bold text-text-primary">
                {patient.name}
              </span>
              {patient.age > 0 && (
                <span className="text-sm text-text-secondary">
                  {patient.age} tuổi
                </span>
              )}
              <span className="text-sm text-text-secondary">
                {patient.gender}
              </span>
              <span className="font-mono text-sm font-semibold text-brand-deep">
                Mã BN: {patient.id}
              </span>
              {patient.allergy ? (
                <span className="rounded-full border border-critical-border bg-critical-bg px-3 py-1 text-xs font-bold text-critical">
                  Dị ứng: {patient.allergy}
                </span>
              ) : (
                <span className="rounded-full bg-normal-bg px-3 py-1 text-xs font-semibold text-normal">
                  Chưa ghi nhận dị ứng
                </span>
              )}
            </div>

            <PatientIdentityStrip
              patientId={patient.id}
              citizenIdMasked={patient.citizenIdMasked}
              phoneNumberMasked={patient.phoneNumberMasked}
              healthInsuranceNumber={patient.healthInsuranceNumber}
              emergencyContactName={patient.emergencyContactName}
              emergencyContactPhoneMasked={patient.emergencyContactPhoneMasked}
              canUnmask={canUnmaskPii}
            />
          </div>

          <span className="rounded-full bg-brand-surface px-3 py-1.5 text-xs font-semibold text-brand-deep">
            Trạng thái: {status}
          </span>
        </div>
      </div>
    </>
  )
}
