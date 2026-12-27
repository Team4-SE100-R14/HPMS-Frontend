import { useRef, useState, type ChangeEvent } from "react";
import EditPatientProfileModal from "@/components/patient/EditPatientProfileModal";
import Button from "@/components/ui/Button";
import { useToast } from "@/components/ui/useToast";
import {
  AlertCircle,
  AlertTriangle,
  Edit3,
  Eye,
  EyeOff,
  HeartPulse,
  IdCard,
  MapPin,
  Phone,
  RefreshCw,
  Upload,
} from "@/components/ui/Icon";
import { getErrorMessage } from "@/services/apiError";
import { setSessionProfileHint } from "@/services/tokenStore";
import {
  formatPortalDate,
  formatPortalGender,
  getAllergySeverityMeta,
  getUnmaskableProfileAttributes,
  patientPortalService,
} from "@/services/patientPortalService";
import type { OwnUnmaskResponse, PatientProfileResponse } from "@/types/patient";

export interface PatientProfileCardProps {
  profile: PatientProfileResponse | null;
  fallbackName: string;
  fallbackId: string;
  loading: boolean;
  error: string;
  onRetry: () => void;
  revealedValues: OwnUnmaskResponse["values"] | null;
  unmasking: boolean;
  unmaskError: string;
  onRevealPii: () => void;
  onHidePii: () => void;
  onProfileUpdated?: (updated: PatientProfileResponse) => void;
}

export default function PatientProfileCard({
  profile,
  fallbackName,
  fallbackId,
  loading,
  error,
  onRetry,
  revealedValues,
  unmasking,
  unmaskError,
  onRevealPii,
  onHidePii,
  onProfileUpdated,
}: PatientProfileCardProps) {
  const [editOpen, setEditOpen] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState("");
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toast = useToast();

  const displayName = profile?.fullName || fallbackName;
  const displayCode = profile?.patientCode || fallbackId;
  const initials =
    displayName
      .trim()
      .split(/\s+/)
      .pop()
      ?.charAt(0)
      .toUpperCase() || "B";
  const unmaskable = getUnmaskableProfileAttributes(profile);
  const hasRevealed = Boolean(revealedValues);

  const handleAvatarChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !onProfileUpdated) return;
    setUploadingAvatar(true);
    setAvatarError("");
    try {
      const updated = await patientPortalService.uploadAvatar(file);
      onProfileUpdated(updated);
      setSessionProfileHint({ avatarUrl: updated.avatarUrl ?? null });
      toast.show("Đã cập nhật ảnh đại diện thành công.");
    } catch (err) {
      const msg = getErrorMessage(err);
      setAvatarError(msg);
      toast.show(msg, "error");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const citizenDisplay = hasRevealed
    ? revealedValues?.CITIZEN_ID || profile?.citizenIdMasked || "Chưa cập nhật"
    : profile?.citizenIdMasked || "Chưa cập nhật";

  const phoneDisplay = hasRevealed
    ? revealedValues?.PHONE_NUMBER ||
      profile?.phoneNumberMasked ||
      "Chưa cập nhật"
    : profile?.phoneNumberMasked || "Chưa cập nhật";

  const emergencyPhoneDisplay = hasRevealed
    ? revealedValues?.EMERGENCY_CONTACT_PHONE ||
      profile?.emergencyContact?.phoneMasked ||
      "Chưa cập nhật"
    : profile?.emergencyContact?.phoneMasked || "Chưa cập nhật";

  return (
    <section
      aria-labelledby="patient-summary-title"
      className="overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-clinical-xs"
    >
      <div className="bg-brand-surface/60 px-5 py-5 sm:px-7 sm:py-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
              {profile?.avatarUrl && profile.avatarUrl !== failedAvatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={`Ảnh đại diện của ${displayName}`}
                  onError={() => setFailedAvatarUrl(profile.avatarUrl ?? null)}
                  className="h-16 w-16 rounded-2xl border-2 border-surface object-cover shadow-clinical-xs"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-surface bg-brand-deep font-heading text-xl font-bold text-surface shadow-clinical-xs">
                  {initials}
                </div>
              )}
              {profile && onProfileUpdated && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    aria-label="Tải ảnh đại diện mới"
                    className="hidden"
                    onChange={(e) => void handleAvatarChange(e)}
                  />
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={() => fileInputRef.current?.click()}
                    title="Đổi ảnh đại diện (JPEG/PNG/WebP ≤ 5MB)"
                    aria-label="Đổi ảnh đại diện"
                    className="absolute -bottom-1.5 -right-1.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-border-subtle bg-surface text-brand-deep shadow-clinical-xs transition-colors hover:bg-brand-surface disabled:cursor-wait disabled:opacity-60"
                  >
                    {uploadingAvatar ? (
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                  </button>
                </>
              )}
            </div>
            <div>
              <p className="label-ui text-brand-deep">Hồ sơ sức khỏe</p>
              <h1
                id="patient-summary-title"
                className="display-kpi mt-1 text-text-primary"
              >
                {displayName}
              </h1>
              <p className="mono-data mt-1 text-text-muted">{displayCode}</p>
            </div>
          </div>
          <div className="flex flex-col items-start gap-2.5 lg:items-end">
            <div className="caption-meta flex flex-wrap gap-2">
              <span className="rounded-full border border-border-subtle bg-surface px-3 py-1.5 text-text-secondary">
                Mã bệnh nhân:{" "}
                <strong className="mono-data text-text-primary">
                  {displayCode}
                </strong>
              </span>
              {(profile || loading) && (
                <span className="rounded-full border border-border-subtle bg-surface px-3 py-1.5 text-text-secondary">
                  Mã hồ sơ sức khỏe:{" "}
                  <strong className="mono-data text-text-primary">
                    {profile
                      ? profile.healthRecordId || "Chưa khởi tạo"
                      : "Đang tải..."}
                  </strong>
                </span>
              )}
              {profile?.registrationDate && (
                <span className="rounded-full border border-border-subtle bg-surface px-3 py-1.5 text-text-secondary">
                  Ngày đăng ký:{" "}
                  <strong className="text-text-primary">
                    {formatPortalDate(profile.registrationDate)}
                  </strong>
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {profile && onProfileUpdated && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setEditOpen(true)}
                >
                  <Edit3 aria-hidden="true" className="h-4 w-4" />
                  Chỉnh sửa thông tin
                </Button>
              )}
              {profile && unmaskable.length > 0 && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={unmasking}
                  onClick={hasRevealed ? onHidePii : onRevealPii}
                  aria-label={
                    hasRevealed
                      ? "Ẩn thông tin định danh"
                      : "Hiện đầy đủ CCCD và số điện thoại"
                  }
                >
                  {unmasking ? (
                    <>
                      <RefreshCw
                        aria-hidden="true"
                        strokeWidth={1.75}
                        className="h-4 w-4 animate-spin"
                      />
                      Đang giải mã...
                    </>
                  ) : hasRevealed ? (
                    <>
                      <EyeOff
                        aria-hidden="true"
                        strokeWidth={1.75}
                        className="h-4 w-4"
                      />
                      Ẩn thông tin nhạy cảm
                    </>
                  ) : (
                    <>
                      <Eye
                        aria-hidden="true"
                        strokeWidth={1.75}
                        className="h-4 w-4"
                      />
                      Hiện CCCD &amp; số điện thoại
                    </>
                  )}
                </Button>
              )}
            </div>
            {avatarError && (
              <p role="alert" className="text-xs font-medium text-critical">
                {avatarError}
              </p>
            )}
          </div>
        </div>
      </div>

      {editOpen && profile && onProfileUpdated && (
        <EditPatientProfileModal
          profile={profile}
          onClose={() => setEditOpen(false)}
          onSaved={(updated) => {
            setEditOpen(false);
            onProfileUpdated(updated);
            toast.show("Đã cập nhật thông tin cá nhân thành công.");
          }}
        />
      )}

      <div className="border-t border-border-subtle p-5 sm:p-6">
        {loading && !profile && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((item) => (
              <div
                key={item}
                className="h-16 animate-pulse rounded-xl bg-subsurface"
              />
            ))}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-xl border border-critical/25 bg-critical-bg p-4 text-critical sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle
                aria-hidden="true"
                strokeWidth={1.75}
                className="mt-0.5 h-5 w-5 shrink-0"
              />
              <div>
                <p className="label-ui font-bold">
                  Không thể tải hồ sơ bệnh nhân
                </p>
                <p className="body-clinical mt-0.5">{error}</p>
              </div>
            </div>
            <Button variant="secondary" size="sm" onClick={onRetry}>
              <RefreshCw
                aria-hidden="true"
                strokeWidth={1.75}
                className="h-4 w-4"
              />
              Thử lại
            </Button>
          </div>
        )}

        {unmaskError && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-xl border border-warning/30 bg-warning-bg p-3.5 text-warning"
          >
            <AlertTriangle
              aria-hidden="true"
              strokeWidth={1.75}
              className="mt-0.5 h-5 w-5 shrink-0"
            />
            <p className="body-clinical">{unmaskError}</p>
          </div>
        )}

        {profile && (
          <div className="space-y-6">
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-xl border border-border-subtle bg-subsurface/50 p-3.5">
                <dt className="caption-meta text-text-muted">
                  Ngày sinh &amp; Giới tính
                </dt>
                <dd className="body-patient mt-1 font-semibold text-text-primary">
                  {formatPortalDate(profile.dateOfBirth)} ·{" "}
                  {formatPortalGender(profile.gender)}
                </dd>
              </div>

              <div className="rounded-xl border border-border-subtle bg-subsurface/50 p-3.5">
                <dt className="caption-meta text-text-muted">
                  Nhóm máu &amp; Yếu tố Rh
                </dt>
                <dd className="mono-data body-patient mt-1 font-semibold text-text-primary">
                  {[profile.bloodType, profile.rhFactor]
                    .filter((part): part is string => Boolean(part && part.trim()))
                    .join(" ") || "Chưa ghi nhận"}
                </dd>
              </div>

              <div className="rounded-xl border border-border-subtle bg-subsurface/50 p-3.5">
                <dt className="caption-meta flex items-center gap-1.5 text-text-muted">
                  <IdCard
                    aria-hidden="true"
                    strokeWidth={1.75}
                    className="h-4 w-4"
                  />
                  Số CCCD
                </dt>
                <dd className="mono-data body-patient mt-1 font-semibold text-text-primary">
                  {citizenDisplay}
                </dd>
              </div>

              <div className="rounded-xl border border-border-subtle bg-subsurface/50 p-3.5">
                <dt className="caption-meta flex items-center gap-1.5 text-text-muted">
                  <Phone
                    aria-hidden="true"
                    strokeWidth={1.75}
                    className="h-4 w-4"
                  />
                  Số điện thoại
                </dt>
                <dd className="mono-data body-patient mt-1 font-semibold text-text-primary">
                  {phoneDisplay}
                </dd>
              </div>

              <div className="rounded-xl border border-border-subtle bg-subsurface/50 p-3.5">
                <dt className="caption-meta text-text-muted">Số thẻ BHYT</dt>
                <dd className="mono-data body-patient mt-1 font-semibold text-text-primary">
                  {profile.healthInsuranceNumber || "Chưa cập nhật"}
                </dd>
              </div>

              <div className="rounded-xl border border-border-subtle bg-subsurface/50 p-3.5">
                <dt className="caption-meta text-text-muted">
                  Liên hệ khẩn cấp
                </dt>
                <dd className="body-patient mt-1 font-semibold text-text-primary">
                  {profile.emergencyContact?.name || "Chưa cập nhật"}
                  {emergencyPhoneDisplay !== "Chưa cập nhật" && (
                    <span className="mono-data block text-sm font-medium text-text-secondary">
                      {emergencyPhoneDisplay}
                    </span>
                  )}
                </dd>
              </div>

              <div className="rounded-xl border border-border-subtle bg-subsurface/50 p-3.5">
                <dt className="caption-meta flex items-center gap-1.5 text-text-muted">
                  <MapPin
                    aria-hidden="true"
                    strokeWidth={1.75}
                    className="h-4 w-4"
                  />
                  Địa chỉ
                </dt>
                <dd className="body-patient mt-1 font-medium text-text-primary">
                  {profile.address || "Chưa cập nhật"}
                </dd>
              </div>
            </dl>

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-border-subtle bg-surface p-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="heading-card flex items-center gap-2 text-text-primary">
                    <AlertTriangle
                      aria-hidden="true"
                      strokeWidth={1.75}
                      className="h-4 w-4 text-warning"
                    />
                    Dị ứng thuốc
                  </h2>
                  <span className="caption-meta rounded-full bg-subsurface px-2.5 py-0.5 font-semibold text-text-secondary">
                    {profile.allergies.length}
                  </span>
                </div>
                {profile.allergies.length === 0 ? (
                  <p className="body-clinical mt-3 text-text-muted">
                    Chưa ghi nhận tiền sử dị ứng thuốc.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2.5">
                    {profile.allergies.map((allergy, index) => {
                      const meta = getAllergySeverityMeta(allergy.severity);
                      return (
                        <li
                          key={`${allergy.activeIngredient}-${allergy.recordedDate ?? "undated"}-${index}`}
                          className="rounded-lg border border-border-subtle bg-subsurface/40 p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-text-primary">
                              {allergy.activeIngredient}
                            </span>
                            <span
                              className={`caption-meta rounded-full border px-2.5 py-0.5 font-semibold ${meta.className}`}
                            >
                              {meta.label}
                            </span>
                          </div>
                          {allergy.manifestation && (
                            <p className="body-clinical mt-1 text-text-secondary">
                              Biểu hiện: {allergy.manifestation}
                            </p>
                          )}
                          {allergy.recordedDate && (
                            <p className="caption-meta mt-1 text-text-muted">
                              Ghi nhận: {formatPortalDate(allergy.recordedDate)}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div className="rounded-xl border border-border-subtle bg-surface p-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="heading-card flex items-center gap-2 text-text-primary">
                    <HeartPulse
                      aria-hidden="true"
                      strokeWidth={1.75}
                      className="h-4 w-4 text-brand-deep"
                    />
                    Tiền sử bệnh
                  </h2>
                  <span className="caption-meta rounded-full bg-subsurface px-2.5 py-0.5 font-semibold text-text-secondary">
                    {profile.medicalHistory.length}
                  </span>
                </div>
                {profile.medicalHistory.length === 0 ? (
                  <p className="body-clinical mt-3 text-text-muted">
                    Chưa ghi nhận tiền sử bệnh lý.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2.5">
                    {profile.medicalHistory.map((item, index) => (
                      <li
                        key={`${item.icd10Code ?? item.conditionName}-${item.diagnosisDate ?? index}`}
                        className="rounded-lg border border-border-subtle bg-subsurface/40 p-3"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          {item.icd10Code && (
                            <span className="mono-data rounded bg-brand-surface px-2 py-0.5 text-xs font-bold text-brand-deep">
                              {item.icd10Code}
                            </span>
                          )}
                          <span className="font-semibold text-text-primary">
                            {item.conditionName}
                          </span>
                          {item.chronicDisease && (
                            <span className="caption-meta rounded-full bg-warning-bg px-2 py-0.5 font-semibold text-warning">
                              Mạn tính
                            </span>
                          )}
                          <span className="caption-meta rounded-full bg-subsurface px-2 py-0.5 font-semibold text-text-secondary">
                            {item.status === "ONGOING"
                              ? "Đang mắc"
                              : item.status === "TREATED"
                                ? "Đã điều trị"
                                : item.status === "PAST"
                                  ? "Tiền sử"
                                  : item.status}
                          </span>
                        </div>
                        <p className="caption-meta mt-1.5 text-text-muted">
                          Ngày chẩn đoán:{" "}
                          {formatPortalDate(item.diagnosisDate)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
      {toast.node}
    </section>
  );
}
