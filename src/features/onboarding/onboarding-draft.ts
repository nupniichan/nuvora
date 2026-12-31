import type { AppLanguage } from '@/i18n';

export type OnboardingTemplateOption = 'personal' | 'empty';

export interface OnboardingDraft {
  lang?: AppLanguage;
  masterPassword?: string;
  currency?: string;
  templateOption?: OnboardingTemplateOption;
}

let onboardingDraft: OnboardingDraft = {};

export function setOnboardingDraft(patch: Partial<OnboardingDraft>): void {
  onboardingDraft = { ...onboardingDraft, ...patch };
}

export function getOnboardingDraft(): Readonly<OnboardingDraft> {
  return { ...onboardingDraft };
}

export function clearOnboardingDraft(): void {
  onboardingDraft = {};
}
