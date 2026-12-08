import { describe, expect, it } from "vitest";
import {
  isStrongPassword,
  PASSWORD_REQUIREMENTS_MESSAGE,
  validateStrongPassword,
} from "./passwordPolicy";

describe("passwordPolicy", () => {
  it("accepts strong passwords matching backend policy", () => {
    expect(isStrongPassword("PatientTest@2026!")).toBe(true);
    expect(validateStrongPassword("PatientTest@2026!")).toBeNull();
  });

  it("rejects weak or over-length passwords", () => {
    expect(isStrongPassword("weak")).toBe(false);
    expect(isStrongPassword(`${"A".repeat(126)}b1!`)).toBe(false);
    expect(isStrongPassword("password123!")).toBe(false);
    expect(isStrongPassword("PASSWORD123!")).toBe(false);
    expect(isStrongPassword("Password!")).toBe(false);
    expect(isStrongPassword("Password123")).toBe(false);
    expect(isStrongPassword("Password 1234")).toBe(false);
    expect(validateStrongPassword("weak")).toBe(PASSWORD_REQUIREMENTS_MESSAGE);
  });
});
