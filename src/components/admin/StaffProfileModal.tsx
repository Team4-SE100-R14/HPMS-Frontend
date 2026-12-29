import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { FILTER_CONTROL } from "@/components/reports/ReportParts";
import { SecurityAlert } from "@/components/security/SecurityDialog";
import Button from "@/components/ui/Button";
import FieldLabel from "@/components/ui/FieldLabel";
import { Check, ShieldCheck, ShieldPlus, X } from "@/components/ui/Icon";
import Modal from "@/components/ui/Modal";
import TextInput from "@/components/ui/TextInput";
import { useToast } from "@/components/ui/useToast";
import { useDepartments } from "@/hooks/useDepartments";
import {
  adminAccountService,
  buildStaffUpdatePayload,
} from "@/services/adminAccountService";
import {
  ApiError,
  getDetailedErrorMessage,
  isAbortError,
} from "@/services/apiError";
import type { StaffAccountResponse } from "@/types/account";
import type { Gender } from "@/types/auth";
import {
  ACCOUNT_STATUS_META,
  formatAdminDateTime,
  isPastIsoDate,
  isValidCitizenId,
  isValidPhoneNumber,
  STAFF_ROLE_META,
} from "@/utils/adminAccounts";
import {
  filterDepartmentsForRole,
  isDepartmentAllowedForRole,
  mergeAssignedDepartments,
} from "@/utils/departments";

export interface StaffProfileModalProps {
  staffId: string;
  initialAccount: StaffAccountResponse;
  onClose: () => void;
  onUpdated: (updated: StaffAccountResponse) => void;
}

export function StaffProfileModal({
  staffId,
  initialAccount,
  onClose,
  onUpdated,
}: StaffProfileModalProps) {
  const titleId = useId();
  const { departments: activeDepartmentOptions } = useDepartments();
  const [record, setRecord] = useState<StaffAccountResponse>(initialAccount);
  const [loadingDetail, setLoadingDetail] = useState(true);
  const [detailError, setDetailError] = useState("");

  const [fullName, setFullName] = useState(initialAccount.fullName);
  const [dateOfBirth, setDateOfBirth] = useState(initialAccount.dateOfBirth);
  const [gender, setGender] = useState<Gender>(initialAccount.gender);
  const [address, setAddress] = useState(initialAccount.address);
  const [phoneNumber, setPhoneNumber] = useState("");
  const [citizenId, setCitizenId] = useState("");
  const [clearCitizenId, setClearCitizenId] = useState(false);
  const [departmentCodes, setDepartmentCodes] = useState<string[]>(
    initialAccount.departmentCodes,
  );

  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitErrorState] = useState("");
  const toast = useToast();
  const setSubmitError = (msg: string) => {
    setSubmitErrorState(msg);
    if (msg.trim()) toast.show(msg, "error");
  };
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    const controller = new AbortController();

    async function loadDetail() {
      try {
        const fresh = await adminAccountService.getStaffAccount(staffId, {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setRecord(fresh);
        setFullName(fresh.fullName);
        setDateOfBirth(fresh.dateOfBirth);
        setGender(fresh.gender);
        setAddress(fresh.address);
        setDepartmentCodes(fresh.departmentCodes);
        setDetailError("");
      } catch (err) {
        if (isAbortError(err)) return;
        setDetailError(getDetailedErrorMessage(err));
      } finally {
        if (!controller.signal.aborted) {
          setLoadingDetail(false);
        }
      }
    }

    void loadDetail();
    return () => controller.abort();
  }, [staffId]);

  const allowedActiveOptions = useMemo(
    () =>
      record
        ? filterDepartmentsForRole(activeDepartmentOptions, record.role)
        : activeDepartmentOptions,
    [activeDepartmentOptions, record],
  );

  const departmentOptions = useMemo(
    () => mergeAssignedDepartments(allowedActiveOptions, departmentCodes),
    [allowedActiveOptions, departmentCodes],
  );

  const toggleDepartment = (code: string) => {
    setDepartmentCodes((prev) =>
      prev.includes(code)
        ? prev.filter((item) => item !== code)
        : prev.length < 10
          ? [...prev, code]
          : prev,
    );
  };

  const pendingPatch = useMemo(
    () =>
      buildStaffUpdatePayload(record, {
        fullName,
        dateOfBirth,
        gender,
        address,
        phoneNumber,
        citizenId,
        clearCitizenId,
        departmentCodes,
      }),
    [
      record,
      fullName,
      dateOfBirth,
      gender,
      address,
      phoneNumber,
      citizenId,
      clearCitizenId,
      departmentCodes,
    ],
  );

  const validateClient = (): Record<string, string> => {
    const nextErrors: Record<string, string> = {};
    const trimmedName = fullName.trim();
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      nextErrors.fullName = "Họ và tên phải từ 2 đến 100 ký tự.";
    }
    if (!dateOfBirth || !isPastIsoDate(dateOfBirth)) {
      nextErrors.dateOfBirth = "Ngày sinh phải trước ngày hiện tại.";
    }
    if (phoneNumber.trim() && !isValidPhoneNumber(phoneNumber)) {
      nextErrors.phoneNumber =
        "Số điện thoại mới phải gồm đúng 10 chữ số và bắt đầu bằng 0.";
    }
    if (!clearCitizenId && citizenId.trim() && !isValidCitizenId(citizenId)) {
      nextErrors.citizenId = "Số CCCD mới phải gồm đúng 12 chữ số.";
    }
    const trimmedAddress = address.trim();
    if (!trimmedAddress || trimmedAddress.length > 255) {
      nextErrors.address = "Địa chỉ không được để trống và tối đa 255 ký tự.";
    }
    if (
      departmentCodes.length === 0 &&
      (pendingPatch?.departmentCodes !== undefined ||
        record.departmentCodes.length > 0)
    ) {
      nextErrors.departmentCodes = "Phải chọn ít nhất một khoa/phòng.";
    } else {
      const invalidSelection = departmentCodes.some((code) => {
        const option = activeDepartmentOptions.find((dept) => dept.code === code);
        return (
          option !== undefined &&
          !isDepartmentAllowedForRole(record.role, option.type)
        );
      });
      if (invalidSelection) {
        nextErrors.departmentCodes =
          record.role === "PARACLINICAL_TECHNICIAN"
            ? "Kỹ thuật viên cận lâm sàng chỉ được phân công vào khoa Cận lâm sàng."
            : "Bác sĩ, Điều dưỡng và Nhân viên tiếp đón không được phân công vào khoa Cận lâm sàng.";
      }
    }
    return nextErrors;
  };

  const formLocked = busy || loadingDetail;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (formLocked || !pendingPatch) return;

    const clientErrors = validateClient();
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      setSubmitError("Vui lòng kiểm tra lại các trường thông tin được đánh dấu.");
      return;
    }

    setBusy(true);
    setSubmitError("");
    setFieldErrors({});

    try {
      const updated = await adminAccountService.updateStaffAccount(
        record.staffId,
        pendingPatch,
      );
      onUpdated(updated);
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError && err.fieldErrors) {
        setFieldErrors(err.fieldErrors);
      }
      setSubmitError(getDetailedErrorMessage(err));
    }
  };

  const roleMeta = STAFF_ROLE_META[record.role];
  const statusMeta = ACCOUNT_STATUS_META[record.status];

  return (
    <Modal
      titleId={titleId}
      onClose={onClose}
      dismissible={!busy}
      panelClass="animate-modal-in flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-clinical-xl"
    >
      <div className="flex shrink-0 items-start justify-between border-b border-border-subtle bg-surface px-6 py-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-brand-deep">
            <ShieldPlus className="h-4 w-4" />
            Hồ sơ nhân viên
          </div>
          <h2
            id={titleId}
            className="mt-1 font-display text-lg font-bold text-text-primary"
          >
            {record.fullName}{" "}
            <span className="font-mono text-sm text-brand-deep">
              ({record.staffId})
            </span>
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-text-muted">
            <span
              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${roleMeta.badgeClass}`}
            >
              {roleMeta.label}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
              {statusMeta.label}
            </span>
            {loadingDetail && (
              <span className="text-[11px] text-text-muted">
                Đang đồng bộ dữ liệu mới nhất…
              </span>
            )}
          </div>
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

      <form
        onSubmit={handleSubmit}
        noValidate
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="overscroll-contain flex-1 space-y-5 overflow-y-auto p-6">
          {detailError && (
            <SecurityAlert tone="warning">
              Không thể tải lại chi tiết mới nhất từ máy chủ ({detailError}).
              Đang hiển thị dữ liệu từ danh sách.
            </SecurityAlert>
          )}

          {/* Read-only security & masked PII summary */}
          <div className="grid gap-3 rounded-xl border border-border-subtle bg-subsurface/60 p-4 text-xs sm:grid-cols-2">
            <div>
              <span className="text-text-muted">SĐT hiện tại (đã che):</span>{" "}
              <span className="font-mono font-semibold text-text-primary">
                {record.phoneNumberMasked ?? "Chưa ghi nhận"}
              </span>
            </div>
            <div>
              <span className="text-text-muted">CCCD hiện tại (đã che):</span>{" "}
              <span className="font-mono font-semibold text-text-primary">
                {record.citizenIdMasked ?? "Chưa cập nhật"}
              </span>
            </div>
            <div>
              <span className="text-text-muted">Bảo mật MFA:</span>{" "}
              <span className="font-semibold text-text-primary">
                {record.mfaEnrolled ? "Đã thiết lập" : "Chưa thiết lập"}
              </span>
            </div>
            <div>
              <span className="text-text-muted">Đăng nhập gần nhất:</span>{" "}
              <span className="font-mono text-text-primary">
                {formatAdminDateTime(record.lastLoginAt)}
              </span>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="edit-staff-name" required>
                Họ và tên nhân sự
              </FieldLabel>
              <TextInput
                id="edit-staff-name"
                data-initial-focus
                required
                disabled={formLocked}
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, fullName: "" }));
                }}
                aria-invalid={fieldErrors.fullName ? true : undefined}
                className="py-2 text-xs"
              />
              {fieldErrors.fullName && (
                <p className="mt-1 text-xs text-critical">
                  {fieldErrors.fullName}
                </p>
              )}
            </div>

            <div>
              <FieldLabel htmlFor="edit-staff-dob" required>
                Ngày sinh
              </FieldLabel>
              <TextInput
                id="edit-staff-dob"
                type="date"
                required
                disabled={formLocked}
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
              <FieldLabel htmlFor="edit-staff-gender" required>
                Giới tính
              </FieldLabel>
              <select
                id="edit-staff-gender"
                value={gender}
                disabled={formLocked}
                onChange={(e) => setGender(e.target.value as Gender)}
                className={`${FILTER_CONTROL} text-xs`}
              >
                <option value="MALE">Nam</option>
                <option value="FEMALE">Nữ</option>
                <option value="OTHER">Khác</option>
              </select>
            </div>

            <div>
              <FieldLabel htmlFor="edit-staff-phone">
                Số điện thoại mới (tùy chọn)
              </FieldLabel>
              <TextInput
                id="edit-staff-phone"
                disabled={formLocked}
                inputMode="numeric"
                maxLength={10}
                value={phoneNumber}
                onChange={(e) => {
                  setPhoneNumber(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, phoneNumber: "" }));
                }}
                aria-invalid={fieldErrors.phoneNumber ? true : undefined}
                placeholder="Để trống nếu giữ nguyên SĐT hiện tại"
                className="py-2 font-mono text-xs"
              />
              {fieldErrors.phoneNumber && (
                <p className="mt-1 text-xs text-critical">
                  {fieldErrors.phoneNumber}
                </p>
              )}
            </div>

            <div>
              <FieldLabel htmlFor="edit-staff-cccd">
                Số CCCD mới (12 chữ số, tùy chọn)
              </FieldLabel>
              <TextInput
                id="edit-staff-cccd"
                disabled={formLocked || clearCitizenId}
                inputMode="numeric"
                maxLength={12}
                value={citizenId}
                onChange={(e) => {
                  setCitizenId(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, citizenId: "" }));
                }}
                aria-invalid={fieldErrors.citizenId ? true : undefined}
                placeholder="Để trống nếu giữ nguyên CCCD"
                className="py-2 font-mono text-xs"
              />
              {record.citizenIdMasked && (
                <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-xs text-text-secondary">
                  <input
                    type="checkbox"
                    disabled={formLocked}
                    checked={clearCitizenId}
                    onChange={(e) => {
                      setClearCitizenId(e.target.checked);
                      if (e.target.checked) {
                        setCitizenId("");
                      }
                      setFieldErrors((prev) => ({ ...prev, citizenId: "" }));
                    }}
                    className="h-3.5 w-3.5 rounded border-border-subtle text-brand-primary focus:ring-brand-primary"
                  />
                  <span>Xóa số CCCD đã lưu</span>
                </label>
              )}
              {fieldErrors.citizenId && (
                <p className="mt-1 text-xs text-critical">
                  {fieldErrors.citizenId}
                </p>
              )}
            </div>

            <div>
              <FieldLabel htmlFor="edit-staff-address" required>
                Địa chỉ liên hệ
              </FieldLabel>
              <TextInput
                id="edit-staff-address"
                required
                disabled={formLocked}
                maxLength={255}
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, address: "" }));
                }}
                aria-invalid={fieldErrors.address ? true : undefined}
                className="py-2 text-xs"
              />
              {fieldErrors.address && (
                <p className="mt-1 text-xs text-critical">
                  {fieldErrors.address}
                </p>
              )}
            </div>
          </div>

          <div>
            <FieldLabel required={record.departmentCodes.length > 0}>
              Khoa / Phòng được phân công{" "}
              {record.departmentCodes.length > 0
                ? "(chọn ít nhất 1)"
                : "(tùy chọn)"}
            </FieldLabel>
            {record.role !== "ADMIN" && (
              <p className="mt-0.5 text-[11px] text-text-muted">
                {record.role === "PARACLINICAL_TECHNICIAN"
                  ? "Kỹ thuật viên cận lâm sàng chỉ được phân công vào khoa Cận lâm sàng."
                  : "Khoa Cận lâm sàng chỉ dành riêng cho Kỹ thuật viên cận lâm sàng."}
              </p>
            )}
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {departmentOptions.map((dept) => {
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
                      disabled={formLocked}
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

          <div className="rounded-xl border border-border-subtle bg-subsurface/60 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
              <ShieldCheck className="h-4 w-4 text-brand-deep" />
              Quyền mặc định theo vai trò
            </div>
            <ul className="mt-2 space-y-1.5 text-xs text-text-secondary">
              {roleMeta.responsibilities.map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 text-normal" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {submitError && <SecurityAlert tone="danger">{submitError}</SecurityAlert>}
        </div>

        <div className="flex flex-col-reverse items-center justify-between gap-2 border-t border-border-subtle bg-canvas px-6 py-4 sm:flex-row">
          <span className="text-xs text-text-muted">
            {pendingPatch
              ? "Có thay đổi chưa lưu."
              : "Chưa có thay đổi nào để cập nhật."}
          </span>
          <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row">
            <Button
              type="button"
              variant="ghost"
              className="border border-border-subtle"
              onClick={onClose}
              disabled={busy}
            >
              Đóng
            </Button>
            <Button type="submit" disabled={formLocked || !pendingPatch}>
              {busy ? "Đang lưu…" : "Lưu thay đổi"}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

export default StaffProfileModal;
