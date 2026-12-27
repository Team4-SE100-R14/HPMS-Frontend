/**
 * Utilities for Vietnamese dd/mm/yyyy date inputs that submit ISO YYYY-MM-DD values.
 */

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DISPLAY_DATE_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/;

/** Converts an ISO date (`YYYY-MM-DD`) to `dd/mm/yyyy`, or returns `""` when invalid/empty. */
export function isoToDisplayDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const match = ISO_DATE_RE.exec(iso.trim());
  if (!match) return "";
  const [, year, month, day] = match;
  return `${day}/${month}/${year}`;
}

/**
 * Formats user input into a `dd/mm/yyyy` mask while typing or pasting.
 * Also accepts pasted ISO dates (`YYYY-MM-DD`) and converts them to `dd/mm/yyyy`.
 */
export function formatDateMask(raw: string): string {
  const trimmed = raw.trim();
  if (ISO_DATE_RE.test(trimmed)) {
    return isoToDisplayDate(trimmed);
  }
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/**
 * Strictly parses a `dd/mm/yyyy` string into an ISO `YYYY-MM-DD` string.
 * Rejects impossible calendar dates such as `31/02/1990` or `29/02/2023`.
 */
export function parseDisplayDateToIso(display: string): string | null {
  const match = DISPLAY_DATE_RE.exec(display.trim());
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const check = new Date(year, month - 1, day);
  if (
    check.getFullYear() !== year ||
    check.getMonth() !== month - 1 ||
    check.getDate() !== day
  ) {
    return null;
  }
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}
