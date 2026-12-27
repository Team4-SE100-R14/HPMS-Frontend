import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { SecurityAlert } from "@/components/security/SecurityDialog";
import { FILTER_CONTROL, TD, TH, TR_HOVER } from "@/components/reports/ReportParts";
import Button from "@/components/ui/Button";
import FieldLabel from "@/components/ui/FieldLabel";
import {
  Check,
  Edit3,
  FileImage,
  FlaskConical,
  Lock,
  LockOpen,
  Plus,
  RefreshCw,
  Search,
  X,
} from "@/components/ui/Icon";
import Modal from "@/components/ui/Modal";
import { LoadingState } from "@/components/ui/Spinner";
import TextInput from "@/components/ui/TextInput";
import { useToast } from "@/components/ui/useToast";
import {
  ApiError,
  getDetailedErrorMessage,
  getErrorMessage,
  isAbortError,
} from "@/services/apiError";
import {
  paraclinicalService,
  SERVICE_CODE_MAX_LENGTH,
  SERVICE_DESCRIPTION_MAX_LENGTH,
  SERVICE_NAME_MAX_LENGTH,
  validateAdminParaclinicalServiceForm,
} from "@/services/paraclinicalService";
import type { DepartmentResponse } from "@/types/department";
import type {
  AdminParaclinicalServiceResponse,
  BackendParaclinicalServiceType,
} from "@/types/paraclinical";

export interface ParaclinicalServicesModalProps {
  department: DepartmentResponse;
  onClose: () => void;
}

type TypeFilter = "" | BackendParaclinicalServiceType;
type StatusFilter = "" | "active" | "inactive";

interface ListState {
  key: number;
  items: AdminParaclinicalServiceResponse[];
  error: string;
}

interface EditorState {
  mode: "create" | "edit";
  serviceCode: string;
  serviceName: string;
  serviceType: BackendParaclinicalServiceType;
  description: string;
  requiresMediaAttachment: boolean;
}

const EMPTY_CREATE_EDITOR: EditorState = {
  mode: "create",
  serviceCode: "",
  serviceName: "",
  serviceType: "LABORATORY",
  description: "",
  requiresMediaAttachment: false,
};

export function ParaclinicalServicesModal({
  department,
  onClose,
}: ParaclinicalServicesModalProps) {
  const titleId = useId();
  const [reloadNonce, setReloadNonce] = useState(0);
  const [list, setList] = useState<ListState>({
    key: -1,
    items: [],
    error: "",
  });

  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("");

  const [editor, setEditor] = useState<EditorState | null>(null);
  const [saving, setSaving] = useState(false);
  const [togglingCode, setTogglingCode] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormErrorState] = useState("");
  const toast = useToast();

  const setFormError = (msg: string) => {
    setFormErrorState(msg);
    if (msg.trim()) toast.show(msg, "error");
  };

  const loading = list.key !== reloadNonce;

  useEffect(() => {
    const controller = new AbortController();
    paraclinicalService
      .listAdminServices({}, { signal: controller.signal })
      .then((items) => setList({ key: reloadNonce, items, error: "" }))
      .catch((err: unknown) => {
        if (isAbortError(err)) return;
        setList({ key: reloadNonce, items: [], error: getErrorMessage(err) });
      });
    return () => controller.abort();
  }, [reloadNonce]);

  const filteredItems = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return list.items.filter((item) => {
      if (typeFilter && item.serviceType !== typeFilter) return false;
      if (statusFilter === "active" && !item.isActive) return false;
      if (statusFilter === "inactive" && item.isActive) return false;
      if (!keyword) return true;
      return (
        item.serviceCode.toLowerCase().includes(keyword) ||
        item.serviceName.toLowerCase().includes(keyword) ||
        (item.description ?? "").toLowerCase().includes(keyword)
      );
    });
  }, [list.items, query, statusFilter, typeFilter]);

  const counts = useMemo(() => {
    const lab = list.items.filter((i) => i.serviceType === "LABORATORY").length;
    const imaging = list.items.filter((i) => i.serviceType === "IMAGING").length;
    const active = list.items.filter((i) => i.isActive).length;
    return { total: list.items.length, lab, imaging, active };
  }, [list.items]);

  const openCreate = () => {
    setFieldErrors({});
    setFormErrorState("");
    setEditor(EMPTY_CREATE_EDITOR);
  };

  const openEdit = (service: AdminParaclinicalServiceResponse) => {
    setFieldErrors({});
    setFormErrorState("");
    setEditor({
      mode: "edit",
      serviceCode: service.serviceCode,
      serviceName: service.serviceName,
      serviceType: service.serviceType,
      description: service.description ?? "",
      requiresMediaAttachment: service.requiresMediaAttachment,
    });
  };

  const closeEditor = () => {
    if (saving) return;
    setEditor(null);
    setFieldErrors({});
    setFormErrorState("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editor || saving) return;

    const clientErrors = validateAdminParaclinicalServiceForm(editor, editor.mode);
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      setFormError("Vui lòng kiểm tra lại các trường thông tin dịch vụ CLS.");
      return;
    }

    setSaving(true);
    setFieldErrors({});
    setFormErrorState("");

    try {
      if (editor.mode === "create") {
        const created = await paraclinicalService.createAdminService({
          serviceCode: editor.serviceCode,
          serviceName: editor.serviceName,
          serviceType: editor.serviceType,
          description: editor.description,
          requiresMediaAttachment: editor.requiresMediaAttachment,
        });
        toast.show(
          `Đã thêm dịch vụ CLS ${created.serviceCode} – ${created.serviceName}.`,
        );
      } else {
        const updated = await paraclinicalService.updateAdminService(
          editor.serviceCode,
          {
            serviceName: editor.serviceName.trim(),
            serviceType: editor.serviceType,
            description: editor.description.trim(),
            requiresMediaAttachment: editor.requiresMediaAttachment,
          },
        );
        toast.show(
          `Đã cập nhật dịch vụ CLS ${updated.serviceCode} – ${updated.serviceName}.`,
        );
      }
      setEditor(null);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors) {
        setFieldErrors(err.fieldErrors);
      }
      setFormError(getDetailedErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (
    service: AdminParaclinicalServiceResponse,
  ) => {
    if (togglingCode) return;
    const nextActive = !service.isActive;
    setTogglingCode(service.serviceCode);
    try {
      const updated = await paraclinicalService.updateAdminService(
        service.serviceCode,
        { isActive: nextActive },
      );
      setList((prev) => ({
        ...prev,
        items: prev.items.map((item) =>
          item.serviceCode === updated.serviceCode ? updated : item,
        ),
      }));
      toast.show(
        nextActive
          ? `Đã kích hoạt lại dịch vụ ${updated.serviceName}.`
          : `Đã ngừng sử dụng dịch vụ ${updated.serviceName} cho các chỉ định mới.`,
      );
    } catch (err) {
      toast.show(
        getDetailedErrorMessage(
          err,
          "Không thể cập nhật trạng thái dịch vụ cận lâm sàng.",
        ),
        "error",
      );
    } finally {
      setTogglingCode(null);
    }
  };

  return (
    <Modal
      onClose={onClose}
      titleId={titleId}
      panelClass="animate-modal-in overscroll-contain flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-clinical-xl"
    >
      {/* Fixed Header */}
      <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border-subtle px-6 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id={titleId}
              className="font-display text-lg font-semibold text-text-primary"
            >
              Danh mục dịch vụ cận lâm sàng (CLS)
            </h2>
            <span className="rounded-full bg-brand-surface px-2.5 py-0.5 font-mono text-[11px] font-semibold text-brand-deep">
              {department.departmentCode}
            </span>
          </div>
          <p className="mt-1 text-xs text-text-muted">
            {department.departmentName} · Quản lý các dịch vụ Xét nghiệm và
            Chẩn đoán hình ảnh &amp; TDCN hiển thị trong phiếu chỉ định của Bác
            sĩ.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng hộp thoại dịch vụ CLS"
          className="rounded-lg p-1.5 text-text-muted transition-colors hover:bg-subsurface hover:text-text-primary"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
        {list.error && !loading && (
          <SecurityAlert tone="danger">{list.error}</SecurityAlert>
        )}

        {/* Inline Create / Edit Editor Card */}
        {editor && (
          <form
            onSubmit={handleSubmit}
            noValidate
            className="space-y-4 rounded-xl border border-brand-primary/30 bg-brand-surface/25 p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-text-primary">
                  {editor.mode === "create"
                    ? "Thêm dịch vụ cận lâm sàng mới"
                    : `Chỉnh sửa dịch vụ ${editor.serviceCode}`}
                </h3>
                <p className="text-xs text-text-muted">
                  Dịch vụ sau khi lưu sẽ được cập nhật ngay vào danh mục chỉ
                  định của Bác sĩ.
                </p>
              </div>
              <button
                type="button"
                onClick={closeEditor}
                disabled={saving}
                aria-label="Đóng biểu mẫu dịch vụ"
                className="rounded-lg p-1 text-text-muted hover:bg-subsurface hover:text-text-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && <SecurityAlert tone="danger">{formError}</SecurityAlert>}

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <FieldLabel htmlFor="cls-service-code" required>
                  Mã dịch vụ
                </FieldLabel>
                <TextInput
                  id="cls-service-code"
                  value={editor.serviceCode}
                  disabled={editor.mode === "edit" || saving}
                  maxLength={SERVICE_CODE_MAX_LENGTH}
                  placeholder="VD: XN-CRP hoặc CDHA-MRI-NAO"
                  onChange={(e) => {
                    const value = e.target.value.toUpperCase();
                    setEditor((prev) =>
                      prev ? { ...prev, serviceCode: value } : prev,
                    );
                    setFieldErrors((prev) => ({ ...prev, serviceCode: "" }));
                  }}
                  aria-invalid={Boolean(fieldErrors.serviceCode)}
                  className="font-mono text-xs"
                />
                {fieldErrors.serviceCode && (
                  <p className="mt-1 text-xs text-critical">
                    {fieldErrors.serviceCode}
                  </p>
                )}
              </div>

              <div>
                <FieldLabel htmlFor="cls-service-name" required>
                  Tên dịch vụ
                </FieldLabel>
                <TextInput
                  id="cls-service-name"
                  value={editor.serviceName}
                  disabled={saving}
                  maxLength={SERVICE_NAME_MAX_LENGTH}
                  placeholder="VD: Định lượng CRP"
                  onChange={(e) => {
                    const value = e.target.value;
                    setEditor((prev) =>
                      prev ? { ...prev, serviceName: value } : prev,
                    );
                    setFieldErrors((prev) => ({ ...prev, serviceName: "" }));
                  }}
                  aria-invalid={Boolean(fieldErrors.serviceName)}
                  className="text-xs"
                />
                {fieldErrors.serviceName && (
                  <p className="mt-1 text-xs text-critical">
                    {fieldErrors.serviceName}
                  </p>
                )}
              </div>

              <div>
                <FieldLabel htmlFor="cls-service-type" required>
                  Nhóm dịch vụ
                </FieldLabel>
                <select
                  id="cls-service-type"
                  value={editor.serviceType}
                  disabled={saving}
                  onChange={(e) => {
                    const nextType = e.target
                      .value as BackendParaclinicalServiceType;
                    setEditor((prev) =>
                      prev
                        ? {
                            ...prev,
                            serviceType: nextType,
                            requiresMediaAttachment:
                              prev.mode === "create"
                                ? nextType === "IMAGING"
                                : prev.requiresMediaAttachment,
                          }
                        : prev,
                    );
                    setFieldErrors((prev) => ({ ...prev, serviceType: "" }));
                  }}
                  className={`${FILTER_CONTROL} w-full text-xs`}
                >
                  <option value="LABORATORY">Xét nghiệm (LABORATORY)</option>
                  <option value="IMAGING">
                    Chẩn đoán hình ảnh &amp; TDCN (IMAGING)
                  </option>
                </select>
                {fieldErrors.serviceType && (
                  <p className="mt-1 text-xs text-critical">
                    {fieldErrors.serviceType}
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-3 lg:grid-cols-[1.5fr_1fr]">
              <div>
                <FieldLabel htmlFor="cls-service-description">
                  Mô tả chuyên môn (tùy chọn)
                </FieldLabel>
                <TextInput
                  id="cls-service-description"
                  value={editor.description}
                  disabled={saving}
                  maxLength={SERVICE_DESCRIPTION_MAX_LENGTH}
                  placeholder="Ghi chú phạm vi kỹ thuật, yêu cầu chuẩn bị mẫu..."
                  onChange={(e) => {
                    const value = e.target.value;
                    setEditor((prev) =>
                      prev ? { ...prev, description: value } : prev,
                    );
                    setFieldErrors((prev) => ({ ...prev, description: "" }));
                  }}
                  className="text-xs"
                />
                {fieldErrors.description && (
                  <p className="mt-1 text-xs text-critical">
                    {fieldErrors.description}
                  </p>
                )}
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 self-end rounded-xl border border-border-subtle bg-surface px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={editor.requiresMediaAttachment}
                  disabled={saving}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setEditor((prev) =>
                      prev
                        ? { ...prev, requiresMediaAttachment: checked }
                        : prev,
                    );
                  }}
                  className="h-4 w-4 rounded border-border-subtle text-brand-primary focus:ring-brand-primary"
                />
                <span className="text-xs font-medium text-text-primary">
                  Khuyến nghị đính kèm ảnh / PDF kết quả
                </span>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={saving}
                onClick={closeEditor}
              >
                Hủy
              </Button>
              <Button type="submit" size="sm" disabled={saving}>
                <Check className="h-3.5 w-3.5" />
                {saving
                  ? "Đang lưu…"
                  : editor.mode === "create"
                    ? "Tạo dịch vụ CLS"
                    : "Lưu thay đổi"}
              </Button>
            </div>
          </form>
        )}

        {/* Filter & Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid flex-1 gap-2 sm:grid-cols-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
              <TextInput
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm mã hoặc tên dịch vụ CLS..."
                aria-label="Tìm dịch vụ cận lâm sàng"
                className="h-10 py-2 pl-9 pr-3 text-xs"
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
              aria-label="Lọc theo nhóm dịch vụ CLS"
              className={`${FILTER_CONTROL} text-xs`}
            >
              <option value="">Tất cả nhóm ({counts.total})</option>
              <option value="LABORATORY">Xét nghiệm ({counts.lab})</option>
              <option value="IMAGING">
                CĐHA &amp; TDCN ({counts.imaging})
              </option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              aria-label="Lọc theo trạng thái dịch vụ CLS"
              className={`${FILTER_CONTROL} text-xs`}
            >
              <option value="">Mọi trạng thái</option>
              <option value="active">Đang hoạt động ({counts.active})</option>
              <option value="inactive">
                Ngừng sử dụng ({counts.total - counts.active})
              </option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={loading}
              onClick={() => setReloadNonce((n) => n + 1)}
              aria-label="Làm mới danh mục dịch vụ CLS"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Làm mới
            </Button>
            {!editor && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" />
                Thêm dịch vụ CLS
              </Button>
            )}
          </div>
        </div>

        {/* Service Table */}
        <div className="overflow-x-auto rounded-xl border border-border-subtle">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="bg-subsurface">
                <th className={TH}>Mã dịch vụ</th>
                <th className={TH}>Tên dịch vụ &amp; mô tả</th>
                <th className={TH}>Nhóm dịch vụ</th>
                <th className={TH}>Trạng thái</th>
                <th className={`${TH} text-right`}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4">
                    <LoadingState
                      compact
                      size="sm"
                      label="Đang tải danh mục dịch vụ CLS…"
                    />
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-10 text-center text-xs text-text-muted"
                  >
                    {list.items.length === 0
                      ? "Chưa có dịch vụ cận lâm sàng nào. Nhấn “Thêm dịch vụ CLS” để tạo mới."
                      : "Không có dịch vụ CLS nào phù hợp bộ lọc hiện tại."}
                  </td>
                </tr>
              ) : (
                filteredItems.map((service) => {
                  const isLab = service.serviceType === "LABORATORY";
                  const busyRow = togglingCode === service.serviceCode;
                  return (
                    <tr
                      key={service.serviceCode}
                      className={`${TR_HOVER} ${
                        service.isActive ? "" : "bg-subsurface/40 opacity-80"
                      }`}
                    >
                      <td
                        className={`${TD} whitespace-nowrap font-mono text-xs font-bold text-brand-deep`}
                      >
                        {service.serviceCode}
                      </td>
                      <td className={TD}>
                        <div className="text-xs font-semibold text-text-primary">
                          {service.serviceName}
                        </div>
                        {service.description && (
                          <div className="mt-0.5 line-clamp-2 text-[11px] text-text-muted">
                            {service.description}
                          </div>
                        )}
                      </td>
                      <td className={`${TD} whitespace-nowrap`}>
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              isLab
                                ? "bg-brand-surface text-brand-deep"
                                : "bg-info-bg text-info"
                            }`}
                          >
                            {isLab ? (
                              <FlaskConical className="h-3 w-3" />
                            ) : (
                              <FileImage className="h-3 w-3" />
                            )}
                            {isLab ? "Xét nghiệm" : "CĐHA & TDCN"}
                          </span>
                          {service.requiresMediaAttachment && (
                            <span className="text-[10px] font-medium text-text-muted">
                              Khuyến nghị đính kèm ảnh/PDF
                            </span>
                          )}
                        </div>
                      </td>
                      <td className={`${TD} whitespace-nowrap`}>
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            service.isActive
                              ? "bg-normal-bg text-normal"
                              : "bg-subsurface text-text-muted"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              service.isActive ? "bg-normal" : "bg-text-muted"
                            }`}
                          />
                          {service.isActive ? "Đang hoạt động" : "Ngừng sử dụng"}
                        </span>
                      </td>
                      <td className={`${TD} whitespace-nowrap text-right`}>
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={busyRow || saving}
                            onClick={() => openEdit(service)}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Sửa
                          </Button>
                          <Button
                            size="sm"
                            variant={service.isActive ? "ghost" : "secondary"}
                            disabled={busyRow || saving}
                            onClick={() => handleToggleActive(service)}
                            className={
                              service.isActive
                                ? "text-critical hover:bg-critical-bg"
                                : undefined
                            }
                          >
                            {service.isActive ? (
                              <>
                                <Lock className="h-3.5 w-3.5" />
                                Ngừng dùng
                              </>
                            ) : (
                              <>
                                <LockOpen className="h-3.5 w-3.5" />
                                Kích hoạt
                              </>
                            )}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Fixed Footer */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-border-subtle bg-subsurface/40 px-6 py-3.5">
        <p className="text-xs text-text-muted">
          Tổng {counts.total} dịch vụ ({counts.active} đang hoạt động). Ngừng sử
          dụng dịch vụ vẫn giữ nguyên lịch sử phiếu chỉ định cũ.
        </p>
        <Button variant="secondary" onClick={onClose}>
          Đóng
        </Button>
      </div>

      {toast.node}
    </Modal>
  );
}

export default ParaclinicalServicesModal;
