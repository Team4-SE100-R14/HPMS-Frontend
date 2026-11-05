const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** Fixed acceptance code for this milestone; never use for production authentication. */
export const PROTOTYPE_MFA_CODE = "481920";
export const DEMO_SECRET_LABEL = "HPMS-9942-AUTH-7712";
const demoKey = new TextEncoder().encode(DEMO_SECRET_LABEL);

export function encodeBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let result = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      result += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits) result += BASE32[(value << (5 - bits)) & 31];
  return result;
}

/** Public demonstration key only; production enrollment must run server-side. */
export const DEMO_SECRET_BASE32 = encodeBase32(demoKey);

export function remainingSeconds(timestamp = Date.now()): number {
  return 30 - (Math.floor(timestamp / 1000) % 30);
}
