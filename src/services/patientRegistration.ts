import { ApiError, getErrorMessage } from "./apiError";
import { httpClient } from "./httpClient";

export type PatientRegistrationRequest = {
  patientCode: string;
  citizenId: string;
  dateOfBirth: string;
  password: string;
  healthDataConsent: boolean;
};

export type PatientRegistrationErrors = Partial<
  Record<keyof PatientRegistrationRequest, string>
>;

export type PatientAccountResponse = {
  patientCode: string;
  username: string;
};

export type PatientRegistrationResult =
  | { ok: true; patientCode: string }
  | { ok: false; message: string; fieldErrors?: PatientRegistrationErrors };

const REGISTRATION_FIELDS: ReadonlySet<keyof PatientRegistrationRequest> =
  new Set([
    "patientCode",
    "citizenId",
    "dateOfBirth",
    "password",
    "healthDataConsent",
  ]);

function mapRegistrationFieldErrors(
  fieldErrors?: Record<string, string>,
): PatientRegistrationErrors | undefined {
  if (!fieldErrors) return undefined;
  const mapped: PatientRegistrationErrors = {};
  for (const [key, value] of Object.entries(fieldErrors)) {
    if (
      REGISTRATION_FIELDS.has(key as keyof PatientRegistrationRequest) &&
      typeof value === "string" &&
      value.trim()
    ) {
      mapped[key as keyof PatientRegistrationRequest] = value.trim();
    }
  }
  return Object.keys(mapped).length > 0 ? mapped : undefined;
}

export async function registerPatientAccount(
  request: PatientRegistrationRequest,
): Promise<PatientRegistrationResult> {
  const sanitizedRequest: PatientRegistrationRequest = {
    patientCode: request.patientCode.trim(),
    citizenId: request.citizenId.replace(/\s+/g, ""),
    dateOfBirth: request.dateOfBirth.trim(),
    password: request.password,
    healthDataConsent: Boolean(request.healthDataConsent),
  };
  try {
    const data = await httpClient.post<PatientAccountResponse>(
      "/v1/public/patient-accounts",
      sanitizedRequest,
      {
        skipAuth: true,
        skipRefresh: true,
        timeoutMs: 15_000,
      },
    );

    if (data && typeof data.patientCode === "string" && data.patientCode.trim()) {
      return { ok: true, patientCode: data.patientCode.trim() };
    }

    return {
      ok: false,
      message: "Hệ thống tạm thời không thể xử lý đăng ký. Vui lòng thử lại sau.",
    };
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.isNetworkError || error.isTimeout) {
        return {
          ok: false,
          message:
            "Không nhận được phản hồi từ máy chủ. Bạn có thể thử đăng nhập bằng thông tin vừa nhập trước khi gửi lại.",
        };
      }

      return {
        ok: false,
        message: error.message,
        fieldErrors:
          error.status === 400
            ? mapRegistrationFieldErrors(error.fieldErrors)
            : undefined,
      };
    }

    return {
      ok: false,
      message: getErrorMessage(
        error,
        "Hệ thống tạm thời không thể xử lý đăng ký. Vui lòng thử lại sau.",
      ),
    };
  }
}
