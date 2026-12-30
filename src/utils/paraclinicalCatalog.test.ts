import { describe, expect, it } from "vitest";
import {
  evaluateMetricFlag,
  findCatalogItem,
  getMetricTemplatesForService,
} from "./paraclinicalCatalog";

describe("paraclinicalCatalog utils", () => {
  it("finds catalog items case-insensitively by code or name", () => {
    expect(findCatalogItem("xn-hh-01")?.serviceName).toContain("Công thức máu");
    expect(findCatalogItem("  Chụp X-quang ngực thẳng ")?.serviceCode).toBe(
      "CDHA-XQ-01",
    );
    expect(findCatalogItem("NON_EXISTENT")).toBeUndefined();
  });

  it("resolves metric templates by code, name, and keyword fallback", () => {
    expect(getMetricTemplatesForService("XN-HH-01").length).toBe(4);
    expect(
      getMetricTemplatesForService(undefined, "Xét nghiệm công thức máu CBC")
        .length,
    ).toBe(4);
    expect(
      getMetricTemplatesForService(undefined, "Định lượng CRP").length,
    ).toBe(1);
    expect(getMetricTemplatesForService("CDHA-XQ-01")).toEqual([]);
  });

  it("evaluates numeric and qualitative metric flags accurately", () => {
    expect(evaluateMetricFlag("", 4, 10)).toBe("empty");
    expect(evaluateMetricFlag("—", 4, 10)).toBe("empty");
    expect(evaluateMetricFlag("Âm tính")).toBe("qualitative");
    expect(evaluateMetricFlag("abc", 4, 10)).toBe("invalid");
    expect(evaluateMetricFlag("3,5", 4, 10)).toBe("low");
    expect(evaluateMetricFlag("7.2", 4, 10)).toBe("normal");
    expect(evaluateMetricFlag("12.4", 4, 10)).toBe("high");
  });
});
