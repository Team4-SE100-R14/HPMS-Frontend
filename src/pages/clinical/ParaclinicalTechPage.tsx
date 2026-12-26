import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ParaclinicalResultView,
  ParaclinicalStatusBadge,
  type ActiveParaclinicalDetail,
} from "@/components/clinical/ParaclinicalResultView";
import TopNav, { type AuthUser } from "@/components/layout/TopNav";
import { Button } from "@/components/ui/Button";
import {
  AlertCircle,
  Clock,
  FlaskConical,
  RefreshCw,
} from "@/components/ui/Icon";
import { Pagination } from "@/components/ui/Pagination";
import { useToast } from "@/components/ui/useToast";
import { useAuth } from "@/hooks/useAuth";
import { PATHS } from "@/router/paths";
import { ApiError, getDetailedErrorMessage } from "@/services/apiError";
import { paraclinicalService } from "@/services/paraclinicalService";
import type {
  BackendParaclinicalServiceType,
  BackendParaclinicalStatus,
  WorklistItemResponse,
} from "@/types/paraclinical";

export interface ParaclinicalTechPageProps {
  user?: AuthUser;
  onLogout?: () => void;
}

type TypeFilter = "ALL" | BackendParaclinicalServiceType;
type StatusFilter = "ACTIVE" | BackendParaclinicalStatus;
type WorkViewTab = "queue" | "history";

const AUTO_REFRESH_INTERVAL_MS = 15_000;

function formatOrderedAt(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString("vi-VN", {
    hour12: false,
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ParaclinicalTechPage({
  user,
  onLogout,
}: ParaclinicalTechPageProps) {
  const navigate = useNavigate();
  const { user: sessionUser, logout } = useAuth();
  const effectiveUser: AuthUser | null =
    user ??
    (sessionUser && sessionUser.role === "paraclinical_tech"
      ? sessionUser
      : null);

  const handleLogout =
    onLogout ??
    (async () => {
      try {
        await logout();
        navigate(PATHS.AUTH.INTERNAL_LOGIN, { replace: true });
      } catch {
        // AuthProvider displays the error toast when server logout confirmation fails.
      }
    });

  const [viewTab, setViewTab] = useState<WorkViewTab>("queue");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ACTIVE");
  const [tablePage, setTablePage] = useState(1);
  const [tablePageSize, setTablePageSize] = useState(10);
  const [reloadNonce, setReloadNonce] = useState(0);
  const toast = useToast();

  const [items, setItems] = useState<WorklistItemResponse[]>([]);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [openingDetailId, setOpeningDetailId] = useState<string | null>(null);
  const [activeDetail, setActiveDetail] =
    useState<ActiveParaclinicalDetail | null>(null);

  const hasEffectiveUser = Boolean(effectiveUser);

  useEffect(() => {
    if (!hasEffectiveUser || activeDetail) {
      return;
    }

    let cancelled = false;

    const fetchWorklist = async (silent: boolean) => {
      try {
        const result = await paraclinicalService.getWorklist({
          type: typeFilter === "ALL" ? undefined : typeFilter,
          status:
            viewTab === "history"
              ? "COMPLETED"
              : statusFilter === "ACTIVE"
                ? undefined
                : statusFilter,
          mine: viewTab === "history",
          page: tablePage - 1,
          size: tablePageSize,
        });
        if (cancelled) return;
        const nextTotalPages = Math.max(1, result.meta.totalPages);
        setItems(result.items);
        setTotalElements(result.meta.totalElements);
        setTotalPages(nextTotalPages);
        if (tablePage > nextTotalPages) {
          setTablePage(nextTotalPages);
        }
        setError("");
      } catch (err) {
        if (cancelled || (err instanceof ApiError && err.isAborted)) {
          return;
        }
        setError(getDetailedErrorMessage(err));
      } finally {
        if (!cancelled) {
          if (silent) {
            setRefreshing(false);
          } else {
            setLoading(false);
            setRefreshing(false);
          }
        }
      }
    };

    void fetchWorklist(false);
    const timer = window.setInterval(() => {
      void fetchWorklist(true);
    }, AUTO_REFRESH_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [
    hasEffectiveUser,
    activeDetail,
    viewTab,
    typeFilter,
    statusFilter,
    tablePage,
    tablePageSize,
    reloadNonce,
  ]);

  const triggerManualRefresh = (silent: boolean) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError("");
    setReloadNonce((n) => n + 1);
  };

  const handleOpenItem = async (item: WorklistItemResponse) => {
    if (openingDetailId) return;
    setError("");
    setOpeningDetailId(item.detailId);

    try {
      const response =
        item.status === "COMPLETED"
          ? await paraclinicalService.getDetail(item.detailId)
          : await paraclinicalService.acceptDetail(item.detailId);
      setActiveDetail({
        worklistItem: item,
        orderId: response.orderId,
        orderStatus: response.orderStatus,
        detail: response.detail,
      });
    } catch (err) {
      if (
        item.status === "COMPLETED" &&
        err instanceof ApiError &&
        (err.errorCode === "CLS_007" || err.status === 404)
      ) {
        setActiveDetail({
          worklistItem: item,
          orderId: item.orderId,
          orderStatus: "COMPLETED",
          readOnlySummaryOnly: true,
          detail: {
            detailId: item.detailId,
            serviceCode: item.serviceCode,
            serviceName: item.serviceName,
            serviceType: item.serviceType,
            status: item.status,
            startedTime: item.startedTime,
            technicianId: item.technicianId,
            technicianName: item.technicianName,
            attachments: [],
          },
        });
        return;
      }
      const msg = getDetailedErrorMessage(err);
      setError(msg);
      toast.show(msg, "error");
    } finally {
      setOpeningDetailId(null);
    }
  };

  if (!effectiveUser) return null;

  if (activeDetail) {
    return (
      <div className="min-h-screen bg-canvas">
        <TopNav
          user={effectiveUser}
          onLogout={handleLogout}
          title="Cận lâm sàng"
        />
        <ParaclinicalResultView
          active={activeDetail}
          onDetailChange={setActiveDetail}
          onCompleted={() => {
            setActiveDetail(null);
            setRefreshing(true);
            setReloadNonce((n) => n + 1);
          }}
          onBack={() => {
            setActiveDetail(null);
          }}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas">
      <TopNav
        user={effectiveUser}
        onLogout={handleLogout}
        title="Không gian làm việc KTV Cận lâm sàng"
      />

      <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="display-kpi text-text-primary">
              {viewTab === "history"
                ? "Lịch sử công việc CLS của tôi"
                : "Hàng đợi cận lâm sàng"}
            </h1>
            <p className="body-clinical mt-2 text-text-muted">
              {viewTab === "history"
                ? "Danh sách các dịch vụ cận lâm sàng bạn đã hoàn tất và trả kết quả (mới nhất trước)."
                : "Tự động cập nhật mỗi 15 giây."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-xl border border-border-subtle bg-surface p-1 shadow-clinical-xs">
              <button
                type="button"
                onClick={() => {
                  if (viewTab === "queue") return;
                  setRefreshing(true);
                  setViewTab("queue");
                  setTablePage(1);
                }}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 font-heading text-xs font-semibold transition-all ${
                  viewTab === "queue"
                    ? "bg-brand-surface text-brand-deep shadow-clinical-xs"
                    : "text-text-muted hover:text-text-primary"
                }`}
              >
                <FlaskConical aria-hidden="true" className="h-4 w-4" />
                Hàng đợi cần xử lý
              </button>
              <button
                type="button"
                onClick={() => {
                  if (viewTab === "history") return;
                  setRefreshing(true);
                  setViewTab("history");
                  setTablePage(1);
                }}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 font-heading text-xs font-semibold transition-all ${
                  viewTab === "history"
                    ? "bg-brand-surface text-brand-deep shadow-clinical-xs"
                    : "text-text-muted hover:text-text-primary"
                }`}
              >
                <Clock aria-hidden="true" className="h-4 w-4" />
                Lịch sử của tôi
              </button>
            </div>
            <Button
              type="button"
              variant="secondary"
              disabled={loading || refreshing}
              onClick={() => triggerManualRefresh(true)}
            >
              <RefreshCw
                aria-hidden="true"
                className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
              />
              Làm mới
            </Button>
            <div className="flex items-center gap-3 rounded-xl border border-border-subtle bg-surface px-4 py-3 shadow-clinical-xs">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-surface text-brand-deep">
                <FlaskConical
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="h-5 w-5"
                />
              </span>
              <div>
                <div className="caption-meta font-medium text-text-muted">
                  {viewTab === "history" ? "Đã hoàn tất" : "Tổng dịch vụ"}
                </div>
                <div className="heading-page font-bold text-text-primary">
                  {totalElements}
                </div>
              </div>
            </div>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="body-clinical mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-critical-border bg-critical-bg p-4 text-critical"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle
                aria-hidden="true"
                className="mt-0.5 h-5 w-5 shrink-0"
              />
              <p>{error}</p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => triggerManualRefresh(false)}
            >
              Thử lại
            </Button>
          </div>
        )}

        <section className="overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-clinical-xs">
          <div
            className={`grid gap-4 border-b border-border-subtle bg-subsurface/60 p-5 ${
              viewTab === "queue" ? "md:grid-cols-2" : "md:grid-cols-1"
            }`}
          >
            <label className="block max-w-md">
              <span className="label-ui mb-2 block text-text-secondary">
                Khoa cận lâm sàng
              </span>
              <select
                value={typeFilter}
                onChange={(event) => {
                  setRefreshing(true);
                  setTypeFilter(event.target.value as TypeFilter);
                  setTablePage(1);
                }}
                className="body-clinical w-full rounded-lg border border-border-strong bg-surface px-3.5 py-2.5 text-text-primary focus:border-brand-primary focus:outline-none focus:ring-3 focus:ring-brand-primary/20"
              >
                <option value="ALL">Tất cả khoa CLS</option>
                <option value="LABORATORY">Khoa Xét nghiệm</option>
                <option value="IMAGING">Khoa Chẩn đoán hình ảnh</option>
              </select>
            </label>
            {viewTab === "queue" && (
              <label className="block">
                <span className="label-ui mb-2 block text-text-secondary">
                  Trạng thái
                </span>
                <select
                  value={statusFilter}
                  onChange={(event) => {
                    setRefreshing(true);
                    setStatusFilter(event.target.value as StatusFilter);
                    setTablePage(1);
                  }}
                  className="body-clinical w-full rounded-lg border border-border-strong bg-surface px-3.5 py-2.5 text-text-primary focus:border-brand-primary focus:outline-none focus:ring-3 focus:ring-brand-primary/20"
                >
                  <option value="ACTIVE">
                    Cần xử lý (Chờ &amp; Đang thực hiện)
                  </option>
                  <option value="PENDING">Chờ thực hiện</option>
                  <option value="PROCESSING">Đang thực hiện</option>
                  <option value="COMPLETED">Đã hoàn tất (toàn khoa)</option>
                </select>
              </label>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm lg:min-w-0">
              <thead className="caption-meta border-b border-border-strong bg-subsurface font-semibold text-text-secondary">
                <tr>
                  {[
                    "Mã phiếu / Dịch vụ",
                    "Bệnh nhân",
                    "Dịch vụ yêu cầu",
                    "Bác sĩ chỉ định",
                    "Trạng thái",
                    "Thao tác",
                  ].map((heading) => (
                    <th key={heading} className="whitespace-nowrap px-4 py-3.5">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading && items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="body-clinical px-4 py-12 text-center text-text-muted"
                    >
                      Đang tải danh sách công việc cận lâm sàng…
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="body-clinical px-4 py-12 text-center text-text-muted"
                    >
                      Không có dịch vụ CLS nào phù hợp với bộ lọc hiện tại.
                    </td>
                  </tr>
                ) : (
                  items.map((item) => {
                    const isOpening = openingDetailId === item.detailId;
                    return (
                      <tr
                        key={item.detailId}
                        className="border-t border-border-subtle transition-colors hover:bg-canvas"
                      >
                        <td className="mono-data whitespace-nowrap px-4 py-4 font-semibold text-brand-deep">
                          <div>{item.orderId}</div>
                          <div className="caption-meta mt-0.5 text-text-muted">
                            {item.detailId}
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          <div className="font-semibold text-text-primary">
                            {item.patientName}
                          </div>
                          <div className="mono-data caption-meta mt-0.5 text-text-muted">
                            {item.patientId}
                          </div>
                        </td>
                        <td className="px-4 py-4 text-text-secondary">
                          <div className="heading-card text-text-primary">
                            {item.serviceName}
                          </div>
                          <div className="caption-meta mt-1 text-text-muted">
                            <span className="mono-data">
                              {item.serviceCode}
                            </span>{" "}
                            ·{" "}
                            {item.serviceType === "IMAGING"
                              ? "Chẩn đoán hình ảnh"
                              : "Xét nghiệm"}
                            {item.provisionalDiagnosis
                              ? ` · ${item.provisionalDiagnosis}`
                              : ""}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-text-secondary">
                          <div>{item.orderedByName || "—"}</div>
                          <div className="caption-meta mt-0.5 text-text-muted">
                            {formatOrderedAt(item.orderedAt)}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-4">
                          <ParaclinicalStatusBadge status={item.status} />
                          {item.technicianName && (
                            <div className="caption-meta mt-1 text-text-muted">
                              {item.technicianName}
                            </div>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4">
                          <Button
                            variant={
                              item.status === "COMPLETED"
                                ? "secondary"
                                : "primary"
                            }
                            size="sm"
                            disabled={Boolean(openingDetailId)}
                            onClick={() => void handleOpenItem(item)}
                          >
                            {isOpening
                              ? "Đang mở…"
                              : item.status === "COMPLETED"
                                ? "Xem kết quả"
                                : item.status === "PROCESSING"
                                  ? "Nhập kết quả"
                                  : "Tiếp nhận"}
                          </Button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            currentPage={tablePage}
            totalPages={totalPages}
            totalItems={totalElements}
            pageSize={tablePageSize}
            onPageChange={(nextPage) => {
              setRefreshing(true);
              setTablePage(nextPage);
            }}
            onPageSizeChange={(nextSize) => {
              setRefreshing(true);
              setTablePageSize(nextSize);
              setTablePage(1);
            }}
            pageSizeOptions={[5, 10, 20]}
            itemLabel="dịch vụ CLS"
          />
        </section>
      </main>
    </div>
  );
}

export default ParaclinicalTechPage;
