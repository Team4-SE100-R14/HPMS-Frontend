import { useId, useState, type FormEvent } from "react";
import { FILTER_CONTROL } from "@/components/reports/ReportParts";
import { SecurityAlert } from "@/components/security/SecurityDialog";
import Button from "@/components/ui/Button";
import FieldLabel from "@/components/ui/FieldLabel";
import { Check, ShieldCheck, UserPlus, X } from "@/components/ui/Icon";
import Modal from "@/components/ui/Modal";
import TextInput from "@/components/ui/TextInput";
import { adminAccountService } from "@/services/adminAccountService";
import { ApiError, getDetailedErrorMessage } from "@/services/apiError";
import type {
  CreatableStaffRole,
  StaffAccountCreatedResponse,
} from "@/types/account";
import type { Gender } from "@/types/auth";
import {
  CREATABLE_STAFF_ROLE_OPTIONS,
  isPastIsoDate,
  isValidCitizenId,
  isValidPhoneNumber,
  STAFF_ROLE_META,
} from "@/utils/adminAccounts";
import { HOSPITAL_DEPARTMENTS } from "@/utils/departments";

export interface CreateStaffModalProps {
  onClose: () => void;
  onCreated: (created: StaffAccountCreatedResponse) => void;
}

export function CreateStaffModal({
  onClose,
  onCreated,
}: CreateStaffModalProps) {
  const titleId = useId();
  const [role, setRole] = useState<CreatableStaffRole>("DOCTOR");
  const [fullName, setFullName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [gender, setGender] = useState<Gender>("MALE");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [citizenId, setCitizenId] = useState("");
  const [address, setAddress] = useState("");
  const [departmentCodes, setDepartmentCodes] = useState<string[]>([
    STAFF_ROLE_META.DOCTOR.defaultDepartmentCode,
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleRoleChange = (nextRole: CreatableStaffRole) => {
    const prevDefault = STAFF_ROLE_META[role].defaultDepartmentCode;
    const nextDefault = STAFF_ROLE_META[nextRole].defaultDepartmentCode;
    setRole(nextRole);
    setDepartmentCodes((prev) => {
      if (
        prev.length === 0 ||
        (prev.length === 1 && prev[0] === prevDefault)
      ) {
        return nextDefault ? [nextDefault] : [];
      }
      return prev;
    });
  };

  const toggleDepartment = (code: string) => {
    setDepartmentCodes((prev) =>
      prev.includes(code)
        ? prev.filter((item) => item !== code)
        : prev.length < 10
          ? [...prev, code]
          : prev,
    );
  };

  const validateClient = (): Record<string, string> => {
    const nextErrors: Record<string, string> = {};
    const trimmedName = fullName.trim();
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      nextErrors.fullName = "Họ và tên phải từ 2 đến 100 ký tự.";
    }
    if (!dateOfBirth || !isPastIsoDate(dateOfBirth)) {
      nextErrors.dateOfBirth = "Ngày sinh phải trước ngày hiện tại.";
    }
    if (!isValidPhoneNumber(phoneNumber)) {
      nextErrors.phoneNumber =
        "Số điện thoại phải gồm đúng 10 chữ số và bắt đầu bằng 0.";
    }
    if (citizenId.trim() && !isValidCitizenId(citizenId)) {
      nextErrors.citizenId = "Số CCCD phải gồm đúng 12 chữ số.";
    }
    const trimmedAddress = address.trim();
    if (!trimmedAddress || trimmedAddress.length > 255) {
      nextErrors.address = "Địa chỉ không được để trống và tối đa 255 ký tự.";
    }
    if (departmentCodes.length === 0) {
      nextErrors.departmentCodes = "Phải chọn ít nhất một khoa/phòng.";
    }
    return nextErrors;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;

    const clientErrors = validateClient();
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      setError("Vui lòng kiểm tra lại các trường thông tin được đánh dấu.");
      return;
    }

    setBusy(true);
    setError("");
    setFieldErrors({});

    try {
      const trimmedCitizenId = citizenId.trim();
      const created = await adminAccountService.createStaffAccount({
        fullName: fullName.trim(),
        dateOfBirth,
        gender,
        phoneNumber: phoneNumber.trim(),
        ...(trimmedCitizenId ? { citizenId: trimmedCitizenId } : {}),
        address: address.trim(),
        role,
        departmentCodes,
      });
      onCreated(created);
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError && err.fieldErrors) {
        setFieldErrors(err.fieldErrors);
      }
      setError(getDetailedErrorMessage(err));
    }
  };

  return (
    <Modal titleId={titleId} onClose={onClose} dismissible={!busy}>
      <div className="flex items-start justify-between border-b border-border-subtle bg-surface px-6 py-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-brand-deep">
            <UserPlus className="h-4 w-4" />
            Cấp tài khoản nhân sự mới
          </div>
          <h2
            id={titleId}
            className="mt-1 font-display text-lg font-bold text-text-primary"
          >
            Tạo tài khoản Nhân sự Bệnh viện
          </h2>
          <p className="mt-0.5 text-xs text-text-muted">
            Mã nhân viên (<span className="font-mono">NV-YY-xxxx</span>, đồng
            thời là tên đăng nhập) và mật khẩu tạm thời do máy chủ tự động sinh.
          </p>
        </div>
        <button
          aria-label="Đóng hộp thoại"
          className="cursor-pointer rounded-lg p-1.5 text-text-muted transition-colors hover:bg-subsurface hover:text-text-primary disabled:opacity-40"
          onClick={onClose}
          disabled={busy}
          type="button"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <div className="grid max-h-[70vh] gap-4 overflow-y-auto p-6 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <FieldLabel htmlFor="create-staff-role" required>
              Vai trò nghiệp vụ
            </FieldLabel>
            <select
              id="create-staff-role"
              value={role}
              disabled={busy}
              onChange={(e) =>
                handleRoleChange(e.target.value as CreatableStaffRole)
              }
              className={`${FILTER_CONTROL} text-xs font-semibold`}
            >
              {CREATABLE_STAFF_ROLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-text-muted">
              Lưu ý: Vai trò Quản trị viên (ADMIN) không thể tạo mới qua màn
              hình này theo chính sách bảo mật.
            </p>
          </div>

          <div>
            <FieldLabel htmlFor="create-staff-name" required>
              Họ và tên nhân sự
            </FieldLabel>
            <TextInput
              id="create-staff-name"
              data-initial-focus
              required
              disabled={busy}
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                setFieldErrors((prev) => ({ ...prev, fullName: "" }));
              }}
              aria-invalid={fieldErrors.fullName ? true : undefined}
              placeholder="Ví dụ: Nguyễn Văn Hải"
              className="py-2 text-xs"
            />
            {fieldErrors.fullName && (
              <p className="mt-1 text-xs text-critical">
                {fieldErrors.fullName}
              </p>
            )}
          </div>

          <div>
            <FieldLabel htmlFor="create-staff-dob" required>
              Ngày sinh
            </FieldLabel>
            <TextInput
              id="create-staff-dob"
              type="date"
              required
              disabled={busy}
              value={dateOfBirth}
              onChange={(e) => {
                setDateOfBirth(e.target.value);
                setFieldErrors((prev) => ({ ...prev, dateOfBirth: "" }));
              }}
              aria-invalid={fieldErrors.dateOfBirth ? true : undefined}
              className="py-2 text-xs"
            />
            {fieldErrors.dateOfBirth && (
              <p className="mt-1 text-xs text-critical">
                {fieldErrors.dateOfBirth}
              </p>
            )}
          </div>

          <div>
            <FieldLabel htmlFor="create-staff-gender" required>
              Giới tính
            </FieldLabel>
            <select
              id="create-staff-gender"
              value={gender}
              disabled={busy}
              onChange={(e) => setGender(e.target.value as Gender)}
              className={`${FILTER_CONTROL} text-xs`}
            >
              <option value="MALE">Nam (MALE)</option>
              <option value="FEMALE">Nữ (FEMALE)</option>
              <option value="OTHER">Khác (OTHER)</option>
            </select>
          </div>

          <div>
            <FieldLabel htmlFor="create-staff-phone" required>
              Số điện thoại (10 chữ số)
            </FieldLabel>
            <TextInput
              id="create-staff-phone"
              required
              disabled={busy}
              inputMode="numeric"
              maxLength={10}
              value={phoneNumber}
              onChange={(e) => {
                setPhoneNumber(e.target.value);
                setFieldErrors((prev) => ({ ...prev, phoneNumber: "" }));
              }}
              aria-invalid={fieldErrors.phoneNumber ? true : undefined}
              placeholder="0912345678"
              className="py-2 font-mono text-xs"
            />
            {fieldErrors.phoneNumber && (
              <p className="mt-1 text-xs text-critical">
                {fieldErrors.phoneNumber}
              </p>
            )}
          </div>

          <div>
            <FieldLabel htmlFor="create-staff-cccd">
              Số CCCD (12 chữ số, tùy chọn)
            </FieldLabel>
            <TextInput
              id="create-staff-cccd"
              disabled={busy}
              inputMode="numeric"
              maxLength={12}
              value={citizenId}
              onChange={(e) => {
                setCitizenId(e.target.value);
                setFieldErrors((prev) => ({ ...prev, citizenId: "" }));
              }}
              aria-invalid={fieldErrors.citizenId ? true : undefined}
              placeholder="079090001234"
              className="py-2 font-mono text-xs"
            />
            {fieldErrors.citizenId && (
              <p className="mt-1 text-xs text-critical">
                {fieldErrors.citizenId}
              </p>
            )}
          </div>

          <div>
            <FieldLabel htmlFor="create-staff-address" required>
              Địa chỉ liên hệ
            </FieldLabel>
            <TextInput
              id="create-staff-address"
              required
              disabled={busy}
              maxLength={255}
              value={address}
              onChange={(e) => {
                setAddress(e.target.value);
                setFieldErrors((prev) => ({ ...prev, address: "" }));
              }}
              aria-invalid={fieldErrors.address ? true : undefined}
              placeholder="123 Đường Nguyễn Văn Cừ, Q.5, TP.HCM"
              className="py-2 text-xs"
            />
            {fieldErrors.address && (
              <p className="mt-1 text-xs text-critical">
                {fieldErrors.address}
              </p>
            )}
          </div>

          <div className="sm:col-span-2">
            <FieldLabel required>
              Khoa / Phòng được phân công (chọn ít nhất 1)
            </FieldLabel>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
              {HOSPITAL_DEPARTMENTS.map((dept) => {
                const checked = departmentCodes.includes(dept.code);
                return (
                  <label
                    key={dept.code}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-lg border p-2.5 text-xs transition-colors ${
                      checked
                        ? "border-brand-primary/40 bg-brand-surface/40 font-semibold text-text-primary"
                        : "border-border-subtle bg-surface text-text-secondary hover:bg-subsurface"
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={busy}
                      checked={checked}
                      onChange={() => {
                        toggleDepartment(dept.code);
                        setFieldErrors((prev) => ({
                          ...prev,
                          departmentCodes: "",
                        }));
                      }}
                      className="h-3.5 w-3.5 rounded border-border-subtle text-brand-primary focus:ring-brand-primary"
                    />
                    <span>
                      {dept.name}{" "}
                      <span className="font-mono text-[10px] text-text-muted">
                        ({dept.code})
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
            {fieldErrors.departmentCodes && (
              <p className="mt-1.5 text-xs text-critical">
                {fieldErrors.departmentCodes}
              </p>
            )}
          </div>

          <div className="rounded-xl border border-border-subtle bg-subsurface/60 p-4 sm:col-span-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
              <ShieldCheck className="h-4 w-4 text-brand-deep" />
              Phạm vi nghiệp vụ theo vai trò (tự động gán theo RBAC):
            </div>
            <ul className="mt-2 space-y-1.5 text-xs text-text-secondary">
              {STAFF_ROLE_META[role].responsibilities.map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 text-normal" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {error && (
            <div className="sm:col-span-2">
              <SecurityAlert tone="danger">{error}</SecurityAlert>
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-border-subtle bg-canvas px-6 py-4 sm:flex-row sm:justify-end">
          <Button
            variant="ghost"
            className="border border-border-subtle"
            onClick={onClose}
            disabled={busy}
            type="button"
          >
            Hủy bỏ
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? "Đang tạo tài khoản…" : "Tạo tài khoản & Cấp mật khẩu tạm"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default CreateStaffModal;

