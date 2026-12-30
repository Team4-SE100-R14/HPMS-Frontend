import { afterEach, describe, expect, it } from "vitest";
import {
  fallbackDepartmentOptions,
  getDepartmentName,
  getDepartmentTypeLabel,
  mergeAssignedDepartments,
  registerDepartmentNames,
  resetDepartmentNamesForTests,
  toDepartmentOptions,
} from "./departments";

describe("departments utils", () => {
  afterEach(() => {
    resetDepartmentNamesForTests();
  });

  it("returns Vietnamese labels for known types and falls back to raw string", () => {
    expect(getDepartmentTypeLabel("EMERGENCY")).toBe("Cấp cứu");
    expect(getDepartmentTypeLabel("PARACLINICAL")).toBe("Cận lâm sàng");
    expect(getDepartmentTypeLabel("CUSTOM")).toBe("CUSTOM");
  });

  it("prefers runtime registered names over static fallbacks", () => {
    expect(getDepartmentName("DEP_EMERGENCY")).toBe("Khoa Cấp cứu");
    registerDepartmentNames([
      { departmentCode: "DEP_EMERGENCY", departmentName: "Khoa Cấp cứu 24/7" },
      { departmentCode: "DEP_CARDIOLOGY", departmentName: "Khoa Tim mạch" },
    ]);
    expect(getDepartmentName("DEP_EMERGENCY")).toBe("Khoa Cấp cứu 24/7");
    expect(getDepartmentName("DEP_CARDIOLOGY")).toBe("Khoa Tim mạch");
    expect(getDepartmentName("UNKNOWN_CODE")).toBe("UNKNOWN_CODE");
  });

  it("filters fallback department options by hasBeds", () => {
    const withBeds = fallbackDepartmentOptions({ hasBeds: true });
    expect(withBeds.map((d) => d.code)).toEqual(["DEP_INPATIENT"]);
    const all = fallbackDepartmentOptions();
    expect(all.length).toBe(4);
    expect(all.map((d) => d.code)).toContain("DEP_PARACLINICAL");
  });

  it("maps API responses and merges inactive assigned departments without duplicates", () => {
    const active = toDepartmentOptions([
      {
        departmentCode: "DEP_OUTPATIENT",
        departmentName: "Phòng khám Ngoại trú",
        departmentType: "OUTPATIENT",
        hasBeds: false,
        isActive: true,
        bedCount: 0,
        staffCount: 2,
      },
    ]);
    const merged = mergeAssignedDepartments(active, [
      "DEP_OUTPATIENT",
      "DEP_LEGACY",
      "DEP_LEGACY",
    ]);
    expect(merged.map((d) => d.code)).toEqual(["DEP_OUTPATIENT", "DEP_LEGACY"]);
    expect(merged[1]?.isActive).toBe(false);
  });
});
