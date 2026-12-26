import { useEffect, useRef, useState } from "react"
import { Eye, EyeOff, Phone, Shield, ShieldAlert, ShieldCheck } from "@/components/ui/Icon"
import { getDetailedErrorMessage, patientIntakeService } from "@/services"
import type { PiiAttribute } from "@/types/patient"

export interface MaskedPiiBadgeProps {
  patientId: string
  attribute: PiiAttribute
  label: string
  masked: string | null | undefined
  canUnmask: boolean
  onError?: (message: string) => void
  icon?: "cccd" | "phone" | "emergency"
}

export function MaskedPiiBadge({
  patientId,
  attribute,
  label,
  masked,
  canUnmask,
  onError,
  icon = "cccd",
}: MaskedPiiBadgeProps) {
  const [revealed, setRevealed] = useState<{
    value: string
    expiresAt: number
  } | null>(null)
  const [seconds, setSeconds] = useState(0)
  const [loading, setLoading] = useState(false)

  const isMountedRef = useRef(true)
  const requestSeqRef = useRef(0)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      requestSeqRef.current += 1
    }
  }, [])

  // Discard plaintext immediately when switching patient or losing unmask eligibility (e.g. encounter locked)
  useEffect(() => {
    requestSeqRef.current += 1
    setRevealed(null)
    setSeconds(0)
    setLoading(false)
  }, [patientId, canUnmask])

  // 30-second auto re-mask countdown (REQ-ADM-06)
  useEffect(() => {
    if (!revealed) return
    const deadline = revealed.expiresAt
    const interval = globalThis.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
      if (remaining <= 0) {
        setRevealed(null)
        setSeconds(0)
      } else {
        setSeconds(remaining)
      }
    }, 500)
    return () => globalThis.clearInterval(interval)
  }, [revealed])

  const handleToggle = async () => {
    if (revealed) {
      requestSeqRef.current += 1
      setRevealed(null)
      setSeconds(0)
      return
    }
    if (!canUnmask || !masked || !patientId || loading) return

    const seq = ++requestSeqRef.current
    onError?.("")
    setLoading(true)
    try {
      const response = await patientIntakeService.unmaskPatientField(
        patientId,
        attribute,
      )
      if (!isMountedRef.current || requestSeqRef.current !== seq) return
      const ttl = response.displaySeconds > 0 ? response.displaySeconds : 30
      setRevealed({
        value: response.value,
        expiresAt: Date.now() + ttl * 1000,
      })
      setSeconds(ttl)
    } catch (err) {
      if (!isMountedRef.current || requestSeqRef.current !== seq) return
      onError?.(getDetailedErrorMessage(err))
    } finally {
      if (isMountedRef.current && requestSeqRef.current === seq) {
        setLoading(false)
      }
    }
  }

  const isRevealed = Boolean(revealed)
  const IconComp =
    icon === "phone" ? Phone : icon === "emergency" ? ShieldAlert : Shield

  return (
    <div className="inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-canvas/70 px-2.5 py-1 text-xs">
      <IconComp aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-text-muted" />
      <span className="text-text-muted">{label}:</span>
      <span className="font-mono font-semibold text-text-primary">
        {revealed?.value ?? (masked || "Chưa cập nhật")}
      </span>
      {canUnmask && masked && (
        <button
          type="button"
          disabled={loading}
          onClick={() => void handleToggle()}
          aria-label={
            isRevealed
              ? `Ẩn ${label.toLowerCase()}`
              : `Hiện đầy đủ ${label.toLowerCase()} trong 30 giây`
          }
          aria-pressed={isRevealed}
          className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
            isRevealed
              ? "border border-warning/40 bg-warning-bg text-warning hover:bg-warning-bg/80"
              : "border border-brand-primary/25 bg-brand-surface text-brand-deep hover:bg-brand-surface/80"
          }`}
        >
          {isRevealed ? (
            <>
              <EyeOff aria-hidden="true" className="h-3 w-3" />
              <span>{seconds}s</span>
            </>
          ) : (
            <>
              <Eye aria-hidden="true" className="h-3 w-3" />
              <span className="font-sans">
                {loading ? "Đang mở…" : "Hiện 30s"}
              </span>
            </>
          )}
        </button>
      )}
    </div>
  )
}

export interface PatientIdentityStripProps {
  patientId: string
  citizenIdMasked?: string | null
  phoneNumberMasked?: string | null
  healthInsuranceNumber?: string | null
  emergencyContactName?: string | null
  emergencyContactPhoneMasked?: string | null
  canUnmask: boolean
}

export function PatientIdentityStrip({
  patientId,
  citizenIdMasked,
  phoneNumberMasked,
  healthInsuranceNumber,
  emergencyContactName,
  emergencyContactPhoneMasked,
  canUnmask,
}: PatientIdentityStripProps) {
  const [unmaskError, setUnmaskError] = useState("")

  useEffect(() => {
    setUnmaskError("")
  }, [patientId, canUnmask])

  const hasAnyIdentityData =
    citizenIdMasked !== undefined ||
    phoneNumberMasked !== undefined ||
    healthInsuranceNumber !== undefined ||
    emergencyContactPhoneMasked !== undefined

  if (!hasAnyIdentityData || !patientId || patientId === "—") {
    return null
  }

  return (
    <div className="mt-2 space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-canvas/70 px-2.5 py-1 text-xs">
          <ShieldCheck
            aria-hidden="true"
            className="h-3.5 w-3.5 shrink-0 text-brand-primary"
          />
          <span className="text-text-muted">BHYT:</span>
          <span className="font-mono font-semibold text-text-primary">
            {healthInsuranceNumber || "Không có"}
          </span>
        </div>

        <MaskedPiiBadge
          patientId={patientId}
          attribute="CITIZEN_ID"
          label="CCCD"
          masked={citizenIdMasked}
          canUnmask={canUnmask}
          onError={setUnmaskError}
          icon="cccd"
        />

        <MaskedPiiBadge
          patientId={patientId}
          attribute="PHONE_NUMBER"
          label="SĐT"
          masked={phoneNumberMasked}
          canUnmask={canUnmask}
          onError={setUnmaskError}
          icon="phone"
        />

        {(emergencyContactName || emergencyContactPhoneMasked) && (
          <MaskedPiiBadge
            patientId={patientId}
            attribute="EMERGENCY_CONTACT_PHONE"
            label={
              emergencyContactName
                ? `LH khẩn cấp (${emergencyContactName})`
                : "LH khẩn cấp"
            }
            masked={emergencyContactPhoneMasked}
            canUnmask={canUnmask}
            onError={setUnmaskError}
            icon="emergency"
          />
        )}
      </div>

      {unmaskError && (
        <p
          role="alert"
          className="rounded-lg border border-critical-border bg-critical-bg px-2.5 py-1 text-xs font-medium text-critical"
        >
          {unmaskError}
        </p>
      )}
    </div>
  )
}
