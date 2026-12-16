/**
 * Generate a 16-64 character idempotency key matching backend `[A-Za-z0-9_-]{16,64}`.
 */
export function createIdempotencyKey(prefix = "req"): string {
  const cleanPrefix = prefix.replace(/[^A-Za-z0-9_-]/g, "") || "req";
  const randomPart =
    typeof globalThis.crypto !== "undefined" &&
    typeof globalThis.crypto.randomUUID === "function"
      ? globalThis.crypto.randomUUID()
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 14)}`;
  return `${cleanPrefix}-${randomPart}`.slice(0, 64);
}

