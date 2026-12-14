import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AuthContext, type AuthContextValue } from "@/contexts/authContext";
import NurseDashboardPage from "@/pages/dashboard/NurseDashboardPage";
import EmergencyArrivalBanner from "./EmergencyArrivalBanner";
import IntakeQueueBoard from "./IntakeQueueBoard";
import IntakeTriagePanel from "./IntakeTriagePanel";

const LEGACY_DEMO_STRINGS = [
  "hpms-intake-queue-v1",
  "Lê Hoàng Long",
  "Bắt đầu khám",
  "PK Tim mạch",
  "PK Hô hấp",
  "PK Nội tổng quát",
];

describe("Intake shared components", () => {
  it("renders binary IntakeTriagePanel routing without outpatient sub-clinic dropdown", () => {
    const html = renderToStaticMarkup(
      <IntakeTriagePanel
        value={{ complaint: "Đau đầu", acuity: "NON_EMERGENCY" }}
        errors={{}}
        onChange={() => {}}
      />,
    );

    expect(html).toContain("CẤP CỨU (EMERGENCY)");
    expect(html).toContain("KHÔNG CẤP CỨU (NON-EMERGENCY)");
    expect(html).toContain("Phòng khám Ngoại trú");
    expect(html).toContain("Ưu tiên 2");
    expect(html).not.toContain("<select");
    expect(html).not.toContain("PK Tim mạch");
    expect(html).not.toContain("PK Hô hấp");
  });

  it("renders role-aware IntakeQueueBoard without demo seeds", () => {
    const receptionistHtml = renderToStaticMarkup(
      <IntakeQueueBoard
        user={{
          id: "usr_rec_1",
          name: "receptionist_emma",
          role: "receptionist",
          department: "DEP_OUTPATIENT",
        }}
      />,
    );
    expect(receptionistHtml).toContain("Hàng đợi tiếp nhận");
    expect(receptionistHtml).toContain("+ Tiếp nhận nhanh");
    expect(receptionistHtml).toContain("Mất kết nối / Chờ đăng nhập");

    const nurseHtml = renderToStaticMarkup(
      <IntakeQueueBoard
        user={{
          id: "usr_nurse_1",
          name: "nurse_mary",
          role: "nurse",
          department: "DEP_EMERGENCY",
        }}
      />,
    );
    expect(nurseHtml).not.toContain("+ Tiếp nhận nhanh");

    const physicianHtml = renderToStaticMarkup(
      <IntakeQueueBoard
        user={{
          id: "usr_doc_1",
          name: "doctor_john",
          role: "physician",
          department: "DEP_OUTPATIENT",
        }}
      />,
    );
    expect(physicianHtml).not.toContain("+ Tiếp nhận nhanh");

    for (const forbidden of LEGACY_DEMO_STRINGS) {
      expect(receptionistHtml).not.toContain(forbidden);
      expect(nurseHtml).not.toContain(forbidden);
      expect(physicianHtml).not.toContain(forbidden);
    }
  });

  it("renders EmergencyArrivalBanner from controlled arrivals and stays empty when none", () => {
    const emptyHtml = renderToStaticMarkup(
      <EmergencyArrivalBanner arrivals={[]} />,
    );
    expect(emptyHtml).toBe("");

    const alertHtml = renderToStaticMarkup(
      <EmergencyArrivalBanner
        arrivals={[
          {
            encounterId: "PK-26-0100",
            patientId: "BN-26-0050",
            patientName: "Trần Văn Cấp Cứu",
            patientAge: 62,
            patientGender: "MALE",
            chiefComplaint: "Đau ngực dữ dội",
            priorityLevel: 1,
            queueNumber: 1,
            queueDate: "2026-12-10",
            departmentCode: "DEP_EMERGENCY",
            status: "WAITING",
            createdAt: "2026-12-10T08:00:00Z",
          },
        ]}
      />,
    );

    expect(alertHtml).toContain("Bệnh nhân CẤP CỨU mới (Ưu tiên 1)");
    expect(alertHtml).toContain("Trần Văn Cấp Cứu");
    expect(alertHtml).toContain("BN-26-0050");
    expect(alertHtml).toContain("Khoa Cấp cứu · STT #01");
  });

  it("supports controlled queueState with truncation notice and NurseDashboardPage single-stream wiring", () => {
    const html = renderToStaticMarkup(
      <IntakeQueueBoard
        user={{
          id: "usr_nurse_1",
          name: "nurse_mary",
          role: "nurse",
          department: "DEP_EMERGENCY",
        }}
        queueState={{
          items: [
            {
              encounterId: "PK-26-0100",
              patientId: "BN-26-0050",
              patientName: "Trần Văn Cấp Cứu",
              patientAge: 62,
              patientGender: "MALE",
              chiefComplaint: "Đau ngực dữ dội",
              priorityLevel: 1,
              queueNumber: 1,
              queueDate: "2026-12-10",
              departmentCode: "DEP_EMERGENCY",
              status: "WAITING",
              createdAt: "2026-12-10T08:00:00Z",
            },
          ],
          totalElements: 650,
          hasMore: true,
          loading: false,
          loadingMore: false,
          refreshing: false,
          error: "",
          connectionState: "open",
          recentCall: null,
          recentEmergencyArrivals: [],
          refresh: vi.fn(async () => {}),
          loadMore: vi.fn(async () => {}),
          upsertLocalItem: vi.fn(),
          dismissEmergencyArrival: vi.fn(),
          clearRecentCall: vi.fn(),
        }}
      />,
    );

    expect(html).toContain("Tất cả (650 đang chờ)");
    expect(html).toContain("Đang hiển thị 1 / 650 lượt chờ từ máy chủ");
    expect(html).toContain("Tải thêm lượt chờ");

    const authValue: AuthContextValue = {
      status: "authenticated",
      isAuthenticated: true,
      isLoading: false,
      user: {
        id: "usr_nurse_1",
        name: "nurse_mary",
        role: "nurse",
        department: "DEP_EMERGENCY",
      },
      claims: {
        sub: "usr_nurse_1",
        exp: Math.floor(Date.now() / 1000) + 900,
        token_type: "access",
        role: "NURSE",
      },
      mustChangePassword: false,
      completeAuthSession: vi.fn(() => null),
      refreshSession: vi.fn(async () => null),
      logout: vi.fn(async () => {}),
    };

    const nursePageHtml = renderToStaticMarkup(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={["/nurse"]}>
          <NurseDashboardPage initialWorkspace="intake" />
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(nursePageHtml).toContain("Hàng đợi tiếp nhận");
    expect(nursePageHtml).toContain("Không gian Điều dưỡng");
  });
});
