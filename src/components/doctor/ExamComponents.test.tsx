import type { ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  createIdempotencyKey as createBarrelIdempotencyKey,
  encounterService,
} from "@/services"
import { createIdempotencyKey as createEncounterIdempotencyKey } from "@/services/encounterService"
import { createIdempotencyKey as createInpatientIdempotencyKey } from "@/services/inpatientCareService"
import type { AuthUser } from "@/components/layout/TopNav"
import type { ExaminationHealthRecordResponse } from "@/types/consultation"
import type { ParaclinicalOrderResponse } from "@/types/paraclinical"
import ClinicalExamPage from "./ClinicalExamPage"
import ClinicalOrderResultModal from "./ClinicalOrderResultModal"
import HistoricalEncounterDrawer from "./HistoricalEncounterDrawer"
import MedicalRecordAddendumModal from "./MedicalRecordAddendumModal"
import PatientHealthRecordPanel from "./PatientHealthRecordPanel"
import PatientQueue from "./PatientQueue"

vi.mock("react-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-dom")>()
  return {
    ...actual,
    createPortal: (node: ReactNode) => node,
  }
})

const DOCTOR_USER: AuthUser = {
  id: "NV-BS-01",
  name: "BS. Nguyễn Minh",
  role: "physician",
  department: "Phòng khám Ngoại trú",
}

const FORBIDDEN_MOCK_STRINGS = [
  "15 bệnh nhân",
  "CLINICAL_PATIENTS",
  "Nguyễn Thị Lan",
  "Trần Văn Hùng",
  "Lê Thị Hoa",
]

describe("Doctor EXAM workspace components", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("renders PatientQueue shell without hardcoded mock queue data", () => {
    const html = renderToStaticMarkup(
      <PatientQueue
        user={DOCTOR_USER}
        onLogout={() => {}}
        onOpenExam={() => {}}
        onOpenPrescription={() => {}}
        embedded
      />,
    )

    expect(html).toContain("Hàng đợi phòng khám")
    expect(html).toContain("Tất cả khoa được phân công")
    expect(html).toContain("DEP_OUTPATIENT")
    expect(html).toContain("DEP_EMERGENCY")
    for (const forbidden of FORBIDDEN_MOCK_STRINGS) {
      expect(html).not.toContain(forbidden)
    }
  })

  it("renders ClinicalExamPage prompt when no encounterId is active and uses zero mock ICD options", () => {
    const html = renderToStaticMarkup(
      <ClinicalExamPage
        user={DOCTOR_USER}
        onLogout={() => {}}
        encounterId={null}
        onBackToQueue={() => {}}
        onOpenPrescription={() => {}}
        embedded
      />,
    )

    expect(html).toContain("Chưa chọn lượt khám")
    expect(html).toContain("Về hàng đợi phòng khám")
    expect(html).not.toContain("J18.9")
  })

  it("renders PatientHealthRecordPanel with real allergies, chronic conditions, and medical history", () => {
    const hr: ExaminationHealthRecordResponse = {
      encounterId: "PK-26-0100",
      patientId: "BN-26-0010",
      healthRecordId: "HS-26-0010",
      allergies: [
        {
          allergyId: "DU-26-0001",
          activeIngredient: "Penicillin",
          severity: "ANAPHYLAXIS",
          manifestation: "Sốc phản vệ, khó thở",
          recordedDate: "2025-04-10",
        },
      ],
      medicalHistory: [
        {
          historyId: "TS-26-0001",
          icd10Code: "I10",
          conditionName: "Tăng huyết áp vô căn",
          diagnosisDate: "2024-01-12",
          description: "Theo dõi định kỳ",
          status: "ONGOING",
          chronicDisease: true,
        },
        {
          historyId: "TS-26-0002",
          icd10Code: null,
          conditionName: "Viêm dạ dày mạn",
          diagnosisDate: "2023-06-15",
          description: "Điều trị duy trì PPI",
          status: "ONGOING",
          chronicDisease: false,
        },
      ],
    }

    const html = renderToStaticMarkup(
      <PatientHealthRecordPanel
        healthRecord={hr}
        loading={false}
        error={null}
        onLookupEncounter={() => {}}
      />,
    )

    expect(html).toContain("Penicillin")
    expect(html).toContain("Sốc phản vệ")
    expect(html).toContain("I10")
    expect(html).toContain("Tăng huyết áp vô căn")
    expect(html).toContain("Viêm dạ dày mạn")
    expect(html).toContain("HS-26-0010")
  })

  it("renders MedicalRecordAddendumModal with backend length limits and idempotency notice", () => {
    vi.stubGlobal("document", { body: {} })
    const html = renderToStaticMarkup(
      <MedicalRecordAddendumModal
        patientName="Trần Thị B"
        encounterId="PK-26-0100"
        onClose={() => {}}
        onSave={async () => {}}
      />,
    )

    expect(html).toContain("Thêm phụ lục bệnh án")
    expect(html).toContain("PK-26-0100")
    expect(html).toContain("Phiếu khám gốc đã khóa")
    expect(html).toContain("/255 ký tự (tối thiểu 5)")
  })

  it("renders ClinicalOrderResultModal with real paraclinical details and acknowledge button", () => {
    vi.stubGlobal("document", { body: {} })
    const order: ParaclinicalOrderResponse = {
      orderId: "CLS-26-009",
      encounterId: "PK-26-0100",
      provisionalDiagnosis: "Viêm phổi cộng đồng",
      status: "COMPLETED",
      orderedAt: "2026-12-14T08:00:00Z",
      orderedByStaffId: "NV-BS-01",
      orderedByName: "BS. Minh",
      acknowledgedAt: null,
      acknowledgedByStaffId: null,
      details: [
        {
          detailId: "CTCLS-1",
          serviceCode: "XN-HH-01",
          serviceName: "Công thức máu toàn phần",
          serviceType: "LABORATORY",
          status: "COMPLETED",
          quantitativeResult: "WBC: 12.4 G/L [Cao]",
          qualitativeConclusion: "Bạch cầu tăng nhẹ",
          completedTime: "2026-12-14T08:20:00Z",
          technicianId: "NV-KTV-01",
          technicianName: "KTV. Lan",
          attachments: [
            {
              attachmentId: "ATT-1",
              fileName: "ket-qua-cbc.pdf",
              mimeType: "application/pdf",
              sizeBytes: 24500,
              uploadedAt: "2026-12-14T08:19:00Z",
            },
          ],
        },
      ],
    }

    const html = renderToStaticMarkup(
      <ClinicalOrderResultModal
        encounterId="PK-26-0100"
        order={order}
        patientName="Trần Thị B"
        patientId="BN-26-0010"
        onClose={() => {}}
        onAcknowledged={() => {}}
      />,
    )

    expect(html).toContain("CLS-26-009")
    expect(html).toContain("XN-HH-01")
    expect(html).toContain("WBC: 12.4 G/L [Cao]")
    expect(html).toContain("ket-qua-cbc.pdf")
    expect(html).toContain("Xác nhận đã xem kết quả")
  })

  it("shares a single createIdempotencyKey helper across barrel, encounterService, and inpatientCareService", () => {
    expect(createBarrelIdempotencyKey).toBe(createEncounterIdempotencyKey)
    expect(createBarrelIdempotencyKey).toBe(createInpatientIdempotencyKey)
    expect(encounterService).toBeDefined()
    expect(createBarrelIdempotencyKey("cls")).toMatch(/^[A-Za-z0-9_-]{16,64}$/)
  })

  it("supports refreshTrigger on PatientQueue and onRegisterSaveDraft on ClinicalExamPage", () => {
    const queueHtml = renderToStaticMarkup(
      <PatientQueue
        user={DOCTOR_USER}
        onLogout={() => {}}
        onOpenExam={() => {}}
        onOpenPrescription={() => {}}
        embedded
        refreshTrigger={2}
      />,
    )
    expect(queueHtml).toContain("Hàng đợi phòng khám")

    const examHtml = renderToStaticMarkup(
      <ClinicalExamPage
        user={DOCTOR_USER}
        onLogout={() => {}}
        encounterId={null}
        onBackToQueue={() => {}}
        onOpenPrescription={() => {}}
        embedded
        onRegisterSaveDraft={() => {}}
      />,
    )
    expect(examHtml).toContain("Chưa chọn lượt khám")
  })

  it("renders primary and secondary ICD-10 diagnoses in HistoricalEncounterDrawer", () => {
    vi.stubGlobal("document", { body: {} })
    const html = renderToStaticMarkup(
      <HistoricalEncounterDrawer
        examination={{
          encounterId: "PK-26-0200",
          status: "COMPLETED",
          editable: false,
          patient: {
            patientId: "BN-26-0001",
            fullName: "Nguyễn Văn An",
            age: 42,
            gender: "MALE",
          },
          queueNumber: 5,
          departmentCode: "DEP_OUTPATIENT",
          startedAt: "2026-12-28T08:00:00Z",
          chiefComplaint: "Ho, sốt",
          clinicalSymptoms: "Sốt 38.5C, ho có đờm",
          preliminaryDiagnosis: {
            icd10Code: "J06",
            diseaseName: "Nhiễm trùng đường hô hấp trên cấp",
          },
          secondaryPreliminaryDiagnoses: [
            { icd10Code: "I10", diseaseName: "Tăng huyết áp vô căn" },
          ],
          finalDiagnosis: {
            icd10Code: "J18",
            diseaseName: "Viêm phổi, tác nhân không xác định",
          },
          secondaryFinalDiagnoses: [
            { icd10Code: "I10", diseaseName: "Tăng huyết áp vô căn" },
            { icd10Code: "E11", diseaseName: "Đái tháo đường typ 2" },
          ],
        }}
        addenda={[]}
        orders={[]}
        onClose={() => {}}
        onRequestAddendum={() => {}}
      />,
    )

    expect(html).toContain("J18 - Viêm phổi, tác nhân không xác định")
    expect(html).toContain("Chẩn đoán xác định kèm theo")
    expect(html).toContain("I10")
    expect(html).toContain("Tăng huyết áp vô căn")
    expect(html).toContain("E11")
    expect(html).toContain("Đái tháo đường typ 2")
  })
})
