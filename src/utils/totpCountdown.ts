/**
 * Remaining seconds in the current 30-second TOTP time step (RFC 6238).
 */
export function remainingTotpSeconds(timestamp = Date.now()): number {
  return 30 - (Math.floor(timestamp / 1000) % 30);
}
