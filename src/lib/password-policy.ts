/** Password rules shared by every place a password is set. */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_RULE_TEXT = "At least 8 characters, with at least one letter and one number.";

const COMMON = new Set(["password", "password1", "12345678", "123456789", "1234567890", "qwerty123", "abc12345", "admin123", "doctor123", "dental123"]);

/** Why this password is not allowed, or null when it is fine. */
export function passwordProblem(password: string, username?: string | null): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) return `The password must be at least ${PASSWORD_MIN_LENGTH} characters`;
  if (password.length > 100) return "The password must be at most 100 characters";
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return "The password must contain at least one letter and one number";
  if (COMMON.has(password.toLowerCase())) return "This password is too common. Choose another one";
  if (username && password.toLowerCase().includes(username.toLowerCase())) return "The password must not contain the username";
  return null;
}
