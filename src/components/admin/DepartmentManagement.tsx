import { useEffect, useState } from "react";
import ConfirmAccountActionModal from "@/components/admin/ConfirmAccountActionModal";
import DepartmentBedsModal from "@/components/admin/DepartmentBedsModal";
import DepartmentFormModal from "@/components/admin/DepartmentFormModal";
import ParaclinicalServicesModal from "@/components/admin/ParaclinicalServicesModal";
import {
  FILTER_CONTROL,
  ReportFilterBar,
  ReportPanel,
  TD,
  TH,
  TR_HOVER,
} from "@/components/reports/ReportParts";
import Button from "@/components/ui/Button";
import {
  Bed,
  Edit3,
  FlaskConical,
  Lock,
  LockOpen,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "@/components/ui/Icon";
import { Notice } from "@/components/ui/Notice";
import RowActionMenu from "@/components/ui/RowActionMenu";
import { LoadingState } from "@/components/ui/Spinner";
import TextInput from "@/components/ui/TextInput";
import { useToast } from "@/components/ui/useToast";
import { invalidateDepartmentCache } from "@/hooks/useDepartments";
import { getErrorMessage, isAbortError } from "@/services/apiError";
import {
  departmentService,
  getDeleteBlockers,
} from "@/services/departmentService";
import type { DepartmentResponse } from "@/types/department";
import {
  DEPARTMENT_TYPE_OPTIONS,
  getDepartmentTypeLabel,
  registerDepartmentNames,
} from "@/utils/departments";

type StatusFilter = "" | "active" | "inactive";
type BedFilter = "" | "yes" | "no";

type DialogState =
  | { kind: "create" }
  | { kind: "edit"; department: DepartmentResponse }
  | { kind: "beds"; department: DepartmentResponse }
  | { kind: "services"; department: DepartmentResponse }
  | { kind: "toggleActive"; department: DepartmentResponse }
  | { kind: "delete"; department: DepartmentResponse };

interface ListState {
  key: string;
  items: DepartmentResponse[];
  error: string;
}

export default function DepartmentManagement() {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("");
  const [bedFilter, setBedFilter] = useState<BedFilter>("");
  const [reloadTick, setReloadTick] = useState(0);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [list, setList] = useState<ListState>({ key: "", items: [], error: "" });
  const toast = useToast();

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  const requestKey = [
    debouncedQuery,
    typeFilter,
    statusFilter,
    bedFilter,
    reloadTick,
  ].join("|");
  const loading = list.key !== requestKey;

  useEffect(() => {
    const controller = new AbortController();
    departmentService
      .listAdminDepartments(
        {
          activeOnly: statusFilter === "active",
          hasBeds: bedFilter === "" ? undefined : bedFilter === "yes",
          type: typeFilter || undefined,
          q: debouncedQuery || undefined,
        },
        { signal: controller.signal },
      )
      .then((items) => {
        registerDepartmentNames(items);
        setList({
          key: requestKey,
          items:
            statusFilter === "inactive"
              ? items.filter((item) => !item.isActive)
              : items,
          error: "",
        });
      })
      .catch((err: unknown) => {
        if (isAbortError(err)) return;
        setList({ key: requestKey, items: [], error: getErrorMessage(err) });
      });
    return () => controller.abort();
  }, [bedFilter, debouncedQuery, requestKey, statusFilter, typeFilter]);

  const refresh = () => {
    invalidateDepartmentCache();
    setReloadTick((tick) => tick + 1);
  };

  const closeDialog = () => setDialog(null);

  const handleSaved = (
    saved: DepartmentResponse,
    mode: "create" | "edit",
  ) => {
    setDialog(null);
    refresh();
    toast.show(
      mode === "create"
        ? `Đã tạo khoa/phòng ${saved.departmentName}.`
        : `Đã cập nhật khoa/phòng ${saved.departmentName}.`,
    );
  };

  const handleToggleActive = async (department: DepartmentResponse) => {
    const nextActive = !department.isActive;
    const updated = await departmentService.updateDepartment(
      department.departmentCode,
      { isActive: nextActive },
    );
    setDialog(null);
    refresh();
    toast.show(
      nextActive
        ? `Đã kích hoạt lại khoa/phòng ${updated.departmentName}.`
        : `Đã chuyển khoa/phòng ${updated.departmentName} sang ngừng hoạt động.`,
    );
  };

  const handleDelete = async (department: DepartmentResponse) => {
    await departmentService.deleteDepartment(department.departmentCode);
    setDialog(null);
    refresh();
    toast.show(`Đã xóa khoa/phòng ${department.departmentName}.`);
  };

  const filtersActive =
    debouncedQuery !== "" ||
    typeFilter !== "" ||
    statusFilter !== "" ||
    bedFilter !== "";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="heading-section text-text-primary">
            Quản lý khoa / phòng & giường bệnh
          </h1>
          <p className="caption-meta mt-0.5 text-text-muted">
            Tạo khoa/phòng, cấu hình giường bệnh và danh mục dịch vụ cận lâm
            sàng.
          </p>
        </div>
        <Button onClick={() => setDialog({ kind: "create" })}>
          <Plus className="h-4 w-4" />
          Thêm khoa/phòng
        </Button>
      </div>

      <ReportFilterBar>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
            <TextInput
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm theo mã hoặc tên khoa/phòng..."
              aria-label="Tìm khoa/phòng"
              className="h-10 py-2 pl-9 pr-3 text-xs"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Lọc theo loại khoa/phòng"
            className={`${FILTER_CONTROL} text-xs`}
          >
            <option value="">Tất cả loại</option>
            {DEPARTMENT_TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            aria-label="Lọc theo trạng thái hoạt động"
            className={`${FILTER_CONTROL} text-xs`}
          >
            <option value="">Mọi trạng thái</option>
            <option value="active">Đang hoạt động</option>
            <option value="inactive">Ngừng hoạt động</option>
          </select>

          <select
            value={bedFilter}
            onChange={(e) => setBedFilter(e.target.value as BedFilter)}
            aria-label="Lọc theo quản lý giường bệnh"
            className={`${FILTER_CONTROL} text-xs`}
          >
            <option value="">Có hoặc không có giường</option>
            <option value="yes">Có quản lý giường</option>
            <option value="no">Không quản lý giường</option>
          </select>
        </div>
      </ReportFilterBar>

      {list.error && !loading && (
        <Notice tone="error">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{list.error}</span>
            <Button size="sm" variant="secondary" onClick={refresh}>
              Thử lại
            </Button>
          </div>
        </Notice>
      )}

      <ReportPanel
        title="Danh sách khoa / phòng"
        subtitle="Số nhân viên và số giường được tính trực tiếp từ hệ thống."
        actions={
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-brand-surface px-3 py-1 font-mono text-xs font-semibold text-brand-deep">
              {loading ? "…" : list.items.length} khoa/phòng
            </span>
            <Button
              size="sm"
              variant="secondary"
              disabled={loading}
              onClick={refresh}
              aria-label="Làm mới danh sách khoa/phòng"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Làm mới
            </Button>
          </div>
        }
      >
        <table className="w-full min-w-[960px] text-left text-sm">
          <thead>
            <tr className="bg-subsurface">
              <th className={TH}>Mã khoa</th>
              <th className={TH}>Tên khoa / phòng</th>
              <th className={TH}>Loại</th>
              <th className={TH}>Quản lý giường</th>
              <th className={TH}>Nhân viên</th>
              <th className={TH}>Trạng thái</th>
              <th className={`${TH} text-right`}>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4">
                  <LoadingState
                    compact
                    size="sm"
                    label="Đang tải danh sách khoa/phòng…"
                  />
                </td>
              </tr>
            ) : list.items.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-12 text-center text-xs text-text-muted"
                >
                  {list.error
                    ? "Không tải được danh sách khoa/phòng."
                    : filtersActive
                      ? "Không có khoa/phòng nào phù hợp với bộ lọc hiện tại."
                      : "Chưa có khoa/phòng nào. Chọn “Thêm khoa/phòng” để tạo mới."}
                </td>
              </tr>
            ) : (
              list.items.map((department) => (
                <tr
                  key={department.departmentCode}
                  className={`${TR_HOVER} ${
                    department.isActive ? "" : "bg-subsurface/40 opacity-80"
                  }`}
                >
                  <td
                    className={`${TD} whitespace-nowrap font-mono text-xs font-bold text-brand-deep`}
                  >
                    {department.departmentCode}
                  </td>
                  <td className={`${TD} text-xs font-semibold text-text-primary`}>
                    {department.departmentName}
                  </td>
                  <td className={`${TD} whitespace-nowrap text-xs`}>
                    {getDepartmentTypeLabel(department.departmentType)}
                  </td>
                  <td className={`${TD} whitespace-nowrap`}>
                    {department.hasBeds ? (
                      <span className="inline-flex rounded-full bg-brand-surface px-2.5 py-0.5 text-[11px] font-semibold text-brand-deep">
                        Có · {department.bedCount} giường
                      </span>
                    ) : (
                      <span className="inline-flex rounded-full bg-subsurface px-2.5 py-0.5 text-[11px] font-semibold text-text-muted">
                        Không quản lý giường
                      </span>
                    )}
                  </td>
                  <td className={`${TD} whitespace-nowrap font-mono text-xs`}>
                    {department.staffCount}
                  </td>
                  <td className={`${TD} whitespace-nowrap`}>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        department.isActive
                          ? "bg-normal-bg text-normal"
                          : "bg-subsurface text-text-muted"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          department.isActive ? "bg-normal" : "bg-text-muted"
                        }`}
                      />
                      {department.isActive ? "Đang hoạt động" : "Ngừng hoạt động"}
                    </span>
                  </td>
                  <td className={`${TD} whitespace-nowrap text-right`}>
                    <div className="inline-flex items-center justify-end gap-2">
                      {department.departmentType === "PARACLINICAL" && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            setDialog({ kind: "services", department })
                          }
                        >
                          <FlaskConical className="h-3.5 w-3.5" />
                          Dịch vụ CLS
                        </Button>
                      )}
                      <RowActionMenu
                        ariaLabel={`Thao tác cho ${department.departmentName}`}
                        items={[
                          ...(department.departmentType === "PARACLINICAL"
                            ? [
                                {
                                  id: "services",
                                  label: "Quản lý dịch vụ CLS",
                                  icon: <FlaskConical className="h-3.5 w-3.5" />,
                                  onClick: () =>
                                    setDialog({ kind: "services", department }),
                                },
                              ]
                            : []),
                          {
                            id: "beds",
                            label: department.hasBeds
                              ? "Xem & thêm giường bệnh"
                              : "Xem giường bệnh",
                            icon: <Bed className="h-3.5 w-3.5" />,
                            onClick: () => setDialog({ kind: "beds", department }),
                          },
                          {
                            id: "edit",
                            label: "Chỉnh sửa khoa/phòng",
                            icon: <Edit3 className="h-3.5 w-3.5" />,
                            onClick: () => setDialog({ kind: "edit", department }),
                          },
                          {
                            id: "toggleActive",
                            label: department.isActive
                              ? "Ngừng hoạt động"
                              : "Kích hoạt lại",
                            icon: department.isActive ? (
                              <Lock className="h-3.5 w-3.5" />
                            ) : (
                              <LockOpen className="h-3.5 w-3.5" />
                            ),
                            tone: department.isActive ? "danger" : undefined,
                            onClick: () =>
                              setDialog({ kind: "toggleActive", department }),
                          },
                          {
                            id: "delete",
                            label: "Xóa khoa/phòng",
                            icon: <Trash2 className="h-3.5 w-3.5" />,
                            tone: "danger",
                            onClick: () =>
                              setDialog({ kind: "delete", department }),
                          },
                        ]}
                      />
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </ReportPanel>

      {dialog?.kind === "create" && (
        <DepartmentFormModal
          mode="create"
          onClose={closeDialog}
          onSaved={handleSaved}
        />
      )}
      {dialog?.kind === "edit" && (
        <DepartmentFormModal
          mode="edit"
          department={dialog.department}
          onClose={closeDialog}
          onSaved={handleSaved}
        />
      )}
      {dialog?.kind === "beds" && (
        <DepartmentBedsModal
          department={dialog.department}
          onClose={closeDialog}
          onBedAdded={refresh}
        />
      )}
      {dialog?.kind === "services" && (
        <ParaclinicalServicesModal
          department={dialog.department}
          onClose={closeDialog}
        />
      )}
      {dialog?.kind === "toggleActive" && (
        <ToggleDepartmentActiveDialog
          department={dialog.department}
          onClose={closeDialog}
          onConfirm={() => handleToggleActive(dialog.department)}
        />
      )}
      {dialog?.kind === "delete" && (
        <DeleteDepartmentDialog
          department={dialog.department}
          onClose={closeDialog}
          onConfirm={() => handleDelete(dialog.department)}
        />
      )}

      {toast.node}
    </div>
  );
}

function ToggleDepartmentActiveDialog({
  department,
  onClose,
  onConfirm,
}: {
  department: DepartmentResponse;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const isDeactivating = department.isActive;
  return (
    <ConfirmAccountActionModal
      title={
        isDeactivating
          ? `Ngừng hoạt động khoa/phòng ${department.departmentName}?`
          : `Kích hoạt lại khoa/phòng ${department.departmentName}?`
      }
      description={
        isDeactivating
          ? "Khoa/phòng ngừng hoạt động sẽ không còn xuất hiện khi phân công nhân viên, tiếp nhận lượt khám mới hoặc thêm giường bệnh. Bạn có thể kích hoạt lại bất cứ lúc nào."
          : "Khoa/phòng sẽ hoạt động trở lại và xuất hiện trong danh sách phân công nhân viên cũng như tiếp nhận bệnh nhân."
      }
      warning={
        isDeactivating
          ? "Hệ thống sẽ từ chối nếu khoa/phòng vẫn còn bệnh nhân nội trú đang điều trị, giường đang sử dụng hoặc lượt khám đang chờ xử lý."
          : undefined
      }
      confirmLabel={isDeactivating ? "Ngừng hoạt động" : "Kích hoạt lại"}
      confirmVariant={isDeactivating ? "danger" : "primary"}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  );
}

function DeleteDepartmentDialog({
  department,
  onClose,
  onConfirm,
}: {
  department: DepartmentResponse;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const blockers = getDeleteBlockers(department);
  return (
    <ConfirmAccountActionModal
      title={`Xóa khoa/phòng ${department.departmentName}?`}
      description="Chỉ khoa/phòng chưa có dữ liệu phát sinh (nhân viên, giường bệnh, bệnh án, lượt khám, cảnh báo) mới xóa được. Nếu khoa/phòng chỉ ngừng sử dụng, hãy chuyển sang trạng thái ngừng hoạt động thay vì xóa."
      warning={
        blockers.length > 0
          ? `Khoa/phòng đang có ${blockers.join(" và ")}, nên hệ thống sẽ từ chối xóa. Hãy chuyển sang trạng thái ngừng hoạt động.`
          : undefined
      }
      confirmLabel="Xóa khoa/phòng"
      confirmVariant="danger"
      onClose={onClose}
      onConfirm={onConfirm}
    />
  );
}
