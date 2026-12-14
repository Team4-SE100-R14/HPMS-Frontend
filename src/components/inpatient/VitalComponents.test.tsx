import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { resolveSelectedInpatient } from "@/hooks/useWardMonitoring";
import type {
  AdmittedPatientResponse,
  InpatientVitalsContextResponse,
  MedicalAlertResponse,
  VitalSignsResponse,
} from "@/types/monitoring";
import UnifiedInpatientWorkspace from "./UnifiedInpatientWorkspace";
import VitalChart from "./VitalChart";
import {
  VitalAlertsPanel,
  VitalBanners,
  VitalEntrySection,
  VitalHistoryCard,
} from "./VitalPanels";

const FORBIDDEN_DEMO_STRINGS = [
  "dữ liệu minh họa",
  "BA-26-0053",
  "Phạm Quốc Bảo",
  "Bảng điều khiển thử nghiệm",
  "Mô phỏng",
  "Cài đặt gốc",
  "28/09",
];

const SAMPLE_PATIENT: AdmittedPatientResponse = {
  inpatientId: "inp_seed_001",
  patientCode: "BN-26-9001",
  patientFullName: "Nguyễn Văn An",
  departmentCode: "DEP_INPATIENT",
  roomNumber: "302",
  bedId: "Bed-302A",
  admittedAt: "2026-12-08T02:00:00Z",
};

const SAMPLE_VITALS_ACTIVE: VitalSignsResponse = {
  vitalsId: "vit_001",
  vitalsCode: "SH-26-0001",
  inpatientId: "inp_seed_001",
  measuredAt: "2026-12-10T08:30:00Z",
  recordedAt: "2026-12-10T08:31:00Z",
  recordedByStaffId: "usr_nurse_001",
  pulseRate: 138,
  temperature: 38.4,
  systolicBp: 128,
  diastolicBp: 82,
  respiratoryRate: 24,
  spo2: 88,
  consciousnessLevel: "A",
  supplementalOxygen: true,
  completeness: "COMPLETE",
  missingParameters: [],
  voided: false,
  voidedAt: null,
  voidedByStaffId: null,
  voidReason: null,
};

const SAMPLE_VITALS_VOIDED: VitalSignsResponse = {
  ...SAMPLE_VITALS_ACTIVE,
  vitalsId: "vit_000",
  vitalsCode: "SH-26-0000",
  measuredAt: "2026-12-10T07:00:00Z",
  voided: true,
  voidedAt: "2026-12-10T07:10:00Z",
  voidedByStaffId: "usr_nurse_001",
  voidReason: "Nhập nhầm giường bên cạnh",
};

const SAMPLE_CONTEXT: InpatientVitalsContextResponse = {
  ...SAMPLE_PATIENT,
  limits: [
    { parameter: "RESPIRATORY_RATE", unit: "lần/phút", min: 8, max: 60 },
    { parameter: "SPO2", unit: "%", min: 50, max: 100 },
    { parameter: "PULSE_RATE", unit: "lần/phút", min: 30, max: 250 },
    { parameter: "SYSTOLIC_BP", unit: "mmHg", min: 50, max: 260 },
    { parameter: "DIASTOLIC_BP", unit: "mmHg", min: 30, max: 160 },
    { parameter: "TEMPERATURE", unit: "°C", min: 30, max: 45 },
  ],
  latestVitals: SAMPLE_VITALS_ACTIVE,
};

const SAMPLE_ALERT: MedicalAlertResponse = {
  alertId: "alt_001",
  alertCode: "CB-26-0001",
  severity: "RED",
  status: "TRIGGERED",
  vitalsId: "vit_001",
  inpatientId: "inp_seed_001",
  patientCode: "BN-26-9001",
  patientName: "Nguyễn Văn An",
  department: "DEP_INPATIENT",
  location: "DEP_INPATIENT · 302 · Bed-302A",
  detectedAt: "2026-12-10T08:31:00Z",
  eventSequence: 17,
  acknowledgedAt: null,
  acknowledgedByStaffId: null,
  parameters: [
    { parameter: "SPO2", value: 88, level: "RED" },
    { parameter: "PULSE_RATE", value: 138, level: "RED" },
  ],
  sourceVoided: true,
};

describe("FE #34 Vital Signs & Alerts UI", () => {
  it("renders VitalChart with real SVG trend data and empty state without demo text", () => {
    const emptyHtml = renderToStaticMarkup(<VitalChart records={[]} />);
    expect(emptyHtml).toContain("Chưa có dữ liệu sinh hiệu hợp lệ để vẽ xu hướng");
    expect(emptyHtml).not.toContain("dữ liệu minh họa");

    const chartHtml = renderToStaticMarkup(
      <VitalChart records={[SAMPLE_VITALS_VOIDED, SAMPLE_VITALS_ACTIVE]} />,
    );
    expect(chartHtml).toContain("Xu hướng sinh hiệu gần nhất");
    expect(chartHtml).toContain("<circle");
    expect(chartHtml).toContain("SpO2: 88 %");
    for (const forbidden of FORBIDDEN_DEMO_STRINGS) {
      expect(chartHtml).not.toContain(forbidden);
    }

    const errorChartHtml = renderToStaticMarkup(
      <VitalChart
        records={[SAMPLE_VITALS_ACTIVE]}
        error="Không thể tải dữ liệu sinh hiệu của bệnh nhân."
        onRetry={() => {}}
      />,
    );
    expect(errorChartHtml).toContain(
      "Không thể tải dữ liệu sinh hiệu của bệnh nhân.",
    );
    expect(errorChartHtml).toContain("Thử tải lại");
    expect(errorChartHtml).not.toContain("<circle");
  });

  it("renders VitalEntrySection with BE limits, AVPU, O2 support, and no fake note field", () => {
    const html = renderToStaticMarkup(
      <VitalEntrySection
        patient={SAMPLE_PATIENT}
        context={SAMPLE_CONTEXT}
        canRecord
        submitting={false}
        suppressedParameters={["PULSE_RATE"]}
        onSubmit={vi.fn(async () => SAMPLE_VITALS_ACTIVE)}
      />,
    );

    expect(html).toContain("Nhập phiếu sinh hiệu");
    expect(html).toContain("Tự cập nhật giờ hiện tại");
    expect(html).toContain("Lấy giờ hiện tại");
    expect(html).toContain("Tri giác (AVPU)");
    expect(html).toContain("Đang thở oxy hỗ trợ");
    expect(html).toContain("chống trùng cảnh báo");
    expect(html).not.toContain("Nhập ghi chú điều dưỡng nếu có");
  });

  it("renders VitalHistoryCard with includeVoided toggle, voided reasons, and Hủy phiếu button", () => {
    const html = renderToStaticMarkup(
      <VitalHistoryCard
        items={[SAMPLE_VITALS_ACTIVE, SAMPLE_VITALS_VOIDED]}
        meta={{
          page: 0,
          size: 10,
          totalElements: 2,
          totalPages: 1,
          hasNext: false,
          hasPrevious: false,
        }}
        loading={false}
        error={null}
        includeVoided
        canVoid
        onToggleIncludeVoided={() => {}}
        onPageChange={() => {}}
        onVoid={vi.fn(async () => {})}
      />,
    );

    expect(html).toContain("Hiển thị phiếu đã hủy");
    expect(html).toContain("SH-26-0001");
    expect(html).toContain("SH-26-0000");
    expect(html).toContain("Đã hủy");
    expect(html).toContain("Nhập nhầm giường bên cạnh");
    expect(html).toContain("Hủy phiếu");
    expect(html).toContain("Thở O2 hỗ trợ");
  });

  it("renders VitalAlertsPanel and VitalBanners with SSE status, sourceVoided badge, and acknowledge action", () => {
    const alertsHtml = renderToStaticMarkup(
      <VitalAlertsPanel
        alerts={[SAMPLE_ALERT]}
        loading={false}
        error={null}
        sseState="open"
        lastEventId="17"
        resyncing={false}
        acknowledgingId={null}
        onAcknowledge={vi.fn(async () => {})}
        onOpenPatient={() => {}}
        onRefresh={() => {}}
      />,
    );

    expect(alertsHtml).toContain("SSE: Trực tuyến");
    expect(alertsHtml).toContain("Event #17");
    expect(alertsHtml).toContain("CB-26-0001");
    expect(alertsHtml).toContain("CẢNH BÁO ĐỎ");
    expect(alertsHtml).toContain("Phiếu nguồn đã hủy");
    expect(alertsHtml).toContain("Xác nhận tiếp nhận");
    expect(alertsHtml).toContain("Xem sinh hiệu");

    const bannerHtml = renderToStaticMarkup(
      <VitalBanners
        banners={[SAMPLE_ALERT]}
        acknowledgingId={null}
        onOpenPatient={() => {}}
        onAcknowledge={vi.fn(async () => {})}
        onDismiss={() => {}}
      />,
    );

    expect(bannerHtml).toContain("NGUY HIỂM · ĐỎ");
    expect(bannerHtml).toContain("Nguyễn Văn An (BN-26-9001)");
    expect(bannerHtml).toContain("Phiếu sinh hiệu nguồn đã được hủy");
    expect(bannerHtml).toContain("z-[var(--z-sse-alert)]");
  });

  it("synthesizes selected patient from context when a newly admitted patient fires a RED alert before list refresh", () => {
    const newlyAdmittedContext: InpatientVitalsContextResponse = {
      inpatientId: "inp_new_999",
      patientCode: "BN-26-9999",
      patientFullName: "Trần Thị Mới Nhập",
      departmentCode: "DEP_EMERGENCY",
      roomNumber: "101",
      bedId: "Bed-101A",
      admittedAt: "2026-12-12T10:00:00Z",
      limits: [],
      latestVitals: null,
    };

    const resolved = resolveSelectedInpatient(
      [SAMPLE_PATIENT],
      "inp_new_999",
      newlyAdmittedContext,
    );
    expect(resolved).toMatchObject({
      inpatientId: "inp_new_999",
      patientCode: "BN-26-9999",
      patientFullName: "Trần Thị Mới Nhập",
    });
  });

  it("renders UnifiedInpatientWorkspace without any demo simulation panel or seed alerts", () => {
    const html = renderToStaticMarkup(
      <UnifiedInpatientWorkspace
        user={{
          id: "usr_nurse_001",
          name: "nurse_mary",
          role: "nurse",
          department: "DEP_INPATIENT",
        }}
      />,
    );

    expect(html).toContain("Theo dõi nội trú &amp; sinh hiệu");
    expect(html).toContain("Theo dõi sinh hiệu");
    expect(html).toContain("Cảnh báo");
    for (const forbidden of FORBIDDEN_DEMO_STRINGS) {
      expect(html).not.toContain(forbidden);
    }
  });
});
