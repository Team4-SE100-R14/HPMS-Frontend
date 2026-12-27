import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import EncounterDetailModal from "@/components/patient/EncounterDetailModal";
import ParaclinicalResultDetailModal from "@/components/patient/ParaclinicalResultDetailModal";
import PatientProfileCard from "@/components/patient/PatientProfileCard";
import { AuthContext, type AuthContextValue } from "@/contexts/authContext";
import type { PatientProfileResponse } from "@/types/patient";
import PatientDashboardPage from "./PatientDashboardPage";

vi.mock("react-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-dom")>();
  return {
    ...actual,
    createPortal: (node: ReactNode) => node,
  };
});

vi.mock("@/components/ui/Modal", () => ({
  Modal: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  ModalShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

const FORBIDDEN_SAMPLE_STRINGS = [
  "HSSK-26-0001",
  "Nguyễn Văn An",
  "BN-26-0001",
  "Penicillin",
  "Aspirin",
  "PK-26-0128",
  "NT-26-0041",
  "Amlodipine",
  "CLS-26-01",
  "079xxxxxx123",
  "090xxxx567",
  "15/08/1985",
];

function renderDashboard(tab?: string): string {
  const authValue: AuthContextValue = {
    status: "authenticated",
    isAuthenticated: true,
    isLoading: false,
    user: {
      id: "PAT-REAL-99",
      name: "Trần Thị B",
      role: "patient",
    },
    claims: {
      sub: "PAT-REAL-99",
      exp: Math.floor(Date.now() / 1000) + 900,
      token_type: "access",
      role: "PATIENT",
    },
    mustChangePassword: false,
    completeAuthSession: vi.fn(() => null),
    refreshSession: vi.fn(async () => null),
    logout: vi.fn(async () => {}),
  };

  const initialEntry = tab ? `/patient?tab=${tab}` : "/patient";
  return renderToStaticMarkup(
    <AuthContext.Provider value={authValue}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <PatientDashboardPage />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe("PatientDashboardPage", () => {
  it("renders authenticated patient identity from session and hides all sample medical data", () => {
    const html = renderDashboard();

    expect(html).toContain("Trần Thị B");
    expect(html).toContain("PAT-REAL-99");
    expect(html).toContain("Đang tải...");
    expect(html).not.toContain("Chưa đồng bộ");

    for (const sample of FORBIDDEN_SAMPLE_STRINGS) {
      expect(html).not.toContain(sample);
    }
  });

  it.each(["outpatient", "inpatient", "medications", "results"] as const)(
    "hides sample clinical records on tab %s",
    (tab) => {
      const html = renderDashboard(tab);

      expect(html).toContain("Trần Thị B");
      expect(html).toContain("PAT-REAL-99");

      for (const sample of FORBIDDEN_SAMPLE_STRINGS) {
        expect(html).not.toContain(sample);
      }
    },
  );
});

describe("PatientProfileCard", () => {
  const realProfile: PatientProfileResponse = {
    patientCode: "BN-26-0999",
    healthRecordId: "HSSK-26-0999",
    fullName: "Phạm Thị Hồng",
    dateOfBirth: "1991-03-18",
    gender: "FEMALE",
    address: "123 Lê Lợi, TP.HCM",
    citizenIdMasked: "079******999",
    phoneNumberMasked: "098****111",
    emergencyContact: {
      name: "Phạm Văn Hải",
      phoneMasked: "091****222",
    },
    healthInsuranceNumber: "SV4791234567001",
    registrationDate: "2026-02-01",
    allergies: [
      {
        activeIngredient: "Cefuroxime",
        severity: "MODERATE",
        manifestation: "Nổi mề đay",
        recordedDate: "2026-03-01",
      },
    ],
    medicalHistory: [
      {
        icd10Code: "I10",
        conditionName: "Tăng huyết áp vô căn",
        diagnosisDate: "2025-06-15",
        status: "ONGOING",
        chronicDisease: true,
      },
    ],
  };

  it("renders masked profile data, allergies, and chronic conditions when unmasked values are hidden", () => {
    const html = renderToStaticMarkup(
      <PatientProfileCard
        profile={realProfile}
        fallbackName="Phạm Thị Hồng"
        fallbackId="BN-26-0999"
        loading={false}
        error=""
        onRetry={vi.fn()}
        revealedValues={null}
        unmasking={false}
        unmaskError=""
        onRevealPii={vi.fn()}
        onHidePii={vi.fn()}
      />,
    );

    expect(html).toContain("BN-26-0999");
    expect(html).toContain("HSSK-26-0999");
    expect(html).toContain("079******999");
    expect(html).toContain("098****111");
    expect(html).toContain("091****222");
    expect(html).toContain("Cefuroxime");
    expect(html).toContain("I10");
    expect(html).toContain("Hiện CCCD");
    expect(html).toContain("Nhóm máu &amp; Yếu tố Rh");
    expect(html).toContain("Chưa ghi nhận");
  });

  it("displays blood type and Rh factor in read-only mode when recorded", () => {
    const html = renderToStaticMarkup(
      <PatientProfileCard
        profile={{ ...realProfile, bloodType: "AB", rhFactor: "Rh-" }}
        fallbackName="Phạm Thị Hồng"
        fallbackId="BN-26-0999"
        loading={false}
        error=""
        onRetry={vi.fn()}
        revealedValues={null}
        unmasking={false}
        unmaskError=""
        onRevealPii={vi.fn()}
        onHidePii={vi.fn()}
      />,
    );

    expect(html).toContain("Nhóm máu &amp; Yếu tố Rh");
    expect(html).toContain("AB Rh-");
  });

  it("renders avatar image, avatar upload trigger, and profile edit button when self-service updates are enabled", () => {
    const html = renderToStaticMarkup(
      <PatientProfileCard
        profile={{
          ...realProfile,
          avatarUrl: "https://s3.example/patient-avatar.png",
        }}
        fallbackName="Phạm Thị Hồng"
        fallbackId="BN-26-0999"
        loading={false}
        error=""
        onRetry={vi.fn()}
        revealedValues={null}
        unmasking={false}
        unmaskError=""
        onRevealPii={vi.fn()}
        onHidePii={vi.fn()}
        onProfileUpdated={vi.fn()}
      />,
    );

    expect(html).toContain("https://s3.example/patient-avatar.png");
    expect(html).toContain("Đổi ảnh đại diện");
    expect(html).toContain("Chỉnh sửa thông tin");
  });

  it("renders unmasked PII values and toggle-hide button once revealed", () => {
    const html = renderToStaticMarkup(
      <PatientProfileCard
        profile={realProfile}
        fallbackName="Phạm Thị Hồng"
        fallbackId="BN-26-0999"
        loading={false}
        error=""
        onRetry={vi.fn()}
        revealedValues={{
          CITIZEN_ID: "079191009999",
          PHONE_NUMBER: "0981111111",
          EMERGENCY_CONTACT_PHONE: "0912222222",
        }}
        unmasking={false}
        unmaskError=""
        onRevealPii={vi.fn()}
        onHidePii={vi.fn()}
      />,
    );

    expect(html).toContain("079191009999");
    expect(html).toContain("0981111111");
    expect(html).toContain("0912222222");
    expect(html).toContain("Ẩn thông tin nhạy cảm");
  });

  it("renders error, retry action, unmask error, and empty clinical arrays cleanly", () => {
    const html = renderToStaticMarkup(
      <PatientProfileCard
        profile={{
          ...realProfile,
          allergies: [],
          medicalHistory: [],
        }}
        fallbackName="Phạm Thị Hồng"
        fallbackId="BN-26-0999"
        loading={false}
        error="Tài khoản chưa liên kết hồ sơ"
        onRetry={vi.fn()}
        revealedValues={null}
        unmasking={false}
        unmaskError="Không thể giải mã số điện thoại"
        onRevealPii={vi.fn()}
        onHidePii={vi.fn()}
      />,
    );

    expect(html).toContain("Tài khoản chưa liên kết hồ sơ");
    expect(html).toContain("Thử lại");
    expect(html).toContain("Không thể giải mã số điện thoại");
    expect(html).toContain("Chưa ghi nhận tiền sử dị ứng thuốc.");
    expect(html).toContain("Chưa ghi nhận tiền sử bệnh lý.");
  });
});

describe("EncounterDetailModal & ParaclinicalResultDetailModal", () => {
  it("renders encounter detail with prescriptions, doctor instructions, and paraclinical attachments", () => {
    const html = renderToStaticMarkup(
      <EncounterDetailModal
        encounterId="PK-26-0888"
        detail={{
          encounterId: "PK-26-0888",
          examDate: "2026-12-10",
          completedAt: "2026-12-10T09:15:00Z",
          status: "COMPLETED",
          doctor: {
            fullName: "BS. Trần Văn Hùng",
            departmentName: "Nội tổng hợp",
          },
          diagnosis: {
            icd10Code: "J06.9",
            diseaseName: "Nhiễm trùng hô hấp cấp",
          },
          conclusion: "Theo dõi hạ sốt và uống đủ nước.",
          doctorInstructions: "Tái khám sau 5 ngày nếu còn sốt.",
          prescriptions: [
            {
              prescriptionCode: "DT-26-0888",
              prescribedAt: "2026-12-10T09:10:00Z",
              medicines: [
                {
                  medicationName: "Paracetamol",
                  activeIngredient: "Acetaminophen",
                  strength: "500mg",
                  quantity: 10,
                  unit: "Viên",
                  usageFrequency: "2 lần/ngày",
                  dosageInstructions: "Uống sau ăn",
                  administrationRoute: "Uống",
                  durationDays: 5,
                },
              ],
            },
          ],
          paraclinicalResults: [
            {
              detailId: "CT-26-001",
              serviceName: "X-Quang ngực thẳng",
              serviceType: "IMAGING",
              completedAt: "2026-12-10T08:45:00Z",
              quantitativeResult: null,
              qualitativeConclusion: "Phổi sáng, không tổn thương",
              attachments: [
                {
                  attachmentId: "ATT-1",
                  fileName: "chest-xray.png",
                  mimeType: "image/png",
                  sizeBytes: 204800,
                },
              ],
            },
          ],
        }}
        loading={false}
        error=""
        downloadingAttachmentId={null}
        downloadError=""
        onRetry={vi.fn()}
        onClose={vi.fn()}
        onDownloadAttachment={vi.fn()}
      />,
    );

    expect(html).toContain("PK-26-0888");
    expect(html).toContain("BS. Trần Văn Hùng");
    expect(html).toContain("J06.9");
    expect(html).toContain("DT-26-0888");
    expect(html).toContain("Paracetamol (500mg)");
    expect(html).toContain("X-Quang ngực thẳng");
    expect(html).toContain("chest-xray.png");
  });

  it("renders paraclinical result detail modal and download error banner", () => {
    const html = renderToStaticMarkup(
      <ParaclinicalResultDetailModal
        detailId="CT-26-002"
        detail={{
          detailId: "CT-26-002",
          orderId: "CLS-26-002",
          serviceName: "Tổng phân tích tế bào máu",
          serviceType: "LABORATORY",
          completedAt: "2026-12-11T04:00:00Z",
          status: "COMPLETED",
          encounterId: "PK-26-0888",
          orderedBy: "BS. Trần Văn Hùng",
          quantitativeResult: "WBC 7.2 G/L, RBC 4.8 T/L",
          qualitativeConclusion: "Trong giới hạn bình thường",
          attachments: [
            {
              attachmentId: "ATT-2",
              fileName: "cbc-report.pdf",
              mimeType: "application/pdf",
              sizeBytes: 102400,
            },
          ],
        }}
        loading={false}
        error=""
        downloadingAttachmentId={null}
        downloadError="Liên kết tải tệp không hợp lệ."
        onRetry={vi.fn()}
        onClose={vi.fn()}
        onDownloadAttachment={vi.fn()}
      />,
    );

    expect(html).toContain("Tổng phân tích tế bào máu");
    expect(html).toContain("WBC 7.2 G/L");
    expect(html).toContain("cbc-report.pdf");
    expect(html).toContain("Liên kết tải tệp không hợp lệ.");
  });
});
