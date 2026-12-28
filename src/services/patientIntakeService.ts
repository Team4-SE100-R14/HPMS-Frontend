import type { Gender } from "@/types/auth";
import type {
  PatientDetailResponse,
  PatientRegisteredResponse,
  PatientSummaryResponse,
  PiiAttribute,
  RegisterPatientRequest,
  SearchPatientRequest,
  UnmaskResponse,
} from "@/types/patient";
import { httpClient } from "./httpClient";

const PATIENTS_BASE = "/v1/patients";

export type PatientSearchMode = "cccd" | "phone" | "name_dob";

export interface PatientSearchInput {
  cccd: string;
  phone: string;
  fullName: string;
  dateOfBirth: string;
}

export interface PatientRegistrationFormInput {
  fullName: string;
  dateOfBirth: string;
  gender: Gender | "";
  phoneNumber: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  citizenId: string;
  healthInsuranceNumber: string;
  address: string;
}

const FULL_NAME_PATTERN = /^\p{L}[\p{L} .'’-]{1,99}$/u;
const CITIZEN_ID_PATTERN = /^\d{12}$/;
const PHONE_PATTERN = /^0\d{9}$/;
const INSURANCE_PATTERN = /^[A-Za-z0-9]{10,20}$/;

const GENDER_LABEL_MAP: Readonly<Record<string, string>> = {
  MALE: "Nam",
  FEMALE: "Nữ",
  OTHER: "Khác",
};

/**
 * Format BE `Gender` enum (`MALE` | `FEMALE` | `OTHER`) into Vietnamese display label.
 */
export function formatPatientGender(gender?: string | null): string {
  if (!gender) return "—";
  return GENDER_LABEL_MAP[gender] ?? gender;
}

/**
 * Validate front-desk patient lookup criteria matching BE `PatientSearchCriterion`.
 */
export function validatePatientSearch(
  mode: PatientSearchMode,
  input: PatientSearchInput,
  todayIso: string,
): { request?: SearchPatientRequest; error?: string } {
  if (mode === "cccd") {
    const digits = input.cccd.replace(/\D/g, "");
    if (!digits) {
      return { error: "Vui lòng nhập 12 chữ số CCCD để tra cứu." };
    }
    if (!CITIZEN_ID_PATTERN.test(digits)) {
      return { error: "Số CCCD phải gồm đúng 12 chữ số." };
    }
    return { request: { citizenId: digits } };
  }

  if (mode === "phone") {
    const digits = input.phone.replace(/\D/g, "");
    if (!digits) {
      return {
        error: "Vui lòng nhập số điện thoại 10 chữ số (bắt đầu bằng 0).",
      };
    }
    if (!PHONE_PATTERN.test(digits)) {
      return {
        error: "Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0.",
      };
    }
    return { request: { phoneNumber: digits } };
  }

  const fullName = input.fullName.trim().replace(/\s+/g, " ");
  const dateOfBirth = input.dateOfBirth.trim();
  if (!fullName) {
    return {
      error: "Vui lòng nhập Họ và tên (tối thiểu 2 ký tự) để tra cứu.",
    };
  }
  if (!dateOfBirth && fullName.length < 2) {
    return {
      error: "Vui lòng nhập ít nhất 2 ký tự Họ và tên để tra cứu.",
    };
  }
  if (fullName.length > 100) {
    return { error: "Họ tên tối đa 100 ký tự." };
  }
  if (dateOfBirth && dateOfBirth >= todayIso) {
    return { error: "Ngày sinh phải trước ngày hiện tại." };
  }
  return {
    request: dateOfBirth ? { fullName, dateOfBirth } : { fullName },
  };
}

/**
 * Validate and normalize patient registration input against BE `RegisterPatientRequest`.
 */
export function validatePatientRegistration(
  input: PatientRegistrationFormInput,
  todayIso: string,
): { payload?: RegisterPatientRequest; errors: Record<string, string> } {
  const errors: Record<string, string> = {};

  const fullName = input.fullName.trim().replace(/\s+/g, " ");
  if (!fullName) {
    errors.fullName = "Họ tên không được để trống.";
  } else if (!FULL_NAME_PATTERN.test(fullName)) {
    errors.fullName =
      "Họ tên gồm 2 đến 100 ký tự, chỉ chứa chữ cái, khoảng trắng, dấu chấm, gạch nối hoặc dấu nháy.";
  }

  const dateOfBirth = input.dateOfBirth.trim();
  if (!dateOfBirth) {
    errors.dateOfBirth = "Ngày sinh không được để trống.";
  } else if (dateOfBirth >= todayIso) {
    errors.dateOfBirth = "Ngày sinh phải trước ngày hiện tại.";
  }

  if (
    input.gender !== "MALE" &&
    input.gender !== "FEMALE" &&
    input.gender !== "OTHER"
  ) {
    errors.gender = "Giới tính phải là Nam, Nữ hoặc Khác.";
  }

  const phoneNumber = input.phoneNumber.trim();
  if (!phoneNumber) {
    errors.phoneNumber = "Số điện thoại không được để trống.";
  } else if (!PHONE_PATTERN.test(phoneNumber)) {
    errors.phoneNumber =
      "Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0.";
  }

  const emergencyContactName = input.emergencyContactName.trim();
  if (!emergencyContactName) {
    errors.emergencyContactName =
      "Tên người liên hệ khẩn cấp không được để trống.";
  } else if (emergencyContactName.length > 100) {
    errors.emergencyContactName =
      "Tên người liên hệ khẩn cấp tối đa 100 ký tự.";
  }

  const emergencyContactPhone = input.emergencyContactPhone.trim();
  if (!emergencyContactPhone) {
    errors.emergencyContactPhone =
      "Số điện thoại người liên hệ khẩn cấp không được để trống.";
  } else if (!PHONE_PATTERN.test(emergencyContactPhone)) {
    errors.emergencyContactPhone =
      "Số điện thoại người liên hệ khẩn cấp phải gồm 10 chữ số và bắt đầu bằng 0.";
  }

  const citizenId = input.citizenId.trim();
  if (!citizenId) {
    errors.citizenId = "Số CCCD không được để trống.";
  } else if (!CITIZEN_ID_PATTERN.test(citizenId)) {
    errors.citizenId = "Số CCCD phải bao gồm đúng 12 chữ số.";
  }

  const healthInsuranceNumber = input.healthInsuranceNumber.trim();
  if (
    healthInsuranceNumber &&
    !INSURANCE_PATTERN.test(healthInsuranceNumber)
  ) {
    errors.healthInsuranceNumber =
      "Số thẻ BHYT gồm 10 đến 20 chữ cái hoặc chữ số.";
  }

  const address = input.address.trim();
  if (address.length > 255) {
    errors.address = "Địa chỉ tối đa 255 ký tự.";
  }

  if (Object.keys(errors).length > 0 || !input.gender) {
    return { errors };
  }

  return {
    errors,
    payload: {
      fullName,
      dateOfBirth,
      gender: input.gender,
      phoneNumber,
      emergencyContactName,
      emergencyContactPhone,
      citizenId,
      healthInsuranceNumber: healthInsuranceNumber || null,
      address: address || null,
    },
  };
}

export const patientIntakeService = {
  /**
   * Look up patients using PII in POST body (`PatientIntakeController.search`).
   */
  async searchPatients(
    payload: SearchPatientRequest,
  ): Promise<PatientSummaryResponse[]> {
    const sanitized: SearchPatientRequest = {
      ...payload,
      citizenId: payload.citizenId?.replace(/\s+/g, ""),
      phoneNumber: payload.phoneNumber?.replace(/\s+/g, ""),
      fullName: payload.fullName?.trim(),
      dateOfBirth: payload.dateOfBirth?.trim(),
    };
    const data = await httpClient.post<PatientSummaryResponse[]>(
      `${PATIENTS_BASE}/search`,
      sanitized,
    );
    return Array.isArray(data) ? data : [];
  },

  /**
   * Fetch display-masked patient detail by patient code (`BN-YY-xxxx`).
   */
  getPatientDetail(patientId: string): Promise<PatientDetailResponse> {
    return httpClient.get<PatientDetailResponse>(
      `${PATIENTS_BASE}/${encodeURIComponent(patientId.trim())}`,
    );
  },

  /**
   * Register a new patient and lifetime health record (`UC-ADM-02`).
   */
  registerPatient(
    payload: RegisterPatientRequest,
  ): Promise<PatientRegisteredResponse> {
    const sanitized: RegisterPatientRequest = {
      ...payload,
      fullName: payload.fullName.trim(),
      dateOfBirth: payload.dateOfBirth.trim(),
      phoneNumber: payload.phoneNumber.replace(/\s+/g, ""),
      emergencyContactName: payload.emergencyContactName.trim(),
      emergencyContactPhone: payload.emergencyContactPhone.replace(/\s+/g, ""),
      citizenId: payload.citizenId.replace(/\s+/g, ""),
      healthInsuranceNumber: payload.healthInsuranceNumber
        ? payload.healthInsuranceNumber.replace(/\s+/g, "").toUpperCase()
        : null,
      address: payload.address ? payload.address.trim() : null,
    };
    return httpClient.post<PatientRegisteredResponse>(PATIENTS_BASE, sanitized);
  },

  /**
   * Audited unmask of a single masked PII field (`PatientController.unmask`).
   */
  unmaskPatientField(
    patientId: string,
    attribute: PiiAttribute,
  ): Promise<UnmaskResponse> {
    return httpClient.post<UnmaskResponse>(
      `${PATIENTS_BASE}/${encodeURIComponent(patientId.trim())}/unmask`,
      { attribute },
    );
  },
};

export default patientIntakeService;
