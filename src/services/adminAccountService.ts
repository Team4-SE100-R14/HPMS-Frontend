import type {
  CreateStaffAccountRequest,
  PatientAccountAdminResponse,
  PatientAccountListQuery,
  PatientAccountListResult,
  PatientTemporaryPasswordResponse,
  StaffAccountCreatedResponse,
  StaffAccountListQuery,
  StaffAccountListResult,
  StaffAccountResponse,
  TemporaryPasswordResponse,
  UpdateStaffAccountRequest,
} from "@/types/account";
import type { Gender } from "@/types/auth";
import type { PaginationMeta } from "@/types/common";
import { httpClient } from "./httpClient";

const STAFF_BASE = "/v1/admin/staff-accounts";
const PATIENT_BASE = "/v1/admin/patient-accounts";

function normalizePagination(
  meta: PaginationMeta | null | undefined,
  page: number,
  size: number,
  itemCount: number,
): PaginationMeta {
  if (meta) {
    return meta;
  }
  const safeSize = Math.max(1, size);
  const totalElements = itemCount;
  const totalPages = Math.max(1, Math.ceil(totalElements / safeSize));
  return {
    page,
    size: safeSize,
    totalElements,
    totalPages,
    hasNext: page + 1 < totalPages,
    hasPrevious: page > 0,
  };
}

export interface StaffProfileEditValues {
  fullName: string;
  dateOfBirth: string;
  gender: Gender;
  address: string;
  phoneNumber: string;
  citizenId: string;
  clearCitizenId: boolean;
  departmentCodes: string[];
}

function sameDepartmentSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  if (setA.size !== b.length) return false;
  return b.every((code) => setA.has(code));
}

/**
 * Build a minimal `UpdateStaffAccountRequest` diff against the original record.
 * Returns `null` when no field actually changed (preventing backend ACC_010).
 */
export function buildStaffUpdatePayload(
  original: StaffAccountResponse,
  values: StaffProfileEditValues,
): UpdateStaffAccountRequest | null {
  const payload: UpdateStaffAccountRequest = {};
  const nextName = values.fullName.trim();
  const nextAddress = values.address.trim();
  const nextPhone = values.phoneNumber.trim();
  const nextCitizenId = values.citizenId.trim();
  const nextDepartments = Array.from(
    new Set(values.departmentCodes.map((code) => code.trim()).filter(Boolean)),
  );

  if (nextName && nextName !== original.fullName) {
    payload.fullName = nextName;
  }
  if (values.dateOfBirth && values.dateOfBirth !== original.dateOfBirth) {
    payload.dateOfBirth = values.dateOfBirth;
  }
  if (values.gender && values.gender !== original.gender) {
    payload.gender = values.gender;
  }
  if (nextAddress && nextAddress !== original.address) {
    payload.address = nextAddress;
  }
  if (nextPhone) {
    payload.phoneNumber = nextPhone;
  }
  if (values.clearCitizenId) {
    if (original.citizenIdMasked) {
      payload.citizenId = "";
    }
  } else if (nextCitizenId) {
    payload.citizenId = nextCitizenId;
  }
  if (!sameDepartmentSet(original.departmentCodes, nextDepartments)) {
    payload.departmentCodes = nextDepartments;
  }

  return Object.keys(payload).length > 0 ? payload : null;
}

export const adminAccountService = {
  async listStaffAccounts(
    params: StaffAccountListQuery = {},
    options?: { signal?: AbortSignal },
  ): Promise<StaffAccountListResult> {
    const page = params.page ?? 0;
    const size = params.size ?? 20;
    const trimmedQuery = params.q?.trim() || undefined;
    const trimmedDept = params.departmentCode?.trim() || undefined;

    const envelope = await httpClient.requestEnvelope<StaffAccountResponse[]>(
      STAFF_BASE,
      {
        method: "GET",
        query: {
          role: params.role,
          status: params.status,
          departmentCode: trimmedDept,
          q: trimmedQuery,
          page,
          size,
        },
        signal: options?.signal,
      },
    );

    const items = Array.isArray(envelope.data) ? envelope.data : [];
    return {
      items,
      pagination: normalizePagination(
        envelope.pagination,
        page,
        size,
        items.length,
      ),
    };
  },

  getStaffAccount(
    staffId: string,
    options?: { signal?: AbortSignal },
  ): Promise<StaffAccountResponse> {
    return httpClient.get<StaffAccountResponse>(
      `${STAFF_BASE}/${encodeURIComponent(staffId.trim())}`,
      { signal: options?.signal },
    );
  },

  createStaffAccount(
    payload: CreateStaffAccountRequest,
  ): Promise<StaffAccountCreatedResponse> {
    return httpClient.post<StaffAccountCreatedResponse>(STAFF_BASE, payload);
  },

  updateStaffAccount(
    staffId: string,
    payload: UpdateStaffAccountRequest,
  ): Promise<StaffAccountResponse> {
    return httpClient.patch<StaffAccountResponse>(
      `${STAFF_BASE}/${encodeURIComponent(staffId.trim())}`,
      payload,
    );
  },

  lockStaffAccount(staffId: string, reason: string): Promise<void> {
    return httpClient.post<void>(
      `${STAFF_BASE}/${encodeURIComponent(staffId.trim())}/lock`,
      { reason: reason.trim() },
    );
  },

  unlockStaffAccount(staffId: string): Promise<void> {
    return httpClient.post<void>(
      `${STAFF_BASE}/${encodeURIComponent(staffId.trim())}/unlock`,
    );
  },

  resetStaffPassword(staffId: string): Promise<TemporaryPasswordResponse> {
    return httpClient.post<TemporaryPasswordResponse>(
      `${STAFF_BASE}/${encodeURIComponent(staffId.trim())}/reset-password`,
    );
  },

  resetStaffMfa(staffId: string, reason: string): Promise<void> {
    return httpClient.post<void>(
      `${STAFF_BASE}/${encodeURIComponent(staffId.trim())}/reset-mfa`,
      { reason: reason.trim() },
    );
  },

  async listPatientAccounts(
    query: PatientAccountListQuery = {},
    options?: { signal?: AbortSignal },
  ): Promise<PatientAccountListResult> {
    const rawPage = query.page ?? 0;
    const rawSize = query.size ?? 20;
    const page = Number.isFinite(rawPage) ? Math.max(0, Math.floor(rawPage)) : 0;
    const size = Number.isFinite(rawSize)
      ? Math.min(100, Math.max(1, Math.floor(rawSize)))
      : 20;

    const envelope = await httpClient.requestEnvelope<
      PatientAccountAdminResponse[]
    >(PATIENT_BASE, {
      method: "GET",
      query: {
        status: query.status || undefined,
        q: query.q?.trim() || undefined,
        page,
        size,
      },
      signal: options?.signal,
    });

    const items = Array.isArray(envelope.data) ? envelope.data : [];
    return {
      items,
      pagination: normalizePagination(
        envelope.pagination,
        page,
        size,
        items.length,
      ),
    };
  },

  getPatientAccount(
    patientCode: string,
    options?: { signal?: AbortSignal },
  ): Promise<PatientAccountAdminResponse> {
    return httpClient.get<PatientAccountAdminResponse>(
      `${PATIENT_BASE}/${encodeURIComponent(patientCode.trim())}`,
      { signal: options?.signal },
    );
  },

  lockPatientAccount(patientCode: string, reason: string): Promise<void> {
    return httpClient.post<void>(
      `${PATIENT_BASE}/${encodeURIComponent(patientCode.trim())}/lock`,
      { reason: reason.trim() },
    );
  },

  unlockPatientAccount(patientCode: string): Promise<void> {
    return httpClient.post<void>(
      `${PATIENT_BASE}/${encodeURIComponent(patientCode.trim())}/unlock`,
    );
  },

  resetPatientPassword(
    patientCode: string,
  ): Promise<PatientTemporaryPasswordResponse> {
    return httpClient.post<PatientTemporaryPasswordResponse>(
      `${PATIENT_BASE}/${encodeURIComponent(patientCode.trim())}/reset-password`,
    );
  },

  resetPatientMfa(patientCode: string, reason: string): Promise<void> {
    return httpClient.post<void>(
      `${PATIENT_BASE}/${encodeURIComponent(patientCode.trim())}/reset-mfa`,
      { reason: reason.trim() },
    );
  },

  lockPatientHealthRecord(
    patientCode: string,
    reason: string,
  ): Promise<PatientAccountAdminResponse> {
    return httpClient.post<PatientAccountAdminResponse>(
      `${PATIENT_BASE}/${encodeURIComponent(patientCode.trim())}/health-record/lock`,
      { reason: reason.trim() },
    );
  },
};

export default adminAccountService;

