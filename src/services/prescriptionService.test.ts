import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./apiError";
import {
  countSearchAlphaNumeric,
  extractActiveIngredients,
  getBlockingLineIndices,
  getFlaggedLineBadges,
  getUnverifiedWarnings,
  hasUnverifiedInteractions,
  ingredientsMatch,
  prescriptionService,
  validatePrescriptionLineInput,
} from "./prescriptionService";
import { resetTokenStoreForTests, setSession } from "./tokenStore";
import type { SafetyCheckResponse } from "@/types/prescription";

function encodeBase64Url(value: string): string {
  return Buffer.from(value, "utf-8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function makeDoctorJwt(): string {
  const header = encodeBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = encodeBase64Url(
    JSON.stringify({
      sub: "usr_doctor_001",
      role: "DOCTOR",
      token_type: "access",
      exp: Math.floor(Date.now() / 1000) + 900,
    }),
  );
  return `${header}.${payload}.sig`;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function baseSafetyCheck(
  overrides: Partial<SafetyCheckResponse> = {},
): SafetyCheckResponse {
  return {
    checkId: "KQAT-26-0001",
    prescriptionId: "DT-26-0001",
    evaluationDateTime: "2026-12-16T10:00:00Z",
    systemDecision: "ALLOW",
    canProceed: true,
    stale: false,
    clinicalJustification: null,
    allergyCheckResult: "PASSED",
    allergySeverity: null,
    ddiCheckResult: "PASSED",
    ddiSeverity: null,
    interactionSource: "internal / cache",
    warnings: [],
    allergyConflicts: [],
    ddiConflicts: [],
    ...overrides,
  };
}

describe("prescriptionService", () => {
  beforeEach(() => {
    resetTokenStoreForTests();
    setSession(makeDoctorJwt());
  });

  afterEach(() => {
    resetTokenStoreForTests();
    vi.unstubAllGlobals();
  });

  it("calls medication search with query and clamped limit", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        status: 200,
        success: true,
        data: [
          {
            medicationId: "TH-0001",
            medicationCode: "MED-PARA-500",
            commercialName: "Panadol Extra",
            activeIngredient: "Paracetamol",
            dosageForm: "Viên nén",
            dosageStrength: "500mg",
            unitOfMeasure: "viên",
            administrationRoute: "Đường uống",
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const results = await prescriptionService.searchMedications("  Panadol ", 99);

    expect(results).toHaveLength(1);
    expect(results[0].medicationId).toBe("TH-0001");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/v1/medications/search?q=Panadol&limit=20");
    expect(init.method).toBe("GET");
  });

  it("opens prescription workspace for an encounter", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        status: 200,
        success: true,
        data: {
          encounterId: "PK-26-0010",
          canPrescribe: true,
          draft: null,
          effective: null,
        },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const workspace = await prescriptionService.openWorkspace("PK-26-0010");

    expect(workspace.encounterId).toBe("PK-26-0010");
    expect(workspace.canPrescribe).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/v1/encounters/PK-26-0010/prescription");
    expect(init.method).toBe("GET");
  });

  it("creates, saves, cancels, locks, and replaces prescriptions with exact endpoints and headers", async () => {
    const sampleRx = {
      prescriptionId: "DT-26-0001",
      prescriptionCode: "DT-26-0001",
      status: "DRAFT",
      prescribedAt: "2026-12-16T10:00:00Z",
      doctor: { staffId: "stf_doctor_001", fullName: "Dr. Johnathan Doe" },
      doctorInstructions: "Uống sau ăn",
      replacesPrescriptionId: null,
      replacementReason: null,
      lines: [],
    };

    const fetchMock = vi.fn(async () =>
      jsonResponse({ status: 200, success: true, data: sampleRx }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await prescriptionService.createDraft(
      "PK-26-0010",
      {
        doctorInstructions: "Uống sau ăn",
        lines: [
          {
            medicationId: "TH-0001",
            quantity: 10,
            dosageInstructions: "1 viên/lần",
            administrationRoute: "Đường uống",
            usageFrequency: "Sáng 1 viên, tối 1 viên",
            durationDays: 5,
          },
        ],
      },
      "rx-create-key-123456",
    );

    await prescriptionService.saveDraft("DT-26-0001", {
      doctorInstructions: null,
      lines: [],
    });
    await prescriptionService.cancelDraft("DT-26-0001");
    await prescriptionService.lockPrescription("DT-26-0001", {
      clinicalJustification: "Theo dõi sát INR",
    });
    await prescriptionService.replacePrescription(
      "DT-26-0001",
      { replacementReason: "Đổi liều kháng sinh theo kết quả cấy" },
      "rx-replace-key-123456",
    );

    const calls = fetchMock.mock.calls as unknown as Array<[string, RequestInit]>;
    expect(calls[0][0]).toContain("/v1/encounters/PK-26-0010/prescriptions");
    expect(calls[0][1].method).toBe("POST");
    expect((calls[0][1].headers as Record<string, string>)["Idempotency-Key"]).toBe(
      "rx-create-key-123456",
    );

    expect(calls[1][0]).toContain("/v1/prescriptions/DT-26-0001");
    expect(calls[1][1].method).toBe("PUT");

    expect(calls[2][0]).toContain("/v1/prescriptions/DT-26-0001/cancel");
    expect(calls[2][1].method).toBe("POST");

    expect(calls[3][0]).toContain("/v1/prescriptions/DT-26-0001/lock");
    expect(calls[3][1].method).toBe("POST");
    expect(JSON.parse(String(calls[3][1].body))).toEqual({
      clinicalJustification: "Theo dõi sát INR",
    });

    expect(calls[4][0]).toContain("/v1/prescriptions/DT-26-0001/replace");
    expect(calls[4][1].method).toBe("POST");
    expect((calls[4][1].headers as Record<string, string>)["Idempotency-Key"]).toBe(
      "rx-replace-key-123456",
    );
  });

  it("evaluates safety and handles 404 RX_012 gracefully in getLatestSafetyCheckOrNull", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: baseSafetyCheck(),
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            status: 404,
            success: false,
            errorCode: "RX_012",
            message: "Chưa có kết quả kiểm tra an toàn cho đơn thuốc này.",
          },
          404,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            status: 403,
            success: false,
            errorCode: "CLI_004",
            message: "Bác sĩ không được phân công cho lượt khám này.",
          },
          403,
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const evaluated = await prescriptionService.evaluateSafety("DT-26-0001", {
      clinicalJustification: "Theo dõi lâm sàng",
    });
    expect(evaluated.checkId).toBe("KQAT-26-0001");

    const missing = await prescriptionService.getLatestSafetyCheckOrNull("DT-26-0001");
    expect(missing).toBeNull();

    await expect(
      prescriptionService.getLatestSafetyCheckOrNull("DT-26-0001"),
    ).rejects.toBeInstanceOf(ApiError);
  });

  it("validates prescription line inputs matching backend constraints", () => {
    expect(countSearchAlphaNumeric("  P-a! ")).toBe(2);

    const invalid = validatePrescriptionLineInput({
      medicationId: "TH-0001",
      quantity: "0",
      dosageInstructions: "a",
      administrationRoute: " ",
      usageFrequency: "x",
      durationDays: "0",
    });
    expect(invalid.payload).toBeUndefined();
    expect(invalid.errors.quantity).toBeTruthy();
    expect(invalid.errors.durationDays).toBeTruthy();
    expect(invalid.errors.dosageInstructions).toBeTruthy();
    expect(invalid.errors.administrationRoute).toBeTruthy();
    expect(invalid.errors.usageFrequency).toBeTruthy();

    const valid = validatePrescriptionLineInput({
      detailId: " CTDT-DT-26-0001-0001 ",
      medicationId: " TH-0001 ",
      quantity: "10",
      dosageInstructions: " 1 viên/lần ",
      administrationRoute: " Đường uống ",
      usageFrequency: " Sáng 1 viên, tối 1 viên ",
      durationDays: "5",
    });
    expect(valid.errors).toEqual({});
    expect(valid.payload).toEqual({
      detailId: "CTDT-DT-26-0001-0001",
      medicationId: "TH-0001",
      quantity: 10,
      dosageInstructions: "1 viên/lần",
      administrationRoute: "Đường uống",
      usageFrequency: "Sáng 1 viên, tối 1 viên",
      durationDays: 5,
    });
  });

  it("detects unverified RxCheck interactions and matches blocking lines accurately", () => {
    expect(extractActiveIngredients("Amoxicillin + Clavulanate")).toEqual([
      "Amoxicillin",
      "Clavulanate",
    ]);
    expect(ingredientsMatch("Penicillin", "Penicillamine")).toBe(false);
    expect(ingredientsMatch("Amoxicillin trihydrate", "Amoxicillin")).toBe(true);

    const unverifiedCheck = baseSafetyCheck({
      ddiCheckResult: "UNVERIFIED",
      warnings: [
        {
          warningType: "INTERACTION_UNVERIFIED",
          severity: "INFO",
          title: "Chưa xác minh tương tác: Warfarin + Paracetamol",
          message: "Không tra cứu được tương tác từ RxCheck.",
        },
      ],
    });
    expect(hasUnverifiedInteractions(unverifiedCheck)).toBe(true);
    expect(getUnverifiedWarnings(unverifiedCheck)).toHaveLength(1);
    expect(hasUnverifiedInteractions(baseSafetyCheck())).toBe(false);

    const blockCheck = baseSafetyCheck({
      systemDecision: "BLOCK",
      canProceed: false,
      allergyCheckResult: "CONFLICT",
      allergySeverity: "ANAPHYLAXIS",
      allergyConflicts: [
        {
          activeIngredient: "Penicillin",
          severity: "ANAPHYLAXIS",
          clinicalManifestation: "Sốc phản vệ",
          explanation: "Dị ứng Penicillin",
        },
      ],
      ddiCheckResult: "CONFLICT",
      ddiSeverity: "SEVERE",
      ddiConflicts: [
        {
          ingredientA: "Warfarin",
          ingredientB: "Aspirin",
          severity: "SEVERE",
          description: "Tăng nguy cơ xuất huyết nặng",
          source: "rxcheck / external",
        },
      ],
    });

    const lines = [
      { medication: { activeIngredient: "Penicillin V" } },
      { medication: { activeIngredient: "Penicillamine" } },
      { medication: { activeIngredient: "Warfarin" } },
      { medication: { activeIngredient: "Paracetamol" } },
    ];
    const blocking = getBlockingLineIndices(lines, blockCheck);
    expect([...blocking]).toEqual([0, 2]);

    const badges = getFlaggedLineBadges(lines, blockCheck);
    expect(badges.get(0)?.type).toBe("allergy-severe");
    expect(badges.get(0)?.label).toBe("Dị ứng (Sốc phản vệ)");
    expect(badges.get(1)).toBeUndefined();
    expect(badges.get(2)?.type).toBe("ddi-severe");
    expect(badges.get(2)?.label).toBe("Tương tác nghiêm trọng");
  });

  it("prioritizes severe allergy and severe DDI over mild/moderate conflicts with Vietnamese labels", () => {
    const check = baseSafetyCheck({
      systemDecision: "BLOCK",
      canProceed: false,
      allergyCheckResult: "CONFLICT",
      allergySeverity: "ANAPHYLAXIS",
      allergyConflicts: [
        {
          activeIngredient: "Amoxicillin",
          severity: "MILD",
          clinicalManifestation: "Ngứa nhẹ",
          explanation: "Dị ứng nhẹ",
        },
        {
          activeIngredient: "Amoxicillin",
          severity: "ANAPHYLAXIS",
          clinicalManifestation: "Sốc phản vệ",
          explanation: "Dị ứng nặng",
        },
        {
          activeIngredient: "Warfarin",
          severity: "MILD",
          clinicalManifestation: "Phát ban nhẹ",
          explanation: "Dị ứng nhẹ với Warfarin",
        },
        {
          activeIngredient: "Ibuprofen",
          severity: "MODERATE",
          clinicalManifestation: "Mề đay",
          explanation: "Dị ứng trung bình",
        },
      ],
      ddiCheckResult: "CONFLICT",
      ddiSeverity: "SEVERE",
      ddiConflicts: [
        {
          ingredientA: "Warfarin",
          ingredientB: "Aspirin",
          severity: "SEVERE",
          description: "Nguy cơ xuất huyết nặng",
          source: "rxcheck / external",
        },
        {
          ingredientA: "Amlodipine",
          ingredientB: "Simvastatin",
          severity: "MODERATE",
          description: "Tăng nguy cơ đau cơ",
          source: "rxcheck / external",
        },
      ],
    });

    const lines = [
      { medication: { activeIngredient: "Amoxicillin" } },
      { medication: { activeIngredient: "Warfarin" } },
      { medication: { activeIngredient: "Ibuprofen" } },
      { medication: { activeIngredient: "Simvastatin" } },
    ];

    const badges = getFlaggedLineBadges(lines, check);
    expect(badges.get(0)).toEqual({
      type: "allergy-severe",
      label: "Dị ứng (Sốc phản vệ)",
    });
    expect(badges.get(1)).toEqual({
      type: "ddi-severe",
      label: "Tương tác nghiêm trọng",
    });
    expect(badges.get(2)).toEqual({
      type: "allergy-warning",
      label: "Dị ứng (Trung bình)",
    });
    expect(badges.get(3)).toEqual({
      type: "ddi-warning",
      label: "Cần giải trình lâm sàng",
    });
  });
});

