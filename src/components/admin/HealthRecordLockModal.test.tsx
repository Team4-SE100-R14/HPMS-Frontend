import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PatientHealthRecordPanel from "@/components/doctor/PatientHealthRecordPanel";
import type { ExaminationHealthRecordResponse } from "@/types/consultation";
import HealthRecordLockModal from "./HealthRecordLockModal";

vi.mock("react-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-dom")>();
  return {
    ...actual,
    createPortal: (node: ReactNode) => node,
  };
});

const SAMPLE_RECORD: ExaminationHealthRecordResponse = {
  encounterId: "PK-26-0001",
  patientId: "BN-26-0001",
  healthRecordId: "HSSK-26-0001",
  healthRecordStatus: "ACTIVE",
  healthRecordLockReason: null,
  bloodType: "O",
  rhFactor: "Rh+",
  allergies: [
    {
      allergyId: "DU-26-0001",
      activeIngredient: "Penicillin",
      severity: "SEVERE",
      manifestation: "Khó thở",
      recordedDate: "2026-11-01",
    },
  ],
  medicalHistory: [
    {
      historyId: "TS-26-0001",
      icd10Code: "I10",
      conditionName: "Tăng huyết áp",
      diagnosisDate: "2024-05-01",
      description: "Đang uống thuốc",
      status: "ONGOING",
      chronicDisease: true,
    },
  ],
};

describe("HealthRecordLockModal & Locked HealthRecord UI", () => {
  beforeEach(() => {
    vi.stubGlobal("document", { body: {} });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders HealthRecordLockModal with irreversible lock warning and reason input", () => {
    const html = renderToStaticMarkup(
      <HealthRecordLockModal
        patientCode="BN-26-0001"
        fullName="Nguyễn Văn An"
        healthRecordId="HSSK-26-0001"
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );

    expect(html).toContain("Khóa vĩnh viễn hồ sơ sức khỏe");
    expect(html).toContain("BN-26-0001");
    expect(html).toContain("HSSK-26-0001");
    expect(html).toContain("Nguyễn Văn An");
    expect(html).toContain("một chiều và không thể mở khóa lại");
    expect(html).toContain("Lý do khóa hồ sơ sức khỏe");
    expect(html).toContain("Xác nhận khóa hồ sơ");
  });

  it("switches PatientHealthRecordPanel to read-only with lock reason when healthRecordStatus is LOCKED", () => {
    const lockedHtml = renderToStaticMarkup(
      <PatientHealthRecordPanel
        healthRecord={{
          ...SAMPLE_RECORD,
          healthRecordStatus: "LOCKED",
          healthRecordLockReason: "Đóng hồ sơ lưu trữ",
        }}
        loading={false}
        error={null}
        editable={true}
        onLookupEncounter={vi.fn()}
      />,
    );

    expect(lockedHtml).toContain("Đã khóa");
    expect(lockedHtml).toContain("Đóng hồ sơ lưu trữ");
    expect(lockedHtml).toContain("O Rh+");
    expect(lockedHtml).toContain("Penicillin");
    expect(lockedHtml).toContain("Tăng huyết áp");
    expect(lockedHtml).not.toContain("Cập nhật nhóm máu");
    expect(lockedHtml).not.toContain("Ghi dị ứng");
    expect(lockedHtml).not.toContain("Ngưng áp dụng");
    expect(lockedHtml).not.toContain("Ghi tiền sử bệnh");
    expect(lockedHtml).not.toContain("Cập nhật");

    const activeHtml = renderToStaticMarkup(
      <PatientHealthRecordPanel
        healthRecord={{ ...SAMPLE_RECORD, bloodType: null, rhFactor: null }}
        loading={false}
        error={null}
        editable={true}
        onLookupEncounter={vi.fn()}
      />,
    );

    expect(activeHtml).toContain("Chưa ghi nhận");
    expect(activeHtml).toContain("Cập nhật nhóm máu");
    expect(activeHtml).toContain("Ghi dị ứng");
    expect(activeHtml).toContain("Ngưng áp dụng");
    expect(activeHtml).toContain("Ghi tiền sử bệnh");
    expect(activeHtml).toContain("Cập nhật");
  });
});
