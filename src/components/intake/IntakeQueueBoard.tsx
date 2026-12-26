import { useState, type FormEvent } from "react";
import Button from "@/components/ui/Button";
import { RefreshCw } from "@/components/ui/Icon";
import Modal from "@/components/ui/Modal";
import Pagination from "@/components/ui/Pagination";
import { TextInput } from "@/components/ui/TextInput";
import { useToast } from "@/components/ui/useToast";
import useIntakeQueue, { type UseIntakeQueueResult } from "@/hooks/useIntakeQueue";
import { getDetailedErrorMessage } from "@/services/apiError";
import {
  DEPARTMENT_EMERGENCY_CODE,
  DEPARTMENT_OUTPATIENT_CODE,
  encounterService,
  formatDepartmentLabel,
  formatWaitSince,
  isEmergencyQueueItem,
  validateCreateEncounterInput,
} from "@/services/encounterService";
import { formatPatientGender } from "@/services/patientIntakeService";
import type { SseConnectionState } from "@/services/sseClient";
import type { AuthUser } from "@/types/account";
import type { AcuityCategory } from "@/types/consultation";
import IntakeTriagePanel, { type TriageValue } from "./IntakeTriagePanel";

type Filter = "all" | AcuityCategory;

const EMPTY_FORM: { patientId: string } & TriageValue = {
  patientId: "",
  complaint: "",
  acuity: "",
};

const SSE_STATUS_BADGE: Readonly<
  Record<
    SseConnectionState,
    { label: string; badgeClass: string; dotClass: string }
  >
> = {
  open: {
    label: "Trực tiếp",
    badgeClass: "border-normal/20 bg-normal-bg text-normal",
    dotClass: "bg-normal animate-pulse",
  },
  connecting: {
    label: "Đang kết nối…",
    badgeClass: "border-info/20 bg-info-bg text-info",
    dotClass: "bg-info animate-pulse",
  },
  reconnecting: {
    label: "Đang kết nối lại…",
    badgeClass: "border-warning/30 bg-warning-bg text-warning",
    dotClass: "bg-warning animate-pulse",
  },
  closed: {
    label: "Mất kết nối / Chờ đăng nhập",
    badgeClass: "border-critical-border bg-critical-bg text-critical",
    dotClass: "bg-critical",
  },
};

function QuickIntakeModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (message: string) => void;
}) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const toast = useToast();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitError("");

    const validated = validateCreateEncounterInput({
      patientId: form.patientId,
      chiefComplaint: form.complaint,
      acuityCategory: form.acuity,
    });
    setErrors(validated.errors);
    if (!validated.payload) {
      const firstErr = Object.values(validated.errors).find(Boolean);
      if (firstErr) toast.show(firstErr, "error");
      return;
    }

    setSubmitting(true);
    try {
      const queued = await encounterService.createEncounter(validated.payload);
      const notifyNote = queued.notifyFailed
        ? " (Chưa gửi được tín hiệu tới màn hình khoa, vui lòng báo trực tiếp cho khoa tiếp nhận.)"
        : "";
      onCreated(
        `Đã tạo lượt khám ${queued.encounterId} cho bệnh nhân ${queued.patientId} tại ${formatDepartmentLabel(queued.departmentCode)} (STT #${String(queued.queueNumber).padStart(2, "0")}).${notifyNote}`,
      );
    } catch (err) {
      const msg = getDetailedErrorMessage(err);
      setSubmitError(msg);
      toast.show(msg, "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      titleId="quick-intake-title"
      onClose={onClose}
      panelClass="animate-modal-in overscroll-contain flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-clinical-xl"
    >
      <form
        onSubmit={(event) => void submit(event)}
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <div className="shrink-0 border-b border-border-subtle p-5">
          <h2
            id="quick-intake-title"
            className="font-display text-lg font-semibold text-text-primary"
          >
            Tiếp nhận nhanh
          </h2>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {submitError && (
            <p
              role="alert"
              className="rounded-lg border border-critical-border bg-critical-bg p-3 text-xs font-medium text-critical"
            >
              {submitError}
            </p>
          )}
          <div>
            <label
              htmlFor="quick-patient-id"
              className="mb-1.5 block text-xs font-semibold text-text-secondary"
            >
              Mã bệnh nhân (BN-YY-xxxx){" "}
              <span className="text-critical">*</span>
            </label>
            <TextInput
              id="quick-patient-id"
              data-initial-focus
              value={form.patientId}
              placeholder="VD: BN-26-0001"
              onChange={(event) =>
                setForm({
                  ...form,
                  patientId: event.target.value.toUpperCase(),
                })
              }
              aria-invalid={!!errors.patientId}
              className={`font-mono ${
                errors.patientId
                  ? "border-critical"
                  : "!border-border-strong !bg-surface"
              }`}
            />
            {errors.patientId && (
              <p className="mt-1.5 text-xs font-medium text-critical">
                {errors.patientId}
              </p>
            )}
          </div>
          <IntakeTriagePanel
            idPrefix="quick"
            value={form}
            errors={errors}
            onChange={(patch) =>
              setForm((current) => ({ ...current, ...patch }))
            }
          />
        </div>
        <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-border-subtle bg-canvas p-4 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="ghost"
            disabled={submitting}
            onClick={onClose}
            className="border border-border-subtle"
          >
            Hủy bỏ
          </Button>
          <Button type="submit" disabled={!form.acuity || submitting}>
            {submitting ? "Đang tạo lượt..." : "Lưu & Đưa vào hàng đợi"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/**
 * Live outpatient intake queue backed by `GET /v1/encounters/queue` and SSE `/v1/encounters/queue/stream`.
 */
export default function IntakeQueueBoard({
  user,
  queueState,
}: {
  user: AuthUser;
  queueState?: UseIntakeQueueResult;
}) {
  const internalQueueState = useIntakeQueue({ enabled: !queueState });
  const {
    items: queue,
    totalElements,
    hasMore,
    loading,
    loadingMore,
    refreshing,
    error,
    connectionState,
    recentCall,
    refresh,
    loadMore,
    clearRecentCall,
  } = queueState ?? internalQueueState;

  const [filter, setFilter] = useState<Filter>("all");
  const [quickOpen, setQuickOpen] = useState(false);
  const [callingId, setCallingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);

  const visible = queue.filter((item) => {
    if (filter === "EMERGENCY") {
      return isEmergencyQueueItem(item);
    }
    if (filter === "NON_EMERGENCY") {
      return item.departmentCode === DEPARTMENT_OUTPATIENT_CODE;
    }
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(visible.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedVisible = visible.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  );

  const emergencyCount = queue.filter(isEmergencyQueueItem).length;
  const outpatientCount = queue.filter(
    (item) => item.departmentCode === DEPARTMENT_OUTPATIENT_CODE,
  ).length;

  const loadedAllCount = Math.max(totalElements, queue.length);
  const tabs: Array<{ id: Filter; label: string }> = [
    { id: "all", label: `Tất cả (${loadedAllCount} đang chờ)` },
    { id: "EMERGENCY", label: `Cấp cứu (${emergencyCount})` },
    { id: "NON_EMERGENCY", label: `Ngoại trú (${outpatientCount})` },
  ];

  const isDoctor = user.role === "physician";
  const isReceptionist = user.role === "receptionist";
  const sseStatus = SSE_STATUS_BADGE[connectionState];

  const handleCallPatient = async (encounterId: string, patientName: string) => {
    if (!isDoctor || callingId) return;
    setActionError("");
    setNotice("");
    setCallingId(encounterId);
    try {
      const called = await encounterService.callPatient(encounterId);
      setNotice(
        `Đã gọi ${patientName} (STT #${String(called.queueNumber).padStart(2, "0")}) vào khám bởi ${called.doctor.fullName}.${
          called.notifyFailed
            ? " (Chưa phát được thông báo lên màn hình chờ.)"
            : ""
        }`,
      );
      await refresh();
    } catch (err) {
      setActionError(getDetailedErrorMessage(err));
    } finally {
      setCallingId(null);
    }
  };

  return (
    <section
      className="overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-sm"
      aria-labelledby="intake-board-title"
    >
      <div className="border-b border-border-subtle p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id="intake-board-title"
              className="font-display text-base font-semibold text-text-primary"
            >
              Hàng đợi tiếp nhận
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${sseStatus.badgeClass}`}
            >
              <span className={`h-2 w-2 rounded-full ${sseStatus.dotClass}`} />
              {sseStatus.label}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={refreshing || loading}
              onClick={() => void refresh()}
              className="border border-border-subtle"
            >
              <RefreshCw
                aria-hidden="true"
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              Làm mới
            </Button>
            {isReceptionist && (
              <Button type="button" onClick={() => setQuickOpen(true)}>
                + Tiếp nhận nhanh
              </Button>
            )}
          </div>
        </div>
        <div
          className="flex gap-2 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Lọc hàng đợi tiếp nhận"
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              onClick={() => {
                setFilter(tab.id);
                setPage(1);
              }}
              className={`shrink-0 cursor-pointer rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                filter === tab.id
                  ? "border-brand-primary bg-brand-surface text-brand-deep"
                  : "border-border-subtle text-text-muted hover:bg-subsurface"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {recentCall && (
          <div
            role="status"
            className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-normal/30 bg-normal-bg p-3 text-sm text-normal"
          >
            <span>
              Vừa gọi khám: STT #
              <strong>{String(recentCall.queueNumber).padStart(2, "0")}</strong>{" "}
              ({formatDepartmentLabel(recentCall.departmentCode)}) · Bác sĩ{" "}
              <strong>{recentCall.doctorName}</strong>
            </span>
            <button
              type="button"
              onClick={clearRecentCall}
              className="cursor-pointer text-xs font-semibold underline"
            >
              Ẩn
            </button>
          </div>
        )}

        {notice && (
          <p
            role="status"
            className="mt-3 rounded-lg border border-info/20 bg-info-bg p-3 text-sm text-info"
          >
            {notice}
          </p>
        )}

        {(error || actionError) && (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-critical-border bg-critical-bg p-3 text-sm text-critical"
          >
            {actionError || error}
          </p>
        )}

        {hasMore && (
          <div
            role="status"
            className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/30 bg-warning-bg p-3 text-xs font-medium text-warning"
          >
            <span>
              Đang hiển thị {queue.length} / {loadedAllCount} lượt chờ từ máy
              chủ. Một số lượt chờ ở các trang sau chưa được tải.
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={loadingMore || loading}
              onClick={() => void loadMore()}
              className="border border-warning/40 bg-surface !px-2.5 !py-1 !text-xs text-warning"
            >
              {loadingMore ? "Đang tải thêm…" : "Tải thêm lượt chờ"}
            </Button>
          </div>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-4xl text-left text-sm">
          <thead className="border-b border-border-subtle bg-canvas">
            <tr>
              {[
                "STT / Mã BN",
                "Họ và tên",
                "Lý do khám",
                "Phân loại",
                "Khoa tiếp nhận",
                "Chờ",
                "Trạng thái",
                "Thao tác",
              ].map((column) => (
                <th
                  key={column}
                  className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-text-muted"
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && !queue.length ? (
              <tr>
                <td
                  colSpan={8}
                  className="px-4 py-8 text-center text-sm text-text-muted"
                >
                  Đang tải hàng đợi từ máy chủ...
                </td>
              </tr>
            ) : paginatedVisible.length > 0 ? (
              paginatedVisible.map((item) => {
                const emergency = isEmergencyQueueItem(item);
                const departmentName = formatDepartmentLabel(
                  item.departmentCode || DEPARTMENT_EMERGENCY_CODE,
                );
                return (
                  <tr
                    key={item.encounterId}
                    className={`border-b border-border-subtle last:border-0 ${
                      emergency ? "bg-critical-bg/40" : "hover:bg-canvas"
                    }`}
                  >
                    <td className="whitespace-nowrap px-4 py-4 font-mono font-semibold text-text-primary">
                      #{String(item.queueNumber).padStart(2, "0")} -{" "}
                      {item.patientId}
                    </td>
                    <td className="whitespace-nowrap px-4 py-4">
                      <div className="font-semibold text-text-primary">
                        {item.patientName}
                      </div>
                      <div className="text-xs text-text-muted">
                        {formatPatientGender(item.patientGender)} ·{" "}
                        {item.patientAge} tuổi
                      </div>
                    </td>
                    <td className="min-w-48 px-4 py-4 text-xs text-text-secondary">
                      {item.chiefComplaint}
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${
                          emergency
                            ? "bg-critical text-surface"
                            : "bg-info-bg text-info"
                        }`}
                      >
                        {emergency
                          ? `Cấp cứu · ƯT ${item.priorityLevel}`
                          : `Ngoại trú · ƯT ${item.priorityLevel}`}
                      </span>
                    </td>
                    <td className="min-w-40 px-4 py-4 text-xs text-text-secondary">
                      {departmentName}
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 font-mono text-xs text-text-muted">
                      {formatWaitSince(item.createdAt)}
                    </td>
                    <td className="px-4 py-4">
                      <span className="inline-flex items-center whitespace-nowrap rounded-full bg-warning-bg px-2.5 py-1 text-xs font-semibold text-warning">
                        {item.status === "WAITING" ? "Đang chờ" : item.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-4">
                      {isDoctor ? (
                        <Button
                          type="button"
                          disabled={
                            item.status !== "WAITING" ||
                            callingId === item.encounterId
                          }
                          onClick={() =>
                            void handleCallPatient(
                              item.encounterId,
                              item.patientName,
                            )
                          }
                          className="!px-3 !py-2 !text-xs"
                        >
                          {callingId === item.encounterId
                            ? "Đang gọi..."
                            : "Gọi khám"}
                        </Button>
                      ) : (
                        <span className="text-xs text-text-muted">
                          Đang chờ BS gọi
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td
                  colSpan={8}
                  className="px-4 py-8 text-center text-sm text-text-muted"
                >
                  Không có bệnh nhân trong hàng đợi.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pagination
        currentPage={safePage}
        totalPages={totalPages}
        totalItems={visible.length}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(next) => {
          setPageSize(next);
          setPage(1);
        }}
        pageSizeOptions={[5, 10, 20]}
        itemLabel="lượt chờ"
      />
      {quickOpen && (
        <QuickIntakeModal
          onClose={() => setQuickOpen(false)}
          onCreated={(message) => {
            setNotice(message);
            setQuickOpen(false);
            void refresh();
          }}
        />
      )}
    </section>
  );
}
