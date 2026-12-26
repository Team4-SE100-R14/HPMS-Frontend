import type {
  AdminBedResponse,
  BulkBedImportResponse,
  CreateBedRequest,
  CreateDepartmentRequest,
  DepartmentListQuery,
  DepartmentResponse,
  UpdateDepartmentRequest,
} from "@/types/department";
import { DEPARTMENT_TYPE_OPTIONS } from "@/utils/departments";
import { httpClient } from "./httpClient";

const CATALOG_BASE = "/v1/departments";
const ADMIN_DEPARTMENT_BASE = "/v1/admin/departments";
const ADMIN_BED_BASE = "/v1/admin/beds";

export const DEPARTMENT_CODE_MIN_LENGTH = 2;
export const DEPARTMENT_CODE_MAX_LENGTH = 50;
export const DEPARTMENT_NAME_MAX_LENGTH = 255;
export const BED_ID_MIN_LENGTH = 2;
export const BED_ID_MAX_LENGTH = 50;
export const BED_ROOM_MAX_LENGTH = 50;
export const DEPARTMENT_CODE_PATTERN = /^[A-Za-z0-9_-]+$/;

type RequestOptions = { signal?: AbortSignal };

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/**
 * Read one department of the backend answer. A Java record named `isActive`
 * may be serialised as `isActive` or as `active`, so both are accepted.
 */
export function normalizeDepartment(raw: unknown): DepartmentResponse {
  const record = asRecord(raw);
  const active = record.isActive ?? record.active;
  return {
    departmentCode: asString(record.departmentCode),
    departmentName: asString(record.departmentName),
    departmentType: asString(record.departmentType),
    hasBeds: record.hasBeds === true,
    isActive: active === undefined ? true : active === true,
    staffCount: asCount(record.staffCount),
    bedCount: asCount(record.bedCount),
  };
}

function normalizeDepartmentList(raw: unknown): DepartmentResponse[] {
  return Array.isArray(raw) ? raw.map(normalizeDepartment) : [];
}

function buildQuery(params: DepartmentListQuery) {
  return {
    activeOnly: params.activeOnly,
    hasBeds: params.hasBeds,
    type: params.type?.trim() || undefined,
    q: params.q?.trim() || undefined,
  };
}

export function normalizeDepartmentCode(code: string): string {
  return code.trim().toUpperCase();
}

export interface DepartmentFormValues {
  departmentCode: string;
  departmentName: string;
  departmentType: string;
  hasBeds: boolean;
  isActive: boolean;
}

/** Client-side check of the create/edit form; keys are field names. */
export function validateDepartmentForm(
  values: DepartmentFormValues,
  mode: "create" | "edit",
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (mode === "create") {
    const code = values.departmentCode.trim();
    if (
      code.length < DEPARTMENT_CODE_MIN_LENGTH ||
      code.length > DEPARTMENT_CODE_MAX_LENGTH
    ) {
      errors.departmentCode = `Mã khoa/phòng phải từ ${DEPARTMENT_CODE_MIN_LENGTH} đến ${DEPARTMENT_CODE_MAX_LENGTH} ký tự.`;
    } else if (!DEPARTMENT_CODE_PATTERN.test(code)) {
      errors.departmentCode =
        "Mã khoa/phòng chỉ gồm chữ cái, chữ số, dấu gạch dưới hoặc dấu gạch ngang.";
    }
  }

  const name = values.departmentName.trim();
  if (!name) {
    errors.departmentName = "Tên khoa/phòng không được để trống.";
  } else if (name.length > DEPARTMENT_NAME_MAX_LENGTH) {
    errors.departmentName = `Tên khoa/phòng tối đa ${DEPARTMENT_NAME_MAX_LENGTH} ký tự.`;
  }

  if (!DEPARTMENT_TYPE_OPTIONS.some((o) => o.value === values.departmentType)) {
    errors.departmentType = "Vui lòng chọn loại khoa/phòng.";
  }

  return errors;
}

export function validateBedForm(values: {
  bedId: string;
  roomNumber: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const bedId = values.bedId.trim();
  if (bedId.length < BED_ID_MIN_LENGTH || bedId.length > BED_ID_MAX_LENGTH) {
    errors.bedId = `Mã giường phải từ ${BED_ID_MIN_LENGTH} đến ${BED_ID_MAX_LENGTH} ký tự.`;
  } else if (!DEPARTMENT_CODE_PATTERN.test(bedId)) {
    errors.bedId =
      "Mã giường chỉ gồm chữ cái, chữ số, dấu gạch dưới hoặc dấu gạch ngang.";
  }
  const room = values.roomNumber.trim();
  if (!room) {
    errors.roomNumber = "Số phòng không được để trống.";
  } else if (room.length > BED_ROOM_MAX_LENGTH) {
    errors.roomNumber = `Số phòng tối đa ${BED_ROOM_MAX_LENGTH} ký tự.`;
  }
  return errors;
}

/**
 * Build the minimal PATCH body against the stored record. Returns `null` when
 * nothing changed, so no request is sent for an unchanged form.
 */
export function buildDepartmentUpdatePayload(
  original: DepartmentResponse,
  values: DepartmentFormValues,
): UpdateDepartmentRequest | null {
  const payload: UpdateDepartmentRequest = {};
  const name = values.departmentName.trim();
  if (name && name !== original.departmentName) {
    payload.departmentName = name;
  }
  if (values.departmentType !== original.departmentType) {
    payload.departmentType = values.departmentType;
  }
  if (values.hasBeds !== original.hasBeds) {
    payload.hasBeds = values.hasBeds;
  }
  if (values.isActive !== original.isActive) {
    payload.isActive = values.isActive;
  }
  return Object.keys(payload).length > 0 ? payload : null;
}

/** Whether a bed may be added to this department, with the reason when not. */
export function getBedCreationBlockReason(
  department: Pick<DepartmentResponse, "hasBeds" | "isActive">,
): string | null {
  if (!department.isActive) {
    return "Khoa/phòng đã ngừng hoạt động nên không thể thêm giường bệnh.";
  }
  if (!department.hasBeds) {
    return "Khoa/phòng này chưa bật tùy chọn quản lý giường bệnh. Hãy bật tùy chọn này trong phần chỉnh sửa khoa/phòng trước khi thêm giường.";
  }
  return null;
}

/**
 * The bed option cannot be switched off while the department still owns beds
 * (`DEP_006`); beds cannot be removed, so the option stays on.
 */
export function isHasBedsToggleLocked(
  department: Pick<DepartmentResponse, "hasBeds" | "bedCount">,
): boolean {
  return department.hasBeds && department.bedCount > 0;
}

/** Counts that will make the backend refuse a deletion (`DEP_004`). */
export function getDeleteBlockers(
  department: Pick<DepartmentResponse, "staffCount" | "bedCount">,
): string[] {
  const blockers: string[] = [];
  if (department.staffCount > 0) {
    blockers.push(`${department.staffCount} nhân viên`);
  }
  if (department.bedCount > 0) {
    blockers.push(`${department.bedCount} giường bệnh`);
  }
  return blockers;
}

export const departmentService = {
  /** Active departments for staff screens (`GET /v1/departments`). */
  async listDepartments(
    params: DepartmentListQuery = {},
    options?: RequestOptions,
  ): Promise<DepartmentResponse[]> {
    const data = await httpClient.get<unknown>(CATALOG_BASE, {
      query: buildQuery({ activeOnly: true, ...params }),
      signal: options?.signal,
    });
    return normalizeDepartmentList(data);
  },

  async listAdminDepartments(
    params: DepartmentListQuery = {},
    options?: RequestOptions,
  ): Promise<DepartmentResponse[]> {
    const data = await httpClient.get<unknown>(ADMIN_DEPARTMENT_BASE, {
      query: buildQuery({ activeOnly: false, ...params }),
      signal: options?.signal,
    });
    return normalizeDepartmentList(data);
  },

  async getAdminDepartment(
    departmentCode: string,
    options?: RequestOptions,
  ): Promise<DepartmentResponse> {
    const data = await httpClient.get<unknown>(
      `${ADMIN_DEPARTMENT_BASE}/${encodeURIComponent(departmentCode.trim())}`,
      { signal: options?.signal },
    );
    return normalizeDepartment(data);
  },

  async createDepartment(
    payload: CreateDepartmentRequest,
  ): Promise<DepartmentResponse> {
    const data = await httpClient.post<unknown>(ADMIN_DEPARTMENT_BASE, {
      ...payload,
      departmentCode: normalizeDepartmentCode(payload.departmentCode),
      departmentName: payload.departmentName.trim(),
    });
    return normalizeDepartment(data);
  },

  async updateDepartment(
    departmentCode: string,
    payload: UpdateDepartmentRequest,
  ): Promise<DepartmentResponse> {
    const data = await httpClient.patch<unknown>(
      `${ADMIN_DEPARTMENT_BASE}/${encodeURIComponent(departmentCode.trim())}`,
      payload,
    );
    return normalizeDepartment(data);
  },

  deleteDepartment(departmentCode: string): Promise<void> {
    return httpClient.delete<void>(
      `${ADMIN_DEPARTMENT_BASE}/${encodeURIComponent(departmentCode.trim())}`,
    );
  },

  async listBeds(
    departmentCode?: string,
    options?: RequestOptions,
  ): Promise<AdminBedResponse[]> {
    const data = await httpClient.get<AdminBedResponse[] | null>(
      ADMIN_BED_BASE,
      {
        query: { departmentCode: departmentCode?.trim() || undefined },
        signal: options?.signal,
      },
    );
    return Array.isArray(data) ? data : [];
  },

  createBed(payload: CreateBedRequest): Promise<AdminBedResponse> {
    return httpClient.post<AdminBedResponse>(ADMIN_BED_BASE, {
      bedId: payload.bedId.trim(),
      roomNumber: payload.roomNumber.trim(),
      departmentCode: payload.departmentCode.trim(),
    });
  },

  async importBedsFromFile(
    departmentCode: string,
    file: File,
  ): Promise<BulkBedImportResponse> {
    const formData = new FormData();
    formData.append("departmentCode", departmentCode.trim());
    formData.append("file", file);
    return httpClient.post<BulkBedImportResponse>(
      `${ADMIN_BED_BASE}/import`,
      formData,
    );
  },

  async downloadBedImportTemplate(): Promise<Blob> {
    const { blob } = await httpClient.requestBlob(
      `${ADMIN_BED_BASE}/import-template`,
      { method: "GET" },
    );
    return blob;
  },
};

export default departmentService;
