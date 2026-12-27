import { useState, type FormEvent } from "react";
import Button from "@/components/ui/Button";
import DateInput from "@/components/ui/DateInput";
import Modal from "@/components/ui/Modal";
import PasswordInput from "@/components/ui/PasswordInput";
import TextInput from "@/components/ui/TextInput";
import {
  registerPatientAccount,
  type PatientRegistrationErrors,
  type PatientRegistrationRequest,
} from "@/services/patientRegistration";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_REQUIREMENTS_MESSAGE,
  validateStrongPassword,
} from "@/utils/passwordPolicy";

const titleId = "patient-registration-title";
const descriptionId = "patient-registration-description";
const errorId = "patient-registration-error";

export function validatePatientRegistration(
  request: PatientRegistrationRequest,
): PatientRegistrationErrors {
  const errors: PatientRegistrationErrors = {};
  if (!request.patientCode || request.patientCode.length > 50) {
    errors.patientCode = "Nhập mã bệnh nhân, tối đa 50 ký tự.";
  }
  if (!/^\d{12}$/.test(request.citizenId)) {
    errors.citizenId = "Nhập đúng 12 chữ số CCCD.";
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const birthDate = /^\d{4}-\d{2}-\d{2}$/.test(request.dateOfBirth)
    ? new Date(`${request.dateOfBirth}T00:00:00`)
    : new Date(Number.NaN);
  if (Number.isNaN(birthDate.getTime()) || birthDate >= today) {
    errors.dateOfBirth = "Nhập ngày sinh hợp lệ (dd/mm/yyyy) trước ngày hiện tại.";
  }
  const passwordError = validateStrongPassword(request.password);
  if (passwordError) {
    errors.password = passwordError;
  }
  if (!request.healthDataConsent) {
    errors.healthDataConsent =
      "Bạn cần đồng ý điều khoản lưu trữ và xử lý dữ liệu sức khỏe để đăng ký.";
  }
  return errors;
}

type PatientRegistrationProps = {
  onClose: () => void;
  onRegistered: (patientCode: string) => void;
};

export function PatientRegistrationModal({
  onClose,
  onRegistered,
}: PatientRegistrationProps) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<PatientRegistrationErrors>({});
  const [patientCodeValue, setPatientCodeValue] = useState("");
  const [citizenIdValue, setCitizenIdValue] = useState("");
  const [dateOfBirthValue, setDateOfBirthValue] = useState("");
  const [healthDataConsent, setHealthDataConsent] = useState(false);

  const todayIso = new Date().toISOString().slice(0, 10);

  const clearFieldError = (field: keyof PatientRegistrationRequest) => {
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    setError("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;

    const form = new FormData(event.currentTarget);
    const request: PatientRegistrationRequest = {
      patientCode: patientCodeValue.trim(),
      citizenId: citizenIdValue.replace(/\s+/g, ""),
      dateOfBirth: dateOfBirthValue.trim(),
      password: String(form.get("password") ?? ""),
      healthDataConsent,
    };
    const validation = validatePatientRegistration(request);
    setError("");
    setFieldErrors(validation);

    if (Object.keys(validation).length > 0) {
      setError("Vui lòng kiểm tra các trường được đánh dấu.");
      requestAnimationFrame(() => document.getElementById(errorId)?.focus());
      return;
    }

    setPending(true);
    const result = await registerPatientAccount(request);
    setPending(false);

    if (result.ok) {
      onRegistered(result.patientCode);
      return;
    }

    setError(result.message);
    setFieldErrors(result.fieldErrors ?? {});
    requestAnimationFrame(() => document.getElementById(errorId)?.focus());
  };

  return (
    <Modal
      titleId={titleId}
      descriptionId={descriptionId}
      widthClass="max-w-lg"
      dismissible={!pending}
      onClose={() => {
        if (!pending) onClose();
      }}
    >
      <form
        noValidate
        onSubmit={handleSubmit}
        aria-busy={pending}
        className="space-y-4 p-5 sm:p-6"
      >
        <header>
          <h2 id={titleId} className="heading-card text-text-primary">
            Đăng ký tài khoản bệnh nhân
          </h2>
          <p id={descriptionId} className="mt-1 text-sm text-text-secondary">
            Dùng thông tin trong hồ sơ đã lập tại bệnh viện để tạo tài khoản.
          </p>
        </header>
        {error && (
          <p
            id={errorId}
            role="alert"
            tabIndex={-1}
            className="rounded-lg border border-critical/30 bg-critical-bg p-3 text-sm text-critical"
          >
            {error}
          </p>
        )}
        <TextInput
          name="patientCode"
          label="Mã bệnh nhân"
          autoComplete="username"
          maxLength={50}
          required
          disabled={pending}
          value={patientCodeValue}
          error={fieldErrors.patientCode}
          onChange={(e) => {
            setPatientCodeValue(e.target.value);
            clearFieldError("patientCode");
          }}
          onBlur={() => setPatientCodeValue((prev) => prev.trim())}
          className="min-h-11"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput
            name="citizenId"
            label="Số CCCD"
            inputMode="numeric"
            required
            disabled={pending}
            value={citizenIdValue}
            error={fieldErrors.citizenId}
            onChange={(e) => {
              setCitizenIdValue(e.target.value.replace(/\D/g, "").slice(0, 12));
              clearFieldError("citizenId");
            }}
            className="min-h-11"
          />
          <DateInput
            name="dateOfBirth"
            label="Ngày sinh (dd/mm/yyyy)"
            value={dateOfBirthValue}
            max={todayIso}
            required
            disabled={pending}
            error={fieldErrors.dateOfBirth}
            onChange={(nextIso) => {
              setDateOfBirthValue(nextIso);
              clearFieldError("dateOfBirth");
            }}
            inputClassName={`min-h-11 w-full rounded-lg border bg-canvas py-2.5 pl-3.5 pr-9 font-mono text-sm text-text-primary placeholder:text-text-muted transition-colors focus:border-brand-primary focus:bg-surface focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
              fieldErrors.dateOfBirth ? "border-critical" : "border-border-subtle"
            }`}
          />
        </div>
        <PasswordInput
          name="password"
          label="Mật khẩu mới"
          hint={PASSWORD_REQUIREMENTS_MESSAGE}
          autoComplete="new-password"
          maxLength={PASSWORD_MAX_LENGTH}
          required
          disabled={pending}
          error={fieldErrors.password}
          onChange={() => clearFieldError("password")}
          className="min-h-11"
        />
        <div>
          <label
            htmlFor="patient-health-data-consent"
            className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-sm transition-colors ${
              fieldErrors.healthDataConsent
                ? "border-critical bg-critical-bg/50"
                : "border-border-subtle bg-subsurface/60 hover:bg-subsurface"
            }`}
          >
            <input
              id="patient-health-data-consent"
              name="healthDataConsent"
              type="checkbox"
              checked={healthDataConsent}
              disabled={pending}
              aria-invalid={fieldErrors.healthDataConsent ? true : undefined}
              onChange={(event) => {
                setHealthDataConsent(event.target.checked);
                clearFieldError("healthDataConsent");
              }}
              className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-brand-primary"
            />
            <span className="leading-relaxed text-text-secondary">
              Tôi đồng ý cho bệnh viện lưu trữ và xử lý dữ liệu sức khỏe cá nhân
              theo quy định bảo mật{" "}
              <span className="text-critical">*</span>
            </span>
          </label>
          {fieldErrors.healthDataConsent && (
            <p role="alert" className="mt-1.5 text-xs text-critical">
              {fieldErrors.healthDataConsent}
            </p>
          )}
        </div>
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <Button
            type="button"
            variant="secondary"
            disabled={pending}
            onClick={onClose}
            className="min-h-11"
          >
            Hủy
          </Button>
          <Button type="submit" disabled={pending} className="min-h-11">
            {pending ? "Đang đăng ký…" : "Đăng ký"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
