import { Redirect, Stack, usePathname } from 'expo-router';
import { useEffect, useState, useSyncExternalStore, type PropsWithChildren } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Button } from './button';
import { getSessionRevision, isAppUnlocked, lockApp, resumeAccountDeletion, subscribeSessionChange } from '@/services/security/auth-service';
import { isKeyEnvelopeInitialized } from '@/services/security/key-manager';
import { logger } from '@/shared/logger';
import { getSessionRedirect } from '@/shared/session-routing';

let initializedCache: boolean | null = null;
const ignoreSessionChanges = () => () => undefined;
const getOnboardingSnapshot = () => 0;

export function invalidateSessionInitCache(): void {
  initializedCache = null;
}

export function SessionGuard({ children, onboarding = false }: PropsWithChildren<{ onboarding?: boolean }>) {
  const pathname = usePathname();
  const { t } = useTranslation();
  // Setup opens the DB before its remaining preferences/categories are committed.
  // Keep its route mounted until it explicitly navigates after completion.
  useSyncExternalStore(
    onboarding ? ignoreSessionChanges : subscribeSessionChange,
    onboarding ? getOnboardingSnapshot : getSessionRevision,
    onboarding ? getOnboardingSnapshot : getSessionRevision
  );
  const unlocked = isAppUnlocked();
  const hasCachedInit = !onboarding && unlocked && initializedCache === true;
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ initialized: boolean } | null>(() =>
    hasCachedInit ? { initialized: true } : null
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;

    if (!unlocked) {
      initializedCache = null;
    }

    if (hasCachedInit) {
      return;
    }

    async function check() {
      await resumeAccountDeletion();
      const initialized = await isKeyEnvelopeInitialized();
      if (cancelled) return;
      if (onboarding && initialized && (pathname === '/welcome' || pathname.startsWith('/setup-'))) {
        lockApp();
      }
      initializedCache = initialized && isAppUnlocked() ? true : null;
      setFailed(false);
      setState({ initialized });
    }

    check().catch((error: unknown) => {
      logger.error('SessionGuard check failed', error);
      if (!cancelled) setFailed(true);
    });

    return () => {
      cancelled = true;
    };
  }, [pathname, onboarding, attempt, unlocked, hasCachedInit]);

  const resolvedState = hasCachedInit ? { initialized: true } : state;
  const isFailed = hasCachedInit ? false : failed;

  if (isFailed) {
    return (
      <View style={styles.errorContainer}>
        <Button
          title={t('accountSecurity.retry')}
          onPress={() => {
            invalidateSessionInitCache();
            setAttempt((value) => value + 1);
          }}
        />
      </View>
    );
  }

  if (!resolvedState) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator />
      </View>
    );
  }

  if (onboarding) {
    return (
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={resolvedState.initialized}>
          <Stack.Screen name="lock" />
        </Stack.Protected>
        <Stack.Protected guard={!resolvedState.initialized}>
          <Stack.Screen name="welcome" />
          <Stack.Screen name="setup-password" />
          <Stack.Screen name="setup-biometric" />
          <Stack.Screen name="setup-currency" />
          <Stack.Screen name="setup-categories" />
        </Stack.Protected>
      </Stack>
    );
  }

  const redirect = getSessionRedirect(false, pathname, resolvedState.initialized, unlocked);
  if (redirect) return <Redirect href={redirect} />;
  return children;
}

const styles = StyleSheet.create({
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
  },
});
