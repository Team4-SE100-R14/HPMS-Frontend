import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AuthUser } from "@/types/account";
import { OUTCOME_META } from "@/utils/reports";
import BedCapacityReport from "./BedCapacityReport";
import IcdPatternReport from "./IcdPatternReport";
import MedicationSafetyReport from "./MedicationSafetyReport";
import PatientVolumeReport from "./PatientVolumeReport";
import { OutcomeChart } from "./ReportParts";
import ReportsPage from "./ReportsPage";
import VitalTrendReport from "./VitalTrendReport";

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

    expect(html).toContain(">Lượng bệnh nhân</h1>");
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

  it("exposes AI report tab (rpt07) only for admin users", () => {
    const adminTabsHtml = renderToStaticMarkup(<ReportsPage user={ADMIN_USER} />);
    expect(adminTabsHtml).toContain("Báo cáo AI");

    const doctorUser: AuthUser = {
      id: "DOC-1",
      name: "Bác sĩ Nội",
      role: "physician",
      department: "Nội tổng quát",
    };
    const doctorTabsHtml = renderToStaticMarkup(
      <ReportsPage user={doctorUser} />,
    );
    expect(doctorTabsHtml).not.toContain("Báo cáo AI");

    const adminAiPanelHtml = renderToStaticMarkup(
      <ReportsPage user={ADMIN_USER} activeReport="rpt07" hideTabs />,
    );
    expect(adminAiPanelHtml).toContain("Báo cáo AI điều hành hàng tháng");
    expect(adminAiPanelHtml).not.toContain("(UC-REPORT-07)");
    expect(adminAiPanelHtml).toContain("Tạo báo cáo AI");
  });

  it("exposes VitalTrendReport (rpt04) only for doctors and renders filter controls", () => {
    const adminTabsHtml = renderToStaticMarkup(<ReportsPage user={ADMIN_USER} />);
    expect(adminTabsHtml).not.toContain("Xu hướng sinh hiệu");

    const doctorUser: AuthUser = {
      id: "DOC-1",
      name: "Bác sĩ Nội",
      role: "physician",
      department: "Nội tổng quát",
    };
    const doctorHtml = renderToStaticMarkup(<ReportsPage user={doctorUser} />);
    expect(doctorHtml).toContain("Xu hướng sinh hiệu");
    expect(doctorHtml).not.toContain("Lượng bệnh nhân");
    expect(doctorHtml).not.toContain("Công suất giường");

    const vitalTrendHtml = renderToStaticMarkup(
      <VitalTrendReport onExported={() => {}} onExportError={() => {}} />,
    );
    expect(vitalTrendHtml).toContain("rpt04-patient-id");
    expect(vitalTrendHtml).toContain("rpt04-resolution");
    expect(vitalTrendHtml).toContain("Theo tháng");
    expect(vitalTrendHtml).toContain("Theo quý");
    expect(vitalTrendHtml).toContain("Theo năm");
    expect(vitalTrendHtml).toContain("SpO2 (%)");
    assertNoForbiddenMock(vitalTrendHtml);
  });
});

