/* oxlint-disable react/set-state-in-effect */
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import TopNav, { type AuthUser } from "@/components/layout/TopNav";
import { Button } from "@/components/ui/Button";
import { Check, FileText, FlaskConical, Upload, Zap } from "@/components/ui/Icon";
import { Pagination } from "@/components/ui/Pagination";
import { TextArea } from "@/components/ui/TextArea";
import { TextInput } from "@/components/ui/TextInput";
import { useAuth } from "@/hooks/useAuth";
import { PATHS } from "@/router/paths";
import {
  acceptClinicalOrder,
  CLINICAL_WORKFLOW_EVENT,
  completeClinicalSubService,
  readClinicalOrders,
  saveClinicalSubServiceDraft,
  type ClinicalLabMetric,
  type ClinicalOrder,
  type ClinicalOrderStatus,
} from "@/utils/clinicalWorkflow";
import {
  evaluateMetricFlag,
  getMetricTemplatesForService,
} from "@/utils/paraclinicalCatalog";
import { PARACLINICAL_DEMO_USER } from "@/utils/demoUsers";

export interface ParaclinicalTechPageProps {
  user?: AuthUser;
  onLogout?: () => void;
}

const DEFAULT_ATTACHMENT = "KetQua_Mau_NguyenVanA.pdf";

export function ParaclinicalTechPage({
  user,
  onLogout,
}: ParaclinicalTechPageProps) {
  const navigate = useNavigate();
  const { user: sessionUser, logout } = useAuth();
  const effectiveUser: AuthUser =
    user ??
    (sessionUser && sessionUser.role !== "patient"
      ? {
          id: sessionUser.id,
          name: sessionUser.name,
          role: sessionUser.role,
          department: sessionUser.department,
        }
      : PARACLINICAL_DEMO_USER);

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

  const [page, setPage] = useState<"queue" | "result">("queue");
  const [room, setRoom] = useState("Khoa Xét nghiệm");
  const [status, setStatus] = useState<"all" | ClinicalOrderStatus>("pending");
  const [allOrders, setAllOrders] =
    useState<ClinicalOrder[]>(readClinicalOrders);
  const [selectedOrderId, setSelectedOrderId] = useState("CLS-26-1020");
  const [selectedServiceId, setSelectedServiceId] = useState("DV-1020-02");
  const [resultsByService, setResultsByService] = useState<
    Record<string, Record<string, string>>
  >({});
  const [conclusion, setConclusion] = useState(
    "Các chỉ số huyết học trong giới hạn tham chiếu.",
  );
  const [attachmentByOrder, setAttachmentByOrder] = useState<
    Record<string, string>
  >({});
  const [notice, setNotice] = useState("");

  const [tablePage, setTablePage] = useState(1);
  const [tablePageSize, setTablePageSize] = useState(5);

  const orders = useMemo(() => {
    const category = room.includes("Chẩn đoán") ? "imaging" : "laboratory";
    return allOrders.filter(
      (order) =>
        (status === "all" || order.status === status) &&
        order.services.some((service) => service.category === category),
    );
  }, [allOrders, room, status]);

  useEffect(() => {
    setTablePage(1);
  }, [room, status]);

  const totalPages = Math.max(1, Math.ceil(orders.length / tablePageSize));
  const paginatedOrders = useMemo(() => {
    const start = (tablePage - 1) * tablePageSize;
    return orders.slice(start, start + tablePageSize);
  }, [orders, tablePage, tablePageSize]);

  const selectedOrder =
    allOrders.find((order) => order.id === selectedOrderId) || allOrders[0];
  const selectedService =
    selectedOrder?.services.find(
      (service) => service.id === selectedServiceId,
    ) ||
    selectedOrder?.services.find((service) => service.status !== "completed") ||
    selectedOrder?.services[0];
  const serviceCompleted = selectedService?.status === "completed";
  const pendingCount = allOrders.filter(
    (order) => order.status !== "completed",
  ).length;

  const metricTemplates = useMemo(
    () =>
      getMetricTemplatesForService(
        selectedService?.serviceCode,
        selectedService?.name,
      ),
    [selectedService],
  );

  const defaultMetricsForService = useMemo(() => {
    const savedMap = selectedService?.metrics
      ? Object.fromEntries(
          selectedService.metrics.map((metric) => [metric.key, metric.value]),
        )
      : {};
    return Object.fromEntries(
      metricTemplates.map((row) => [
        row.key,
        savedMap[row.key] ?? row.defaultValue,
      ]),
    );
  }, [metricTemplates, selectedService]);

  const activeMetrics =
    (selectedService && resultsByService[selectedService.id]) ||
    defaultMetricsForService;

  const displayedAttachmentName =
    (selectedOrder && attachmentByOrder[selectedOrder.id]) ||
    selectedOrder?.attachments[0] ||
    DEFAULT_ATTACHMENT;

  useEffect(() => {
    const refresh = () => setAllOrders(readClinicalOrders());
    window.addEventListener(CLINICAL_WORKFLOW_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(CLINICAL_WORKFLOW_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const openOrder = (order: ClinicalOrder) => {
    if (order.status !== "completed") {
      acceptClinicalOrder(order.id);
    }
    const targetService =
      order.services.find((service) => service.status !== "completed") ||
      order.services[0];
    setSelectedOrderId(order.id);
    setSelectedServiceId(targetService.id);
    setConclusion(
      targetService.resultSummary ||
        "Các chỉ số huyết học trong giới hạn tham chiếu.",
    );
    setAllOrders(readClinicalOrders());
    setNotice("");
    setPage("result");
  };

  if (page === "result") {
    if (!selectedOrder || !selectedService) {
      return (
        <div className="min-h-screen bg-canvas pb-28">
          <TopNav
            user={effectiveUser}
            onLogout={handleLogout}
            title="Không gian làm việc KTV Cận lâm sàng"
          />
          <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
            <p className="body-clinical text-text-muted">
              Không tìm thấy dữ liệu phiếu chỉ định.
            </p>
            <Button
              variant="secondary"
              className="mt-4"
              onClick={() => setPage("queue")}
            >
              Quay lại hàng đợi
            </Button>
          </main>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-canvas pb-28">
        <TopNav
          user={effectiveUser}
          onLogout={handleLogout}
          title="Không gian làm việc KTV Cận lâm sàng"
        />

        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
          <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="label-ui uppercase tracking-wider text-brand-deep">
                Phiếu <span className="mono-data">{selectedOrder.id}</span>
              </div>
              <h1 className="display-kpi mt-2 text-text-primary">
                Nhập kết quả CLS: {selectedService.name}
              </h1>
              <p className="body-clinical mt-2 text-text-muted">
                Ghi nhận kết quả xét nghiệm và hoàn tất phiếu chỉ định.
              </p>
            </div>
            <Button variant="secondary" onClick={() => setPage("queue")}>
              Quay lại hàng đợi
            </Button>
          </div>

          {notice && (
            <div
              role="status"
              className="body-clinical mb-5 rounded-xl border border-normal/20 bg-normal-bg p-4 font-semibold text-normal"
            >
              {notice}
            </div>
          )}

          <div className="space-y-6">
            <Section
              number="01"
              title="Thông tin chỉ định"
              description="Thông tin được chuyển từ phiếu chỉ định của bác sĩ."
            >
              <div className="grid gap-4 sm:grid-cols-3">
                <ReadOnlyDatum
                  label="Bệnh nhân"
                  value={selectedOrder.patient}
                />
                <ReadOnlyDatum
                  label="Bác sĩ chỉ định"
                  value={selectedOrder.doctor}
                />
                <ReadOnlyDatum
                  label="Chẩn đoán sơ bộ"
                  value={selectedOrder.preliminaryDiagnosis}
                />
              </div>
              {(selectedOrder.priority === "urgent" ||
                selectedOrder.clinicalNote) && (
                <div className="flex flex-wrap items-center gap-3 rounded-lg border border-warning/30 bg-warning-bg px-4 py-3 text-xs text-warning">
                  {selectedOrder.priority === "urgent" && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-critical px-2.5 py-0.5 font-bold text-surface">
                      <Zap aria-hidden="true" strokeWidth={2} className="h-3 w-3" />
                      Ưu tiên Khẩn (STAT)
                    </span>
                  )}
                  {selectedOrder.clinicalNote && (
                    <span className="font-medium text-text-primary">
                      Chỉ dẫn từ bác sĩ: {selectedOrder.clinicalNote}
                    </span>
                  )}
                </div>
              )}
              <div className="overflow-hidden rounded-xl border border-border-subtle">
                <div className="heading-card border-b border-border-subtle bg-subsurface px-4 py-3 text-text-primary">
                  Dịch vụ trong phiếu cha
                </div>
                <div className="divide-y divide-border-subtle">
                  {selectedOrder.services.map((service, index) => (
                    <div
                      key={service.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-4"
                    >
                      <div className="flex items-center gap-3">
                        <span className="mono-data flex h-7 w-7 items-center justify-center rounded-lg bg-brand-surface font-bold text-brand-deep">
                          {index + 1}
                        </span>
                        <div>
                          <div className="heading-card text-text-primary">
                            {service.name}
                          </div>
                          <div className="mono-xs mt-0.5 text-text-muted">
                            {service.serviceCode
                              ? `${service.serviceCode} · ${service.id}`
                              : service.id}
                            {service.subGroup ? ` · ${service.subGroup}` : ""}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={service.status} />
                        <Button
                          variant={
                            selectedService.id === service.id
                              ? "primary"
                              : "secondary"
                          }
                          size="sm"
                          onClick={() => {
                            setSelectedServiceId(service.id);
                            setConclusion(
                              service.resultSummary ||
                                "Các chỉ số trong giới hạn tham chiếu.",
                            );
                          }}
                        >
                          {service.status === "completed"
                            ? "Xem kết quả"
                            : "Nhập kết quả"}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </Section>

            <Section
              number="02"
              title="Kết quả chi tiết"
              description="Nhập trị số định lượng theo kết quả từ thiết bị xét nghiệm."
            >
              {selectedService.category === "laboratory" &&
                metricTemplates.length > 0 && (
                  <div className="overflow-hidden rounded-xl border border-border-subtle">
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[680px] text-left text-sm">
                        <thead className="caption-meta border-b border-border-strong bg-subsurface font-semibold uppercase tracking-wide text-text-secondary">
                          <tr>
                            {[
                              "Chỉ số",
                              "Kết quả",
                              "Đơn vị",
                              "Khoảng tham chiếu",
                              "Đánh giá tự động",
                            ].map((heading) => (
                              <th key={heading} className="px-4 py-3">
                                {heading}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {metricTemplates.map((row) => {
                            const currentVal =
                              activeMetrics[row.key] ?? row.defaultValue;
                            const flag = evaluateMetricFlag(
                              currentVal,
                              row.min,
                              row.max,
                            );
                            return (
                              <tr
                                key={row.key}
                                className="border-t border-border-subtle"
                              >
                                <td className="px-4 py-4 font-semibold text-text-primary">
                                  {row.label}
                                </td>
                                <td className="px-4 py-4">
                                  <TextInput
                                    className="w-32 font-mono"
                                    disabled={serviceCompleted}
                                    value={currentVal}
                                    aria-label={`Kết quả ${row.label}`}
                                    onChange={(event) =>
                                      setResultsByService((current) => ({
                                        ...current,
                                        [selectedService.id]: {
                                          ...(current[selectedService.id] ||
                                            defaultMetricsForService),
                                          [row.key]: event.target.value,
                                        },
                                      }))
                                    }
                                  />
                                </td>
                                <td className="mono-data px-4 py-4 text-text-secondary">
                                  {row.unit || "—"}
                                </td>
                                <td className="mono-data px-4 py-4 text-text-secondary">
                                  {row.range}
                                </td>
                                <td className="px-4 py-4">
                                  <span
                                    className={`caption-meta inline-flex rounded-full px-2.5 py-0.5 font-semibold ${
                                      flag === "high"
                                        ? "bg-critical-bg text-critical"
                                        : flag === "low"
                                          ? "bg-warning-bg text-warning"
                                          : "bg-normal-bg text-normal"
                                    }`}
                                  >
                                    {flag === "high"
                                      ? "Cao ↑"
                                      : flag === "low"
                                        ? "Thấp ↓"
                                        : "Bình thường"}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

              <TextArea
                label={
                  selectedService.category === "imaging"
                    ? "Mô tả hình ảnh / Kết luận của KTV"
                    : "Mô tả / Kết luận của KTV"
                }
                rows={5}
                disabled={serviceCompleted}
                value={conclusion}
                onChange={(event) => setConclusion(event.target.value)}
              />
            </Section>

            <Section
              number="03"
              title="Đính kèm tệp kết quả"
              description="Tải lên bản kết quả từ máy xét nghiệm hoặc tài liệu liên quan."
            >
              <label
                className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-border-strong bg-canvas px-6 py-8 text-center transition-colors ${
                  serviceCompleted
                    ? "cursor-not-allowed opacity-60"
                    : "cursor-pointer hover:border-brand-primary hover:bg-brand-surface"
                }`}
              >
                <input
                  type="file"
                  className="sr-only"
                  accept=".pdf,image/*"
                  disabled={serviceCompleted}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file && selectedOrder) {
                      setAttachmentByOrder((current) => ({
                        ...current,
                        [selectedOrder.id]: file.name,
                      }));
                    }
                  }}
                />
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-surface text-brand-deep">
                  <Upload
                    aria-hidden="true"
                    strokeWidth={1.75}
                    className="h-6 w-6"
                  />
                </span>
                <span className="heading-card mt-3 text-text-primary">
                  Tải lên tệp PDF/Ảnh kết quả
                </span>
                <span className="caption-meta mt-1 text-text-muted">
                  Chọn tệp hoặc kéo thả vào khu vực này
                </span>
              </label>

              <div className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle bg-surface p-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-critical-bg text-critical">
                    <FileText
                      aria-hidden="true"
                      strokeWidth={1.75}
                      className="h-5 w-5"
                    />
                  </span>
                  <div className="min-w-0">
                    <div className="heading-card truncate text-text-primary">
                      {displayedAttachmentName}
                    </div>
                    <div className="caption-meta mt-0.5 text-text-muted">
                      Tệp kết quả đính kèm
                    </div>
                  </div>
                </div>
                <span className="caption-meta rounded-full bg-normal-bg px-3 py-1 font-semibold text-normal">
                  Đã đính kèm
                </span>
              </div>
            </Section>
          </div>
        </main>

        <div className="fixed inset-x-0 bottom-0 z-[var(--z-dropdown)] border-t border-border-subtle bg-surface/95 px-4 py-3 shadow-lg backdrop-blur sm:px-6">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-end gap-2">
            <Button
              variant="secondary"
              disabled={serviceCompleted}
              onClick={() => {
                saveClinicalSubServiceDraft(
                  selectedOrder.id,
                  selectedService.id,
                  conclusion,
                );
                setAllOrders(readClinicalOrders());
                setNotice(
                  `Đã lưu bản nháp cho dịch vụ ${selectedService.name}.`,
                );
              }}
            >
              Lưu nháp
            </Button>
            <Button
              variant="success"
              disabled={serviceCompleted}
              onClick={() => {
                const computedMetrics: ClinicalLabMetric[] | undefined =
                  selectedService.category === "laboratory" &&
                  metricTemplates.length > 0
                    ? metricTemplates.map((row) => {
                        const val = activeMetrics[row.key] ?? row.defaultValue;
                        return {
                          key: row.key,
                          label: row.label,
                          value: val,
                          unit: row.unit,
                          range: row.range,
                          flag: evaluateMetricFlag(val, row.min, row.max),
                        };
                      })
                    : undefined;
                const updated = completeClinicalSubService({
                  orderId: selectedOrder.id,
                  serviceId: selectedService.id,
                  resultSummary: conclusion,
                  attachment: displayedAttachmentName,
                  metrics: computedMetrics,
                  technicianName: effectiveUser.name,
                });
                setAllOrders(readClinicalOrders());
                const nextService = updated?.services.find(
                  (service) => service.status !== "completed",
                );
                if (nextService) {
                  setSelectedServiceId(nextService.id);
                  setConclusion("Các chỉ số trong giới hạn tham chiếu.");
                  setNotice(
                    `Đã hoàn tất ${selectedService.name}. Phiếu cha vẫn mở vì còn dịch vụ chưa hoàn thành.`,
                  );
                } else {
                  setNotice(
                    `Đã hoàn tất toàn bộ dịch vụ của phiếu ${selectedOrder.id}.`,
                  );
                }
              }}
            >
              <Check
                aria-hidden="true"
                strokeWidth={1.75}
                className="h-4 w-4"
              />
              {serviceCompleted
                ? "Dịch vụ đã hoàn tất"
                : "Lưu & Hoàn tất dịch vụ"}
            </Button>
          </div>
        </div>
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
            <div className="label-ui mb-2 flex items-center gap-2 uppercase tracking-wider text-brand-deep">
              <span className="h-2 w-2 rounded-full bg-normal" />
              Phòng kỹ thuật đang hoạt động
            </div>
            <h1 className="display-kpi text-text-primary">
              Danh sách Hàng đợi Cận lâm sàng
            </h1>
            <p className="body-clinical mt-2 text-text-muted">
              Theo dõi, tiếp nhận và xử lý phiếu chỉ định CLS.
            </p>
          </div>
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
                Số ca cần xử lý
              </div>
              <div className="heading-page font-bold text-text-primary">
                {pendingCount}
              </div>
            </div>
          </div>
        </div>

        <section className="overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-clinical-xs">
          <div className="grid gap-4 border-b border-border-subtle bg-subsurface/60 p-5 md:grid-cols-2">
            <label className="block">
              <span className="label-ui mb-2 block text-text-secondary">
                Khoa cận lâm sàng
              </span>
              <select
                value={room}
                onChange={(event) => setRoom(event.target.value)}
                className="body-clinical w-full rounded-lg border border-border-strong bg-surface px-3.5 py-2.5 text-text-primary focus:border-brand-primary focus:outline-none focus:ring-3 focus:ring-brand-primary/20"
              >
                <option>Khoa Xét nghiệm</option>
                <option>Khoa Chẩn đoán hình ảnh</option>
              </select>
            </label>
            <label className="block">
              <span className="label-ui mb-2 block text-text-secondary">
                Trạng thái
              </span>
              <select
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as "all" | ClinicalOrderStatus)
                }
                className="body-clinical w-full rounded-lg border border-border-strong bg-surface px-3.5 py-2.5 text-text-primary focus:border-brand-primary focus:outline-none focus:ring-3 focus:ring-brand-primary/20"
              >
                <option value="pending">Chờ thực hiện</option>
                <option value="processing">Đang thực hiện</option>
                <option value="completed">Đã hoàn tất</option>
                <option value="all">Tất cả trạng thái</option>
              </select>
            </label>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm lg:min-w-0">
              <thead className="caption-meta border-b border-border-strong bg-subsurface font-semibold uppercase tracking-wide text-text-secondary">
                <tr>
                  {[
                    "Mã phiếu CLS",
                    "Họ và tên BN",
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
                {paginatedOrders.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="body-clinical px-4 py-12 text-center text-text-muted"
                    >
                      Không tìm thấy phiếu CLS nào phù hợp với bộ lọc hiện tại.
                    </td>
                  </tr>
                ) : (
                  paginatedOrders.map((order) => (
                    <tr
                      key={order.id}
                      className="border-t border-border-subtle transition-colors hover:bg-canvas"
                    >
                      <td className="mono-data whitespace-nowrap px-4 py-4 font-semibold text-brand-deep">
                        <div className="flex items-center gap-2">
                          <span>{order.id}</span>
                          {order.priority === "urgent" && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-critical-bg px-2 py-0.5 text-[11px] font-bold text-critical">
                              <Zap aria-hidden="true" strokeWidth={2} className="h-3 w-3" />
                              STAT
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 font-semibold text-text-primary">
                        {order.patient}
                      </td>
                      <td className="px-4 py-4 text-text-secondary">
                        <div className="heading-card text-text-primary">
                          {order.services.length} dịch vụ
                        </div>
                        <div className="caption-meta mt-1 text-text-muted">
                          {order.services
                            .map((service) => service.name)
                            .join(", ")}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-text-secondary">
                        {order.doctor}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4">
                        <StatusBadge status={order.status} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-4">
                        <Button
                          variant={
                            order.status === "completed"
                              ? "secondary"
                              : "primary"
                          }
                          size="sm"
                          onClick={() => openOrder(order)}
                        >
                          {order.status === "completed"
                            ? "Xem kết quả"
                            : order.status === "processing"
                              ? "Tiếp tục nhập"
                              : "Tiếp nhận"}
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            currentPage={tablePage}
            totalPages={totalPages}
            totalItems={orders.length}
            pageSize={tablePageSize}
            onPageChange={setTablePage}
            onPageSizeChange={setTablePageSize}
            pageSizeOptions={[5, 10, 20]}
            itemLabel="phiếu CLS"
          />
        </section>
      </main>
    </div>
  );
}

function Section({
  number,
  title,
  description,
  children,
}: {
  number: string;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-clinical-xs">
      <div className="flex items-start gap-4 border-b border-border-subtle p-5">
        <span className="mono-data flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-surface font-bold text-brand-deep">
          {number}
        </span>
        <div>
          <h2 className="heading-section text-text-primary">{title}</h2>
          <p className="caption-meta mt-1 text-text-muted">{description}</p>
        </div>
      </div>
      <div className="space-y-5 p-5">{children}</div>
    </section>
  );
}

function ReadOnlyDatum({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border-subtle bg-canvas p-4">
      <div className="caption-meta font-medium text-text-muted">{label}</div>
      <div className="mt-1 font-semibold text-text-primary">{value}</div>
    </div>
  );
}

function StatusBadge({ status }: { status: ClinicalOrderStatus }) {
  const styles: Record<ClinicalOrderStatus, string> = {
    pending: "bg-warning-bg text-warning",
    processing: "bg-info-bg text-info",
    completed: "bg-normal-bg text-normal",
  };
  const labels: Record<ClinicalOrderStatus, string> = {
    pending: "Chờ thực hiện",
    processing: "Đang thực hiện",
    completed: "Đã hoàn tất",
  };

  return (
    <span
      className={`caption-meta inline-flex rounded-full px-3 py-1 font-semibold ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

export default ParaclinicalTechPage;
