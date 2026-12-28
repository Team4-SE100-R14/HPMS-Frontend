import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import AdmissionModal from "./AdmissionModal";
import AllocationDialog from "./AllocationDialog";
import BedBoardPage from "./BedBoardPage";
import BedCard from "./BedCard";
import DischargeModal from "./DischargeModal";
import InpatientRecordPage from "./InpatientRecordPage";
import TransferDialog from "./TransferDialog";
import WaitingList from "./WaitingList";

vi.mock("@/components/ui/Modal", () => ({
  Modal: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  ModalShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

const SAMPLE_CARD = {
  bedId: "BED-302-A",
  bedLabel: "P.302 - Giường A",
  bedStatus: "OCCUPIED" as const,
  cardStatus: "YELLOW" as const,
  inpatientId: "BA-26-0101",
  patientCode: "BN-26-0101",
  patientName: "Trần Thị Minh Châu",
  measuredAt: "2026-12-14T08:30:00Z",
  readings: [
    { parameter: "SPO2", value: "93", level: "YELLOW" },
    { parameter: "PULSE_RATE", value: "105", level: "YELLOW" },
    { parameter: "TEMPERATURE", value: "37.8", level: "NORMAL" },
  ],
};

const SAMPLE_FREE_CARD = {
  bedId: "BED-302-B",
  bedLabel: "P.302 - Giường B",
  bedStatus: "AVAILABLE" as const,
  cardStatus: "AVAILABLE" as const,
  inpatientId: null,
  patientCode: null,
  patientName: null,
  measuredAt: null,
  readings: [],
};

const SAMPLE_DETAIL = {
  bedId: "BED-302-A",
  bedLabel: "P.302 - Giường A",
  bedStatus: "OCCUPIED" as const,
  cardStatus: "YELLOW" as const,
  roomNumber: "302",
  departmentCode: "DEP_INPATIENT",
  departmentName: "Khoa Nội tổng hợp",
  inpatientId: "BA-26-0101",
  patientCode: "BN-26-0101",
  patientName: "Trần Thị Minh Châu",
  attendingDoctor: { staffId: "BS-01", fullName: "BS. Lê Hoàng Nam" },
  admissionDiagnosis: "Viêm phổi thùy phải ổn định dần",
  admittedAt: "2026-12-11T04:00:00Z",
  daysInHospital: 4,
  bedOccupiedSince: "2026-12-11T05:00:00Z",
  measuredAt: "2026-12-14T08:30:00Z",
  readings: SAMPLE_CARD.readings,
};

const SAMPLE_QUEUE_ITEM = {
  inpatientId: "BA-26-0102",
  patientId: "BN-26-0102",
  patientFullName: "Phạm Văn Hậu",
  departmentCode: "DEP_INPATIENT",
  departmentName: "Khoa Nội tổng hợp",
  admissionDiagnosis: "Theo dõi suy tim độ II",
  icd10Code: "I50.9",
  attendingDoctor: { staffId: "BS-01", fullName: "BS. Lê Hoàng Nam" },
  indicatedAt: "2026-12-14T09:00:00Z",
  waitingMinutes: 35,
};

describe("INCARE components (#36)", () => {
  it("renders BedCard across OCCUPIED, AVAILABLE, and MAINTENANCE states without mock seed data", () => {
    const occupiedHtml = renderToStaticMarkup(
      <BedCard
        card={SAMPLE_CARD}
        role="nurse"
        onPickEmpty={vi.fn()}
        onViewRecord={vi.fn()}
        onRecordVitals={vi.fn()}
        onTransfer={vi.fn()}
        onMarkReady={vi.fn()}
      />,
    );
    expect(occupiedHtml).toContain("P.302 - Giường A");
    expect(occupiedHtml).toContain("Trần Thị Minh Châu");
    expect(occupiedHtml).toContain("BA-26-0101");
    expect(occupiedHtml).toContain("Nhập sinh hiệu");

    const freeHtml = renderToStaticMarkup(
      <BedCard
        card={SAMPLE_FREE_CARD}
        role="nurse"
        onPickEmpty={vi.fn()}
        onViewRecord={vi.fn()}
        onTransfer={vi.fn()}
        onMarkReady={vi.fn()}
      />,
    );
    expect(freeHtml).toContain("Chọn để xếp giường");

    const maintenanceHtml = renderToStaticMarkup(
      <BedCard
        card={{
          ...SAMPLE_FREE_CARD,
          bedId: "BED-302-C",
          bedLabel: "P.302 - Giường C",
          bedStatus: "MAINTENANCE",
          cardStatus: "MAINTENANCE",
        }}
        role="nurse"
        onPickEmpty={vi.fn()}
        onViewRecord={vi.fn()}
        onTransfer={vi.fn()}
        onMarkReady={vi.fn()}
      />,
    );
    expect(maintenanceHtml).toContain("Đánh dấu sẵn sàng");
  });

  it("renders WaitingList and BedBoardPage with server filter departments and queue pagination", () => {
    const waitingHtml = renderToStaticMarkup(
      <WaitingList
        collapsed={false}
        onToggle={vi.fn()}
        records={[SAMPLE_QUEUE_ITEM]}
        meta={{
          page: 0,
          size: 20,
          totalElements: 1,
          totalPages: 1,
          hasNext: false,
          hasPrevious: false,
        }}
        role="nurse"
        onAllocate={vi.fn()}
        onViewRecord={vi.fn()}
      />,
    );
    expect(waitingHtml).toContain("Phạm Văn Hậu");
    expect(waitingHtml).toContain("BA-26-0102");
    expect(waitingHtml).toContain("35 phút");

    const boardHtml = renderToStaticMarkup(
      <BedBoardPage
        beds={[SAMPLE_CARD, SAMPLE_FREE_CARD]}
        filters={[
          {
            departmentCode: "DEP_INPATIENT",
            departmentName: "Khoa Nội tổng hợp",
            rooms: ["302"],
          },
        ]}
        queueItems={[SAMPLE_QUEUE_ITEM]}
        role="nurse"
        onAllocate={vi.fn()}
        onPickEmptyBed={vi.fn()}
        onTransfer={vi.fn()}
        onViewRecord={vi.fn()}
        onMarkReady={vi.fn()}
      />,
    );
    expect(boardHtml).toContain("Khoa Nội tổng hợp");
    expect(boardHtml).toContain("Phòng 302");
    expect(boardHtml).toContain("Trần Thị Minh Châu");
    expect(boardHtml).toContain("P.302 - Giường B");
  });

  it("renders AllocationDialog, TransferDialog (same-department + reason), and DischargeModal (3 BE text fields)", () => {
    const allocHtml = renderToStaticMarkup(
      <AllocationDialog
        queueItem={SAMPLE_QUEUE_ITEM}
        availableBedsOverride={[SAMPLE_FREE_CARD]}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );
    expect(allocHtml).toContain("Phạm Văn Hậu");
    expect(allocHtml).toContain("P.302 - Giường B");

    const transferHtml = renderToStaticMarkup(
      <TransferDialog
        inpatientId="BA-26-0101"
        patientName="Trần Thị Minh Châu"
        patientCode="BN-26-0101"
        departmentName="Khoa Nội tổng hợp"
        currentBedId="BED-302-A"
        currentBedLabel="P.302 - Giường A"
        availableBedsOverride={[SAMPLE_FREE_CARD]}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );
    expect(transferHtml).toContain("Lý do chuyển giường");
    expect(transferHtml).toContain("cùng khoa điều trị");
    expect(transferHtml).toContain("P.302 - Giường B");

    const dischargeHtml = renderToStaticMarkup(
      <DischargeModal
        detail={SAMPLE_DETAIL}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );
    expect(dischargeHtml).toContain("Kết luận điều trị");
    expect(dischargeHtml).toContain("Tình trạng bệnh nhân khi xuất viện");
    expect(dischargeHtml).toContain("Hướng dẫn theo dõi");
    expect(dischargeHtml).toContain("bác sĩ phụ trách");
  });

  it("renders InpatientRecordPage with progress note inputs for physicians and read-only view for nurses, plus AdmissionModal", () => {
    const doctorHtml = renderToStaticMarkup(
      <InpatientRecordPage
        detail={SAMPLE_DETAIL}
        progressNotes={[
          {
            noteId: "PN-26-0001",
            inpatientId: "BA-26-0101",
            recordedAt: "2026-12-14T07:00:00Z",
            doctor: { staffId: "BS-01", fullName: "BS. Lê Hoàng Nam" },
            clinicalNarrative: "Bệnh nhân tỉnh táo, đỡ khó thở.",
            assessment: "Đáp ứng kháng sinh tốt",
            examinationFindings: null,
            treatmentAdjustments: null,
          },
        ]}
        role="physician"
        onBack={vi.fn()}
        onTransfer={vi.fn()}
        onDischarge={vi.fn()}
        onAddNote={vi.fn(async () => true)}
      />,
    );
    expect(doctorHtml).toContain("Diễn biến điều trị");
    expect(doctorHtml).toContain("Nhận định lâm sàng (tùy chọn)");
    expect(doctorHtml).toContain("Bệnh nhân tỉnh táo, đỡ khó thở.");
    expect(doctorHtml).toContain("Đáp ứng kháng sinh tốt");

    const nurseHtml = renderToStaticMarkup(
      <InpatientRecordPage
        detail={SAMPLE_DETAIL}
        progressNotes={[]}
        role="nurse"
        onBack={vi.fn()}
        onTransfer={vi.fn()}
        onDischarge={vi.fn()}
        onAddNote={vi.fn(async () => true)}
      />,
    );
    expect(nurseHtml).not.toContain("Diễn biến điều trị");

    const admitHtml = renderToStaticMarkup(
      <AdmissionModal
        patient={{
          code: "BN-26-0102",
          name: "Phạm Văn Hậu",
          encounterId: "PK-26-0102",
        }}
        user={{ id: "BS-01", name: "BS. Lê Hoàng Nam", role: "physician" }}
        departmentsOverride={[
          {
            departmentCode: "DEP_INPATIENT",
            departmentName: "Khoa Nội tổng hợp",
          },
        ]}
        doctorsOverride={[{ staffId: "BS-01", fullName: "BS. Lê Hoàng Nam" }]}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
    );
    expect(admitHtml).toContain("PK-26-0102");
    expect(admitHtml).toContain("Khoa Nội tổng hợp");
    expect(admitHtml).toContain("BS. Lê Hoàng Nam");
    expect(admitHtml).not.toContain("(BS-01)");
    expect(admitHtml).not.toContain("(DEP_INPATIENT)");
  });

  it("locks DischargeModal and InpatientRecordPage when a bed occupant swap is detected (CL-01)", () => {
    const occupantChange = {
      bedId: "BED-302-A",
      previousInpatientId: "BA-26-0101",
      currentInpatientId: "BA-26-0202",
      currentPatientName: "Nguyễn Văn B",
      currentBedStatus: "OCCUPIED" as const,
    };

    const dischargeHtml = renderToStaticMarkup(
      <DischargeModal
        detail={SAMPLE_DETAIL}
        occupantChange={occupantChange}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );
    expect(dischargeHtml).toContain("Giường bệnh đã thay đổi bệnh nhân");
    expect(dischargeHtml).toContain("Nguyễn Văn B");
    expect(dischargeHtml).toContain("BA-26-0101");

    const recordHtml = renderToStaticMarkup(
      <InpatientRecordPage
        detail={SAMPLE_DETAIL}
        occupantChange={occupantChange}
        progressNotes={[]}
        role="physician"
        onBack={vi.fn()}
        onTransfer={vi.fn()}
        onDischarge={vi.fn()}
        onAddNote={vi.fn(async () => true)}
      />,
    );
    expect(recordHtml).toContain("đã thay đổi bệnh nhân");
    expect(recordHtml).toContain("Nguyễn Văn B");
    expect(recordHtml).toContain("Quay lại sơ đồ giường");
  });

  it("renders red/yellow border halos for backend CRITICAL and WARNING cardStatus values (IF-08)", () => {
    const criticalHtml = renderToStaticMarkup(
      <BedCard
        card={{
          ...SAMPLE_CARD,
          cardStatus: "CRITICAL",
          readings: [{ parameter: "SPO2", value: "86", level: "RED" }],
        }}
        role="nurse"
        onPickEmpty={vi.fn()}
        onViewRecord={vi.fn()}
        onTransfer={vi.fn()}
        onMarkReady={vi.fn()}
      />,
    );
    expect(criticalHtml).toContain("!border-sptt-red-border");
    expect(criticalHtml).toContain("bg-sptt-red-border");

    const warningHtml = renderToStaticMarkup(
      <BedCard
        card={{
          ...SAMPLE_CARD,
          cardStatus: "WARNING",
          readings: [{ parameter: "PULSE_RATE", value: "110", level: "YELLOW" }],
        }}
        role="nurse"
        onPickEmpty={vi.fn()}
        onViewRecord={vi.fn()}
        onTransfer={vi.fn()}
        onMarkReady={vi.fn()}
      />,
    );
    expect(warningHtml).toContain("!border-sptt-yellow-border");
    expect(warningHtml).toContain("bg-sptt-yellow-border");
  });
});
