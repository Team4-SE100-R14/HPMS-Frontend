import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { ParaclinicalResultView } from "@/components/clinical/ParaclinicalResultView";
import { AuthContext, type AuthContextValue } from "@/contexts/authContext";
import { buildQuantitativeMetricsResult } from "@/services/paraclinicalService";
import {
  evaluateMetricFlag,
  getMetricTemplatesForService,
} from "@/utils/paraclinicalCatalog";
import ParaclinicalTechPage from "./ParaclinicalTechPage";

const FORBIDDEN_DEMO_STRINGS = [
  "KetQua_Mau_NguyenVanA.pdf",
  "CLS-26-1020",
  "KTV. Phạm Minh Tuấn",
  "Lưu nháp",
];

describe("ParaclinicalTechPage & ParaclinicalResultView", () => {
  it("renders real technician worklist shell without demo fixtures", () => {
    const authValue: AuthContextValue = {
      status: "authenticated",
      isAuthenticated: true,
      isLoading: false,
      user: {
        id: "usr_technician_001",
        name: "tech_alex",
        role: "paraclinical_tech",
        department: "DEP_LABORATORY",
      },
      claims: {
        sub: "usr_technician_001",
        exp: Math.floor(Date.now() / 1000) + 900,
        token_type: "access",
        role: "PARACLINICAL_TECHNICIAN",
      },
      mustChangePassword: false,
      completeAuthSession: vi.fn(() => null),
      refreshSession: vi.fn(async () => null),
      logout: vi.fn(async () => {}),
    };

    const html = renderToStaticMarkup(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={["/paraclinical"]}>
          <ParaclinicalTechPage />
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(html).toContain("Danh sách Hàng đợi Cận lâm sàng");
    expect(html).toContain("Khoa Xét nghiệm");
    expect(html).toContain("Khoa Chẩn đoán hình ảnh");
    expect(html).toContain("tech_alex");

    for (const sample of FORBIDDEN_DEMO_STRINGS) {
      expect(html).not.toContain(sample);
    }
  });

  it("renders result entry, S3 attachment uploader, and attachment download action", () => {
    const html = renderToStaticMarkup(
      <ParaclinicalResultView
        onBack={() => {}}
        onDetailChange={() => {}}
        active={{
          orderId: "CLS-26-0010",
          orderStatus: "PROCESSING",
          worklistItem: {
            detailId: "CTCLS-26-0010",
            orderId: "CLS-26-0010",
            serviceCode: "XN-CBC",
            serviceName: "Công thức máu toàn phần (CBC)",
            serviceType: "LABORATORY",
            status: "PROCESSING",
            patientId: "BN-26-0004",
            patientName: "Nguyen Kiem Thu Hai",
            provisionalDiagnosis: "Sốt chưa rõ nguyên nhân",
            orderedByName: "BS. Johnathan Doe",
            orderedAt: "2026-12-08T07:30:00Z",
          },
          detail: {
            detailId: "CTCLS-26-0010",
            serviceCode: "XN-CBC",
            serviceName: "Công thức máu toàn phần (CBC)",
            serviceType: "LABORATORY",
            status: "PROCESSING",
            technicianId: "NV-26-003",
            technicianName: "Alexander Chen",
            attachments: [
              {
                attachmentId: "att_1",
                fileName: "cbc_result.pdf",
                mimeType: "application/pdf",
                sizeBytes: 2048,
                uploadedAt: "2026-12-08T07:35:00Z",
              },
            ],
          },
        }}
      />,
    );

    expect(html).toContain("CLS-26-0010");
    expect(html).toContain("CTCLS-26-0010");
    expect(html).toContain("Nguyen Kiem Thu Hai (BN-26-0004)");
    expect(html).toContain("Đính kèm tệp kết quả (S3)");
    expect(html).toContain("cbc_result.pdf");
    expect(html).toContain("Xem / Tải");
    expect(html).toContain("Lưu &amp; Hoàn tất dịch vụ");

    for (const sample of FORBIDDEN_DEMO_STRINGS) {
      expect(html).not.toContain(sample);
    }

    // CBC quick-entry inputs must start empty ("Chưa nhập") without pre-filled normal defaults.
    expect(html).toContain("Chưa nhập");
    expect(html).not.toContain("Bình thường");
    expect(html).not.toContain('value="4.6"');
    expect(html).not.toContain('value="7.8"');
    expect(html).not.toContain('value="145"');
    expect(html).not.toContain('value="245"');
  });

  it("evaluates lab metric flags and inserts only valid entered metrics", () => {
    expect(evaluateMetricFlag("", 4.0, 5.8)).toBe("empty");
    expect(evaluateMetricFlag("   ", 4.0, 5.8)).toBe("empty");
    expect(evaluateMetricFlag("—", 4.0, 5.8)).toBe("empty");
    expect(evaluateMetricFlag("abc", 4.0, 5.8)).toBe("invalid");
    expect(evaluateMetricFlag("3.5", 4.0, 5.8)).toBe("low");
    expect(evaluateMetricFlag("6.2", 4.0, 5.8)).toBe("high");
    expect(evaluateMetricFlag("4.8", 4.0, 5.8)).toBe("normal");
    expect(evaluateMetricFlag("Âm tính")).toBe("qualitative");

    const cbcTemplates = getMetricTemplatesForService("XN-HH-01");
    expect(
      buildQuantitativeMetricsResult(cbcTemplates, { rbc: "—", wbc: "12.5" }),
    ).toEqual({
      text: "Bạch cầu (WBC): 12.5 G/L (Tham chiếu: 4.0 - 10.0) [Cao]",
      insertedCount: 1,
    });

    expect(
      buildQuantitativeMetricsResult(cbcTemplates, { rbc: "không rõ" }),
    ).toEqual({
      text: "",
      insertedCount: 0,
      invalidLabel: "Hồng cầu (RBC)",
    });

    const fluTemplates = getMetricTemplatesForService("XN-VS-01");
    const fluResult = buildQuantitativeMetricsResult(fluTemplates, {
      flu_a: "Âm tính",
    });
    expect(fluResult.insertedCount).toBe(1);
    expect(fluResult.text).toBe("Kháng nguyên Cúm A: Âm tính (Tham chiếu: Âm tính)");
    expect(fluResult.text).not.toContain("[Bình thường]");
  });
});
