import { describe, expect, it } from "vitest";
import {
  isStrongPassword,
  PASSWORD_REQUIREMENTS_MESSAGE,
  validatePasswordChangeInput,
  validateStrongPassword,
} from "./passwordPolicy";

describe("passwordPolicy", () => {
  it("accepts strong passwords between 8 and 128 characters", () => {
    expect(isStrongPassword("Abcd123!")).toBe(true);
    expect(isStrongPassword("P@ssw0rd2026")).toBe(true);
    expect(validateStrongPassword("P@ssw0rd2026")).toBeNull();
  });

  it("rejects passwords shorter than 8 or longer than 128 characters", () => {
    expect(isStrongPassword("Ab1!xyz")).toBe(false);
    expect(isStrongPassword(`${"A".repeat(126)}b1!`)).toBe(false);
  });

  it("rejects passwords missing uppercase, lowercase, digit, or special character", () => {
    expect(isStrongPassword("abcd123!")).toBe(false);
    expect(isStrongPassword("ABCD123!")).toBe(false);
    expect(isStrongPassword("Abcdefg!")).toBe(false);
    expect(isStrongPassword("Abcd1234")).toBe(false);
    expect(isStrongPassword("Abcd 1234")).toBe(false);
    expect(validateStrongPassword("weak")).toBe(PASSWORD_REQUIREMENTS_MESSAGE);
  });

  it("validates change-password inputs consistently", () => {
    expect(validatePasswordChangeInput("", "Abcd123!", "Abcd123!")).toBe(
      "Mật khẩu hiện tại không được để trống.",
    );
    expect(
      validatePasswordChangeInput("OldPass!1", "weak", "weak"),
    ).toBe(PASSWORD_REQUIREMENTS_MESSAGE);
    expect(
      validatePasswordChangeInput("SamePass!1", "SamePass!1", "SamePass!1"),
    ).toBe("Mật khẩu mới phải khác mật khẩu hiện tại.");
    expect(
      validatePasswordChangeInput("OldPass!1", "NewPass!2", "OtherPass!2"),
    ).toBe("Mật khẩu mới và xác nhận mật khẩu không khớp.");
    expect(
      validatePasswordChangeInput("OldPass!1", "NewPass!2", "NewPass!2"),
    ).toBeNull();
  });
});
