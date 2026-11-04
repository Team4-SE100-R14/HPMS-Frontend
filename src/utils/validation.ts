/** Client-side rules used to render form hints. The backend re-checks every value on submit. */

export type PasswordRule = {
  id: string;
  label: string;
  test: (value: string) => boolean;
};

export const PASSWORD_RULES: PasswordRule[] = [
  { id: 'length', label: 'Tối thiểu 8 ký tự', test: (v) => v.length >= 8 },
  { id: 'upper', label: 'Có chữ in hoa', test: (v) => /[A-ZÀ-Ỹ]/.test(v) },
  { id: 'lower', label: 'Có chữ in thường', test: (v) => /[a-zà-ỹ]/.test(v) },
  { id: 'digit', label: 'Có chữ số', test: (v) => /\d/.test(v) },
  { id: 'symbol', label: 'Có ký tự đặc biệt', test: (v) => /[!-/:-@[-`{-~]/.test(v) },
];

export function checkPasswordRules(value: string): { rule: PasswordRule; passed: boolean }[] {
  return PASSWORD_RULES.map((rule) => ({ rule, passed: rule.test(value) }));
}

export function isStrongPassword(value: string): boolean {
  return PASSWORD_RULES.every((rule) => rule.test(value));
}

export function getUsernameError(value: string): string | undefined {
  const username = value.trim();
  if (!username) return 'Tên đăng nhập không được để trống.';
  if (username.length < 5) return 'Tên đăng nhập cần tối thiểu 5 ký tự.';
  if (/\s/.test(username)) return 'Tên đăng nhập không được chứa khoảng trắng.';
  if (!/^[a-z0-9._-]+$/.test(username.toLowerCase())) {
    return 'Chỉ dùng chữ thường, số, dấu chấm, gạch dưới hoặc gạch nối.';
  }
  return undefined;
}

export function getRequiredFieldError(value: string, label: string): string | undefined {
  return value.trim() ? undefined : `${label} không được để trống.`;
}

export function getEmailError(value: string): string | undefined {
  if (!value.trim()) return undefined;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim()) ? undefined : 'Email không hợp lệ.';
}

export function getPhoneError(value: string): string | undefined {
  if (!value.trim()) return undefined;
  return /^(?:\+84|0)\d{9,10}$/.test(value.replace(/[\s.-]/g, ''))
    ? undefined
    : 'Số điện thoại phải theo định dạng 0xxxxxxxxx hoặc +84xxxxxxxxx.';
}

export function getIdentityNumberError(value: string): string | undefined {
  if (!value.trim()) return undefined;
  return /^\d{12}$/.test(value.replace(/\s/g, '')) ? undefined : 'CCCD phải gồm đúng 12 chữ số.';
}

export function isSixDigitCode(value: string): boolean {
  return /^\d{6}$/.test(value);
}

export function isWellFormedRecoveryCode(value: string): boolean {
  return /^[A-Z0-9]{10}$/.test(value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase());
}
