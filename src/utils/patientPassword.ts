/** Browser-only adapter for this milestone; no SMS gateway and no production credentials. */
export const PATIENT_ID = "BN-26-0001";
export const PATIENT_PHONE = "0901234567";
export const PATIENT_CCCD = "079123456789";
export const PATIENT_LEGACY_IDENTITIES = [
  "BN-26-0089",
  "079026000089",
] as const;
export const SMS_TEST_CODE = "482619";

export const PATIENT_PASSWORD_KEY = "hpms-patient-password-hash";

export function matchesPatientRecoveryIdentity(
  identity: string,
  phone: string,
): boolean {
  const normalizedIdentity = identity.trim().toUpperCase();
  const normalizedPhone = phone.trim();
  const allowedIds = new Set<string>([
    PATIENT_ID,
    PATIENT_CCCD,
    ...PATIENT_LEGACY_IDENTITIES,
  ]);
  return (
    allowedIds.has(normalizedIdentity) && normalizedPhone === PATIENT_PHONE
  );
}

const encode = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

async function digest(password: string, salt: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return encode(
    new Uint8Array(
      await crypto.subtle.deriveBits(
        {
          name: "PBKDF2",
          hash: "SHA-256",
          salt: new TextEncoder().encode(salt),
          iterations: 210000,
        },
        key,
        256,
      ),
    ),
  );
}

export async function verifyPatientPassword(
  password: string,
  fallback: string,
): Promise<boolean> {
  const saved = localStorage.getItem(PATIENT_PASSWORD_KEY);
  if (saved) {
    const record = JSON.parse(saved);
    return (await digest(password, record.salt)) === record.hash;
  }
  return password === fallback;
}

export async function savePatientPassword(password: string) {
  const salt = encode(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await digest(password, salt);
  localStorage.setItem(PATIENT_PASSWORD_KEY, JSON.stringify({ salt, hash }));
}

export const validPassword = (value: string) =>
  value.length >= 8 &&
  /[A-Z]/.test(value) &&
  /[a-z]/.test(value) &&
  /\d/.test(value) &&
  /[^A-Za-z0-9\s]/.test(value);
