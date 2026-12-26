import { useEffect, useId, useState, type FormEvent } from "react";
import { SecurityAlert } from "@/components/security/SecurityDialog";
import { TD, TH, TR_HOVER } from "@/components/reports/ReportParts";
import Button from "@/components/ui/Button";
import FieldLabel from "@/components/ui/FieldLabel";
import { Bed, RefreshCw, X } from "@/components/ui/Icon";
import Modal from "@/components/ui/Modal";
import { LoadingState } from "@/components/ui/Spinner";
import TextInput from "@/components/ui/TextInput";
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
import type { AdminBedResponse, DepartmentResponse } from "@/types/department";
import { formatAdminDateTime } from "@/utils/adminAccounts";

export interface DepartmentBedsModalProps {
  department: DepartmentResponse;
  onClose: () => void;
  /** Called after a bed was added so the department list can refresh its count. */
  onBedAdded: (bed: AdminBedResponse) => void;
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
  const [reloadNonce, setReloadNonce] = useState(0);
  const [list, setList] = useState<BedListState>({
    key: -1,
    beds: [],
    error: "",
  });
  const [bedId, setBedId] = useState("");
  const [roomNumber, setRoomNumber] = useState("");
  const [adding, setAdding] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [added, setAdded] = useState("");

  const blockReason = getBedCreationBlockReason(department);
  const loading = list.key !== reloadNonce;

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
    if (adding || blockReason) return;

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

  return (
    <Modal titleId={titleId} onClose={onClose} dismissible={!adding} widthClass="max-w-3xl">
      <div className="flex items-start justify-between border-b border-border-subtle bg-surface px-6 py-4">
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
          disabled={adding}
          type="button"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-5 p-6">
        {blockReason ? (
          <SecurityAlert tone="warning">{blockReason}</SecurityAlert>
        ) : (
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
                disabled={adding}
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
                disabled={adding}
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
            <Button type="submit" disabled={adding} icon="plus">
              {adding ? "Đang thêm…" : "Thêm giường"}
            </Button>
          </form>
        )}

        {formError && <SecurityAlert tone="danger">{formError}</SecurityAlert>}
        {added && <SecurityAlert tone="info">{added}</SecurityAlert>}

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

      <div className="flex justify-end border-t border-border-subtle bg-canvas px-6 py-4">
        <Button variant="ghost" className="border border-border-subtle" onClick={onClose} disabled={adding}>
          Đóng
        </Button>
      </div>
    </Modal>
  );
}

export default DepartmentBedsModal;
