import type {
  LockPrescriptionRequest,
  MedicationSuggestionResponse,
  PrescriptionLineRequest,
  PrescriptionResponse,
  PrescriptionSafetyWarningItem,
  PrescriptionWorkspaceResponse,
  ReplacePrescriptionRequest,
  SafetyCheckRequest,
  SafetyCheckResponse,
  SavePrescriptionRequest,
} from "@/types/prescription";
import { ApiError } from "./apiError";
import { httpClient } from "./httpClient";

const PRESCRIPTIONS_BASE = "/v1/prescriptions";
const ENCOUNTERS_BASE = "/v1/encounters";
const MEDICATIONS_BASE = "/v1/medications";

export const MEDICATION_SEARCH_MIN_LENGTH = 2;
export const MEDICATION_SEARCH_DEFAULT_LIMIT = 10;
export const MEDICATION_SEARCH_MAX_LIMIT = 20;

export const PRESCRIPTION_LINE_TEXT_MIN = 2;
export const PRESCRIPTION_LINE_TEXT_MAX = 255;
export const PRESCRIPTION_INSTRUCTIONS_MAX = 500;
export const PRESCRIPTION_MAX_LINES = 50;

export const SAFETY_JUSTIFICATION_MIN_LENGTH = 5;
export const SAFETY_JUSTIFICATION_MAX_LENGTH = 1000;

export const REPLACEMENT_REASON_MIN_LENGTH = 5;
export const REPLACEMENT_REASON_MAX_LENGTH = 2000;

export const WARNING_TYPE_ALLERGY = "ALLERGY";
export const WARNING_TYPE_INTERACTION = "INTERACTION";
export const WARNING_TYPE_INTERACTION_UNVERIFIED = "INTERACTION_UNVERIFIED";

export interface PrescriptionLineFormInput {
  detailId?: string | null;
  medicationId: string;
  quantity: string | number;
  dosageInstructions: string;
  administrationRoute: string;
  usageFrequency: string;
  durationDays: string | number;
}

export interface PrescriptionLineValidationResult {
  payload?: PrescriptionLineRequest;
  errors: Record<string, string>;
}

export interface FlaggedLineBadge {
  type: "allergy-severe" | "ddi-severe" | "allergy-warning" | "ddi-warning";
  label: string;
}

function formatAllergySeverityVi(severity?: string | null): string {
  const upper = severity?.toUpperCase() ?? "";
  if (upper === "ANAPHYLAXIS") return "Sốc phản vệ";
  if (upper === "SEVERE") return "Nghiêm trọng";
  if (upper === "MODERATE") return "Trung bình";
  if (upper === "MILD") return "Nhẹ";
  return severity || "Lưu ý";
}

/**
 * Count Unicode letters and digits in a search query (mirrors Backend `MedicationSearchServiceImpl`).
 */
export function countSearchAlphaNumeric(query: string): number {
  const matches = query.match(/\p{L}|\p{N}/gu);
  return matches ? matches.length : 0;
}

/**
 * Validate and normalize a single prescription line against Backend `PrescriptionLineRequest`.
 */
export function validatePrescriptionLineInput(
  input: PrescriptionLineFormInput,
): PrescriptionLineValidationResult {
  const errors: Record<string, string> = {};
  const medicationId = input.medicationId.trim();
  const dosageInstructions = input.dosageInstructions.trim();
  const administrationRoute = input.administrationRoute.trim();
  const usageFrequency = input.usageFrequency.trim();

  const rawQty =
    typeof input.quantity === "number"
      ? input.quantity
      : Number(String(input.quantity).trim());
  const rawDuration =
    typeof input.durationDays === "number"
      ? input.durationDays
      : Number(String(input.durationDays).trim());

  if (!medicationId) {
    errors.medicationId = "Vui lòng chọn thuốc.";
  }

  if (!Number.isInteger(rawQty) || rawQty < 1) {
    errors.quantity = "Số lượng phải là số nguyên lớn hơn 0.";
  }

  if (!Number.isInteger(rawDuration) || rawDuration < 1) {
    errors.durationDays = "Thời gian dùng phải là số ngày nguyên, tối thiểu 1.";
  }

  if (
    dosageInstructions.length < PRESCRIPTION_LINE_TEXT_MIN ||
    dosageInstructions.length > PRESCRIPTION_LINE_TEXT_MAX
  ) {
    errors.dosageInstructions = "Liều lượng phải từ 2 đến 255 ký tự.";
  }

  if (
    administrationRoute.length < PRESCRIPTION_LINE_TEXT_MIN ||
    administrationRoute.length > PRESCRIPTION_LINE_TEXT_MAX
  ) {
    errors.administrationRoute = "Đường dùng phải từ 2 đến 255 ký tự.";
  }

  if (
    usageFrequency.length < PRESCRIPTION_LINE_TEXT_MIN ||
    usageFrequency.length > PRESCRIPTION_LINE_TEXT_MAX
  ) {
    errors.usageFrequency = "Cách dùng phải từ 2 đến 255 ký tự.";
  }

  if (Object.keys(errors).length > 0) {
    return { errors };
  }

  const trimmedDetailId = input.detailId?.trim();
  return {
    errors,
    payload: {
      detailId: trimmedDetailId ? trimmedDetailId : null,
      medicationId,
      quantity: rawQty,
      dosageInstructions,
      administrationRoute,
      usageFrequency,
      durationDays: rawDuration,
    },
  };
}

/**
 * Split a composite active ingredient string (`"Amoxicillin + Clavulanate"`) into trimmed tokens.
 */
export function extractActiveIngredients(
  activeIngredient?: string | null,
): string[] {
  if (!activeIngredient || !activeIngredient.trim()) {
    return [];
  }
  return activeIngredient
    .split(/[,;+]/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

function toSearchWords(text?: string | null): string[] {
  if (!text) return [];
  const normalized = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
  return normalized.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 0);
}

function hasConsecutiveSublist(haystack: string[], needle: string[]): boolean {
  if (needle.length === 0 || needle.length > haystack.length) return false;
  for (let i = 0; i <= haystack.length - needle.length; i += 1) {
    let matched = true;
    for (let j = 0; j < needle.length; j += 1) {
      if (haystack[i + j] !== needle[j]) {
        matched = false;
        break;
      }
    }
    if (matched) return true;
  }
  return false;
}

/**
 * Word-boundary ingredient match mirroring Backend `IngredientMatcher.matchesAllergen`.
 */
export function ingredientsMatch(
  ingredientA?: string | null,
  ingredientB?: string | null,
): boolean {
  const wordsA = toSearchWords(ingredientA);
  const wordsB = toSearchWords(ingredientB);
  if (wordsA.length === 0 || wordsB.length === 0) return false;
  return (
    hasConsecutiveSublist(wordsA, wordsB) ||
    hasConsecutiveSublist(wordsB, wordsA)
  );
}

/**
 * Whether RxCheck could not verify at least one active ingredient pair (circuit breaker / network error / unconfigured).
 */
export function hasUnverifiedInteractions(
  check: SafetyCheckResponse | null,
): boolean {
  if (!check) return false;
  if (check.ddiCheckResult === "UNVERIFIED") return true;
  return (
    Array.isArray(check.warnings) &&
    check.warnings.some(
      (warning) => warning.warningType === WARNING_TYPE_INTERACTION_UNVERIFIED,
    )
  );
}

/**
 * Extract unverified interaction warning cards returned when RxCheck was unavailable.
 */
export function getUnverifiedWarnings(
  check: SafetyCheckResponse | null,
): PrescriptionSafetyWarningItem[] {
  if (!check || !Array.isArray(check.warnings)) return [];
  return check.warnings.filter(
    (warning) => warning.warningType === WARNING_TYPE_INTERACTION_UNVERIFIED,
  );
}

/**
 * Identify indices of prescription lines that directly cause a BLOCK decision
 * (severe/anaphylaxis allergy or severe drug-drug interaction).
 */
export function getBlockingLineIndices(
  lines: ReadonlyArray<{
    medication: { activeIngredient?: string | null } | null;
  }>,
  check: SafetyCheckResponse | null,
): Set<number> {
  const blocking = new Set<number>();
  if (!check) return blocking;

  const severeAllergies = (check.allergyConflicts ?? []).filter((item) => {
    const sev = item.severity?.toUpperCase();
    return sev === "ANAPHYLAXIS" || sev === "SEVERE";
  });

  const severeDdis = (check.ddiConflicts ?? []).filter(
    (item) => item.severity?.toUpperCase() === "SEVERE",
  );

  lines.forEach((line, index) => {
    const tokens = extractActiveIngredients(line.medication?.activeIngredient);
    if (tokens.length === 0) return;

    const hitsSevereAllergy = severeAllergies.some((allergy) =>
      tokens.some((token) =>
        ingredientsMatch(token, allergy.activeIngredient),
      ),
    );
    if (hitsSevereAllergy) {
      blocking.add(index);
      return;
    }

    const hitsSevereDdi = severeDdis.some((ddi) =>
      tokens.some(
        (token) =>
          ingredientsMatch(token, ddi.ingredientA) ||
          ingredientsMatch(token, ddi.ingredientB),
      ),
    );
    if (hitsSevereDdi) {
      blocking.add(index);
    }
  });

  return blocking;
}

/**
 * Build per-line violation badges (prioritized by severity) for display in the medications table.
 * Priority: allergy-severe (ANAPHYLAXIS > SEVERE) -> ddi-severe -> allergy-warning (MODERATE > MILD) -> ddi-warning.
 */
export function getFlaggedLineBadges(
  lines: ReadonlyArray<{
    medication: { activeIngredient?: string | null } | null;
  }>,
  check: SafetyCheckResponse | null,
): Map<number, FlaggedLineBadge> {
  const badges = new Map<number, FlaggedLineBadge>();
  if (!check) return badges;

  const allergies = check.allergyConflicts ?? [];
  const ddis = check.ddiConflicts ?? [];

  lines.forEach((line, index) => {
    const tokens = extractActiveIngredients(line.medication?.activeIngredient);
    if (tokens.length === 0) return;

    const matchedAllergies = allergies.filter((allergy) =>
      tokens.some((token) =>
        ingredientsMatch(token, allergy.activeIngredient),
      ),
    );
    const matchedDdis = ddis.filter((ddi) =>
      tokens.some(
        (token) =>
          ingredientsMatch(token, ddi.ingredientA) ||
          ingredientsMatch(token, ddi.ingredientB),
      ),
    );

    const anaphylaxisAllergy = matchedAllergies.find(
      (allergy) => allergy.severity?.toUpperCase() === "ANAPHYLAXIS",
    );
    const severeAllergy =
      anaphylaxisAllergy ??
      matchedAllergies.find(
        (allergy) => allergy.severity?.toUpperCase() === "SEVERE",
      );
    if (severeAllergy) {
      badges.set(index, {
        type: "allergy-severe",
        label: `Dị ứng (${formatAllergySeverityVi(severeAllergy.severity)})`,
      });
      return;
    }

    const matchedSevereDdi = matchedDdis.find(
      (ddi) => ddi.severity?.toUpperCase() === "SEVERE",
    );
    if (matchedSevereDdi) {
      badges.set(index, {
        type: "ddi-severe",
        label: "Tương tác nghiêm trọng",
      });
      return;
    }

    const moderateAllergy = matchedAllergies.find(
      (allergy) => allergy.severity?.toUpperCase() === "MODERATE",
    );
    const mildAllergy = matchedAllergies.find(
      (allergy) => allergy.severity?.toUpperCase() === "MILD",
    );
    const warningAllergy = moderateAllergy ?? mildAllergy ?? matchedAllergies[0];
    if (warningAllergy) {
      badges.set(index, {
        type: "allergy-warning",
        label: `Dị ứng (${formatAllergySeverityVi(warningAllergy.severity)})`,
      });
      return;
    }

    const matchedWarnDdi = matchedDdis.find(
      (ddi) => ddi.severity?.toUpperCase() === "MODERATE",
    );
    if (matchedWarnDdi) {
      badges.set(index, {
        type: "ddi-warning",
        label: "Cần giải trình lâm sàng",
      });
    }
  });

  return badges;
}

export function formatPrescriptionDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const prescriptionService = {
  /**
   * Search active medications from the hospital formulary (`GET /v1/medications/search`).
   */
  async searchMedications(
    query: string,
    limit = MEDICATION_SEARCH_DEFAULT_LIMIT,
    options?: { signal?: AbortSignal },
  ): Promise<MedicationSuggestionResponse[]> {
    const safeLimit = Number.isFinite(limit)
      ? Math.min(
          MEDICATION_SEARCH_MAX_LIMIT,
          Math.max(1, Math.floor(limit)),
        )
      : MEDICATION_SEARCH_DEFAULT_LIMIT;

    const items = await httpClient.get<MedicationSuggestionResponse[]>(
      `${MEDICATIONS_BASE}/search`,
      {
        query: {
          q: query.trim(),
          limit: safeLimit,
        },
        signal: options?.signal,
      },
    );
    return Array.isArray(items) ? items : [];
  },

  /**
   * Open prescription workspace for an encounter (`GET /v1/encounters/{encounterId}/prescription`).
   */
  openWorkspace(
    encounterId: string,
    options?: { signal?: AbortSignal },
  ): Promise<PrescriptionWorkspaceResponse> {
    return httpClient.get<PrescriptionWorkspaceResponse>(
      `${ENCOUNTERS_BASE}/${encodeURIComponent(encounterId.trim())}/prescription`,
      { signal: options?.signal },
    );
  },

  /**
   * Create the initial draft prescription (`POST /v1/encounters/{encounterId}/prescriptions`).
   */
  createDraft(
    encounterId: string,
    payload: SavePrescriptionRequest,
    idempotencyKey?: string,
  ): Promise<PrescriptionResponse> {
    const trimmedKey = idempotencyKey?.trim();
    return httpClient.post<PrescriptionResponse>(
      `${ENCOUNTERS_BASE}/${encodeURIComponent(encounterId.trim())}/prescriptions`,
      payload,
      trimmedKey
        ? { headers: { "Idempotency-Key": trimmedKey } }
        : undefined,
    );
  },

  /**
   * Save edits to an existing draft prescription (`PUT /v1/prescriptions/{prescriptionId}`).
   */
  saveDraft(
    prescriptionId: string,
    payload: SavePrescriptionRequest,
  ): Promise<PrescriptionResponse> {
    return httpClient.put<PrescriptionResponse>(
      `${PRESCRIPTIONS_BASE}/${encodeURIComponent(prescriptionId.trim())}`,
      payload,
    );
  },

  /**
   * Cancel a draft prescription (`POST /v1/prescriptions/{prescriptionId}/cancel`).
   */
  cancelDraft(prescriptionId: string): Promise<PrescriptionResponse> {
    return httpClient.post<PrescriptionResponse>(
      `${PRESCRIPTIONS_BASE}/${encodeURIComponent(prescriptionId.trim())}/cancel`,
    );
  },

  /**
   * Run allergy + drug-drug interaction safety evaluation (`POST /v1/prescriptions/{prescriptionId}/safety-check`).
   */
  evaluateSafety(
    prescriptionId: string,
    payload?: SafetyCheckRequest,
  ): Promise<SafetyCheckResponse> {
    return httpClient.post<SafetyCheckResponse>(
      `${PRESCRIPTIONS_BASE}/${encodeURIComponent(prescriptionId.trim())}/safety-check`,
      payload ?? {},
    );
  },

  /**
   * Fetch the latest safety check snapshot (`GET /v1/prescriptions/{prescriptionId}/safety-check`).
   */
  getLatestSafetyCheck(
    prescriptionId: string,
    options?: { signal?: AbortSignal },
  ): Promise<SafetyCheckResponse> {
    return httpClient.get<SafetyCheckResponse>(
      `${PRESCRIPTIONS_BASE}/${encodeURIComponent(prescriptionId.trim())}/safety-check`,
      { signal: options?.signal },
    );
  },

  /**
   * Fetch the latest safety check snapshot, returning `null` when Backend reports `404 RX_012` (never evaluated).
   */
  async getLatestSafetyCheckOrNull(
    prescriptionId: string,
    options?: { signal?: AbortSignal },
  ): Promise<SafetyCheckResponse | null> {
    try {
      return await prescriptionService.getLatestSafetyCheck(
        prescriptionId,
        options,
      );
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.status === 404 &&
        error.errorCode === "RX_012"
      ) {
        return null;
      }
      throw error;
    }
  },

  /**
   * Lock / digitally sign an electronic prescription (`POST /v1/prescriptions/{prescriptionId}/lock`).
   */
  lockPrescription(
    prescriptionId: string,
    payload?: LockPrescriptionRequest,
  ): Promise<PrescriptionResponse> {
    return httpClient.post<PrescriptionResponse>(
      `${PRESCRIPTIONS_BASE}/${encodeURIComponent(prescriptionId.trim())}/lock`,
      payload ?? {},
    );
  },

  /**
   * Create a new draft replacing a locked prescription (`POST /v1/prescriptions/{prescriptionId}/replace`).
   */
  replacePrescription(
    prescriptionId: string,
    payload: ReplacePrescriptionRequest,
    idempotencyKey?: string,
  ): Promise<PrescriptionResponse> {
    const trimmedKey = idempotencyKey?.trim();
    return httpClient.post<PrescriptionResponse>(
      `${PRESCRIPTIONS_BASE}/${encodeURIComponent(prescriptionId.trim())}/replace`,
      payload,
      trimmedKey
        ? { headers: { "Idempotency-Key": trimmedKey } }
        : undefined,
    );
  },
};

export default prescriptionService;

