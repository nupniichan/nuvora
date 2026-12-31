export function validatePassword(password: string): { isValid: boolean; errorKey?: string } {
  if (!password || password.length < 8) {
    return { isValid: false, errorKey: 'onboarding.passwordTooShort' };
  }
  return { isValid: true };
}
