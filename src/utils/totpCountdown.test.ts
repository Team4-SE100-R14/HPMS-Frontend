import { describe, expect, it } from "vitest";
import { remainingTotpSeconds } from "./totpCountdown";

describe("remainingTotpSeconds", () => {
  it("returns 30 at the exact start of a 30-second TOTP window", () => {
    expect(remainingTotpSeconds(0)).toBe(30);
    expect(remainingTotpSeconds(30_000)).toBe(30);
  });

  it("counts down from 30 to 1 within a 30-second window", () => {
    expect(remainingTotpSeconds(1_000)).toBe(29);
    expect(remainingTotpSeconds(15_500)).toBe(15);
    expect(remainingTotpSeconds(29_999)).toBe(1);
  });
});
