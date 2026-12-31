import { SessionGuard } from '@/components/ui/session-guard';
import { clearOnboardingDraft } from '@/features/onboarding/onboarding-draft';
import { useEffect } from 'react';

export default function AuthLayout() {
  useEffect(() => () => clearOnboardingDraft(), []);
  return <SessionGuard onboarding />;
}
