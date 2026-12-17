import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AuthUser } from "@/types/account";
import { OUTCOME_META } from "@/utils/reports";
import AiReportPanel from "./AiReportPanel";
import BedCapacityReport from "./BedCapacityReport";
import IcdPatternReport from "./IcdPatternReport";
import MedicationSafetyReport from "./MedicationSafetyReport";
import PatientVolumeReport from "./PatientVolumeReport";
import { OutcomeChart } from "./ReportParts";
import ReportsPage from "./ReportsPage";

const ADMIN_USER: AuthUser = {
  id: "ADM-1",
  name: "Quản trị viên",
  role: "admin",
  department: "Ban Giám đốc",
};

const FORBIDDEN_MOCK_STRINGS = [
  "1.248",
  "J18.9",
  "rxcheck.dev",
  "Ranitidine 150mg",
  "Warfarin + Aspirin",
  "Dữ liệu minh họa",
  "Số liệu minh họa",
  "Xuất báo cáo (CSV)",
];

function assertNoForbiddenMock(html: string) {
  for (const forbidden of FORBIDDEN_MOCK_STRINGS) {
    expect(html).not.toContain(forbidden);
  }
}

describe("Operational reports UI", () => {
  it("renders ReportsPage with server PDF/XLSX export buttons and zero mock data", () => {
    const html = renderToStaticMarkup(<ReportsPage user={ADMIN_USER} />);

    expect(html).toContain("Báo cáo Tiếp nhận &amp; Lượng bệnh nhân");
    expect(html).toContain("Xuất PDF");
    expect(html).toContain("Xuất Excel (.xlsx)");
    assertNoForbiddenMock(html);
  });

  it("renders PatientVolumeReport with real date filters and mode toggle", () => {
    const html = renderToStaticMarkup(
      <PatientVolumeReport onExported={() => {}} onExportError={() => {}} />,
    );

    expect(html).toContain("rpt01-from");
    expect(html).toContain("rpt01-to");
    expect(html).toContain("Theo tháng");
    expect(html).toContain("Theo năm");
    assertNoForbiddenMock(html);
  });

  it("renders BedCapacityReport with INPATIENT department selector and snapshot header", () => {
    const html = renderToStaticMarkup(
      <BedCapacityReport onExported={() => {}} onExportError={() => {}} />,
    );

    expect(html).toContain("rpt02-department");
    expect(html).toContain("Tất cả khoa nội trú");
    expect(html).toContain("DEP_INPATIENT");
    expect(html).not.toContain("DEP_EMERGENCY");
    assertNoForbiddenMock(html);
  });

  it("renders IcdPatternReport with gender, ageGroup, and top 10/50 filters", () => {
    const html = renderToStaticMarkup(
      <IcdPatternReport onExported={() => {}} onExportError={() => {}} />,
    );

    expect(html).toContain("rpt03-from");
    expect(html).toContain("rpt03-to");
    expect(html).toContain("rpt03-gender");
    expect(html).toContain("rpt03-age-group");
    expect(html).toContain("rpt03-top");
    expect(html).toContain("Top 10");
    expect(html).toContain("Top 50");
    assertNoForbiddenMock(html);
  });

  it("renders MedicationSafetyReport with severity toggles, doctorId, and medication filters", () => {
    const html = renderToStaticMarkup(
      <MedicationSafetyReport
        user={ADMIN_USER}
        onExported={() => {}}
        onExportError={() => {}}
      />,
    );

    expect(html).toContain("rpt06-from");
    expect(html).toContain("rpt06-to");
    expect(html).toContain("rpt06-doctor");
    expect(html).toContain("rpt06-medication");
    expect(html).toContain("Nghiêm trọng");
    expect(html).toContain("Trung bình");
    expect(html).toContain("Nhẹ");
    assertNoForbiddenMock(html);
  });

  it("renders OutcomeChart dynamically and handles zero total safely", () => {
    const withData = renderToStaticMarkup(
      <OutcomeChart
        total={10}
        segments={[
          {
            key: "OUTPATIENT_COMPLETED",
            label: OUTCOME_META.OUTPATIENT_COMPLETED.label,
            count: 7,
            stroke: OUTCOME_META.OUTPATIENT_COMPLETED.stroke,
            dotClass: OUTCOME_META.OUTPATIENT_COMPLETED.dotClass,
          },
          {
            key: "INPATIENT_ADMISSION",
            label: OUTCOME_META.INPATIENT_ADMISSION.label,
            count: 3,
            stroke: OUTCOME_META.INPATIENT_ADMISSION.stroke,
            dotClass: OUTCOME_META.INPATIENT_ADMISSION.dotClass,
          },
        ]}
      />,
    );
    expect(withData).toContain("7 · 70,0%");
    expect(withData).toContain("3 · 30,0%");
    expect(withData).not.toContain("NaN");

    const empty = renderToStaticMarkup(
      <OutcomeChart
        total={0}
        segments={[
          {
            key: "OUTPATIENT_COMPLETED",
            label: OUTCOME_META.OUTPATIENT_COMPLETED.label,
            count: 0,
            stroke: OUTCOME_META.OUTPATIENT_COMPLETED.stroke,
            dotClass: OUTCOME_META.OUTPATIENT_COMPLETED.dotClass,
          },
        ]}
      />,
    );
    expect(empty).toContain("0 · 0,0%");
    expect(empty).not.toContain("NaN");
  });

  it("renders AiReportPanel for admin with trigger CTA, month selector, mandatory disclaimer, and recipients panel", () => {
    const html = renderToStaticMarkup(
      <AiReportPanel user={ADMIN_USER} onNotify={() => {}} />,
    );

    expect(html).toContain("Báo cáo phân tích điều hành AI");
    expect(html).toContain("Tạo báo cáo AI");
    expect(html).toContain("ai-report-month");
    expect(html).toContain("Lưu ý miễn trừ trách nhiệm trí tuệ nhân tạo");
    expect(html).toContain("Lịch sử báo cáo AI các tháng gần đây");
    expect(html).toContain("Danh sách người nhận báo cáo AI");
    assertNoForbiddenMock(html);
  });

  it("does not render AiReportPanel for non-admin roles", () => {
    const doctorUser: AuthUser = {
      id: "DOC-1",
      name: "Bác sĩ",
      role: "physician",
      department: "Nội tổng quát",
    };

    const panelHtml = renderToStaticMarkup(
      <AiReportPanel user={doctorUser} onNotify={() => {}} />,
    );
    expect(panelHtml).toBe("");

    const pageHtml = renderToStaticMarkup(
      <ReportsPage user={doctorUser} activeReport="rpt07" />,
    );
    expect(pageHtml).not.toContain("Báo cáo phân tích điều hành AI");
  });
});

