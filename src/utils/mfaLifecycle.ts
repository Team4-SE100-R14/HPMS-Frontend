export const MFA_STORAGE_KEY = "hpms-mfa-lifecycle";

export interface MfaState {
  codes: string[];
  used: string[];
  batch: number;
  sessionEpoch: number;
  needsSetup: boolean;
}

export function readMfaRegistry(): Record<string, MfaState> {
  try {
    const value = JSON.parse(localStorage.getItem(MFA_STORAGE_KEY) || "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value).filter((entry): entry is [string, MfaState] => {
        const state = entry[1] as MfaState | null;
        return (
          !!state &&
          Array.isArray(state.codes) &&
          state.codes.every((code) => typeof code === "string") &&
          Array.isArray(state.used) &&
          state.used.every((code) => typeof code === "string") &&
          Number.isInteger(state.batch) &&
          Number.isInteger(state.sessionEpoch) &&
          typeof state.needsSetup === "boolean"
        );
      }),
    );
  } catch {
    return {};
  }
}

export function readMfaState(id: string): MfaState {
  return (
    readMfaRegistry()[id] || {
      codes: [],
      used: [],
      batch: 0,
      sessionEpoch: 0,
      needsSetup: true,
    }
  );
}

function saveMfaState(id: string, state: MfaState) {
  localStorage.setItem(
    MFA_STORAGE_KEY,
    JSON.stringify({ ...readMfaRegistry(), [id]: state }),
  );
}

export const normalizeRecoveryCode = (code: string) =>
  code.replace(/-/g, "").trim().toUpperCase();

async function hashRecoveryCode(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(normalizeRecoveryCode(value)),
  );
  return Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

export async function regenerateRecoveryCodes(id: string): Promise<string[]> {
  const previous = readMfaState(id);
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const unique = new Set<string>();
  while (unique.size < 8) {
    const bytes = crypto.getRandomValues(new Uint8Array(10));
    const raw = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join(
      "",
    );
    const code = `${raw.slice(0, 4)}-${raw.slice(4)}`;
    if (!previous.codes.includes(code)) unique.add(code);
  }
  const codes = [...unique];
  const hashes = await Promise.all(codes.map(hashRecoveryCode));
  saveMfaState(id, {
    ...previous,
    codes: hashes,
    used: [],
    batch: previous.batch + 1,
  });
  return codes;
}

export async function consumeRecoveryCode(
  id: string,
  value: string,
): Promise<boolean> {
  const digest = await hashRecoveryCode(value);
  const state = readMfaState(id);
  if (state.needsSetup) return false;
  const code = state.codes.find(
    (item) =>
      item === digest ||
      normalizeRecoveryCode(item) === normalizeRecoveryCode(value),
  );
  if (!code || state.used.includes(code)) return false;
  saveMfaState(id, { ...state, used: [...state.used, code] });
  return true;
}

export function completeMfaSetup(id: string) {
  saveMfaState(id, { ...readMfaState(id), needsSetup: false });
}

export function requireMfaSetup(id: string) {
  const previous = readMfaState(id);
  saveMfaState(id, {
    ...previous,
    codes: [],
    used: [],
    batch: 0,
    needsSetup: true,
  });
}
