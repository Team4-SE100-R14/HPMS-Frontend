import { findCatalogItem } from "./paraclinicalCatalog";

export type MedicalHistoryStatus = "active" | "past" | "treated";
export type AllergySeverity = "mild" | "moderate" | "severe" | "anaphylaxis";

export type DrugAllergyItem = {
  id: string;
  agent: string;
  reaction: string;
  severity: AllergySeverity;
  recordedAt: string;
};

export type EncounterAddendum = {
  id: string;
  reason?: string;
  content: string;
  author?: string;
  createdAt: string;
};

export type HistoricalEncounter = {
  encounterId: string;
  date: string;
  doctor: string;
  department: string;
  chiefComplaint: string;
  symptoms: string;
  diagnosisCode: string;
  diagnosisName: string;
  conclusion: string;
  paraclinicalSummary?: string;
  medications: Array<{ name: string; dosage: string; duration: string }>;
  locked: boolean;
  addenda: EncounterAddendum[];
};

export type HistoricalAdmission = {
  recordId: string;
  department: string;
  admitDate: string;
  dischargeDate: string;
  admitDiagnosis: string;
  dischargeDiagnosis: string;
  attendingDoctor: string;
  summary: string;
  outcome: "Khỏi" | "Đỡ / Giảm" | "Chuyển viện";
};

export type VitalSignPoint = {
  id: string;
  date: string;
  isoDate: string;
  systolic: number;
  diastolic: number;
  heartRate: number;
  temperature: number;
  spo2: number;
  alert?: string;
};

export type ClinicalPatient = {
  order: number;
  id: string;
  encounterId: string;
  name: string;
  age: number;
  gender: "Nam" | "Nữ";
  priority: "emergency" | "normal";
  room: string;
  allergy: string | null;
  allergyAlert: string | null;
  allergies: DrugAllergyItem[];
  medicalHistory: Array<{
    period: string;
    condition: string;
    note: string;
    status?: MedicalHistoryStatus;
  }>;
  pastEncounters: HistoricalEncounter[];
  pastAdmissions: HistoricalAdmission[];
  vitalHistory: VitalSignPoint[];
  symptoms: string;
  diagnosis: string;
  conclusion: string;
};

export type ClinicalOrderStatus = "pending" | "processing" | "completed";

export type ClinicalLabMetric = {
  key: string;
  label: string;
  value: string;
  unit: string;
  range: string;
  flag: "normal" | "high" | "low";
};

export type ClinicalSubService = {
  id: string;
  serviceCode?: string;
  name: string;
  category: "laboratory" | "imaging";
  subGroup?: string;
  requiresMediaAttachment?: boolean;
  status: ClinicalOrderStatus;
  resultSummary?: string;
  metrics?: ClinicalLabMetric[];
  technicianName?: string;
  attachments?: string[];
  completedAt?: string;
};

export type ClinicalOrder = {
  id: string;
  patientId: string;
  patient: string;
  doctor: string;
  preliminaryDiagnosis: string;
  priority?: "routine" | "urgent";
  clinicalNote?: string;
  orderedAt?: string;
  status: ClinicalOrderStatus;
  services: ClinicalSubService[];
  resultSummary?: string;
  attachments: string[];
  completedAt?: string;
  acknowledgedAt?: string;
  acknowledgedBy?: string;
};

export type EncounterSnapshot = {
  symptoms: string;
  diagnosis: string;
  finalDiagnosis?: string;
  conclusion: string;
  locked: boolean;
  lockedAt?: string;
  addenda: EncounterAddendum[];
};

export const CLINICAL_WORKFLOW_EVENT = "hpms-clinical-workflow-changed";
const ORDER_STORAGE_KEY = "hpms-clinical-parent-orders-v4";
const ENCOUNTER_STORAGE_KEY = "hpms-clinical-encounters-v1";
const HISTORICAL_ADDENDA_STORAGE_KEY = "hpms-clinical-historical-addenda-v1";

export const CLINICAL_PATIENTS: ClinicalPatient[] = [
  {
    order: 1,
    id: "BN-2026-0901",
    encounterId: "PK-26-0089",
    name: "Nguyễn Văn A",
    age: 35,
    gender: "Nam",
    priority: "emergency",
    room: "Khoa Cấp cứu",
    allergy: "Penicillin",
    allergyAlert: "Bệnh nhân có tiền sử sốc phản vệ với Penicillin",
    allergies: [
      {
        id: "ALG-01",
        agent: "Penicillin / Nhóm Beta-lactam",
        reaction: "Sốc phản vệ, tụt huyết áp và khó thở thanh quản",
        severity: "anaphylaxis",
        recordedAt: "03/2022",
      },
      {
        id: "ALG-02",
        agent: "Aspirin",
        reaction: "Nổi mề đay rải rác vùng ngực",
        severity: "moderate",
        recordedAt: "08/2024",
      },
    ],
    medicalHistory: [
      {
        period: "03/2022",
        condition: "Sốc phản vệ do Penicillin",
        note: "Nhập viện cấp cứu 2 ngày, điều trị ổn định, tuyệt đối chống chỉ định Beta-lactam",
        status: "past",
      },
      {
        period: "2020 - nay",
        condition: "Viêm xoang mạn tính",
        note: "Tái phát theo mùa lạnh, điều trị ngoại trú từng đợt",
        status: "active",
      },
      {
        period: "06/2024",
        condition: "Viêm phế quản cấp",
        note: "Đã điều trị khỏi hoàn toàn bằng nhóm Macrolid",
        status: "treated",
      },
    ],
    pastEncounters: [
      {
        encounterId: "PK-26-0014",
        date: "14/09/2026",
        doctor: "BS. Đăng Khoa",
        department: "Phòng khám Ngoại trú",
        chiefComplaint: "Nghẹt mũi kéo dài, đau nhức vùng trán khi cúi đầu",
        symptoms: "Nghẹt mũi hai bên, chảy dịch mũi vàng xanh 5 ngày, sốt nhẹ 37.8°C về chiều.",
        diagnosisCode: "J32.9",
        diagnosisName: "Viêm xoang mạn tính, không đặc hiệu",
        conclusion: "Đợt cấp viêm xoang mạn. Điều trị kháng sinh nhóm Macrolid và rửa mũi nước muối sinh lý.",
        paraclinicalSummary: "X-quang xoang: mờ nhẹ xoang hàm phải.",
        medications: [
          { name: "Azithromycin 500mg", dosage: "1 viên/ngày x 1 lần sau ăn", duration: "5 ngày" },
          { name: "Nước muối sinh lý NaCl 0.9%", dosage: "Rửa mũi 2-3 lần/ngày", duration: "14 ngày" },
        ],
        locked: true,
        addenda: [
          {
            id: "PL-26-001",
            reason: "Cập nhật phản hồi dung nạp thuốc",
            content: "Bệnh nhân gọi điện tái đánh giá sau 3 ngày: hết sốt, giảm nghẹt mũi rõ, không có biểu hiện dị ứng thuốc.",
            author: "BS. Đăng Khoa",
            createdAt: "17/09/2026 10:15",
          },
        ],
      },
      {
        encounterId: "PK-25-0842",
        date: "22/11/2025",
        doctor: "BS. Minh Tuấn",
        department: "Phòng khám Ngoại trú",
        chiefComplaint: "Ho khan, đau rát họng",
        symptoms: "Ho khan 3 ngày, đau họng khi nuốt, không khó thở, phổi nghe rõ hai bên.",
        diagnosisCode: "J02",
        diagnosisName: "Viêm họng cấp",
        conclusion: "Viêm họng cấp do virus, điều trị triệu chứng, uống đủ nước ấm.",
        medications: [
          { name: "Paracetamol 500mg", dosage: "1 viên khi sốt >= 38.5°C", duration: "5 ngày" },
        ],
        locked: true,
        addenda: [],
      },
    ],
    pastAdmissions: [
      {
        recordId: "BA-2022-0194",
        department: "Khoa Cấp cứu",
        admitDate: "12/03/2022",
        dischargeDate: "14/03/2022",
        admitDiagnosis: "T78.2 - Sốc phản vệ độ II nghi do thuốc",
        dischargeDiagnosis: "T78.2 - Sốc phản vệ do Penicillin (đã ổn định)",
        attendingDoctor: "BS. Trần Quốc Bảo",
        summary: "Xử trí Adrenalin tiêm bắp, truyền dịch đẳng trương, kháng histamin và corticoid tĩnh mạch. Sinh hiệu ổn định sau 24 giờ, cấp thẻ dị ứng Penicillin khi ra viện.",
        outcome: "Khỏi",
      },
    ],
    vitalHistory: [
      { id: "V-901-1", date: "22/11/2025", isoDate: "2025-11-22", systolic: 118, diastolic: 76, heartRate: 78, temperature: 37.2, spo2: 99 },
      { id: "V-901-2", date: "18/02/2026", isoDate: "2026-02-18", systolic: 122, diastolic: 78, heartRate: 82, temperature: 36.8, spo2: 98 },
      { id: "V-901-3", date: "20/07/2026", isoDate: "2026-07-20", systolic: 124, diastolic: 80, heartRate: 84, temperature: 37.0, spo2: 98 },
      { id: "V-901-4", date: "14/09/2026", isoDate: "2026-09-14", systolic: 126, diastolic: 82, heartRate: 90, temperature: 37.8, spo2: 97 },
      { id: "V-901-5", date: "15/10/2026", isoDate: "2026-10-15", systolic: 132, diastolic: 84, heartRate: 104, temperature: 38.9, spo2: 94, alert: "Sốt cao 38.9°C, nhịp tim nhanh 104 l/p và SpO2 giảm 94%" },
    ],
    symptoms: "Sốt cao, ho nhiều có đờm",
    diagnosis: "J00 - Viêm mũi họng cấp",
    conclusion:
      "Viêm mũi họng cấp, điều trị ngoại trú và theo dõi triệu chứng.",
  },
  {
    order: 2,
    id: "BN-2026-0902",
    encounterId: "PK-26-0090",
    name: "Trần Thị Mai",
    age: 42,
    gender: "Nữ",
    priority: "normal",
    room: "Phòng khám Ngoại trú",
    allergy: null,
    allergyAlert: null,
    allergies: [],
    medicalHistory: [
      {
        period: "2024 - nay",
        condition: "Tăng huyết áp độ 1",
        note: "Theo dõi định kỳ, điều chỉnh lối sống giảm muối",
        status: "active",
      },
      {
        period: "2021",
        condition: "Thiếu máu thiếu sắt nhẹ",
        note: "Đã bổ sung sắt đường uống 3 tháng, ferritin trở về bình thường",
        status: "treated",
      },
    ],
    pastEncounters: [
      {
        encounterId: "PK-26-0038",
        date: "02/08/2026",
        doctor: "BS. Minh Tuấn",
        department: "Phòng khám Ngoại trú",
        chiefComplaint: "Tái khám huyết áp định kỳ",
        symptoms: "Không đau ngực, không khó thở, thỉnh thoảng mỏi vai gáy cuối ngày.",
        diagnosisCode: "I10",
        diagnosisName: "Tăng huyết áp vô căn",
        conclusion: "Huyết áp ổn định 135/85 mmHg, duy trì chế độ ăn nhạt và tập thể dục nhẹ.",
        paraclinicalSummary: "ECG nhịp xoang đều 76 l/p; sinh hóa gan thận bình thường.",
        medications: [
          { name: "Amlodipine 5mg", dosage: "1 viên/ngày uống sáng", duration: "30 ngày" },
        ],
        locked: true,
        addenda: [],
      },
    ],
    pastAdmissions: [],
    vitalHistory: [
      { id: "V-902-1", date: "10/01/2026", isoDate: "2026-01-10", systolic: 142, diastolic: 88, heartRate: 76, temperature: 36.6, spo2: 99 },
      { id: "V-902-2", date: "12/05/2026", isoDate: "2026-05-12", systolic: 138, diastolic: 86, heartRate: 74, temperature: 36.7, spo2: 99 },
      { id: "V-902-3", date: "02/08/2026", isoDate: "2026-08-02", systolic: 135, diastolic: 85, heartRate: 76, temperature: 36.6, spo2: 98 },
      { id: "V-902-4", date: "15/10/2026", isoDate: "2026-10-15", systolic: 156, diastolic: 96, heartRate: 88, temperature: 36.8, spo2: 98, alert: "Huyết áp tâm thu tăng 156/96 mmHg kèm đau đầu chóng mặt" },
    ],
    symptoms: "Đau đầu, chóng mặt kéo dài trong ba ngày",
    diagnosis: "R51 - Đau đầu",
    conclusion: "Theo dõi huyết áp và đánh giá nguyên nhân chóng mặt.",
  },
  {
    order: 3,
    id: "BN-2026-0903",
    encounterId: "PK-26-0091",
    name: "Lê Hoàng Nam",
    age: 58,
    gender: "Nam",
    priority: "normal",
    room: "Phòng khám Ngoại trú",
    allergy: "Sulfonamid",
    allergyAlert: "Tiền sử phát ban toàn thân khi dùng Sulfonamid",
    allergies: [
      {
        id: "ALG-03",
        agent: "Sulfonamid (Co-trimoxazole)",
        reaction: "Phát ban dát sẩn toàn thân kèm ngứa nhiều",
        severity: "severe",
        recordedAt: "05/2023",
      },
    ],
    medicalHistory: [
      {
        period: "2018 - nay",
        condition: "Tăng huyết áp vô căn",
        note: "Đang dùng thuốc hạ áp phối hợp duy trì hàng ngày",
        status: "active",
      },
      {
        period: "2022 - nay",
        condition: "Rối loạn lipid máu hỗn hợp",
        note: "Duy trì statin liều thấp, kiểm tra bộ mỡ máu mỗi 6 tháng",
        status: "active",
      },
      {
        period: "2023",
        condition: "Phát ban do dị ứng Sulfonamid",
        note: "Đã ngừng thuốc, điều trị kháng histamin khỏi hoàn toàn",
        status: "past",
      },
    ],
    pastEncounters: [
      {
        encounterId: "PK-26-0055",
        date: "28/09/2026",
        doctor: "BS. Đăng Khoa",
        department: "Phòng khám Ngoại trú",
        chiefComplaint: "Tái khám lấy thuốc tăng huyết áp",
        symptoms: "Sinh hoạt bình thường, huyết áp đo tại nhà dao động 130-135/80 mmHg.",
        diagnosisCode: "I10",
        diagnosisName: "Tăng huyết áp vô căn",
        conclusion: "Tiếp tục phác đồ hiện tại, kiểm tra lại đường huyết và mỡ máu ở kỳ tái khám sau.",
        medications: [
          { name: "Losartan 50mg", dosage: "1 viên/ngày uống sáng", duration: "30 ngày" },
          { name: "Atorvastatin 10mg", dosage: "1 viên/ngày uống tối", duration: "30 ngày" },
        ],
        locked: true,
        addenda: [],
      },
    ],
    pastAdmissions: [
      {
        recordId: "BA-2024-0612",
        department: "Khoa Nội trú",
        admitDate: "04/04/2024",
        dischargeDate: "09/04/2024",
        admitDiagnosis: "I10 - Cơn tăng huyết áp khẩn cấp",
        dischargeDiagnosis: "I10 - Tăng huyết áp vô căn / Rối loạn lipid máu",
        attendingDoctor: "BS. Nguyễn Hoàng Long",
        summary: "Kiểm soát huyết áp bằng thuốc uống phối hợp, siêu âm Doppler tim ghi nhận dày nhẹ thất trái, EF 62%. Ra viện ổn định.",
        outcome: "Đỡ / Giảm",
      },
    ],
    vitalHistory: [
      { id: "V-903-1", date: "15/12/2025", isoDate: "2025-12-15", systolic: 138, diastolic: 86, heartRate: 74, temperature: 36.5, spo2: 98 },
      { id: "V-903-2", date: "20/04/2026", isoDate: "2026-04-20", systolic: 134, diastolic: 82, heartRate: 72, temperature: 36.6, spo2: 98 },
      { id: "V-903-3", date: "28/09/2026", isoDate: "2026-09-28", systolic: 132, diastolic: 80, heartRate: 76, temperature: 36.6, spo2: 99 },
      { id: "V-903-4", date: "15/10/2026", isoDate: "2026-10-15", systolic: 146, diastolic: 88, heartRate: 92, temperature: 36.7, spo2: 98, alert: "Nhịp tim tăng nhẹ 92 l/p kèm cảm giác hồi hộp" },
    ],
    symptoms: "Tái khám tăng huyết áp, đôi lúc hồi hộp",
    diagnosis: "I10 - Tăng huyết áp vô căn",
    conclusion: "Điều chỉnh phác đồ và tiếp tục theo dõi huyết áp tại nhà.",
  },
  {
    order: 4,
    id: "BN-2026-0904",
    encounterId: "PK-26-0092",
    name: "Phạm Thu Hà",
    age: 29,
    gender: "Nữ",
    priority: "normal",
    room: "Phòng khám Ngoại trú",
    allergy: "Hải sản",
    allergyAlert: "Dị ứng hải sản, từng nổi mề đay và khó thở",
    allergies: [
      {
        id: "ALG-04",
        agent: "Hải sản (tôm, cua)",
        reaction: "Nổi mề đay toàn thân, khó thở nhẹ sau ăn 30 phút",
        severity: "moderate",
        recordedAt: "07/2019",
      },
    ],
    medicalHistory: [
      {
        period: "2025",
        condition: "Viêm dạ dày HP (+)",
        note: "Đã hoàn tất phác đồ tiệt trừ HP 14 ngày, test hơi thở âm tính",
        status: "treated",
      },
      {
        period: "2019",
        condition: "Mề đay cấp do dị ứng hải sản",
        note: "Tránh tiếp xúc, dự phòng thuốc kháng histamin",
        status: "past",
      },
    ],
    pastEncounters: [],
    pastAdmissions: [],
    vitalHistory: [
      { id: "V-904-1", date: "15/10/2026", isoDate: "2026-10-15", systolic: 112, diastolic: 72, heartRate: 76, temperature: 36.6, spo2: 99 },
    ],
    symptoms: "Đau bụng âm ỉ vùng thượng vị sau ăn",
    diagnosis: "R10.1 - Đau khu trú vùng bụng trên",
    conclusion: "Theo dõi viêm dạ dày và tư vấn chế độ ăn.",
  },
];

const SEED_ORDERS: ClinicalOrder[] = [
  {
    id: "CLS-26-1020",
    patientId: "BN-2026-0901",
    patient: "Nguyễn Văn A",
    doctor: "BS. Đăng Khoa",
    preliminaryDiagnosis: "Nghi ngờ viêm phổi cộng đồng",
    priority: "urgent",
    clinicalNote: "Bệnh nhân sốt cao 38.9°C, SpO2 94%. Ưu tiên xét nghiệm viêm và công thức máu.",
    orderedAt: "15/10/2026 08:15",
    status: "completed",
    services: [
      {
        id: "DV-1020-01",
        serviceCode: "XN-SH-01",
        name: "Sinh hóa máu cơ bản (Gan – Thận)",
        category: "laboratory",
        subGroup: "Sinh hóa",
        requiresMediaAttachment: false,
        status: "completed",
        resultSummary: "Chức năng gan, thận trong giới hạn bình thường; chưa ghi nhận tổn thương thận cấp.",
        metrics: [
          { key: "ast", label: "AST (GOT)", value: "32", unit: "U/L", range: "10 - 40", flag: "normal" },
          { key: "alt", label: "ALT (GPT)", value: "29", unit: "U/L", range: "10 - 40", flag: "normal" },
          { key: "urea", label: "Ure máu", value: "5.8", unit: "mmol/L", range: "2.5 - 7.5", flag: "normal" },
          { key: "creatinin", label: "Creatinin máu", value: "88", unit: "µmol/L", range: "62 - 106", flag: "normal" },
        ],
        technicianName: "KTV. Lê Minh Hải",
        attachments: ["KetQua_SinhHoa_NguyenVanA.pdf"],
        completedAt: "15/10/2026 08:45",
      },
      {
        id: "DV-1020-02",
        serviceCode: "XN-HH-01",
        name: "Công thức máu toàn phần (CBC)",
        category: "laboratory",
        subGroup: "Huyết học",
        requiresMediaAttachment: false,
        status: "completed",
        resultSummary:
          "Bạch cầu tăng (12.4 G/L), gợi ý đáp ứng nhiễm khuẩn đường hô hấp.",
        metrics: [
          { key: "rbc", label: "Hồng cầu (RBC)", value: "4.6", unit: "T/L", range: "4.0 - 5.8", flag: "normal" },
          { key: "wbc", label: "Bạch cầu (WBC)", value: "12.4", unit: "G/L", range: "4.0 - 10.0", flag: "high" },
          { key: "hgb", label: "Huyết sắc tố (HGB)", value: "142", unit: "g/L", range: "130 - 170", flag: "normal" },
          { key: "plt", label: "Tiểu cầu (PLT)", value: "238", unit: "G/L", range: "150 - 400", flag: "normal" },
        ],
        technicianName: "KTV. Lê Minh Hải",
        attachments: ["KetQua_Mau_NguyenVanA.pdf"],
        completedAt: "15/10/2026 09:10",
      },
    ],
    resultSummary:
      "Sinh hóa máu trong giới hạn; Bạch cầu tăng (12.4 G/L) gợi ý nhiễm khuẩn.",
    attachments: ["KetQua_SinhHoa_NguyenVanA.pdf", "KetQua_Mau_NguyenVanA.pdf"],
    completedAt: "15/10/2026 09:10",
  },
  {
    id: "CLS-26-1021",
    patientId: "BN-2026-0902",
    patient: "Trần Thị Mai",
    doctor: "BS. Minh Tuấn",
    preliminaryDiagnosis: "Theo dõi tổn thương phổi và tăng huyết áp",
    priority: "routine",
    orderedAt: "15/10/2026 08:30",
    status: "pending",
    services: [
      {
        id: "DV-1021-01",
        serviceCode: "CDHA-XQ-01",
        name: "Chụp X-quang ngực thẳng",
        category: "imaging",
        subGroup: "X-quang",
        requiresMediaAttachment: true,
        status: "pending",
      },
      {
        id: "DV-1021-02",
        serviceCode: "CDHA-SA-01",
        name: "Siêu âm ổ bụng tổng quát",
        category: "imaging",
        subGroup: "Siêu âm",
        requiresMediaAttachment: true,
        status: "pending",
      },
    ],
    attachments: [],
  },
  {
    id: "CLS-26-1022",
    patientId: "BN-2026-0903",
    patient: "Lê Hoàng Nam",
    doctor: "BS. Đăng Khoa",
    preliminaryDiagnosis: "Theo dõi rối loạn đường huyết và mỡ máu",
    priority: "routine",
    orderedAt: "15/10/2026 08:45",
    status: "pending",
    services: [
      {
        id: "DV-1022-01",
        serviceCode: "XN-SH-02",
        name: "Đường huyết lúc đói (Glucose) & HbA1c",
        category: "laboratory",
        subGroup: "Sinh hóa",
        requiresMediaAttachment: false,
        status: "pending",
      },
    ],
    attachments: [],
  },
  {
    id: "CLS-26-1023",
    patientId: "BN-2026-0904",
    patient: "Phạm Thu Hà",
    doctor: "BS. Thu Hương",
    preliminaryDiagnosis: "Đau vùng thượng vị kéo dài",
    priority: "routine",
    orderedAt: "15/10/2026 07:20",
    status: "completed",
    services: [
      {
        id: "DV-1023-01",
        serviceCode: "XN-HH-01",
        name: "Công thức máu toàn phần (CBC)",
        category: "laboratory",
        subGroup: "Huyết học",
        requiresMediaAttachment: false,
        status: "completed",
        resultSummary: "Các chỉ số huyết học trong giới hạn tham chiếu.",
        metrics: [
          { key: "rbc", label: "Hồng cầu (RBC)", value: "4.3", unit: "T/L", range: "4.0 - 5.8", flag: "normal" },
          { key: "wbc", label: "Bạch cầu (WBC)", value: "6.9", unit: "G/L", range: "4.0 - 10.0", flag: "normal" },
          { key: "hgb", label: "Huyết sắc tố (HGB)", value: "134", unit: "g/L", range: "130 - 170", flag: "normal" },
          { key: "plt", label: "Tiểu cầu (PLT)", value: "260", unit: "G/L", range: "150 - 400", flag: "normal" },
        ],
        technicianName: "KTV. Phạm Ngọc Anh",
        attachments: ["KetQua_Mau_PhamThuHa.pdf"],
        completedAt: "15/10/2026 07:50",
      },
      {
        id: "DV-1023-02",
        serviceCode: "XN-SH-01",
        name: "Sinh hóa máu cơ bản (Gan – Thận)",
        category: "laboratory",
        subGroup: "Sinh hóa",
        requiresMediaAttachment: false,
        status: "completed",
        resultSummary: "Không ghi nhận bất thường chức năng gan, thận.",
        metrics: [
          { key: "ast", label: "AST (GOT)", value: "22", unit: "U/L", range: "10 - 40", flag: "normal" },
          { key: "alt", label: "ALT (GPT)", value: "19", unit: "U/L", range: "10 - 40", flag: "normal" },
          { key: "urea", label: "Ure máu", value: "4.4", unit: "mmol/L", range: "2.5 - 7.5", flag: "normal" },
          { key: "creatinin", label: "Creatinin máu", value: "71", unit: "µmol/L", range: "62 - 106", flag: "normal" },
        ],
        technicianName: "KTV. Phạm Ngọc Anh",
        completedAt: "15/10/2026 07:55",
      },
    ],
    resultSummary: "Các chỉ số huyết học và sinh hóa gan thận trong giới hạn tham chiếu.",
    attachments: ["KetQua_Mau_PhamThuHa.pdf"],
    completedAt: "15/10/2026 07:55",
    acknowledgedAt: "15/10/2026 08:05",
    acknowledgedBy: "BS. Thu Hương",
  },
];

function announceChange(detail?: {
  type: "order-updated" | "order-completed";
  orderId: string;
  patientId: string;
}) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(CLINICAL_WORKFLOW_EVENT, { detail }));
  }
}

export function getClinicalPatient(patientId: string) {
  return (
    CLINICAL_PATIENTS.find((patient) => patient.id === patientId) ||
    CLINICAL_PATIENTS[0]
  );
}

export function readClinicalOrders(): ClinicalOrder[] {
  try {
    const stored = localStorage.getItem(ORDER_STORAGE_KEY);
    if (!stored) {
      localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(SEED_ORDERS));
      return SEED_ORDERS;
    }
    const parsed = JSON.parse(stored);
    return Array.isArray(parsed) ? parsed : SEED_ORDERS;
  } catch {
    return SEED_ORDERS;
  }
}

function writeClinicalOrders(
  orders: ClinicalOrder[],
  detail?: {
    type: "order-updated" | "order-completed";
    orderId: string;
    patientId: string;
  },
) {
  try {
    localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(orders));
  } catch {
    /* Storage is optional for the prototype. */
  }
  announceChange(detail);
}

export function createClinicalOrders({
  patient,
  doctor,
  diagnosis,
  services,
  serviceCodes,
  priority = "routine",
  clinicalNote,
}: {
  patient: ClinicalPatient;
  doctor: string;
  diagnosis: string;
  services?: string[];
  serviceCodes?: string[];
  priority?: "routine" | "urgent";
  clinicalNote?: string;
}) {
  const current = readClinicalOrders();
  const highest = current.reduce((value, order) => {
    const numeric = Number(order.id.split("-").pop());
    return Number.isFinite(numeric) ? Math.max(value, numeric) : value;
  }, 1023);
  const orderId = `CLS-26-${highest + 1}`;
  const orderSeq = orderId.split("-").pop();
  const entries = (serviceCodes?.length ? serviceCodes : services) ?? [];
  const dedupedEntries = Array.from(new Set(entries));

  const createdServices: ClinicalSubService[] = dedupedEntries.map(
    (entry, index) => {
      const catalogItem = findCatalogItem(entry);
      const name = catalogItem?.serviceName ?? entry;
      const category =
        catalogItem?.category ??
        (name.includes("Chụp") ||
        name.includes("Siêu âm") ||
        name.includes("Nội soi") ||
        name.includes("Điện tâm đồ")
          ? "imaging"
          : "laboratory");
      return {
        id: `DV-${orderSeq}-${String(index + 1).padStart(2, "0")}`,
        serviceCode: catalogItem?.serviceCode,
        name,
        category,
        subGroup: catalogItem?.subGroup,
        requiresMediaAttachment: catalogItem?.requiresMediaAttachment,
        status: "pending",
      };
    },
  );

  const created: ClinicalOrder = {
    id: orderId,
    patientId: patient.id,
    patient: patient.name,
    doctor,
    preliminaryDiagnosis: diagnosis,
    priority,
    clinicalNote: clinicalNote?.trim() || undefined,
    orderedAt: new Date().toLocaleString("vi-VN"),
    status: "pending",
    services: createdServices,
    attachments: [],
  };
  writeClinicalOrders([...current, created], {
    type: "order-updated",
    orderId: created.id,
    patientId: created.patientId,
  });
  return created;
}

export function updateClinicalOrder(
  orderId: string,
  patch: Partial<ClinicalOrder>,
) {
  const orders = readClinicalOrders().map((order) =>
    order.id === orderId ? { ...order, ...patch } : order,
  );
  const updated = orders.find((order) => order.id === orderId);
  writeClinicalOrders(
    orders,
    updated
      ? {
          type:
            updated.status === "completed"
              ? "order-completed"
              : "order-updated",
          orderId,
          patientId: updated.patientId,
        }
      : undefined,
  );
}

export function acceptClinicalOrder(orderId: string) {
  const current = readClinicalOrders();
  const order = current.find((item) => item.id === orderId);
  if (!order || order.status === "completed") return;
  updateClinicalOrder(orderId, {
    status: "processing",
    services: order.services.map((service) =>
      service.status === "pending"
        ? { ...service, status: "processing" }
        : service,
    ),
  });
}

export function saveClinicalSubServiceDraft(
  orderId: string,
  serviceId: string,
  resultSummary: string,
) {
  const order = readClinicalOrders().find((item) => item.id === orderId);
  if (!order) return;
  updateClinicalOrder(orderId, {
    status: "processing",
    services: order.services.map((service) =>
      service.id === serviceId
        ? { ...service, status: "processing", resultSummary }
        : service,
    ),
  });
}

export function completeClinicalSubService({
  orderId,
  serviceId,
  resultSummary,
  attachment,
  metrics,
  technicianName,
}: {
  orderId: string;
  serviceId: string;
  resultSummary: string;
  attachment?: string;
  metrics?: ClinicalLabMetric[];
  technicianName?: string;
}) {
  const current = readClinicalOrders();
  const order = current.find((item) => item.id === orderId);
  if (!order) return null;
  const services = order.services.map((service) => {
    if (service.id !== serviceId) return service;
    const nextAttachments = attachment
      ? Array.from(new Set([...(service.attachments ?? []), attachment]))
      : service.attachments;
    return {
      ...service,
      status: "completed" as const,
      resultSummary,
      metrics: metrics ?? service.metrics,
      technicianName: technicianName ?? service.technicianName,
      attachments: nextAttachments,
      completedAt: new Date().toLocaleString("vi-VN"),
    };
  });
  const parentCompleted = services.every(
    (service) => service.status === "completed",
  );
  const updated: ClinicalOrder = {
    ...order,
    status: parentCompleted ? "completed" : "processing",
    services,
    attachments:
      attachment && !order.attachments.includes(attachment)
        ? [...order.attachments, attachment]
        : order.attachments,
    resultSummary: parentCompleted
      ? services
          .map(
            (service) =>
              `${service.name}: ${service.resultSummary || "Đã hoàn tất"}`,
          )
          .join(" · ")
      : order.resultSummary,
    completedAt: parentCompleted
      ? new Date().toLocaleString("vi-VN")
      : order.completedAt,
  };
  writeClinicalOrders(
    current.map((item) => (item.id === orderId ? updated : item)),
    {
      type: parentCompleted ? "order-completed" : "order-updated",
      orderId,
      patientId: order.patientId,
    },
  );
  return updated;
}

export function acknowledgeClinicalOrder(orderId: string, staffName: string) {
  const current = readClinicalOrders();
  const order = current.find((item) => item.id === orderId);
  if (!order || order.status !== "completed" || order.acknowledgedAt) {
    return null;
  }
  const updated: ClinicalOrder = {
    ...order,
    acknowledgedAt: new Date().toLocaleString("vi-VN"),
    acknowledgedBy: staffName,
  };
  writeClinicalOrders(
    current.map((item) => (item.id === orderId ? updated : item)),
    {
      type: "order-updated",
      orderId,
      patientId: order.patientId,
    },
  );
  return updated;
}

function readEncounterRegistry(): Record<string, EncounterSnapshot> {
  try {
    const parsed = JSON.parse(
      localStorage.getItem(ENCOUNTER_STORAGE_KEY) || "{}",
    );
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function readEncounter(patient: ClinicalPatient): EncounterSnapshot {
  const stored = readEncounterRegistry()[patient.id];
  return (
    stored || {
      symptoms: patient.symptoms,
      diagnosis: patient.diagnosis,
      finalDiagnosis: "",
      conclusion: patient.conclusion,
      locked: false,
      addenda: [],
    }
  );
}

export function saveEncounterDraft(
  patientId: string,
  snapshot: Pick<
    EncounterSnapshot,
    "symptoms" | "diagnosis" | "finalDiagnosis" | "conclusion"
  >,
) {
  const current = readEncounterRegistry()[patientId];
  if (current?.locked) return false;
  writeEncounter(patientId, {
    ...snapshot,
    locked: false,
    addenda: current?.addenda || [],
  });
  return true;
}

function writeEncounter(patientId: string, encounter: EncounterSnapshot) {
  const registry = readEncounterRegistry();
  try {
    localStorage.setItem(
      ENCOUNTER_STORAGE_KEY,
      JSON.stringify({ ...registry, [patientId]: encounter }),
    );
  } catch {
    /* Storage is optional for the prototype. */
  }
  announceChange();
}

export function lockEncounter(
  patientId: string,
  snapshot: Omit<EncounterSnapshot, "locked" | "lockedAt" | "addenda">,
) {
  const current = readEncounterRegistry()[patientId];
  writeEncounter(patientId, {
    ...snapshot,
    locked: true,
    lockedAt: new Date().toLocaleString("vi-VN"),
    addenda: current?.addenda || [],
  });
}

export function addEncounterAddendum(
  patientId: string,
  payload: string | { reason: string; content: string; author?: string },
) {
  const registry = readEncounterRegistry();
  const current = registry[patientId];
  if (!current?.locked) return false;
  const normalized =
    typeof payload === "string"
      ? { content: payload, reason: undefined, author: undefined }
      : payload;
  writeEncounter(patientId, {
    ...current,
    addenda: [
      ...current.addenda,
      {
        id: `PL-${Date.now()}`,
        reason: normalized.reason,
        content: normalized.content,
        author: normalized.author,
        createdAt: new Date().toLocaleString("vi-VN"),
      },
    ],
  });
  return true;
}

function readHistoricalAddendaRegistry(): Record<string, EncounterAddendum[]> {
  try {
    const parsed = JSON.parse(
      localStorage.getItem(HISTORICAL_ADDENDA_STORAGE_KEY) || "{}",
    );
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function readHistoricalEncounterAddenda(
  encounterId: string,
): EncounterAddendum[] {
  return readHistoricalAddendaRegistry()[encounterId] ?? [];
}

export function addHistoricalEncounterAddendum(
  encounterId: string,
  payload: { reason: string; content: string; author: string },
): EncounterAddendum {
  const registry = readHistoricalAddendaRegistry();
  const entry: EncounterAddendum = {
    id: `PL-HIST-${Date.now()}`,
    reason: payload.reason,
    content: payload.content,
    author: payload.author,
    createdAt: new Date().toLocaleString("vi-VN"),
  };
  const next = {
    ...registry,
    [encounterId]: [...(registry[encounterId] ?? []), entry],
  };
  try {
    localStorage.setItem(HISTORICAL_ADDENDA_STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* Storage is optional for the prototype. */
  }
  announceChange();
  return entry;
}
