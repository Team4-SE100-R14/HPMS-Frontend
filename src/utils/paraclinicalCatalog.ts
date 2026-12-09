export type ParaclinicalServiceType = "LABORATORY" | "IMAGING";

export type ParaclinicalSubGroup =
  | "Huyết học"
  | "Sinh hóa"
  | "Miễn dịch & Vi sinh"
  | "Nước tiểu"
  | "X-quang"
  | "Siêu âm"
  | "CT / MRI"
  | "Thăm dò chức năng";

export interface LabMetricTemplate {
  key: string;
  label: string;
  unit: string;
  range: string;
  min?: number;
  max?: number;
  defaultValue: string;
}

export interface ParaclinicalCatalogItem {
  serviceCode: string;
  serviceName: string;
  serviceType: ParaclinicalServiceType;
  category: "laboratory" | "imaging";
  subGroup: ParaclinicalSubGroup;
  description: string;
  estimatedMinutes: number;
  requiresMediaAttachment: boolean;
  metricTemplates?: LabMetricTemplate[];
}

export interface ParaclinicalOrderSet {
  id: string;
  name: string;
  description: string;
  serviceCodes: string[];
}

export const MAX_SERVICES_PER_ORDER = 30;
export const PROVISIONAL_DIAGNOSIS_MIN = 3;
export const PROVISIONAL_DIAGNOSIS_MAX = 500;

export const PARACLINICAL_CATALOG: ParaclinicalCatalogItem[] = [
  {
    serviceCode: "XN-HH-01",
    serviceName: "Công thức máu toàn phần (CBC)",
    serviceType: "LABORATORY",
    category: "laboratory",
    subGroup: "Huyết học",
    description: "Đếm tế bào máu ngoại vi bằng máy tự động (RBC, WBC, HGB, PLT).",
    estimatedMinutes: 20,
    requiresMediaAttachment: false,
    metricTemplates: [
      {
        key: "rbc",
        label: "Hồng cầu (RBC)",
        unit: "T/L",
        range: "4.0 - 5.8",
        min: 4.0,
        max: 5.8,
        defaultValue: "4.6",
      },
      {
        key: "wbc",
        label: "Bạch cầu (WBC)",
        unit: "G/L",
        range: "4.0 - 10.0",
        min: 4.0,
        max: 10.0,
        defaultValue: "7.8",
      },
      {
        key: "hgb",
        label: "Huyết sắc tố (HGB)",
        unit: "g/L",
        range: "130 - 170",
        min: 130,
        max: 170,
        defaultValue: "145",
      },
      {
        key: "plt",
        label: "Tiểu cầu (PLT)",
        unit: "G/L",
        range: "150 - 400",
        min: 150,
        max: 400,
        defaultValue: "245",
      },
    ],
  },
  {
    serviceCode: "XN-HH-02",
    serviceName: "Tốc độ máu lắng (VS / ESR)",
    serviceType: "LABORATORY",
    category: "laboratory",
    subGroup: "Huyết học",
    description: "Đánh giá tình trạng viêm không đặc hiệu giờ 1 và giờ 2.",
    estimatedMinutes: 60,
    requiresMediaAttachment: false,
    metricTemplates: [
      {
        key: "esr1",
        label: "Máu lắng giờ 1",
        unit: "mm/h",
        range: "< 15",
        max: 15,
        defaultValue: "12",
      },
      {
        key: "esr2",
        label: "Máu lắng giờ 2",
        unit: "mm/h",
        range: "< 25",
        max: 25,
        defaultValue: "21",
      },
    ],
  },
  {
    serviceCode: "XN-SH-01",
    serviceName: "Sinh hóa máu cơ bản (Gan – Thận)",
    serviceType: "LABORATORY",
    category: "laboratory",
    subGroup: "Sinh hóa",
    description: "Đánh giá men gan (AST, ALT) và chức năng lọc cầu thận (Ure, Creatinin).",
    estimatedMinutes: 30,
    requiresMediaAttachment: false,
    metricTemplates: [
      {
        key: "ast",
        label: "AST (GOT)",
        unit: "U/L",
        range: "10 - 40",
        min: 10,
        max: 40,
        defaultValue: "26",
      },
      {
        key: "alt",
        label: "ALT (GPT)",
        unit: "U/L",
        range: "10 - 40",
        min: 10,
        max: 40,
        defaultValue: "24",
      },
      {
        key: "urea",
        label: "Ure máu",
        unit: "mmol/L",
        range: "2.5 - 7.5",
        min: 2.5,
        max: 7.5,
        defaultValue: "5.2",
      },
      {
        key: "creatinin",
        label: "Creatinin máu",
        unit: "µmol/L",
        range: "62 - 106",
        min: 62,
        max: 106,
        defaultValue: "84",
      },
    ],
  },
  {
    serviceCode: "XN-SH-02",
    serviceName: "Đường huyết lúc đói (Glucose) & HbA1c",
    serviceType: "LABORATORY",
    category: "laboratory",
    subGroup: "Sinh hóa",
    description: "Tầm soát và theo dõi kiểm soát đường huyết trong 3 tháng gần nhất.",
    estimatedMinutes: 30,
    requiresMediaAttachment: false,
    metricTemplates: [
      {
        key: "glucose",
        label: "Glucose máu đói",
        unit: "mmol/L",
        range: "3.9 - 6.1",
        min: 3.9,
        max: 6.1,
        defaultValue: "5.4",
      },
      {
        key: "hba1c",
        label: "HbA1c",
        unit: "%",
        range: "4.0 - 5.6",
        min: 4.0,
        max: 5.6,
        defaultValue: "5.3",
      },
    ],
  },
  {
    serviceCode: "XN-SH-03",
    serviceName: "Bộ mỡ máu 4 chỉ số (Lipid Panel)",
    serviceType: "LABORATORY",
    category: "laboratory",
    subGroup: "Sinh hóa",
    description: "Cholesterol toàn phần, Triglycerid, HDL-C và LDL-C.",
    estimatedMinutes: 35,
    requiresMediaAttachment: false,
    metricTemplates: [
      {
        key: "chol",
        label: "Cholesterol TP",
        unit: "mmol/L",
        range: "< 5.2",
        max: 5.2,
        defaultValue: "4.8",
      },
      {
        key: "tg",
        label: "Triglycerid",
        unit: "mmol/L",
        range: "< 1.7",
        max: 1.7,
        defaultValue: "1.4",
      },
      {
        key: "hdl",
        label: "HDL-C",
        unit: "mmol/L",
        range: ">= 1.0",
        min: 1.0,
        defaultValue: "1.3",
      },
      {
        key: "ldl",
        label: "LDL-C",
        unit: "mmol/L",
        range: "< 3.4",
        max: 3.4,
        defaultValue: "2.7",
      },
    ],
  },
  {
    serviceCode: "XN-SH-04",
    serviceName: "Điện giải đồ (Na+ / K+ / Cl-)",
    serviceType: "LABORATORY",
    category: "laboratory",
    subGroup: "Sinh hóa",
    description: "Kiểm tra cân bằng điện giải huyết thanh.",
    estimatedMinutes: 25,
    requiresMediaAttachment: false,
    metricTemplates: [
      {
        key: "na",
        label: "Natri (Na+)",
        unit: "mmol/L",
        range: "135 - 145",
        min: 135,
        max: 145,
        defaultValue: "139",
      },
      {
        key: "k",
        label: "Kali (K+)",
        unit: "mmol/L",
        range: "3.5 - 5.0",
        min: 3.5,
        max: 5.0,
        defaultValue: "4.1",
      },
      {
        key: "cl",
        label: "Clo (Cl-)",
        unit: "mmol/L",
        range: "98 - 107",
        min: 98,
        max: 107,
        defaultValue: "102",
      },
    ],
  },
  {
    serviceCode: "XN-MD-01",
    serviceName: "Định lượng CRP (Protein phản ứng C)",
    serviceType: "LABORATORY",
    category: "laboratory",
    subGroup: "Miễn dịch & Vi sinh",
    description: "Đánh giá đáp ứng viêm cấp tính, hỗ trợ phân biệt nhiễm khuẩn.",
    estimatedMinutes: 30,
    requiresMediaAttachment: false,
    metricTemplates: [
      {
        key: "crp",
        label: "CRP định lượng",
        unit: "mg/L",
        range: "< 5.0",
        max: 5.0,
        defaultValue: "3.2",
      },
    ],
  },
  {
    serviceCode: "XN-MD-02",
    serviceName: "Troponin T độ nhạy cao (hs-TnT)",
    serviceType: "LABORATORY",
    category: "laboratory",
    subGroup: "Miễn dịch & Vi sinh",
    description: "Dấu ấn sinh học cơ tim hỗ trợ chẩn đoán hội chứng vành cấp.",
    estimatedMinutes: 25,
    requiresMediaAttachment: false,
    metricTemplates: [
      {
        key: "tnt",
        label: "hs-Troponin T",
        unit: "ng/L",
        range: "< 14.0",
        max: 14.0,
        defaultValue: "6.5",
      },
    ],
  },
  {
    serviceCode: "XN-NT-01",
    serviceName: "Tổng phân tích nước tiểu 10 thông số",
    serviceType: "LABORATORY",
    category: "laboratory",
    subGroup: "Nước tiểu",
    description: "Tầm soát nhiễm khuẩn tiết niệu, đái tháo đường, bệnh lý cầu thận.",
    estimatedMinutes: 20,
    requiresMediaAttachment: false,
    metricTemplates: [
      {
        key: "ph",
        label: "pH nước tiểu",
        unit: "",
        range: "5.0 - 7.5",
        min: 5.0,
        max: 7.5,
        defaultValue: "6.0",
      },
      {
        key: "sg",
        label: "Tỷ trọng (SG)",
        unit: "",
        range: "1.005 - 1.030",
        min: 1.005,
        max: 1.03,
        defaultValue: "1.015",
      },
      {
        key: "glu_u",
        label: "Glucose niệu",
        unit: "mmol/L",
        range: "Âm tính (< 0.8)",
        max: 0.8,
        defaultValue: "0",
      },
      {
        key: "pro_u",
        label: "Protein niệu",
        unit: "g/L",
        range: "Âm tính (< 0.15)",
        max: 0.15,
        defaultValue: "0",
      },
    ],
  },
  {
    serviceCode: "XN-VS-01",
    serviceName: "Test nhanh kháng nguyên Cúm A/B",
    serviceType: "LABORATORY",
    category: "laboratory",
    subGroup: "Miễn dịch & Vi sinh",
    description: "Xét nghiệm dịch tỵ hầu phát hiện nhanh virus cúm mùa A và B.",
    estimatedMinutes: 20,
    requiresMediaAttachment: false,
    metricTemplates: [
      {
        key: "flu_a",
        label: "Kháng nguyên Cúm A",
        unit: "",
        range: "Âm tính",
        defaultValue: "Âm tính",
      },
      {
        key: "flu_b",
        label: "Kháng nguyên Cúm B",
        unit: "",
        range: "Âm tính",
        defaultValue: "Âm tính",
      },
    ],
  },
  {
    serviceCode: "CDHA-XQ-01",
    serviceName: "Chụp X-quang ngực thẳng",
    serviceType: "IMAGING",
    category: "imaging",
    subGroup: "X-quang",
    description: "Đánh giá nhu mô phổi, trung thất, bóng tim và màng phổi.",
    estimatedMinutes: 15,
    requiresMediaAttachment: true,
  },
  {
    serviceCode: "CDHA-XQ-02",
    serviceName: "Chụp X-quang xoang (Blondeau - Hirtz)",
    serviceType: "IMAGING",
    category: "imaging",
    subGroup: "X-quang",
    description: "Khảo sát các xoang hàm, xoang trán và xoang bướm.",
    estimatedMinutes: 15,
    requiresMediaAttachment: true,
  },
  {
    serviceCode: "CDHA-SA-01",
    serviceName: "Siêu âm ổ bụng tổng quát",
    serviceType: "IMAGING",
    category: "imaging",
    subGroup: "Siêu âm",
    description: "Khảo sát gan, mật, tụy, lách, thận, bàng quang và dịch ổ bụng.",
    estimatedMinutes: 20,
    requiresMediaAttachment: true,
  },
  {
    serviceCode: "CDHA-SA-02",
    serviceName: "Siêu âm Doppler tim",
    serviceType: "IMAGING",
    category: "imaging",
    subGroup: "Siêu âm",
    description: "Đánh giá cấu trúc buồng tim, van tim, phân suất tống máu EF.",
    estimatedMinutes: 25,
    requiresMediaAttachment: true,
  },
  {
    serviceCode: "CDHA-CT-01",
    serviceName: "Chụp cắt lớp vi tính (CT) lồng ngực không cản quang",
    serviceType: "IMAGING",
    category: "imaging",
    subGroup: "CT / MRI",
    description: "Phân giải cao khảo sát tổn thương nhu mô phổi, phế quản, hạch trung thất.",
    estimatedMinutes: 30,
    requiresMediaAttachment: true,
  },
  {
    serviceCode: "CDHA-CT-02",
    serviceName: "Chụp CT sọ não không cản quang",
    serviceType: "IMAGING",
    category: "imaging",
    subGroup: "CT / MRI",
    description: "Đánh giá xuất huyết nội sọ, nhồi máu não hoặc chấn thương sọ não.",
    estimatedMinutes: 25,
    requiresMediaAttachment: true,
  },
  {
    serviceCode: "CDHA-NS-01",
    serviceName: "Nội soi thực quản – dạ dày – tá tràng",
    serviceType: "IMAGING",
    category: "imaging",
    subGroup: "Thăm dò chức năng",
    description: "Quan sát trực tiếp niêm mạc đường tiêu hóa trên và test HP.",
    estimatedMinutes: 35,
    requiresMediaAttachment: true,
  },
  {
    serviceCode: "TDCN-ECG-01",
    serviceName: "Điện tâm đồ 12 chuyển đạo (ECG)",
    serviceType: "IMAGING",
    category: "imaging",
    subGroup: "Thăm dò chức năng",
    description: "Ghi hoạt động điện tim phát hiện rối loạn nhịp và thiếu máu cơ tim.",
    estimatedMinutes: 10,
    requiresMediaAttachment: true,
  },
];

export const PARACLINICAL_ORDER_SETS: ParaclinicalOrderSet[] = [
  {
    id: "set-resp",
    name: "Gói sốt & nhiễm trùng hô hấp",
    description: "CBC + CRP định lượng + X-quang ngực thẳng",
    serviceCodes: ["XN-HH-01", "XN-MD-01", "CDHA-XQ-01"],
  },
  {
    id: "set-cardio",
    name: "Gói tim mạch & tăng huyết áp",
    description: "Sinh hóa gan thận + Bộ mỡ máu + Điện giải đồ + ECG",
    serviceCodes: ["XN-SH-01", "XN-SH-03", "XN-SH-04", "TDCN-ECG-01"],
  },
  {
    id: "set-gi",
    name: "Gói đau thượng vị / tiêu hóa",
    description: "CBC + Sinh hóa gan thận + Siêu âm ổ bụng",
    serviceCodes: ["XN-HH-01", "XN-SH-01", "CDHA-SA-01"],
  },
  {
    id: "set-dm",
    name: "Gói tầm soát đái tháo đường",
    description: "Glucose & HbA1c + Bộ mỡ máu + Tổng phân tích nước tiểu",
    serviceCodes: ["XN-SH-02", "XN-SH-03", "XN-NT-01"],
  },
];

export function findCatalogItem(
  codeOrName: string,
): ParaclinicalCatalogItem | undefined {
  const normalized = codeOrName.trim().toLowerCase();
  return PARACLINICAL_CATALOG.find(
    (item) =>
      item.serviceCode.toLowerCase() === normalized ||
      item.serviceName.toLowerCase() === normalized,
  );
}

export function getMetricTemplatesForService(
  serviceCode?: string,
  serviceName?: string,
): LabMetricTemplate[] {
  const byCode = serviceCode ? findCatalogItem(serviceCode) : undefined;
  if (byCode?.metricTemplates) return byCode.metricTemplates;
  const byName = serviceName ? findCatalogItem(serviceName) : undefined;
  if (byName?.metricTemplates) return byName.metricTemplates;

  const lower = (serviceName || "").toLowerCase();
  if (lower.includes("công thức máu") || lower.includes("cbc")) {
    return (
      findCatalogItem("XN-HH-01")?.metricTemplates ?? []
    );
  }
  if (lower.includes("sinh hóa")) {
    return (
      findCatalogItem("XN-SH-01")?.metricTemplates ?? []
    );
  }
  if (lower.includes("đường huyết") || lower.includes("glucose")) {
    return (
      findCatalogItem("XN-SH-02")?.metricTemplates ?? []
    );
  }
  if (lower.includes("crp")) {
    return (
      findCatalogItem("XN-MD-01")?.metricTemplates ?? []
    );
  }
  return [];
}

export type MetricEvaluationFlag =
  | "empty"
  | "invalid"
  | "qualitative"
  | "normal"
  | "high"
  | "low";

export function evaluateMetricFlag(
  value: string,
  min?: number,
  max?: number,
): MetricEvaluationFlag {
  const trimmed = value.trim();
  if (!trimmed || trimmed === "—") return "empty";
  if (min === undefined && max === undefined) return "qualitative";
  const parsed = Number(trimmed.replace(",", "."));
  if (!Number.isFinite(parsed)) return "invalid";
  if (min !== undefined && parsed < min) return "low";
  if (max !== undefined && parsed > max) return "high";
  return "normal";
}

