import { useId, useState, type FormEvent } from "react";
import { FILTER_CONTROL } from "@/components/reports/ReportParts";
import { SecurityAlert } from "@/components/security/SecurityDialog";
import Button from "@/components/ui/Button";
import FieldLabel from "@/components/ui/FieldLabel";
import { X } from "@/components/ui/Icon";
import Modal from "@/components/ui/Modal";
import TextInput from "@/components/ui/TextInput";
import { useToast } from "@/components/ui/useToast";
import { ApiError, getDetailedErrorMessage } from "@/services/apiError";
import {
  buildDepartmentUpdatePayload,
  DEPARTMENT_CODE_MAX_LENGTH,
  DEPARTMENT_NAME_MAX_LENGTH,
  departmentService,
  isHasBedsToggleLocked,
  normalizeDepartmentCode,
  validateDepartmentForm,
  type DepartmentFormValues,
} from "@/services/departmentService";
import type { DepartmentResponse } from "@/types/department";
import { DEPARTMENT_TYPE_OPTIONS } from "@/utils/departments";

export interface DepartmentFormModalProps {
  mode: "create" | "edit";
  /** Required in edit mode. */
  department?: DepartmentResponse;
  onClose: () => void;
  onSaved: (saved: DepartmentResponse, mode: "create" | "edit") => void;
}

export function DepartmentFormModal({
  mode,
  department,
  onClose,
  onSaved,
}: DepartmentFormModalProps) {
  const titleId = useId();
  const [values, setValues] = useState<DepartmentFormValues>({
    departmentCode: department?.departmentCode ?? "",
    departmentName: department?.departmentName ?? "",
    departmentType: department?.departmentType ?? "",
    hasBeds: department?.hasBeds ?? false,
    isActive: department?.isActive ?? true,
  });
  const [busy, setBusy] = useState(false);
  const [error, setErrorState] = useState("");
  const toast = useToast();
  const setError = (msg: string) => {
    setErrorState(msg);
    if (msg.trim()) toast.show(msg, "error");
  };
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const bedsToggleLocked =
    mode === "edit" && department ? isHasBedsToggleLocked(department) : false;

  const update = <K extends keyof DepartmentFormValues>(
    key: K,
    value: DepartmentFormValues[K],
  ) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => ({ ...prev, [key]: "" }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;

    const clientErrors = validateDepartmentForm(values, mode);
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      setError("Vui lòng kiểm tra lại các trường thông tin được đánh dấu.");
      return;
    }

    setError("");
    setFieldErrors({});

    try {
      if (mode === "create") {
        setBusy(true);
        const created = await departmentService.createDepartment({
          departmentCode: values.departmentCode,
          departmentName: values.departmentName,
          departmentType: values.departmentType,
          hasBeds: values.hasBeds,
          isActive: values.isActive,
        });
        onSaved(created, "create");
        return;
      }

      if (!department) return;
      const payload = buildDepartmentUpdatePayload(department, values);
      if (!payload) {
        setError("Chưa có thông tin nào thay đổi.");
        return;
      }
      setBusy(true);
      const updated = await departmentService.updateDepartment(
        department.departmentCode,
        payload,
      );
      onSaved(updated, "edit");
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError && err.fieldErrors) {
        setFieldErrors(err.fieldErrors);
      }
      setError(getDetailedErrorMessage(err));
    }
  };

  return (
    <Modal
      titleId={titleId}
      onClose={onClose}
      dismissible={!busy}
      panelClass="animate-modal-in overscroll-contain flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-clinical-xl"
    >
      <div className="flex shrink-0 items-start justify-between border-b border-border-subtle bg-surface px-6 py-4">
        <div>
          <h2
            id={titleId}
            className="font-display text-lg font-bold text-text-primary"
          >
            {mode === "create" ? "Thêm khoa/phòng" : "Chỉnh sửa khoa/phòng"}
          </h2>
          <p className="mt-0.5 text-xs text-text-muted">
            {mode === "create"
              ? "Mã khoa/phòng không thể đổi sau khi tạo."
              : `Mã khoa/phòng: ${department?.departmentCode ?? ""}`}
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

      <form
        onSubmit={handleSubmit}
        noValidate
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <div className="min-h-0 flex-1 grid gap-4 overflow-y-auto p-6">
          {mode === "create" && (
            <div>
              <FieldLabel htmlFor="department-code" required>
                Mã khoa/phòng
              </FieldLabel>
              <TextInput
                id="department-code"
                data-initial-focus
                required
                disabled={busy}
                maxLength={DEPARTMENT_CODE_MAX_LENGTH}
                value={values.departmentCode}
                onChange={(e) =>
                  update("departmentCode", normalizeDepartmentCode(e.target.value))
                }
                aria-invalid={fieldErrors.departmentCode ? true : undefined}
                placeholder="Ví dụ: DEP_CARDIOLOGY"
                className="py-2 font-mono text-xs"
              />
              {fieldErrors.departmentCode && (
                <p className="mt-1 text-xs text-critical">
                  {fieldErrors.departmentCode}
                </p>
              )}
            </div>
          )}

          <div>
            <FieldLabel htmlFor="department-name" required>
              Tên khoa/phòng
            </FieldLabel>
            <TextInput
              id="department-name"
              data-initial-focus={mode === "edit" ? true : undefined}
              required
              disabled={busy}
              maxLength={DEPARTMENT_NAME_MAX_LENGTH}
              value={values.departmentName}
              onChange={(e) => update("departmentName", e.target.value)}
              aria-invalid={fieldErrors.departmentName ? true : undefined}
              placeholder="Ví dụ: Khoa Tim mạch"
              className="py-2 text-xs"
            />
            {fieldErrors.departmentName && (
              <p className="mt-1 text-xs text-critical">
                {fieldErrors.departmentName}
              </p>
            )}
          </div>

          <div>
            <FieldLabel htmlFor="department-type" required>
              Loại khoa/phòng
            </FieldLabel>
            <select
              id="department-type"
              value={values.departmentType}
              disabled={busy}
              onChange={(e) => update("departmentType", e.target.value)}
              aria-invalid={fieldErrors.departmentType ? true : undefined}
              className={`${FILTER_CONTROL} text-xs`}
            >
              <option value="">Chọn loại khoa/phòng</option>
              {DEPARTMENT_TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {fieldErrors.departmentType && (
              <p className="mt-1 text-xs text-critical">
                {fieldErrors.departmentType}
              </p>
            )}
          </div>

          <div className="space-y-3 rounded-xl border border-border-subtle bg-subsurface/60 p-4">
            <label className="flex cursor-pointer items-start gap-2.5 text-xs">
              <input
                type="checkbox"
                checked={values.hasBeds}
                disabled={busy || bedsToggleLocked}
                onChange={(e) => update("hasBeds", e.target.checked)}
                className="mt-0.5 h-3.5 w-3.5 rounded border-border-subtle text-brand-primary focus:ring-brand-primary"
              />
              <span>
                <span className="font-semibold text-text-primary">
                  Cho phép quản lý giường bệnh
                </span>
                <span className="mt-0.5 block text-text-muted">
                  Chỉ khoa/phòng bật tùy chọn này mới được thêm giường bệnh và
                  nhận bệnh nhân nội trú.
                </span>
                {bedsToggleLocked && (
                  <span className="mt-1 block font-semibold text-warning">
                    Khoa/phòng đang có {department?.bedCount} giường nên không
                    thể tắt tùy chọn này.
                  </span>
                )}
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-2.5 text-xs">
              <input
                type="checkbox"
                checked={values.isActive}
                disabled={busy}
                onChange={(e) => update("isActive", e.target.checked)}
                className="mt-0.5 h-3.5 w-3.5 rounded border-border-subtle text-brand-primary focus:ring-brand-primary"
              />
              <span>
                <span className="font-semibold text-text-primary">
                  Đang hoạt động
                </span>
                <span className="mt-0.5 block text-text-muted">
                  Khoa/phòng ngừng hoạt động không còn xuất hiện khi phân công
                  nhân viên hay tiếp nhận bệnh nhân. Hệ thống từ chối nếu khoa
                  còn bệnh nhân hoặc lượt khám đang xử lý.
                </span>
              </span>
            </label>
          </div>

          {error && <SecurityAlert tone="danger">{error}</SecurityAlert>}
        </div>

        <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-border-subtle bg-canvas px-6 py-4 sm:flex-row sm:justify-end">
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
            {busy
              ? "Đang lưu…"
              : mode === "create"
                ? "Tạo khoa/phòng"
                : "Lưu thay đổi"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default DepartmentFormModal;
