import { describe, expect, it } from "vitest";
import {
  formatDateMask,
  isoToDisplayDate,
  parseDisplayDateToIso,
} from "./dateInput";

describe("dateInput utilities (dd/mm/yyyy)", () => {
  it("converts ISO YYYY-MM-DD dates to dd/mm/yyyy", () => {
    expect(isoToDisplayDate("1969-03-18")).toBe("18/03/1969");
    expect(isoToDisplayDate("2000-01-05")).toBe("05/01/2000");
    expect(isoToDisplayDate("")).toBe("");
    expect(isoToDisplayDate(null)).toBe("");
    expect(isoToDisplayDate("invalid")).toBe("");
  });

  it("auto-formats typed digits and pasted ISO strings into dd/mm/yyyy", () => {
    expect(formatDateMask("18")).toBe("18");
    expect(formatDateMask("1803")).toBe("18/03");
    expect(formatDateMask("18031969")).toBe("18/03/1969");
    expect(formatDateMask("18/03/196999")).toBe("18/03/1969");
    expect(formatDateMask("1969-03-18")).toBe("18/03/1969");
  });

  it("strictly validates calendar dates when converting dd/mm/yyyy to ISO", () => {
    expect(parseDisplayDateToIso("18/03/1969")).toBe("1969-03-18");
    expect(parseDisplayDateToIso("29/02/2024")).toBe("2024-02-29");
    expect(parseDisplayDateToIso("29/02/2023")).toBeNull();
    expect(parseDisplayDateToIso("31/02/1990")).toBeNull();
    expect(parseDisplayDateToIso("31/04/2000")).toBeNull();
    expect(parseDisplayDateToIso("18/03")).toBeNull();
    expect(parseDisplayDateToIso("18/13/1990")).toBeNull();
  });
});
