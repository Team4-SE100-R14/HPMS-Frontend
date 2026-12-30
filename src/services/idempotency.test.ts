import { describe, expect, it } from "vitest";
import { createIdempotencyKey } from "./idempotency";

describe("createIdempotencyKey", () => {
  it("generates a 16-64 char key matching backend [A-Za-z0-9_-] pattern", () => {
    const key = createIdempotencyKey("trf");
    expect(key.startsWith("trf-")).toBe(true);
    expect(key.length).toBeGreaterThanOrEqual(16);
    expect(key.length).toBeLessThanOrEqual(64);
    expect(key).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
  });

  it("sanitizes invalid characters in prefix and produces unique keys", () => {
    const key1 = createIdempotencyKey("bad prefix!@#");
    const key2 = createIdempotencyKey("bad prefix!@#");
    expect(key1.startsWith("badprefix-")).toBe(true);
    expect(key1).not.toBe(key2);
  });

  it("falls back to req prefix when prefix has no valid chars", () => {
    const key = createIdempotencyKey("!!!");
    expect(key.startsWith("req-")).toBe(true);
  });
});
