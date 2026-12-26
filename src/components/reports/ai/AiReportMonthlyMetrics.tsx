import Button from "@/components/ui/Button";
import { Activity, Bed, FileText, ShieldCheck } from "@/components/ui/Icon";
import { formatMonthLabelVi } from "@/services/aiReportService";
import type { MonthlyMetricsReportResponse } from "@/types/analytics";
import {
  formatDaysVi,
  formatIntegerVi,
  formatPercentVi,
} from "@/utils/reports";
import { ReportKpi, ReportPanel, TD, TH, TR_HOVER } from "../ReportParts";

interface AiReportMonthlyMetricsProps {
  selectedMonth: string;
  monthlyMetrics: MonthlyMetricsReportResponse | null;
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
}

function formatMoMDelta(current: number, previous: number | undefined): string | null {
  if (previous === undefined || previous === 0) return null;
  const pct = ((current - previous) / previous) * 100;
  const sign = pct > 0 ? "+" : "";
  return `${sign}${pct.toFixed(1).replace(".", ",")}%`;
}

export default function AiReportMonthlyMetrics({
  selectedMonth,
  monthlyMetrics,
  loading,
  error = null,
  onRetry,
}: AiReportMonthlyMetricsProps) {
  const months = monthlyMetrics?.months ?? [];
  const primary = months[0] ?? null;

  return (
    <ReportPanel
      title={`Số liệu đối chiếu · ${formatMonthLabelVi(selectedMonth)}`}
      subtitle={
        monthlyMetrics
          ? `Kỳ đối chiếu: ${monthlyMetrics.comparisonPeriod}`
          : "Số liệu chuẩn dùng đối chiếu với báo cáo AI."
      }
    >
      {loading ? (
        <div className="px-5 py-8 text-center text-sm text-text-muted">
          Đang tải số liệu đối chiếu...
        </div>
      ) : error ? (
        <div
          role="alert"
          className="px-5 py-6 text-center text-sm text-sptt-red"
        >
          <p className="font-medium">{error}</p>
          {onRetry && (
            <Button
              size="sm"
              variant="secondary"
              className="mt-3"
              onClick={onRetry}
            >
              Thử tải lại
            </Button>
          )}
        </div>
      ) : !primary ? (
        <div className="px-5 py-8 text-center text-sm text-text-muted">
          Chưa có số liệu thống kê gốc cho tháng đã chọn.
        </div>
      ) : (
        <div className="space-y-6 p-5">
          {/* Primary Month KPIs */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <ReportKpi
              compact
              label="Lượt khám ngoại trú"
              value={formatIntegerVi(primary.totalOutpatientVisits)}
              tone="blue"
              note={`Cấp cứu: ${formatIntegerVi(primary.emergencyVisits)} · Thường: ${formatIntegerVi(primary.nonEmergencyVisits)}`}
              icon={<Activity aria-hidden="true" className="size-4" />}
            />
            <ReportKpi
              compact
              label="Nhập viện / Xuất viện"
              value={`${formatIntegerVi(primary.totalInpatientAdmissions)} / ${formatIntegerVi(primary.totalInpatientDischarges)}`}
              tone="green"
              note={`Nằm viện TB: ${primary.averageLengthOfStayDays != null ? formatDaysVi(primary.averageLengthOfStayDays) : "—"}`}
              icon={<Bed aria-hidden="true" className="size-4" />}
            />
            <ReportKpi
              compact
              label="Công suất giường"
              value={
                primary.bedOccupancyRate != null
                  ? formatPercentVi(primary.bedOccupancyRate)
                  : "—"
              }
              tone="amber"
              note={`Bảo trì giường: ${formatIntegerVi(primary.bedMaintenanceEvents)} lượt`}
              icon={<Bed aria-hidden="true" className="size-4" />}
            />
            <ReportKpi
              compact
              label="Đơn thuốc đã khóa"
              value={formatIntegerVi(primary.totalLockedPrescriptions)}
              tone={primary.safetyOverrideCount > 0 ? "red" : "default"}
              note={`Vượt cảnh báo an toàn: ${formatIntegerVi(primary.safetyOverrideCount)}`}
              icon={<ShieldCheck aria-hidden="true" className="size-4" />}
            />
          </div>

          {/* Multi-month comparison table when monthsCount > 1 */}
          {months.length > 1 && (
            <div>
              <h3 className="mb-2.5 flex items-center gap-1.5 font-heading text-xs font-semibold text-text-secondary">
                <FileText aria-hidden="true" className="size-3.5" />
                Đối chiếu đa tháng ({months.length} tháng)
              </h3>
              <div className="overflow-x-auto rounded-lg border border-border-subtle">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-subsurface">
                      {[
                        "Tháng",
                        "Ngoại trú",
                        "Cấp cứu",
                        "Nhập viện",
                        "Xuất viện",
                        "Công suất giường",
                        "Đơn khóa",
                        "Vượt cảnh báo",
                      ].map((h) => (
                        <th key={h} className={TH}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {months.map((m, idx) => {
                      const prev = months[idx + 1];
                      const isPrimary = m.reportMonth === selectedMonth || idx === 0;
                      const outpatientDelta = formatMoMDelta(
                        m.totalOutpatientVisits,
                        prev?.totalOutpatientVisits,
                      );
                      const admissionDelta = formatMoMDelta(
                        m.totalInpatientAdmissions,
                        prev?.totalInpatientAdmissions,
                      );
                      const rxDelta = formatMoMDelta(
                        m.totalLockedPrescriptions,
                        prev?.totalLockedPrescriptions,
                      );
                      return (
                        <tr
                          key={m.reportMonth}
                          className={`${TR_HOVER} ${isPrimary ? "bg-brand-surface/35" : ""}`}
                        >
                          <td
                            className={`${TD} font-heading font-semibold text-text-primary`}
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span>{formatMonthLabelVi(m.reportMonth)}</span>
                              {isPrimary && (
                                <span className="rounded-full bg-brand-surface px-2 py-0.5 text-[10px] font-bold text-brand-deep">
                                  Tháng chính
                                </span>
                              )}
                            </div>
                          </td>
                          <td className={`${TD} font-mono`}>
                            <div>{formatIntegerVi(m.totalOutpatientVisits)}</div>
                            {outpatientDelta && (
                              <div className="text-[11px] text-text-muted">
                                {outpatientDelta}
                              </div>
                            )}
                          </td>
                          <td className={`${TD} font-mono`}>
                            {formatIntegerVi(m.emergencyVisits)}
                          </td>
                          <td className={`${TD} font-mono`}>
                            <div>{formatIntegerVi(m.totalInpatientAdmissions)}</div>
                            {admissionDelta && (
                              <div className="text-[11px] text-text-muted">
                                {admissionDelta}
                              </div>
                            )}
                          </td>
                          <td className={`${TD} font-mono`}>
                            {formatIntegerVi(m.totalInpatientDischarges)}
                          </td>
                          <td className={`${TD} font-mono`}>
                            {m.bedOccupancyRate != null
                              ? formatPercentVi(m.bedOccupancyRate)
                              : "—"}
                          </td>
                          <td className={`${TD} font-mono`}>
                            <div>{formatIntegerVi(m.totalLockedPrescriptions)}</div>
                            {rxDelta && (
                              <div className="text-[11px] text-text-muted">
                                {rxDelta}
                              </div>
                            )}
                          </td>
                          <td className={`${TD} font-mono`}>
                            {formatIntegerVi(m.safetyOverrideCount)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Top ICD-10 Diseases */}
          {primary.topDiseases.length > 0 && (
            <div>
              <h3 className="mb-2.5 font-heading text-xs font-semibold text-text-secondary">
                Nhóm bệnh lý ICD-10 hàng đầu ({formatMonthLabelVi(primary.reportMonth)})
              </h3>
              <div className="overflow-x-auto rounded-lg border border-border-subtle">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-subsurface">
                      {["Mã ICD-10", "Tên bệnh lý", "Số ca", "Tỷ trọng", "Biến động"].map(
                        (h) => (
                          <th key={h} className={TH}>
                            {h}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {primary.topDiseases.map((disease) => (
                      <tr key={disease.icd10Code} className={TR_HOVER}>
                        <td
                          className={`${TD} font-mono font-semibold text-brand-deep`}
                        >
                          {disease.icd10Code}
                        </td>
                        <td className={`${TD} text-text-primary`}>
                          {disease.diseaseNameVi}
                        </td>
                        <td className={`${TD} font-mono`}>
                          {formatIntegerVi(disease.caseCount)}
                        </td>
                        <td className={`${TD} font-mono`}>
                          {formatPercentVi(disease.percentage)}
                        </td>
                        <td className={`${TD} font-mono`}>
                          {disease.changePercent != null
                            ? `${disease.changePercent > 0 ? "+" : ""}${formatPercentVi(disease.changePercent)}`
                            : "—"}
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
    </ReportPanel>
  );
}
