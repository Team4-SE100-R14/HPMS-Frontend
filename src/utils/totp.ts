/** Display-only TOTP constants. Real secrets and code checks live on the backend. */

export const TOTP_PERIOD_SECONDS = 30;

/** SMS OTP window for patient password reset (SRS UC-AUTH-01, branch 6). */
export const SMS_OTP_VALIDITY_SECONDS = 120;

/** Frozen value for the countdown ring; becomes live data after backend integration. */
export const TOTP_WINDOW_REMAINING_SECONDS = 18;

/** Public Base32 sample shown in the enrollment screen. */
export const DEMO_TOTP_SECRET_BASE32 = 'HPMSKQ7Z2XTR4VMN6BPDG8WFJ3CY5LQA';

/** Placeholder accepted by the UI mockups so reviewers can step through the screens. */
export const DEMO_TOTP_CODE = '481920';

/** Eight single-use recovery codes, shown once right after enrollment. */
export const DEMO_RECOVERY_CODES: string[] = [
  'K7QD-3MXF6P',
  'W2HN-8RTV4C',
  'P6ZL-CY5D2X',
  'M3TX-7KVQ9R',
  'D8RK-N2WP5H',
  'F5CV-X6TM8L',
  'R9QZ-HD4K2V',
  'T4MP-W7XCF6',
];

export const RECOVERY_CODE_COUNT = DEMO_RECOVERY_CODES.length;

export function buildOtpauthUri(accountIdentifier: string, secret = DEMO_TOTP_SECRET_BASE32): string {
  const label = encodeURIComponent(`HPMS:${accountIdentifier}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=HPMS&algorithm=SHA1&digits=6&period=${TOTP_PERIOD_SECONDS}`;
}

export function formatSecretGroups(secret: string): string {
  return secret.match(/.{1,4}/g)?.join(' ') ?? secret;
}

/** `K7QD3MXF6P` and `k7qd-3mxf6p` are the same code. */
export function normalizeRecoveryCode(value: string): string {
  return value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
}
