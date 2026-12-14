import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  FILTER_CONTROL,
  FILTER_CONTROL_ERROR,
  ReportFilterBar,
  ReportKpi,
  TD,
  TH,
  TR_HOVER,
} from "@/components/reports/ReportParts";
import Button from "@/components/ui/Button";
import FieldLabel from "@/components/ui/FieldLabel";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileText,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
} from "@/components/ui/Icon";
import Modal from "@/components/ui/Modal";
import { Notice } from "@/components/ui/Notice";
import Pagination from "@/components/ui/Pagination";
import TextInput from "@/components/ui/TextInput";
import {
  AUDIT_ACTOR_OR_TARGET_MAX_LENGTH,
  AUDIT_DEFAULT_PAGE_SIZE,
  auditLogService,
  isAbortError,
} from "@/services";
import type {
  AuditActionType,
  AuditLogDetail,
  AuditLogItem,
  AuditOutcome,
} from "@/types/analytics";
import type { PaginationMeta } from "@/types/common";
import {
  AUDIT_ACTION_OPTIONS,
  AUDIT_ENTITY_OPTIONS,
  extractStructuredDiff,
  formatAuditActor,
  formatAuditError,
  formatAuditTimestamp,
  formatDiffScalar,
  getAuditActionMeta,
  getAuditEntityLabel,
  getDefaultAuditDateRange,
  getHospitalTodayIso,
  validateAuditDateRange,
  type AuditActionTone,
} from "@/utils/auditLog";

interface AuditFilterState {
  from: string;
  to: string;
  actor: string;
  actionType: AuditActionType | "";
  dataEntity: string;
  targetId: string;
  outcome: AuditOutcome | "";
}

const EMPTY_ITEMS: AuditLogItem[] = [];

const ACTION_TONE_CLASSES: Readonly<Record<AuditActionTone, string>> = {
  critical: "border-critical-border bg-critical-bg text-critical-text",
  warning: "border-warning/30 bg-warning-bg text-warning",
  info: "border-info/25 bg-info-bg text-info",
  brand: "border-brand-primary/30 bg-brand-surface text-brand-deep",
  neutral: "border-border-strong bg-subsurface text-text-secondary",
};

function createDefaultFilters(): AuditFilterState {
  const { from, to } = getDefaultAuditDateRange(7);
  return {
    from,
    to,
    actor: "",
    actionType: "",
    dataEntity: "",
    targetId: "",
    outcome: "",
  };
}

function areFiltersEqual(a: AuditFilterState, b: AuditFilterState): boolean {
  return (
    a.from === b.from &&
    a.to === b.to &&
    a.actor.trim() === b.actor.trim() &&
    a.actionType === b.actionType &&
    a.dataEntity === b.dataEntity &&
    a.targetId.trim() === b.targetId.trim() &&
    a.outcome === b.outcome
  );
}

function buildRequestKey(
  filters: AuditFilterState,
  page: number,
  pageSize: number,
  reloadNonce: number,
): string {
  return [
    filters.from,
    filters.to,
    filters.actor.trim(),
    filters.actionType,
    filters.dataEntity,
    filters.targetId.trim(),
    filters.outcome,
    page,
    pageSize,
    reloadNonce,
  ].join("|");
}

function formatJsonPretty(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function AuditDrawer({
  item,
  initialDetail,
  onClose,
}: {
  item: AuditLogItem;
  initialDetail?: AuditLogDetail | null;
  onClose: () => void;
}) {
  const [reloadNonce, setReloadNonce] = useState(0);
  const detailKey = `${item.logId}|${reloadNonce}`;

  const [detailState, setDetailState] = useState<{
    settledKey: string;
    detail: AuditLogDetail | null;
    error: string | null;
  }>(() => ({
    settledKey: initialDetail !== undefined ? detailKey : "",
    detail: initialDetail ?? null,
    error: null,
  }));

  useEffect(() => {
    if (initialDetail !== undefined) {
      return;
    }

    const controller = new AbortController();
    let active = true;

    auditLogService
      .getAuditLogDetail(item.logId, { signal: controller.signal })
      .then((detail) => {
        if (!active) return;
        setDetailState({
          settledKey: detailKey,
          detail,
          error: null,
        });
      })
      .catch((err) => {
        if (!active || isAbortError(err)) return;
        setDetailState({
          settledKey: detailKey,
          detail: null,
          error: formatAuditError(err),
        });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [detailKey, initialDetail, item.logId]);

  const hasControlledDetail = initialDetail !== undefined;
  const isSettled = hasControlledDetail || detailState.settledKey === detailKey;
  const isLoading = !isSettled;
  const activeDetail = hasControlledDetail
    ? initialDetail
    : isSettled
      ? detailState.detail
      : null;
  const activeError =
    !hasControlledDetail && isSettled ? detailState.error : null;
  const entry = activeDetail?.entry ?? item;
  const actor = formatAuditActor(entry);
  const actionMeta = getAuditActionMeta(entry.actionType);
  const entityLabel = getAuditEntityLabel(entry.dataEntity);
  const structuredDiff =
    !isLoading && !activeError
      ? extractStructuredDiff(activeDetail?.changeDiff ?? null)
      : null;

  return (
    <Modal
      titleId="audit-drawer-title"
      onClose={onClose}
      overlayClass="z-[var(--z-modal)] !justify-end !p-0 bg-text-primary/35 backdrop-blur-[2px]"
      panelClass="ml-auto flex h-full w-full max-w-3xl flex-col border-l border-border-subtle bg-surface shadow-clinical-xl"
    >
      <div className="flex items-start justify-between border-b border-border-subtle px-6 py-5">
        <div>
          <div className="mb-1 flex items-center gap-2 font-heading text-xs font-semibold text-brand-deep">
            <FileText aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" />
            Bản ghi kiểm toán bất biến
          </div>
          <h2 className="heading-page text-text-primary" id="audit-drawer-title">
            Chi tiết nhật ký #{entry.logId}
          </h2>
          <p className="caption-meta mt-1 text-text-muted">
            {formatAuditTimestamp(entry.timestamp)} · {actor.primary}
            {actor.secondary ? ` (${actor.secondary})` : ""}
          </p>
        </div>
        <Button
          aria-label="Đóng ngăn chi tiết"
          variant="ghost"
          size="sm"
          onClick={onClose}
        >
          <X aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" />
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="admin-card-interactive rounded-xl border border-border-subtle bg-subsurface p-3">
            <div className="caption-meta font-medium text-text-muted">
              Người thực hiện
            </div>
            <div className="mt-1 text-sm font-semibold text-text-primary">
              {actor.primary}
            </div>
            {actor.secondary && (
              <div className="mt-0.5 font-mono text-xs text-text-muted">
                {actor.secondary}
              </div>
            )}
          </div>

          <div className="admin-card-interactive rounded-xl border border-border-subtle bg-subsurface p-3">
            <div className="caption-meta font-medium text-text-muted">
              Hành động
            </div>
            <div className="mt-1 text-sm font-semibold text-text-primary">
              {actionMeta.label}
            </div>
            <div className="mt-0.5 font-mono text-xs text-text-muted">
              {entry.actionType}
            </div>
          </div>

          <div className="admin-card-interactive rounded-xl border border-border-subtle bg-subsurface p-3">
            <div className="caption-meta font-medium text-text-muted">
              Phân hệ / Đối tượng
            </div>
            <div className="mt-1 text-sm font-semibold text-text-primary">
              {entityLabel}
            </div>
            <div className="mt-0.5 break-all font-mono text-xs text-text-muted">
              {entry.dataEntity}
            </div>
          </div>

          <div className="admin-card-interactive rounded-xl border border-border-subtle bg-subsurface p-3">
            <div className="caption-meta font-medium text-text-muted">
              Mã đối tượng &amp; Kết quả
            </div>
            <div className="mt-1 break-all font-mono text-sm font-semibold text-text-primary">
              {entry.targetId ?? "—"}
            </div>
            <div
              className={`mt-0.5 text-xs font-semibold ${
                entry.outcome === "SUCCESS"
                  ? "text-normal-deep"
                  : "text-critical-text"
              }`}
            >
              {entry.outcome === "SUCCESS" ? "Thành công" : "Thất bại"}
            </div>
          </div>
        </div>

        <div className="mt-5">
          <Notice tone="info">
            <strong>Chính sách bảo vệ dữ liệu nhạy cảm:</strong> Mật khẩu, mã
            xác thực, số CCCD, số điện thoại và thông tin định danh cá nhân (PII)
            đã được máy chủ tự động che dạng <code className="font-mono">***</code>.
          </Notice>
        </div>

        <div className="mt-6">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="heading-card text-text-primary">
              Dữ liệu thay đổi (Change Diff)
            </h3>
            {entry.hasDetail ? (
              <span className="rounded-full border border-warning/30 bg-warning-bg px-2.5 py-1 text-xs font-medium text-warning">
                Có dữ liệu thay đổi
              </span>
            ) : (
              <span className="rounded-full border border-border-strong bg-subsurface px-2.5 py-1 text-xs font-medium text-text-muted">
                Không có diff
              </span>
            )}
          </div>

          {isLoading && (
            <div className="rounded-xl border border-border-subtle bg-subsurface p-6 text-center text-sm text-text-muted">
              Đang tải chi tiết bản ghi từ máy chủ...
            </div>
          )}

          {!isLoading && activeError && (
            <Notice tone="error">
              <div className="space-y-2">
                <p>{activeError}</p>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setReloadNonce((n) => n + 1)}
                >
                  <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
                  Thử lại
                </Button>
              </div>
            </Notice>
          )}

          {!isLoading && !activeError && structuredDiff?.kind === "empty" && (
            <div className="rounded-xl border border-dashed border-border-strong bg-subsurface px-5 py-8 text-center text-sm text-text-muted">
              Bản ghi này không lưu kèm dữ liệu thay đổi (<code className="font-mono">changeDiff</code>).
            </div>
          )}

          {!isLoading &&
            !activeError &&
            structuredDiff?.kind === "beforeAfter" && (
              <div className="space-y-4">
                <div className="grid overflow-hidden rounded-xl border border-border-subtle lg:grid-cols-2">
                  <div className="border-b border-border-subtle bg-critical-bg/50 p-4 lg:border-b-0 lg:border-r">
                    <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-critical-text">
                      <span className="h-2 w-2 rounded-full bg-critical" />
                      Dữ liệu trước (giá trị cũ)
                    </div>
                    <pre className="overflow-x-auto rounded-lg border border-border-subtle bg-canvas p-4 font-mono text-xs leading-6 text-text-primary">
                      {formatJsonPretty(structuredDiff.before)}
                    </pre>
                  </div>
                  <div className="bg-normal-bg/50 p-4">
                    <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-normal-deep">
                      <span className="h-2 w-2 rounded-full bg-normal" />
                      Dữ liệu sau (giá trị mới)
                    </div>
                    <pre className="overflow-x-auto rounded-lg border border-border-subtle bg-canvas p-4 font-mono text-xs leading-6 text-text-primary">
                      {formatJsonPretty(structuredDiff.after)}
                    </pre>
                  </div>
                </div>
                {structuredDiff.extra && (
                  <div>
                    <div className="mb-2 text-xs font-semibold text-text-secondary">
                      Thông tin bổ sung
                    </div>
                    <pre className="overflow-x-auto rounded-xl border border-border-subtle bg-canvas p-4 font-mono text-xs leading-6 text-text-primary">
                      {formatJsonPretty(structuredDiff.extra)}
                    </pre>
                  </div>
                )}
              </div>
            )}

          {!isLoading &&
            !activeError &&
            structuredDiff?.kind === "fieldPairs" && (
              <div className="space-y-4">
                <div className="overflow-x-auto rounded-xl border border-border-subtle">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-subsurface">
                        <th className={TH}>Trường dữ liệu</th>
                        <th className={TH}>Giá trị trước</th>
                        <th className={TH}>Giá trị sau</th>
                      </tr>
                    </thead>
                    <tbody>
                      {structuredDiff.rows.map((row) => (
                        <tr className={`${TR_HOVER} last:border-0`} key={row.field}>
                          <td className={`${TD} font-mono text-xs font-semibold text-text-primary`}>
                            {row.field}
                          </td>
                          <td className={`${TD} font-mono text-xs text-critical-text`}>
                            {formatDiffScalar(row.before)}
                          </td>
                          <td className={`${TD} font-mono text-xs text-normal-deep`}>
                            {formatDiffScalar(row.after)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div>
                  <div className="mb-2 text-xs font-semibold text-text-secondary">
                    Toàn bộ dữ liệu JSON đã làm sạch
                  </div>
                  <pre className="overflow-x-auto rounded-xl border border-border-subtle bg-canvas p-4 font-mono text-xs leading-6 text-text-primary">
                    {formatJsonPretty(structuredDiff.raw)}
                  </pre>
                </div>
              </div>
            )}

          {!isLoading && !activeError && structuredDiff?.kind === "json" && (
            <pre className="overflow-x-auto rounded-xl border border-border-subtle bg-canvas p-4 font-mono text-xs leading-6 text-text-primary">
              {formatJsonPretty(structuredDiff.value)}
            </pre>
          )}
        </div>
      </div>

      <div className="flex justify-end border-t border-border-subtle bg-subsurface px-6 py-4">
        <Button variant="secondary" onClick={onClose}>
          Đóng
        </Button>
      </div>
    </Modal>
  );
}

export default function AuditLogPage() {
  const todayIso = getHospitalTodayIso();
  const [draftFilters, setDraftFilters] = useState<AuditFilterState>(
    createDefaultFilters,
  );
  const [appliedFilters, setAppliedFilters] = useState<AuditFilterState>(
    createDefaultFilters,
  );
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(AUDIT_DEFAULT_PAGE_SIZE);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [selectedItem, setSelectedItem] = useState<AuditLogItem | null>(null);

  const [listState, setListState] = useState<{
    settledKey: string;
    items: AuditLogItem[];
    pagination: PaginationMeta;
    error: string | null;
  }>({
    settledKey: "",
    items: [],
    pagination: {
      page: 0,
      size: AUDIT_DEFAULT_PAGE_SIZE,
      totalElements: 0,
      totalPages: 1,
      hasNext: false,
      hasPrevious: false,
    },
    error: null,
  });

  const draftDateError = useMemo(
    () => validateAuditDateRange(draftFilters.from, draftFilters.to, todayIso),
    [draftFilters.from, draftFilters.to, todayIso],
  );
  const appliedDateError = useMemo(
    () =>
      validateAuditDateRange(appliedFilters.from, appliedFilters.to, todayIso),
    [appliedFilters.from, appliedFilters.to, todayIso],
  );

  const {
    from: appliedFrom,
    to: appliedTo,
    actor: appliedActor,
    actionType: appliedActionType,
    dataEntity: appliedDataEntity,
    targetId: appliedTargetId,
    outcome: appliedOutcome,
  } = appliedFilters;

  const requestKey = buildRequestKey(
    appliedFilters,
    page,
    pageSize,
    reloadNonce,
  );

  useEffect(() => {
    if (appliedDateError) {
      return;
    }

    const controller = new AbortController();
    let active = true;

    auditLogService
      .searchAuditLogs(
        {
          from: appliedFrom,
          to: appliedTo,
          actor: appliedActor,
          actionType: appliedActionType,
          dataEntity: appliedDataEntity,
          targetId: appliedTargetId,
          outcome: appliedOutcome,
          page: page - 1,
          size: pageSize,
        },
        { signal: controller.signal },
      )
      .then((result) => {
        if (!active) return;
        setListState({
          settledKey: requestKey,
          items: result.items,
          pagination: result.pagination,
          error: null,
        });
      })
      .catch((err) => {
        if (!active || isAbortError(err)) return;
        setListState({
          settledKey: requestKey,
          items: [],
          pagination: {
            page: 0,
            size: pageSize,
            totalElements: 0,
            totalPages: 1,
            hasNext: false,
            hasPrevious: false,
          },
          error: formatAuditError(err),
        });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    appliedDateError,
    appliedFrom,
    appliedTo,
    appliedActor,
    appliedActionType,
    appliedDataEntity,
    appliedTargetId,
    appliedOutcome,
    page,
    pageSize,
    requestKey,
  ]);

  const isLoading =
    !appliedDateError && listState.settledKey !== requestKey;
  const isError = Boolean(listState.error);
  const hasSettledOnce = listState.settledKey !== "";
  const canDisplayCounts =
    hasSettledOnce && !isLoading && !isError && !appliedDateError;
  const items = isError ? EMPTY_ITEMS : listState.items;
  const pagination = listState.pagination;

  const successCountOnPage = useMemo(
    () => items.filter((entry) => entry.outcome === "SUCCESS").length,
    [items],
  );
  const failureCountOnPage = useMemo(
    () => items.filter((entry) => entry.outcome === "FAILURE").length,
    [items],
  );
  const sensitiveCountOnPage = useMemo(
    () =>
      items.filter((entry) => getAuditActionMeta(entry.actionType).sensitive)
        .length,
    [items],
  );

  const updateImmediateFilter = <K extends keyof AuditFilterState>(
    field: K,
    value: AuditFilterState[K],
  ) => {
    const nextDraft: AuditFilterState = {
      ...draftFilters,
      [field]: value,
    };
    setDraftFilters(nextDraft);
    const nextDateError = validateAuditDateRange(
      nextDraft.from,
      nextDraft.to,
      todayIso,
    );
    if (!nextDateError && !areFiltersEqual(nextDraft, appliedFilters)) {
      setAppliedFilters(nextDraft);
      setPage(1);
    }
  };

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (draftDateError) {
      return;
    }
    setAppliedFilters(draftFilters);
    setPage(1);
    setReloadNonce((n) => n + 1);
  };

  const handleResetFilters = () => {
    const defaults = createDefaultFilters();
    setDraftFilters(defaults);
    setAppliedFilters(defaults);
    setPage(1);
    setReloadNonce((n) => n + 1);
  };

  return (
    <section>
      <div className="mb-5">
        <div className="flex items-center gap-2 font-heading text-xs font-semibold text-brand-deep">
          <FileText aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" />
          Báo cáo tuân thủ và truy vết
        </div>
        <h1 className="heading-page mt-1 text-2xl font-bold text-text-primary">
          Nhật ký kiểm toán hệ thống
        </h1>
        <p className="mt-1 text-sm text-text-muted">
          Tra cứu hoạt động nghiệp vụ và sự kiện bảo mật từ máy chủ theo quyền Quản trị viên.
        </p>
      </div>

      {/* Real metrics derived from server pagination and current page */}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <ReportKpi
          compact
          label="Sự kiện khớp bộ lọc"
          value={
            canDisplayCounts
              ? pagination.totalElements.toLocaleString("vi-VN")
              : "—"
          }
          tone="blue"
          note={`Khoảng ${appliedFilters.from} → ${appliedFilters.to}`}
          icon={<Activity aria-hidden="true" className="size-4" />}
        />
        <ReportKpi
          compact
          label="Thành công (trang hiện tại)"
          value={canDisplayCounts ? String(successCountOnPage) : "—"}
          tone="green"
          note={
            canDisplayCounts
              ? `Trên ${items.length} bản ghi đang hiển thị`
              : "Trạng thái từ máy chủ"
          }
          icon={<CheckCircle2 aria-hidden="true" className="size-4" />}
        />
        <ReportKpi
          compact
          label="Thất bại (trang hiện tại)"
          value={canDisplayCounts ? String(failureCountOnPage) : "—"}
          tone="red"
          note="Cần rà soát truy cập bất thường"
          icon={<AlertTriangle aria-hidden="true" className="size-4" />}
        />
        <ReportKpi
          compact
          label="Hành động nhạy cảm (trang hiện tại)"
          value={canDisplayCounts ? String(sensitiveCountOnPage) : "—"}
          tone="amber"
          note="Append-Only · PII đã che"
          icon={<ShieldAlert aria-hidden="true" className="size-4" />}
        />
      </div>

      <ReportFilterBar>
        <form onSubmit={handleSearchSubmit} noValidate>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
            <div>
              <FieldLabel htmlFor="audit-from-date">Từ ngày</FieldLabel>
              <input
                id="audit-from-date"
                type="date"
                max={todayIso}
                className={draftDateError ? FILTER_CONTROL_ERROR : FILTER_CONTROL}
                onChange={(event) =>
                  updateImmediateFilter("from", event.target.value)
                }
                value={draftFilters.from}
                aria-label="Từ ngày"
              />
            </div>

            <div>
              <FieldLabel htmlFor="audit-to-date">Đến ngày</FieldLabel>
              <input
                id="audit-to-date"
                type="date"
                max={todayIso}
                className={draftDateError ? FILTER_CONTROL_ERROR : FILTER_CONTROL}
                onChange={(event) =>
                  updateImmediateFilter("to", event.target.value)
                }
                value={draftFilters.to}
                aria-label="Đến ngày"
              />
            </div>

            <div>
              <FieldLabel htmlFor="audit-action">Hành động</FieldLabel>
              <select
                id="audit-action"
                className={FILTER_CONTROL}
                onChange={(event) =>
                  updateImmediateFilter(
                    "actionType",
                    event.target.value as AuditActionType | "",
                  )
                }
                value={draftFilters.actionType}
              >
                <option value="">Tất cả hành động</option>
                {AUDIT_ACTION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <FieldLabel htmlFor="audit-entity">Phân hệ / Đối tượng</FieldLabel>
              <select
                id="audit-entity"
                className={FILTER_CONTROL}
                onChange={(event) =>
                  updateImmediateFilter("dataEntity", event.target.value)
                }
                value={draftFilters.dataEntity}
              >
                <option value="">Tất cả phân hệ</option>
                {AUDIT_ENTITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label} ({opt.value})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <FieldLabel htmlFor="audit-outcome">Kết quả</FieldLabel>
              <select
                id="audit-outcome"
                className={FILTER_CONTROL}
                onChange={(event) =>
                  updateImmediateFilter(
                    "outcome",
                    event.target.value as AuditOutcome | "",
                  )
                }
                value={draftFilters.outcome}
              >
                <option value="">Tất cả</option>
                <option value="SUCCESS">Thành công (SUCCESS)</option>
                <option value="FAILURE">Thất bại (FAILURE)</option>
              </select>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-3 border-t border-border-subtle pt-4 xl:flex-row xl:items-end">
            <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="audit-actor">
                  Người thực hiện (chính xác)
                </FieldLabel>
                <TextInput
                  id="audit-actor"
                  maxLength={AUDIT_ACTOR_OR_TARGET_MAX_LENGTH}
                  onChange={(event) =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      actor: event.target.value,
                    }))
                  }
                  placeholder="Tên đăng nhập, mã NV hoặc mã TK..."
                  value={draftFilters.actor}
                />
              </div>

              <div>
                <FieldLabel htmlFor="audit-target-id">
                  Mã đối tượng (chính xác)
                </FieldLabel>
                <TextInput
                  id="audit-target-id"
                  maxLength={AUDIT_ACTOR_OR_TARGET_MAX_LENGTH}
                  onChange={(event) =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      targetId: event.target.value,
                    }))
                  }
                  placeholder="VD: BN-26-0001, mã nhân viên, mã phiếu..."
                  value={draftFilters.targetId}
                />
              </div>
            </div>

            <div className="flex h-10 items-center whitespace-nowrap rounded-lg bg-subsurface px-3 text-xs text-text-muted">
              Hiển thị:{" "}
              <strong className="mx-1 font-mono text-text-primary">
                {canDisplayCounts ? items.length : "—"}
              </strong>
              /{" "}
              <strong className="ml-1 font-mono text-text-primary">
                {canDisplayCounts
                  ? pagination.totalElements.toLocaleString("vi-VN")
                  : "—"}
              </strong>{" "}
              sự kiện
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={handleResetFilters}
                disabled={isLoading}
              >
                Đặt lại bộ lọc
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setReloadNonce((n) => n + 1)}
                disabled={isLoading || Boolean(appliedDateError)}
                aria-label="Làm mới nhật ký"
              >
                <RefreshCw
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`}
                />
                Làm mới
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={isLoading || Boolean(draftDateError)}
              >
                <Search aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" />
                Tra cứu nhật ký
              </Button>
            </div>
          </div>
        </form>

        {draftDateError && (
          <div className="mt-3">
            <Notice tone="error">{draftDateError}</Notice>
          </div>
        )}
      </ReportFilterBar>

      {listState.error && (
        <div className="mb-4">
          <Notice tone="error">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>{listState.error}</span>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setReloadNonce((n) => n + 1)}
              >
                <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
                Thử lại
              </Button>
            </div>
          </Notice>
        </div>
      )}

      <div className="admin-panel-elevate overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-clinical-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1280px] text-sm">
            <thead>
              <tr className="bg-subsurface">
                {[
                  "Mã nhật ký",
                  "Thời gian ghi nhận",
                  "Người thực hiện",
                  "Hành động",
                  "Phân hệ / Đối tượng",
                  "Mã đối tượng",
                  "Kết quả",
                  "Chi tiết",
                ].map((heading) => (
                  <th className={TH} key={heading}>
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isLoading && items.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-12 text-center text-sm text-text-muted"
                  >
                    Đang tải dữ liệu nhật ký kiểm toán từ máy chủ...
                  </td>
                </tr>
              ) : isError ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-12 text-center text-sm text-critical-text"
                  >
                    Không thể tải dữ liệu nhật ký kiểm toán. Vui lòng xem thông báo lỗi phía trên hoặc thử lại.
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-12 text-center text-sm text-text-muted"
                  >
                    Không có sự kiện nhật ký nào khớp bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                items.map((entry) => {
                  const actor = formatAuditActor(entry);
                  const actionMeta = getAuditActionMeta(entry.actionType);
                  const entityLabel = getAuditEntityLabel(entry.dataEntity);

                  return (
                    <tr
                      className={`${TR_HOVER} last:border-0 ${
                        isLoading ? "opacity-60" : ""
                      }`}
                      key={entry.logId}
                    >
                      <td
                        className={`${TD} font-mono text-xs font-semibold text-brand-deep`}
                      >
                        {entry.logId}
                      </td>
                      <td
                        className={`${TD} whitespace-nowrap font-mono text-xs text-text-muted`}
                      >
                        {formatAuditTimestamp(entry.timestamp)}
                      </td>
                      <td className={TD}>
                        <div className="font-medium text-text-primary">
                          {actor.primary}
                        </div>
                        {actor.secondary && (
                          <div className="font-mono text-xs text-text-muted">
                            {actor.secondary}
                          </div>
                        )}
                      </td>
                      <td className={TD}>
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${ACTION_TONE_CLASSES[actionMeta.tone]}`}
                        >
                          {actionMeta.label}
                        </span>
                      </td>
                      <td className={TD}>
                        <div className="text-xs font-medium text-text-primary">
                          {entityLabel}
                        </div>
                        {entityLabel !== entry.dataEntity && (
                          <div className="font-mono text-[11px] text-text-muted">
                            {entry.dataEntity}
                          </div>
                        )}
                      </td>
                      <td
                        className={`${TD} font-mono text-xs text-text-secondary`}
                      >
                        {entry.targetId ?? "—"}
                      </td>
                      <td className={TD}>
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                            entry.outcome === "SUCCESS"
                              ? "border-normal/30 bg-normal-bg text-normal-deep"
                              : "border-critical-border bg-critical-bg text-critical-text"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              entry.outcome === "SUCCESS"
                                ? "bg-normal"
                                : "bg-critical"
                            }`}
                          />
                          {entry.outcome === "SUCCESS" ? "Thành công" : "Thất bại"}
                        </span>
                      </td>
                      <td className={TD}>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            className="whitespace-nowrap"
                            onClick={() => setSelectedItem(entry)}
                          >
                            <Eye
                              aria-hidden="true"
                              strokeWidth={1.75}
                              className="h-4 w-4"
                            />
                            Xem chi tiết
                          </Button>
                          {entry.hasDetail && (
                            <span className="rounded-md bg-brand-surface px-1.5 py-0.5 font-mono text-[11px] font-semibold text-brand-deep">
                              Diff
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="border-t border-border-subtle p-3">
          <Notice tone="info">
            <strong>Quy tắc an ninh:</strong> Nhật ký kiểm toán có tính bất biến
            Append-Only, không thể sửa xóa; dữ liệu nhạy cảm được che trước khi hiển thị.
          </Notice>
        </div>
        <Pagination
          currentPage={page}
          totalPages={Math.max(1, pagination.totalPages)}
          totalItems={pagination.totalElements}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          pageSizeOptions={[10, 20, 50, 100]}
          itemLabel="sự kiện"
        />
      </div>

      {selectedItem && (
        <AuditDrawer
          key={selectedItem.logId}
          item={selectedItem}
          onClose={() => setSelectedItem(null)}
        />
      )}
    </section>
  );
}
