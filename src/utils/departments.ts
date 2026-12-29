import type {
  DepartmentOption,
  DepartmentResponse,
} from "@/types/department";

export type HospitalDepartmentCode =
  | "DEP_EMERGENCY"
  | "DEP_OUTPATIENT"
  | "DEP_INPATIENT"
  | "DEP_PARACLINICAL"
  | "DEP_LABORATORY"
  | "DEP_RADIOLOGY";

export type HospitalDepartmentType =
  | "EMERGENCY"
  | "OUTPATIENT"
  | "INPATIENT"
  | "PARACLINICAL";

/**
 * Departments are configured by the administrator, so a code is any string the
 * backend returns. The five seeded departments below are only an offline
 * fallback while the catalog request has not answered (or failed).
 */
export interface HospitalDepartmentMeta {
  code: string;
  name: string;
  englishName?: string;
  type: string;
}

export const DEPARTMENT_NAMES = [
  "Khoa Cấp cứu",
  "Phòng khám Ngoại trú",
  "Khoa Nội trú",
  "Khoa Cận lâm sàng",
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

/** Khoa cận lâm sàng hợp nhất của KTV CLS */
export const PARACLINICAL_DEPARTMENTS = [
  "Khoa Cận lâm sàng",
] as const;

export type ParaclinicalDepartmentName =
  (typeof PARACLINICAL_DEPARTMENTS)[number];

/** Offline fallback of the seeded departments (unified DEP_PARACLINICAL). */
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
    code: "DEP_PARACLINICAL",
    name: "Khoa Cận lâm sàng",
    englishName: "Paraclinical Department",
    type: "PARACLINICAL",
  },
];

export const DEPARTMENT_TYPE_OPTIONS: ReadonlyArray<{
  value: string;
  label: string;
}> = [
  { value: "EMERGENCY", label: "Cấp cứu" },
  { value: "OUTPATIENT", label: "Ngoại trú" },
  { value: "INPATIENT", label: "Nội trú" },
  { value: "PARACLINICAL", label: "Cận lâm sàng" },
  { value: "ADMINISTRATIVE", label: "Hành chính" },
  { value: "OTHER", label: "Khác" },
];

const DEPARTMENT_TYPE_LABELS: Readonly<Record<string, string>> =
  Object.fromEntries(
    DEPARTMENT_TYPE_OPTIONS.map((option) => [option.value, option.label]),
  );

export function getDepartmentTypeLabel(type: string): string {
  return DEPARTMENT_TYPE_LABELS[type] ?? type;
}

const DEPARTMENT_NAME_BY_CODE: Readonly<Record<string, string>> = {
  ...Object.fromEntries(HOSPITAL_DEPARTMENTS.map((dept) => [dept.code, dept.name])),
  DEP_LABORATORY: "Khoa Xét nghiệm",
  DEP_RADIOLOGY: "Khoa Chẩn đoán hình ảnh",
};

/** Names learnt from the backend catalog; they win over the static fallback. */
const runtimeDepartmentNames = new Map<string, string>();

export function registerDepartmentNames(
  entries: ReadonlyArray<Pick<DepartmentResponse, "departmentCode" | "departmentName">>,
): void {
  for (const entry of entries) {
    if (entry.departmentCode && entry.departmentName) {
      runtimeDepartmentNames.set(entry.departmentCode, entry.departmentName);
    }
  }
}

export function resetDepartmentNamesForTests(): void {
  runtimeDepartmentNames.clear();
}

export function getDepartmentName(code: string): string {
  return (
    runtimeDepartmentNames.get(code) ?? DEPARTMENT_NAME_BY_CODE[code] ?? code
  );
}

export function toDepartmentOptions(
  departments: readonly DepartmentResponse[],
): DepartmentOption[] {
  return departments.map((dept) => ({
    code: dept.departmentCode,
    name: dept.departmentName,
    type: dept.departmentType,
    hasBeds: dept.hasBeds,
    isActive: dept.isActive,
  }));
}

/** The seeded departments as options, used until the catalog answers. */
export function fallbackDepartmentOptions(
  filter: { hasBeds?: boolean } = {},
): DepartmentOption[] {
  return HOSPITAL_DEPARTMENTS.map((dept) => ({
    code: dept.code,
    name: dept.name,
    type: dept.type,
    hasBeds: dept.type === "INPATIENT",
    isActive: true,
  })).filter(
    (option) => filter.hasBeds === undefined || option.hasBeds === filter.hasBeds,
  );
}

/**
 * Options for a checkbox/select list that must also show departments a record
 * already points to (for example a staff member of a department that has since
 * been deactivated), without offering them as a fresh choice.
 */
export function mergeAssignedDepartments(
  options: readonly DepartmentOption[],
  assignedCodes: readonly string[],
): DepartmentOption[] {
  const known = new Set(options.map((option) => option.code));
  const missing = assignedCodes
    .filter((code, index) => assignedCodes.indexOf(code) === index)
    .filter((code) => !known.has(code))
    .map<DepartmentOption>((code) => ({
      code,
      name: getDepartmentName(code),
      type: "",
      hasBeds: false,
      isActive: false,
    }));
  return [...options, ...missing];
}

/**
 * Mirrors BE `StaffAccountServiceImpl.requireRoleDepartmentCompatibility`:
 * `PARACLINICAL_TECHNICIAN` may only belong to `PARACLINICAL` departments,
 * while clinical/front-desk roles (`DOCTOR`, `NURSE`, `RECEPTIONIST`) cannot be assigned to `PARACLINICAL`.
 */
export function isDepartmentAllowedForRole(
  role: string,
  departmentType: string,
): boolean {
  const normalizedRole = role.trim().toUpperCase();
  const normalizedType = departmentType.trim().toUpperCase();
  if (normalizedRole === "PARACLINICAL_TECHNICIAN") {
    return normalizedType === "PARACLINICAL";
  }
  if (
    normalizedRole === "DOCTOR" ||
    normalizedRole === "NURSE" ||
    normalizedRole === "RECEPTIONIST"
  ) {
    return normalizedType !== "PARACLINICAL";
  }
  return true;
}

export function filterDepartmentsForRole(
  options: readonly DepartmentOption[],
  role: string,
): DepartmentOption[] {
  return options.filter((dept) => isDepartmentAllowedForRole(role, dept.type));
}
