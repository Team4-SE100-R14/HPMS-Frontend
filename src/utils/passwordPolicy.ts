export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export const PASSWORD_REQUIREMENTS_MESSAGE =
  "Mật khẩu phải có từ 8 đến 128 ký tự, gồm chữ hoa, chữ thường, chữ số và ký tự đặc biệt.";

const UPPERCASE_PATTERN = /\p{Lu}/u;
const LOWERCASE_PATTERN = /\p{Ll}/u;
const DIGIT_PATTERN = /\d/;
const SPECIAL_PATTERN = /[^\s\p{L}\p{N}]/u;

/**
 * Validate password complexity matching backend `com.hpms.util.PasswordPolicy`.
 */
export function isStrongPassword(password: string): boolean {
  if (
    password.length < PASSWORD_MIN_LENGTH ||
    password.length > PASSWORD_MAX_LENGTH
  ) {
    return false;
  }

  return (
    UPPERCASE_PATTERN.test(password) &&
    LOWERCASE_PATTERN.test(password) &&
    DIGIT_PATTERN.test(password) &&
    SPECIAL_PATTERN.test(password)
  );
}

/**
 * Return a Vietnamese validation message if the password violates policy, or null when valid.
 */
export function validateStrongPassword(password: string): string | null {
  return isStrongPassword(password) ? null : PASSWORD_REQUIREMENTS_MESSAGE;
}

/**
 * Validate a change-password submission before sending it to the backend.
 */
export function validatePasswordChangeInput(
  currentPassword: string,
  newPassword: string,
  confirmPassword: string,
): string | null {
  if (!currentPassword) {
    return "Mật khẩu hiện tại không được để trống.";
  }
  const complexityError = validateStrongPassword(newPassword);
  if (complexityError) {
    return complexityError;
  }
  if (newPassword === currentPassword) {
    return "Mật khẩu mới phải khác mật khẩu hiện tại.";
  }
  if (newPassword !== confirmPassword) {
    return "Mật khẩu mới và xác nhận mật khẩu không khớp.";
  }
  return null;
}
