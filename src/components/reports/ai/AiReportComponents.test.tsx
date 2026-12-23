import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  AI_REPORT_DISCLAIMER,
  parseAiInsightFull,
} from "@/services/aiReportService";
import type {
  AiReportDetailResponse,
  AiReportRecipientResponse,
  MonthlyMetricsReportResponse,
} from "@/types/analytics";
import AiReportHistoryTable from "./AiReportHistoryTable";
import AiReportInsightCard from "./AiReportInsightCard";
import AiReportMonthlyMetrics from "./AiReportMonthlyMetrics";
import AiReportRecipientsPanel from "./AiReportRecipientsPanel";

const VERIFIED_REPORT: AiReportDetailResponse = {
  reportId: "AI-RPT-2026-11",
  reportMonth: "2026-11",
  comparisonPeriod: "2026-09..2026-11",
  factCheckStatus: "VERIFIED",
  aiInsightSummary: "Tổng lượt khám tăng 6,5% so với kỳ trước.",
  aiInsightFull: JSON.stringify({
    executive_summary: "Tổng lượt khám tăng 6,5% so với kỳ trước.",
    highlights: ["Công suất giường đạt 81,2%", "Không có sự cố thuốc nghiêm trọng"],
    alerts: ["Cần theo dõi lưu lượng khoa Nội vào cuối tuần"],
  }),
  reportS3Key: "reports/2026-11/report.pdf",
  pipelineExecutionArn: "arn:aws:states:ap-southeast-1:123:execution:run-1",
  generatedAt: "2026-12-01T02:00:00Z",
  emailDispatchedAt: "2026-12-01T02:02:00Z",
  zaloDispatchedAt: "2026-12-01T02:02:10Z",
  downloadable: true,
};

const SAMPLE_METRICS: MonthlyMetricsReportResponse = {
  evaluationMonth: "2026-11",
  comparisonPeriod: "2026-10..2026-11",
  generatedAt: "2026-12-01T02:00:00Z",
  months: [
    {
      reportMonth: "2026-11",
      totalOutpatientVisits: 420,
      emergencyVisits: 45,
      nonEmergencyVisits: 375,
      dispositions: {
        dischargedHomeWithPrescription: 340,
        admittedToInpatient: 60,
        transferredToAnotherHospital: 10,
        unclassified: 10,
      },
      totalInpatientAdmissions: 60,
      totalInpatientDischarges: 55,
      bedOccupancyRate: 81.2,
      averageLengthOfStayDays: 4.3,
      bedMaintenanceEvents: 2,
      topDiseases: [
        {
          icd10Code: "J06.9",
          diseaseNameVi: "Nhiễm khuẩn hô hấp trên cấp",
          caseCount: 95,
          percentage: 22.6,
          changePercent: 3.4,
        },
      ],
      totalLockedPrescriptions: 310,
      safetyOverrideCount: 4,
    },
    {
      reportMonth: "2026-10",
      totalOutpatientVisits: 390,
      emergencyVisits: 40,
      nonEmergencyVisits: 350,
      dispositions: {
        dischargedHomeWithPrescription: 315,
        admittedToInpatient: 55,
        transferredToAnotherHospital: 10,
        unclassified: 10,
      },
      totalInpatientAdmissions: 55,
      totalInpatientDischarges: 50,
      bedOccupancyRate: 78.5,
      averageLengthOfStayDays: 4.1,
      bedMaintenanceEvents: 1,
      topDiseases: [],
      totalLockedPrescriptions: 295,
      safetyOverrideCount: 2,
    },
  ],
};

const SAMPLE_RECIPIENTS: AiReportRecipientResponse[] = [
  {
    recipientId: "REC-1",
    channel: "TELEGRAM",
    destination: "-1001234567890",
    label: "Ban Giám đốc",
    active: true,
    createdAt: "2026-11-01T00:00:00Z",
    updatedAt: "2026-11-01T00:00:00Z",
  },
];

describe("AI Report modular components", () => {
  it("renders VERIFIED full report with highlights, alerts, download button, and mandatory disclaimer", () => {
    const parsedFull = parseAiInsightFull(VERIFIED_REPORT.aiInsightFull);
    const html = renderToStaticMarkup(
      <AiReportInsightCard
        selectedMonth="2026-11"
        report={VERIFIED_REPORT}
        loading={false}
        error={null}
        viewMode="full"
        onChangeViewMode={() => {}}
        parsedFull={parsedFull}
        effectiveSummary={VERIFIED_REPORT.aiInsightSummary}
        disclaimerText={AI_REPORT_DISCLAIMER}
        pollTimedOut={false}
        downloading={false}
        onDownload={() => {}}
        onRefresh={() => {}}
      />,
    );

    expect(html).toContain("Fact-check đạt");
    expect(html).toContain("Tải báo cáo gốc");
    expect(html).toContain("Công suất giường đạt 81,2%");
    expect(html).toContain("Cần theo dõi lưu lượng khoa Nội vào cuối tuần");
    expect(html).toContain("TUYÊN BỐ MIỄN TRỪ TRÁCH NHIỆM AI");
    expect(html).not.toContain("(Full Report)");
    expect(html).not.toContain("(Summary)");
    expect(html).not.toContain("(Executive Summary)");
    expect(html).not.toContain("(Highlights)");
    expect(html).not.toContain("(Alerts)");
  });

  it("renders direct fallback link when browser blocks download popup", () => {
    const html = renderToStaticMarkup(
      <AiReportInsightCard
        selectedMonth="2026-11"
        report={VERIFIED_REPORT}
        loading={false}
        error={null}
        viewMode="full"
        onChangeViewMode={() => {}}
        parsedFull={parseAiInsightFull(VERIFIED_REPORT.aiInsightFull)}
        effectiveSummary={VERIFIED_REPORT.aiInsightSummary}
        disclaimerText={AI_REPORT_DISCLAIMER}
        pollTimedOut={false}
        downloading={false}
        downloadFallback={{
          reportId: VERIFIED_REPORT.reportId,
          reportMonth: VERIFIED_REPORT.reportMonth,
          url: "https://s3.ap-southeast-1.amazonaws.com/hpms/2026-11.pdf",
        }}
        onDismissDownloadFallback={() => {}}
        onDownload={() => {}}
        onRefresh={() => {}}
      />,
    );

    expect(html).toContain("Trình duyệt đã chặn cửa sổ tải tự động");
    expect(html).toContain("Mở báo cáo gốc");
    expect(html).toContain(
      "https://s3.ap-southeast-1.amazonaws.com/hpms/2026-11.pdf",
    );
  });

  it("renders summary-only view without highlights/alerts lists while keeping disclaimer", () => {
    const parsedFull = parseAiInsightFull(VERIFIED_REPORT.aiInsightFull);
    const html = renderToStaticMarkup(
      <AiReportInsightCard
        selectedMonth="2026-11"
        report={VERIFIED_REPORT}
        loading={false}
        error={null}
        viewMode="summary"
        onChangeViewMode={() => {}}
        parsedFull={parsedFull}
        effectiveSummary={VERIFIED_REPORT.aiInsightSummary}
        disclaimerText={AI_REPORT_DISCLAIMER}
        pollTimedOut={false}
        downloading={false}
        onDownload={() => {}}
        onRefresh={() => {}}
      />,
    );

    expect(html).toContain("Tổng lượt khám tăng 6,5% so với kỳ trước.");
    expect(html).not.toContain("Công suất giường đạt 81,2%");
    expect(html).toContain("TUYÊN BỐ MIỄN TRỪ TRÁCH NHIỆM AI");
  });

  it("renders PENDING timeout banner with manual refresh button", () => {
    const pendingReport: AiReportDetailResponse = {
      ...VERIFIED_REPORT,
      factCheckStatus: "PENDING",
      aiInsightSummary: null,
      aiInsightFull: null,
      downloadable: false,
    };
    const html = renderToStaticMarkup(
      <AiReportInsightCard
        selectedMonth="2026-11"
        report={pendingReport}
        loading={false}
        error={null}
        viewMode="full"
        onChangeViewMode={() => {}}
        parsedFull={parseAiInsightFull(null)}
        effectiveSummary={null}
        disclaimerText={AI_REPORT_DISCLAIMER}
        pollTimedOut={true}
        downloading={false}
        onDownload={() => {}}
        onRefresh={() => {}}
      />,
    );

    expect(html).toContain("Đang chạy &amp; kiểm tra số liệu");
    expect(html).toContain("Kiểm tra lại ngay");
    expect(html).not.toContain("Tải báo cáo gốc");
    expect(html).not.toContain("Bedrock");
  });

  it("renders multi-month baseline metrics, top ICD-10 table, and explicit error state without leaking REST paths", () => {
    const html = renderToStaticMarkup(
      <AiReportMonthlyMetrics
        selectedMonth="2026-11"
        monthlyMetrics={SAMPLE_METRICS}
        loading={false}
      />,
    );

    expect(html).toContain("Đối chiếu đa tháng (2 tháng)");
    expect(html).toContain("Vượt cảnh báo");
    expect(html).toContain("J06.9");
    expect(html).toContain("Nhiễm khuẩn hô hấp trên cấp");
    expect(html).not.toContain("GET /api/v1/analytics/monthly-data");
    expect(html).not.toContain("Override Rx");

    const errorHtml = renderToStaticMarkup(
      <AiReportMonthlyMetrics
        selectedMonth="2026-11"
        monthlyMetrics={null}
        loading={false}
        error="Không thể tải số liệu đối chiếu."
        onRetry={() => {}}
      />,
    );
    expect(errorHtml).toContain("Không thể tải số liệu đối chiếu.");
    expect(errorHtml).toContain("Thử tải lại");
    expect(errorHtml).not.toContain("Chưa có số liệu thống kê gốc");
  });

  it("renders monthly history table with error distinction and readable recipient channels", () => {
    const historyHtml = renderToStaticMarkup(
      <AiReportHistoryTable
        history={[
          { month: "2026-11", report: VERIFIED_REPORT, error: null },
          { month: "2026-10", report: null, error: null },
          { month: "2026-09", report: null, error: "Lỗi máy chủ 500" },
        ]}
        loading={false}
        selectedMonth="2026-11"
        onSelectMonth={() => {}}
        onRetry={() => {}}
      />,
    );
    expect(historyHtml).toContain("Tháng 11/2026");
    expect(historyHtml).toContain("Đang xem");
    expect(historyHtml).toContain("Chưa tạo");
    expect(historyHtml).toContain("Lỗi tải");
    expect(historyHtml).toContain("Thử tải lại");

    const allErrorHistoryHtml = renderToStaticMarkup(
      <AiReportHistoryTable
        history={[
          { month: "2026-11", report: null, error: "Lỗi máy chủ 500" },
        ]}
        loading={false}
        error="Lỗi máy chủ 500"
        selectedMonth="2026-11"
        onSelectMonth={() => {}}
        onRetry={() => {}}
      />,
    );
    expect(allErrorHistoryHtml.match(/Thử tải lại/g)?.length).toBe(1);

    const recipientsHtml = renderToStaticMarkup(
      <AiReportRecipientsPanel
        recipients={SAMPLE_RECIPIENTS}
        loading={false}
        error={null}
        formOpen={false}
        editingRecipientId={null}
        channel="TELEGRAM"
        onChangeChannel={() => {}}
        destination=""
        onChangeDestination={() => {}}
        label=""
        onChangeLabel={() => {}}
        active={true}
        onChangeActive={() => {}}
        formError={null}
        saving={false}
        busyRecipientId={null}
        confirmDeleteId="REC-1"
        onRequestDelete={() => {}}
        onOpenCreate={() => {}}
        onOpenEdit={() => {}}
        onCloseForm={() => {}}
        onSave={() => {}}
        onToggleActive={() => {}}
        onConfirmDelete={() => {}}
      />,
    );
    expect(recipientsHtml).toContain("-1001234567890");
    expect(recipientsHtml).toContain("Telegram");
    expect(recipientsHtml).not.toContain(">TELEGRAM<");
    expect(recipientsHtml).toContain("Xác nhận xóa");
  });
});
