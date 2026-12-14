export type HospitalDepartmentCode =
  | "DEP_EMERGENCY"
  | "DEP_OUTPATIENT"
  | "DEP_INPATIENT"
  | "DEP_LABORATORY"
  | "DEP_RADIOLOGY";

export type HospitalDepartmentType =
  | "EMERGENCY"
  | "OUTPATIENT"
  | "INPATIENT"
  | "PARACLINICAL";

export interface HospitalDepartmentMeta {
  code: HospitalDepartmentCode;
  name: HospitalDepartmentName;
  englishName: string;
  type: HospitalDepartmentType;
}

export const DEPARTMENT_NAMES = [
  "Khoa Cấp cứu",
  "Phòng khám Ngoại trú",
  "Khoa Nội trú",
  "Khoa Xét nghiệm",
  "Khoa Chẩn đoán hình ảnh",
] as const;

export type HospitalDepartmentName = (typeof DEPARTMENT_NAMES)[number];

/** 3 khoa lâm sàng nơi bác sĩ trực thuộc theo SRS & 01_seed_departments.sql */
export const DOCTOR_DEPARTMENTS = [
  "Phòng khám Ngoại trú",
  "Khoa Nội trú",
  "Khoa Cấp cứu",
] as const;

export type DoctorDepartmentName = (typeof DOCTOR_DEPARTMENTS)[number];

/** Các khoa có giường bệnh nội trú / lưu bệnh */
export const INPATIENT_BED_DEPARTMENTS = [
  "Khoa Nội trú",
  "Khoa Cấp cứu",
] as const;

export type InpatientBedDepartmentName =
  (typeof INPATIENT_BED_DEPARTMENTS)[number];

/** 2 khoa cận lâm sàng của KTV CLS */
export const PARACLINICAL_DEPARTMENTS = [
  "Khoa Xét nghiệm",
  "Khoa Chẩn đoán hình ảnh",
] as const;

export type ParaclinicalDepartmentName =
  (typeof PARACLINICAL_DEPARTMENTS)[number];

export const HOSPITAL_DEPARTMENTS: readonly HospitalDepartmentMeta[] = [
  {
    code: "DEP_EMERGENCY",
    name: "Khoa Cấp cứu",
    englishName: "Emergency Department",
    type: "EMERGENCY",
  },
  {
    code: "DEP_OUTPATIENT",
    name: "Phòng khám Ngoại trú",
    englishName: "Outpatient Clinic",
    type: "OUTPATIENT",
  },
  {
    code: "DEP_INPATIENT",
    name: "Khoa Nội trú",
    englishName: "General Inpatient Ward",
    type: "INPATIENT",
  },
  {
    code: "DEP_LABORATORY",
    name: "Khoa Xét nghiệm",
    englishName: "Laboratory Department",
    type: "PARACLINICAL",
  },
  {
    code: "DEP_RADIOLOGY",
    name: "Khoa Chẩn đoán hình ảnh",
    englishName: "Radiology Department",
    type: "PARACLINICAL",
  },
];

const DEPARTMENT_NAME_BY_CODE: Readonly<Record<string, string>> =
  Object.fromEntries(HOSPITAL_DEPARTMENTS.map((dept) => [dept.code, dept.name]));

export function getDepartmentName(code: string): string {
  return DEPARTMENT_NAME_BY_CODE[code] ?? code;
}

