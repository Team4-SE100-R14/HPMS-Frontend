import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { AuthUser } from "@/components/layout/TopNav";
import type {
  PrescriptionResponse,
  SafetyCheckResponse,
} from "@/types/prescription";
import PrescriptionPrintSheet from "./PrescriptionPrintSheet";
import PrescriptionWorkspace, {
  ModalActions,
  SafetyPanel,
} from "./PrescriptionWorkspace";

vi.mock("react-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-dom")>();
  return {
    ...actual,
    createPortal: (node: ReactNode) => node,
  };
});

const DOCTOR_USER: AuthUser = {
  id: "usr_doctor_001",
  name: "Dr. Johnathan Doe",
  role: "physician",
  department: "Phòng khám Ngoại trú",
};

const FORBIDDEN_MOCK_STRINGS = [
  "DT-26-0087",
  "DT-26-0088",
  "seedLines",
  "Điều khiển demo",
  "Thử sửa đơn đã khóa",
  "BN-2026-0901",
  "rxcheck.dev (dịch vụ ngoài)",
  "BS. Trần Minh Khoa",
];

describe("PrescriptionWorkspace & SafetyPanel", () => {
  it("renders PrescriptionWorkspace without hardcoded mock prescriptions or demo controls", () => {
    const html = renderToStaticMarkup(
      <PrescriptionWorkspace
        user={DOCTOR_USER}
        onLogout={() => {}}
        encounterId="PK-26-0100"
        onOpenExam={() => {}}
        onBackToQueue={() => {}}
        embedded
      />,
    );

    expect(html).toContain("Kê đơn:");
    expect(html).toContain("PK-26-0100");
    for (const forbidden of FORBIDDEN_MOCK_STRINGS) {
      expect(html).not.toContain(forbidden);
    }
  });

  it("reports RxCheck failure / circuit breaker explicitly as unverified instead of simulating safe result", () => {
    const unverifiedCheck: SafetyCheckResponse = {
      checkId: "KQAT-26-0099",
      prescriptionId: "DT-26-0105",
      evaluationDateTime: "2026-12-16T10:30:00Z",
      systemDecision: "ALLOW",
      canProceed: true,
      stale: false,
      clinicalJustification: null,
      allergyCheckResult: "PASSED",
      allergySeverity: null,
      ddiCheckResult: "UNVERIFIED",
      ddiSeverity: null,
      interactionSource: "internal / cache",
      warnings: [
        {
          warningType: "INTERACTION_UNVERIFIED",
          severity: "INFO",
          title: "Chưa xác minh tương tác: Warfarin + Paracetamol",
          message:
            "Không tra cứu được tương tác giữa Warfarin và Paracetamol từ RxCheck.",
        },
      ],
      allergyConflicts: [],
      ddiConflicts: [],
    };

    const html = renderToStaticMarkup(
      <SafetyPanel
        loading={false}
        error=""
        safetyCheck={unverifiedCheck}
        stale={false}
        hasUnverified
        unverifiedWarnings={unverifiedCheck.warnings}
        prescriptionStatus="DRAFT"
        onRetry={() => {}}
        canRetry
      />,
    );

    expect(html).toContain(
      "Không kiểm tra được tương tác thuốc với dịch vụ RxCheck",
    );
    expect(html).toContain("Chưa xác minh tương tác: Warfarin + Paracetamol");
    expect(html).not.toContain("Không phát hiện tương tác thuốc.");
    expect(html.toLowerCase()).not.toContain("circuit breaker");
    expect(html.toLowerCase()).not.toContain("(cache)");
  });

  it("renders blocking allergy/DDI conflicts and stale banner cleanly", () => {
    const blockCheck: SafetyCheckResponse = {
      checkId: "KQAT-26-0100",
      prescriptionId: "DT-26-0105",
      evaluationDateTime: "2026-12-16T10:35:00Z",
      systemDecision: "BLOCK",
      canProceed: false,
      stale: true,
      clinicalJustification: null,
      allergyCheckResult: "CONFLICT",
      allergySeverity: "ANAPHYLAXIS",
      ddiCheckResult: "CONFLICT",
      ddiSeverity: "SEVERE",
      interactionSource: "rxcheck / external",
      warnings: [],
      allergyConflicts: [
        {
          activeIngredient: "Amoxicillin",
          severity: "ANAPHYLAXIS",
          clinicalManifestation: "Sốc phản vệ",
          explanation: "Bệnh nhân có tiền sử dị ứng nặng với Amoxicillin",
        },
      ],
      ddiConflicts: [
        {
          ingredientA: "Warfarin",
          ingredientB: "Aspirin",
          severity: "SEVERE",
          description: "Tăng nguy cơ xuất huyết nghiêm trọng",
          source: "rxcheck / external",
        },
      ],
    };

    const html = renderToStaticMarkup(
      <SafetyPanel
        loading={false}
        error=""
        safetyCheck={blockCheck}
        stale
        hasUnverified={false}
        unverifiedWarnings={[]}
        prescriptionStatus="DRAFT"
        onRetry={() => {}}
        canRetry
      />,
    );

    expect(html).toContain("Đơn nháp đã thay đổi sau lần kiểm tra gần nhất");
    expect(html).toContain("Trùng hoạt chất dị ứng: Amoxicillin");
    expect(html).toContain("Warfarin + Aspirin");
    expect(html).toContain("Nghiêm trọng");
  });

  it("renders PrescriptionPrintSheet with real locked prescription data for print/PDF export", () => {
    const prescription: PrescriptionResponse = {
      prescriptionId: "DT-26-0105",
      prescriptionCode: "DT-26-0105",
      status: "LOCKED",
      prescribedAt: "2026-12-16T09:15:00Z",
      doctor: { staffId: "stf_doctor_001", fullName: "Dr. Johnathan Doe" },
      doctorInstructions: "Uống nhiều nước, tái khám sau 5 ngày.",
      replacesPrescriptionId: null,
      replacementReason: null,
      lines: [
        {
          detailId: "CTDT-DT-26-0105-0001",
          medication: {
            medicationId: "TH-0001",
            medicationCode: "MED-PARA-500",
            commercialName: "Panadol Extra",
            activeIngredient: "Paracetamol",
            dosageStrength: "500mg",
            unitOfMeasure: "viên",
            dosageForm: "Viên nén",
          },
          quantity: 10,
          dosageInstructions: "1 viên/lần",
          administrationRoute: "Đường uống",
          usageFrequency: "Sáng 1 viên, tối 1 viên",
          durationDays: 5,
        },
      ],
    };

    const html = renderToStaticMarkup(
      <PrescriptionPrintSheet
        prescription={prescription}
        encounterId="PK-26-0100"
        patient={{
          id: "BN-26-0001",
          name: "Nguyễn Văn Bình",
          age: 42,
          gender: "Nam",
          allergy: "Penicillin (Nghiêm trọng)",
        }}
        diagnosisText="J06.9 - Nhiễm trùng hô hấp trên cấp"
        safetyCheck={{
          checkId: "KQAT-26-0105",
          prescriptionId: "DT-26-0105",
          evaluationDateTime: "2026-12-16T09:16:00Z",
          systemDecision: "ALLOW",
          canProceed: true,
          stale: false,
          clinicalJustification: null,
          allergyCheckResult: "PASSED",
          allergySeverity: null,
          ddiCheckResult: "PASSED",
          ddiSeverity: null,
          interactionSource: "internal / cache",
          warnings: [],
          allergyConflicts: [],
          ddiConflicts: [],
        }}
      />,
    );

    expect(html).toContain("ĐƠN THUỐC ĐIỆN TỬ");
    expect(html).toContain("DT-26-0105");
    expect(html).toContain("PK-26-0100");
    expect(html).toContain("Nguyễn Văn Bình");
    expect(html).toContain("BN-26-0001");
    expect(html).toContain("J06.9 - Nhiễm trùng hô hấp trên cấp");
    expect(html).toContain("Panadol Extra");
    expect(html).toContain("10 viên");
    expect(html).toContain("Thời gian: 5 ngày");
    expect(html).toContain("Uống nhiều nước, tái khám sau 5 ngày.");
    expect(html).toContain("KQAT-26-0105");
    expect(html).toContain("Cho phép");
    expect(html).toContain("Đạt");
    expect(html).not.toContain("Quyết định: ALLOW");
    expect(html).not.toContain("Dị ứng: PASSED");
    expect(html).toContain("Ngày 16 tháng 12 năm 2026");
    expect(html).toContain("Dr. Johnathan Doe");
    expect(html).not.toContain("BẢN NHÁP");
  });

  it("warns in PrescriptionPrintSheet when safety check is stale instead of printing old decision", () => {
    const draftPrescription: PrescriptionResponse = {
      prescriptionId: "DT-26-0106",
      prescriptionCode: "DT-26-0106",
      status: "DRAFT",
      prescribedAt: "2026-12-16T09:15:00Z",
      doctor: { staffId: "stf_doctor_001", fullName: "Dr. Johnathan Doe" },
      doctorInstructions: null,
      replacesPrescriptionId: null,
      replacementReason: null,
      lines: [
        {
          detailId: "CTDT-DT-26-0106-0001",
          medication: {
            medicationId: "TH-0002",
            medicationCode: "MED-WARF-5",
            commercialName: "Coumadin 5mg",
            activeIngredient: "Warfarin",
            dosageStrength: "5mg",
            unitOfMeasure: "viên",
            dosageForm: "Viên nén",
          },
          quantity: 10,
          dosageInstructions: "1 viên/lần",
          administrationRoute: "Đường uống",
          usageFrequency: "Tối 1 viên",
          durationDays: 10,
        },
      ],
    };

    const html = renderToStaticMarkup(
      <PrescriptionPrintSheet
        prescription={draftPrescription}
        encounterId="PK-26-0100"
        patient={{
          id: "BN-26-0001",
          name: "Nguyễn Văn Bình",
          age: 42,
          gender: "Nam",
        }}
        safetyStale
        safetyCheck={{
          checkId: "KQAT-26-0106",
          prescriptionId: "DT-26-0106",
          evaluationDateTime: "2026-12-16T09:16:00Z",
          systemDecision: "ALLOW",
          canProceed: true,
          stale: true,
          clinicalJustification: null,
          allergyCheckResult: "PASSED",
          allergySeverity: null,
          ddiCheckResult: "PASSED",
          ddiSeverity: null,
          interactionSource: "internal / cache",
          warnings: [],
          allergyConflicts: [],
          ddiConflicts: [],
        }}
      />,
    );

    expect(html).toContain("kết quả trước đó đã lỗi thời");
    expect(html).toContain("KQAT-26-0106");
    expect(html).not.toContain("Quyết định:");
    expect(html).not.toContain("ALLOW");
    expect(html).not.toContain("PASSED");
  });

  it("renders legacy CONFLICT snapshot fallback warnings instead of green safe banners", () => {
    const legacyConflictCheck: SafetyCheckResponse = {
      checkId: "KQAT-26-0107",
      prescriptionId: "DT-26-0107",
      evaluationDateTime: "2026-12-16T10:40:00Z",
      systemDecision: "BLOCK",
      canProceed: false,
      stale: false,
      clinicalJustification: null,
      allergyCheckResult: "CONFLICT",
      allergySeverity: "SEVERE",
      ddiCheckResult: "CONFLICT",
      ddiSeverity: "MODERATE",
      interactionSource: "internal / cache",
      warnings: [
        {
          warningType: "ALLERGY",
          severity: "SEVERE",
          title: "Xung đột dị ứng lịch sử",
          message: "Bệnh nhân có tiền sử dị ứng hoạt chất trong đơn.",
        },
        {
          warningType: "INTERACTION",
          severity: "MODERATE",
          title: "Tương tác thuốc lịch sử",
          message: "Hai thuốc trong đơn có tương tác cần lưu ý.",
        },
      ],
      allergyConflicts: [],
      ddiConflicts: [],
    };

    const html = renderToStaticMarkup(
      <SafetyPanel
        loading={false}
        error=""
        safetyCheck={legacyConflictCheck}
        stale={false}
        hasUnverified={false}
        unverifiedWarnings={[]}
        prescriptionStatus="DRAFT"
        onRetry={() => {}}
        canRetry
      />,
    );

    expect(html).toContain("Xung đột dị ứng lịch sử");
    expect(html).toContain("Tương tác thuốc lịch sử");
    expect(html).not.toContain("Không phát hiện trùng tiền sử dị ứng.");
    expect(html).not.toContain("Không phát hiện tương tác thuốc.");
  });

  it("renders reopen justification button on SafetyPanel when WARNING requires justification", () => {
    const warningCheck: SafetyCheckResponse = {
      checkId: "KQAT-26-0108",
      prescriptionId: "DT-26-0108",
      evaluationDateTime: "2026-12-16T10:45:00Z",
      systemDecision: "WARNING",
      canProceed: false,
      stale: false,
      clinicalJustification: null,
      allergyCheckResult: "PASSED",
      allergySeverity: null,
      ddiCheckResult: "CONFLICT",
      ddiSeverity: "MODERATE",
      interactionSource: "rxcheck / external",
      warnings: [],
      allergyConflicts: [],
      ddiConflicts: [
        {
          ingredientA: "Amlodipine",
          ingredientB: "Simvastatin",
          severity: "MODERATE",
          description: "Tăng nguy cơ đau cơ",
          source: "rxcheck / external",
        },
      ],
    };

    const html = renderToStaticMarkup(
      <SafetyPanel
        loading={false}
        error=""
        safetyCheck={warningCheck}
        stale={false}
        hasUnverified={false}
        unverifiedWarnings={[]}
        prescriptionStatus="DRAFT"
        onRetry={() => {}}
        canRetry
        canJustify
        onOpenJustification={() => {}}
      />,
    );

    expect(html).toContain("Cần nhập lý do chuyên môn để tiếp tục khóa đơn");
    expect(html).toContain("Nhập lý do chuyên môn");
  });

  it("keeps cancel button enabled in ModalActions when confirm is disabled by validation", () => {
    const html = renderToStaticMarkup(
      <ModalActions
        cancel="Quay lại"
        confirm="Ghi nhận lý do"
        disabled
        cancelDisabled={false}
        onCancel={() => {}}
        onConfirm={() => {}}
      />,
    );

    const buttons = [...html.matchAll(/<button[^>]*>.*?<\/button>/g)].map(
      (match) => match[0],
    );
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toContain("Quay lại");
    expect(buttons[0]).not.toMatch(/\sdisabled(?:=""|\s|>)/);
    expect(buttons[1]).toContain("Ghi nhận lý do");
    expect(buttons[1]).toMatch(/\sdisabled(?:=""|\s|>)/);
  });
});

