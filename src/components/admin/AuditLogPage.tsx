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
  RefreshCw,
  Search,
  ShieldAlert,
  X,
} from "@/components/ui/Icon";
import Modal from "@/components/ui/Modal";
import { Notice } from "@/components/ui/Notice";
import Pagination from "@/components/ui/Pagination";
import { LoadingState } from "@/components/ui/Spinner";
import TextInput from "@/components/ui/TextInput";
import { usePreserveInputFocus } from "@/hooks/usePreserveInputFocus";
import {
  AUDIT_ACTOR_OR_TARGET_MAX_LENGTH,
  AUDIT_DEFAULT_PAGE_SIZE,
  auditLogService,
  isAbortError,
} from "@/services";
import { clearApiCache } from "@/services/apiCache";
import type {
  AuditActionType,
  AuditLogDetail,
  AuditLogItem,
  AuditOutcome,
} from "@/types/analytics";
import type { PaginationMeta } from "@/types/common";
import {
  AUDIT_ACTION_OPTIONS,
  AUDIT_ENTITY_GROUPS,
  extractStructuredDiff,
  flattenAuditRecord,
  formatAuditActor,
  formatAuditError,
  formatAuditFieldLabel,
  formatAuditTimestamp,
  formatHumanAuditValue,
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

function AuditKeyValueList({
  rows,
  emptyLabel = "Không có thông tin chi tiết.",
}: {
  rows: ReadonlyArray<{ key: string; label: string; value: string }>;
  emptyLabel?: string;
}) {
  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border-subtle bg-canvas px-4 py-3 text-xs text-text-muted">
        {emptyLabel}
      </p>
    );
  }

  return (
    <dl className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border-subtle bg-surface">
      {rows.map((row) => (
        <div
          key={row.key}
          className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-12 sm:items-baseline sm:gap-4"
        >
          <dt className="font-medium text-text-secondary sm:col-span-5">
            {row.label}
          </dt>
          <dd className="break-words text-text-primary sm:col-span-7">
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  );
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
      overlayClass="z-[var(--z-modal)] !justify-end !p-0 bg-slate-900/35"
      panelClass="animate-slide-in-right overscroll-contain ml-auto flex h-full w-full max-w-2xl flex-col border-l border-border-subtle bg-surface shadow-clinical-xl"
    >
      <div className="flex items-start justify-between border-b border-border-subtle px-6 py-5">
        <div>
          <h2 className="heading-page text-text-primary" id="audit-drawer-title">
            Nhật ký #{entry.logId}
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

      <div className="overscroll-contain flex-1 overflow-y-auto p-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-border-subtle bg-subsurface p-3">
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

          <div className="rounded-xl border border-border-subtle bg-subsurface p-3">
            <div className="caption-meta font-medium text-text-muted">
              Hành động
            </div>
            <div className="mt-1 text-sm font-semibold text-text-primary">
              {actionMeta.label}
            </div>
          </div>

          <div className="rounded-xl border border-border-subtle bg-subsurface p-3">
            <div className="caption-meta font-medium text-text-muted">
              Phân hệ / Đối tượng
            </div>
            <div className="mt-1 text-sm font-semibold text-text-primary">
              {entityLabel}
            </div>
          </div>

          <div className="rounded-xl border border-border-subtle bg-subsurface p-3">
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

        <div className="mt-6 min-h-40">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="heading-card text-text-primary">
              Chi tiết thay đổi
            </h3>
            {entry.hasDetail ? (
              <span className="rounded-full border border-warning/30 bg-warning-bg px-2.5 py-1 text-xs font-medium text-warning">
                Có dữ liệu thay đổi
              </span>
            ) : (
              <span className="rounded-full border border-border-strong bg-subsurface px-2.5 py-1 text-xs font-medium text-text-muted">
                Không có thay đổi dữ liệu
              </span>
            )}
          </div>

          {isLoading && (
            <div className="rounded-xl border border-border-subtle bg-subsurface px-6">
              <LoadingState
                compact
                size="sm"
                label="Đang tải chi tiết bản ghi…"
              />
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
              Bản ghi này không lưu kèm dữ liệu thay đổi.
            </div>
          )}

          {!isLoading &&
            !activeError &&
            structuredDiff?.kind === "beforeAfter" && (
              <div className="space-y-4">
                <div className="grid overflow-hidden rounded-xl border border-border-subtle lg:grid-cols-2">
                  <div className="border-b border-border-subtle bg-critical-bg/40 p-4 lg:border-b-0 lg:border-r">
                    <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-critical-text">
                      <span className="h-2 w-2 rounded-full bg-critical" />
                      Trước
                    </div>
                    <AuditKeyValueList
                      rows={flattenAuditRecord(structuredDiff.before)}
                      emptyLabel="Không có giá trị trước."
                    />
                  </div>
                  <div className="bg-normal-bg/40 p-4">
                    <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-normal-deep">
                      <span className="h-2 w-2 rounded-full bg-normal" />
                      Sau
                    </div>
                    <AuditKeyValueList
                      rows={flattenAuditRecord(structuredDiff.after)}
                      emptyLabel="Không có giá trị sau."
                    />
                  </div>
                </div>
                {structuredDiff.extra && (
                  <div>
                    <div className="mb-2 text-xs font-semibold text-text-secondary">
                      Thông tin bổ sung
                    </div>
                    <AuditKeyValueList
                      rows={flattenAuditRecord(structuredDiff.extra)}
                    />
                  </div>
                )}
              </div>
            )}

          {!isLoading &&
            !activeError &&
            structuredDiff?.kind === "fieldPairs" && (() => {
              const pairPaths = new Set(
                structuredDiff.rows.map((row) => row.field),
              );
              const relatedRows = flattenAuditRecord(
                structuredDiff.raw,
                pairPaths,
              );
              return (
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
                          <tr
                            className={`${TR_HOVER} last:border-0`}
                            key={row.field}
                          >
                            <td
                              className={`${TD} text-xs font-semibold text-text-primary`}
                            >
                              {formatAuditFieldLabel(row.field)}
                            </td>
                            <td className={`${TD} text-xs text-critical-text`}>
                              {formatHumanAuditValue(row.before)}
                            </td>
                            <td className={`${TD} text-xs text-normal-deep`}>
                              {formatHumanAuditValue(row.after)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {relatedRows.length > 0 && (
                    <div>
                      <div className="mb-2 text-xs font-semibold text-text-secondary">
                        Thông tin liên quan
                      </div>
                      <AuditKeyValueList rows={relatedRows} />
                    </div>
                  )}
                </div>
              );
            })()}

          {!isLoading && !activeError && structuredDiff?.kind === "json" && (
            <AuditKeyValueList
              rows={flattenAuditRecord(structuredDiff.value)}
            />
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
  const {
    onFocusCapture: handleFilterFocusCapture,
    preserveOnMouseDown: preserveFilterFocusOnMouseDown,
    restoreFocus: restoreFilterFocus,
  } = usePreserveInputFocus();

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
    restoreFilterFocus();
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
        <h1 className="heading-page text-2xl font-bold text-text-primary">
          Nhật ký kiểm toán
        </h1>
      </div>

      {/* Real metrics derived from server pagination and current page */}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <ReportKpi
          compact
          label="Tổng sự kiện"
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
          label="Thành công"
          value={canDisplayCounts ? String(successCountOnPage) : "—"}
          tone="green"
          note={
            canDisplayCounts
              ? `Trên ${items.length} bản ghi đang hiển thị`
              : undefined
          }
          icon={<CheckCircle2 aria-hidden="true" className="size-4" />}
        />
        <ReportKpi
          compact
          label="Thất bại"
          value={canDisplayCounts ? String(failureCountOnPage) : "—"}
          tone="red"
          icon={<AlertTriangle aria-hidden="true" className="size-4" />}
        />
        <ReportKpi
          compact
          label="Thao tác nhạy cảm"
          value={canDisplayCounts ? String(sensitiveCountOnPage) : "—"}
          tone="amber"
          icon={<ShieldAlert aria-hidden="true" className="size-4" />}
        />
      </div>

      <ReportFilterBar>
        <form
          onSubmit={handleSearchSubmit}
          onFocusCapture={handleFilterFocusCapture}
          noValidate
        >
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
              <FieldLabel htmlFor="audit-entity">Phân hệ / Loại dữ liệu</FieldLabel>
              <select
                id="audit-entity"
                className={FILTER_CONTROL}
                onChange={(event) =>
                  updateImmediateFilter("dataEntity", event.target.value)
                }
                value={draftFilters.dataEntity}
              >
                <option value="">Tất cả phân hệ / loại dữ liệu</option>
                {AUDIT_ENTITY_GROUPS.map((group) => (
                  <optgroup key={group.label} label={group.label}>
                    {group.options.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </optgroup>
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
                  Người thực hiện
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
                  Mã bản ghi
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
                onClick={() => {
                  clearApiCache();
                  setReloadNonce((n) => n + 1);
                }}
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
                onMouseDown={preserveFilterFocusOnMouseDown}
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
                  "Phân hệ / Loại dữ liệu",
                  "Mã bản ghi",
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
                  <td colSpan={8} className="px-4">
                    <LoadingState
                      compact
                      size="sm"
                      label="Đang tải dữ liệu nhật ký kiểm toán từ máy chủ…"
                    />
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
                          className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium ${ACTION_TONE_CLASSES[actionMeta.tone]}`}
                        >
                          {actionMeta.label}
                        </span>
                      </td>
                      <td className={TD}>
                        <div className="text-xs font-medium text-text-primary">
                          {entityLabel}
                        </div>
                      </td>
                      <td
                        className={`${TD} font-mono text-xs text-text-secondary`}
                      >
                        {entry.targetId ?? "—"}
                      </td>
                      <td className={TD}>
                        <span
                          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium ${
                            entry.outcome === "SUCCESS"
                              ? "border-normal/30 bg-normal-bg text-normal-deep"
                              : "border-critical-border bg-critical-bg text-critical-text"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              entry.outcome === "SUCCESS"
                                ? "bg-normal"
                                : "bg-critical"
                            }`}
                          />
                          {entry.outcome === "SUCCESS" ? "Thành công" : "Thất bại"}
                        </span>
                      </td>
                      <td className={TD}>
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
            Nhật ký kiểm toán không thể sửa hoặc xóa; thông tin cá nhân được che
            tự động.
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
