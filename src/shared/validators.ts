export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 256;

export function validatePassword(password: string): { isValid: boolean; errorKey?: string } {
  if (!password || password.trim().length < MIN_PASSWORD_LENGTH) {
    return { isValid: false, errorKey: 'onboarding.passwordTooShort' };
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return { isValid: false, errorKey: 'onboarding.passwordTooLong' };
  }
  return { isValid: true };
}
