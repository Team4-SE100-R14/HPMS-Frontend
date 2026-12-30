import { describe, expect, it } from "vitest";
import {
  formatAdminDate,
  formatAdminDateTime,
  isPastIsoDate,
  isValidCitizenId,
  isValidPhoneNumber,
} from "./adminAccounts";

describe("adminAccounts utils", () => {
  it("validates 10-digit Vietnamese phone numbers and 12-digit CCCD", () => {
    expect(isValidPhoneNumber("0901234567")).toBe(true);
    expect(isValidPhoneNumber(" 0901234567 ")).toBe(true);
    expect(isValidPhoneNumber("1901234567")).toBe(false);
    expect(isValidPhoneNumber("090123456")).toBe(false);

    expect(isValidCitizenId("079095000005")).toBe(true);
    expect(isValidCitizenId("07909500005")).toBe(false);
    expect(isValidCitizenId("07909500000a")).toBe(false);
  });

  it("validates strictly past ISO dates", () => {
    expect(isPastIsoDate("1995-07-04")).toBe(true);
    expect(isPastIsoDate("2099-01-01")).toBe(false);
    expect(isPastIsoDate("not-a-date")).toBe(false);
  });

  it("formats admin timestamps and dates with graceful fallbacks", () => {
    expect(formatAdminDateTime(null)).toBe("Chưa đăng nhập");
    expect(formatAdminDateTime("invalid-date")).toBe("invalid-date");
    expect(formatAdminDate(null)).toBe("—");
    expect(formatAdminDate("2026-12-27")).toMatch(/27\/12\/2026/);
  });
});
