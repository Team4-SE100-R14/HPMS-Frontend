import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { SecurityAlert } from "@/components/security/SecurityDialog";
import { TD, TH, TR_HOVER } from "@/components/reports/ReportParts";
import Button from "@/components/ui/Button";
import FieldLabel from "@/components/ui/FieldLabel";
import { Bed, Download, RefreshCw, Upload, X } from "@/components/ui/Icon";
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
  BED_ID_MAX_LENGTH,
  BED_ROOM_MAX_LENGTH,
  departmentService,
  getBedCreationBlockReason,
  validateBedForm,
} from "@/services/departmentService";
import { BED_STATUS_META } from "@/services/inpatientCareService";
import type {
  AdminBedResponse,
  BulkBedImportResponse,
  DepartmentResponse,
} from "@/types/department";
import { formatAdminDateTime } from "@/utils/adminAccounts";

export interface DepartmentBedsModalProps {
  department: DepartmentResponse;
  onClose: () => void;
  /** Called after one or more beds were added so the department list can refresh its count. */
  onBedAdded: (bed?: AdminBedResponse) => void;
}

interface BedListState {
  key: number;
  beds: AdminBedResponse[];
  error: string;
}

export function DepartmentBedsModal({
  department,
  onClose,
  onBedAdded,
}: DepartmentBedsModalProps) {
  const titleId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [list, setList] = useState<BedListState>({
    key: -1,
    beds: [],
    error: "",
  });
  const [bedId, setBedId] = useState("");
  const [roomNumber, setRoomNumber] = useState("");
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [formError, setFormErrorState] = useState("");
  const toast = useToast();
  const setFormError = (msg: string) => {
    setFormErrorState(msg);
    if (msg.trim()) toast.show(msg, "error");
  };
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [added, setAdded] = useState("");
  const [importResult, setImportResult] =
    useState<BulkBedImportResponse | null>(null);

  const blockReason = getBedCreationBlockReason(department);
  const loading = list.key !== reloadNonce;
  const busy = adding || importing;

  useEffect(() => {
    const controller = new AbortController();
    departmentService
      .listBeds(department.departmentCode, { signal: controller.signal })
      .then((beds) => setList({ key: reloadNonce, beds, error: "" }))
      .catch((err: unknown) => {
        if (isAbortError(err)) return;
        setList({ key: reloadNonce, beds: [], error: getErrorMessage(err) });
      });
    return () => controller.abort();
  }, [department.departmentCode, reloadNonce]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || blockReason) return;

    const clientErrors = validateBedForm({ bedId, roomNumber });
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      setFormError("Vui lòng kiểm tra lại các trường thông tin được đánh dấu.");
      return;
    }

    setAdding(true);
    setFormError("");
    setFieldErrors({});
    setAdded("");
    setImportResult(null);
    try {
      const created = await departmentService.createBed({
        bedId,
        roomNumber,
        departmentCode: department.departmentCode,
      });
      setBedId("");
      setRoomNumber("");
      setAdded(`Đã thêm giường ${created.bedId} (phòng ${created.roomNumber}).`);
      setReloadNonce((nonce) => nonce + 1);
      onBedAdded(created);
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors) {
        setFieldErrors(err.fieldErrors);
      }
      setFormError(getDetailedErrorMessage(err));
    } finally {
      setAdding(false);
    }
  };

  const handleDownloadTemplate = async () => {
    if (downloadingTemplate) return;
    setDownloadingTemplate(true);
    setFormError("");
    try {
      const blob = await departmentService.downloadBedImportTemplate();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "mau-nhap-giuong-benh.xlsx";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setFormError(getErrorMessage(err, "Không thể tải tệp mẫu Excel."));
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || busy || blockReason) return;

    setImporting(true);
    setFormError("");
    setAdded("");
    setImportResult(null);
    try {
      const result = await departmentService.importBedsFromFile(
        department.departmentCode,
        file,
      );
      setImportResult(result);
      if (result.createdCount > 0) {
        setReloadNonce((nonce) => nonce + 1);
        onBedAdded(result.createdBeds[0]);
      }
    } catch (err) {
      setFormError(getDetailedErrorMessage(err));
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal
      titleId={titleId}
      onClose={onClose}
      dismissible={!busy}
      panelClass="animate-modal-in overscroll-contain flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-clinical-xl"
    >
      <div className="flex shrink-0 items-start justify-between border-b border-border-subtle bg-surface px-6 py-4">
        <div>
          <h2
            id={titleId}
            className="font-display text-lg font-bold text-text-primary"
          >
            Giường bệnh – {department.departmentName}
          </h2>
          <p className="mt-0.5 font-mono text-xs text-text-muted">
            {department.departmentCode}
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

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-6">
        {blockReason ? (
          <SecurityAlert tone="warning">{blockReason}</SecurityAlert>
        ) : (
          <div className="space-y-3">
            <form
              onSubmit={handleSubmit}
              noValidate
              className="grid gap-3 rounded-xl border border-border-subtle bg-subsurface/60 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
            >
              <div>
                <FieldLabel htmlFor="bed-id" required>
                  Mã giường
                </FieldLabel>
                <TextInput
                  id="bed-id"
                  data-initial-focus
                  required
                  disabled={busy}
                  maxLength={BED_ID_MAX_LENGTH}
                  value={bedId}
                  onChange={(e) => {
                    setBedId(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, bedId: "" }));
                  }}
                  aria-invalid={fieldErrors.bedId ? true : undefined}
                  placeholder="Ví dụ: Bed-401A"
                  className="py-2 font-mono text-xs"
                />
                {fieldErrors.bedId && (
                  <p className="mt-1 text-xs text-critical">{fieldErrors.bedId}</p>
                )}
              </div>
              <div>
                <FieldLabel htmlFor="bed-room" required>
                  Số phòng
                </FieldLabel>
                <TextInput
                  id="bed-room"
                  required
                  disabled={busy}
                  maxLength={BED_ROOM_MAX_LENGTH}
                  value={roomNumber}
                  onChange={(e) => {
                    setRoomNumber(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, roomNumber: "" }));
                  }}
                  aria-invalid={fieldErrors.roomNumber ? true : undefined}
                  placeholder="Ví dụ: 401"
                  className="py-2 text-xs"
                />
                {fieldErrors.roomNumber && (
                  <p className="mt-1 text-xs text-critical">
                    {fieldErrors.roomNumber}
                  </p>
                )}
              </div>
              <Button type="submit" disabled={busy} icon="plus">
                {adding ? "Đang thêm…" : "Thêm giường"}
              </Button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-brand-primary/35 bg-brand-surface/35 px-4 py-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-text-primary">
                  Nhập hàng loạt từ tệp Excel (.xlsx / .csv)
                </p>
                <p className="mt-0.5 text-[11px] text-text-muted">
                  Tệp gồm 2 cột: <span className="font-semibold">Mã giường</span>{" "}
                  và <span className="font-semibold">Số phòng</span> (tối đa 500
                  dòng, 2 MB).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={busy || downloadingTemplate}
                  onClick={handleDownloadTemplate}
                >
                  <Download className="h-3.5 w-3.5" />
                  {downloadingTemplate ? "Đang tải mẫu…" : "Tải file mẫu (.xlsx)"}
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                  aria-label="Chọn tệp Excel nhập giường bệnh"
                  className="hidden"
                  disabled={busy}
                  onChange={handleFileChange}
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={busy}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" />
                  {importing ? "Đang nhập tệp…" : "Tải lên Excel"}
                </Button>
              </div>
            </div>
          </div>
        )}

        {formError && <SecurityAlert tone="danger">{formError}</SecurityAlert>}
        {added && <SecurityAlert tone="info">{added}</SecurityAlert>}

        {importResult && (
          <div className="space-y-3">
            <SecurityAlert
              tone={
                importResult.createdCount === 0
                  ? "danger"
                  : importResult.failedCount > 0
                    ? "warning"
                    : "info"
              }
            >
              {importResult.failedCount === 0
                ? `Đã nhập thành công ${importResult.createdCount}/${importResult.totalRows} giường bệnh từ tệp Excel.`
                : `Đã tạo ${importResult.createdCount}/${importResult.totalRows} giường bệnh; ${importResult.failedCount} dòng bị bỏ qua do lỗi dữ liệu hoặc trùng mã.`}
            </SecurityAlert>

            {importResult.errors.length > 0 && (
              <div className="overflow-hidden rounded-xl border border-critical-border bg-surface">
                <div className="border-b border-critical-border bg-critical-bg/60 px-3.5 py-2 text-xs font-semibold text-critical-text">
                  Chi tiết các dòng không nhập được ({importResult.errors.length})
                </div>
                <div className="max-h-40 overflow-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-subsurface">
                        <th className={TH}>Dòng</th>
                        <th className={TH}>Mã giường</th>
                        <th className={TH}>Phòng</th>
                        <th className={TH}>Lý do</th>
                      </tr>
                    </thead>
                    <tbody>
                      {importResult.errors.map((err) => (
                        <tr
                          key={`${err.rowNumber}-${err.bedId}-${err.roomNumber}`}
                          className="border-t border-border-subtle"
                        >
                          <td className={`${TD} whitespace-nowrap font-mono`}>
                            {err.rowNumber}
                          </td>
                          <td className={`${TD} whitespace-nowrap font-mono`}>
                            {err.bedId || "—"}
                          </td>
                          <td className={`${TD} whitespace-nowrap`}>
                            {err.roomNumber || "—"}
                          </td>
                          <td className={`${TD} text-critical-text`}>
                            {err.message}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="overflow-hidden rounded-xl border border-border-subtle">
          <div className="flex items-center justify-between gap-3 border-b border-border-subtle bg-surface px-4 py-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
              <Bed className="h-4 w-4 text-brand-deep" />
              {loading ? "Đang tải…" : `${list.beds.length} giường bệnh`}
            </div>
            <Button
              size="sm"
              variant="secondary"
              disabled={loading}
              onClick={() => setReloadNonce((nonce) => nonce + 1)}
              aria-label="Làm mới danh sách giường"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Làm mới
            </Button>
          </div>

          {list.error && !loading && (
            <div className="p-4">
              <SecurityAlert tone="danger">{list.error}</SecurityAlert>
            </div>
          )}

          <div className="max-h-[40vh] overflow-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead>
                <tr className="bg-subsurface">
                  <th className={TH}>Mã giường</th>
                  <th className={TH}>Phòng</th>
                  <th className={TH}>Trạng thái</th>
                  <th className={TH}>Ngày thêm</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={4} className="px-4">
                      <LoadingState
                        compact
                        size="sm"
                        label="Đang tải danh sách giường bệnh…"
                      />
                    </td>
                  </tr>
                ) : list.beds.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-10 text-center text-xs text-text-muted"
                    >
                      {list.error
                        ? "Không tải được danh sách giường bệnh."
                        : "Khoa/phòng này chưa có giường bệnh nào."}
                    </td>
                  </tr>
                ) : (
                  list.beds.map((bed) => {
                    const meta = BED_STATUS_META[bed.bedStatus];
                    return (
                      <tr key={bed.bedId} className={TR_HOVER}>
                        <td
                          className={`${TD} whitespace-nowrap font-mono text-xs font-bold text-brand-deep`}
                        >
                          {bed.bedId}
                        </td>
                        <td className={`${TD} text-xs`}>{bed.roomNumber}</td>
                        <td className={`${TD} whitespace-nowrap`}>
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                              meta?.badgeClass ??
                              "border-border-subtle bg-subsurface text-text-secondary"
                            }`}
                          >
                            {meta?.label ?? bed.bedStatus}
                          </span>
                        </td>
                        <td
                          className={`${TD} whitespace-nowrap font-mono text-xs text-text-muted`}
                        >
                          {formatAdminDateTime(bed.createdAt)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="flex shrink-0 justify-end border-t border-border-subtle bg-canvas px-6 py-4">
        <Button variant="ghost" className="border border-border-subtle" onClick={onClose} disabled={busy}>
          Đóng
        </Button>
      </div>
    </Modal>
  );
}

export default DepartmentBedsModal;
