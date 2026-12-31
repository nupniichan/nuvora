import { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { useRouter, useSegments } from 'expo-router';

import { isAppUnlocked, lockApp } from '@/services/security/auth-service';
import { isKeyEnvelopeInitialized } from '@/services/security/key-manager';
import { logger } from '@/shared/logger';

export const AUTO_LOCK_GRACE_MS = 5 * 60 * 1000;

export function useAutoLock(): void {
  const router = useRouter();
  const segments = useSegments();
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);
  const segmentsRef = useRef(segments);
  const backgroundedAtRef = useRef<number | null>(null);

  useEffect(() => {
    segmentsRef.current = segments;
  }, [segments]);

  useEffect(() => {
    if (typeof AppState?.addEventListener !== 'function') {
      return;
    }

    let disposed = false;
    const subscription = AppState.addEventListener('change', async (nextAppState: AppStateStatus) => {
      const prevAppState = appStateRef.current;
      appStateRef.current = nextAppState;

      if (nextAppState === 'background') {
        backgroundedAtRef.current ??= Date.now();
        return;
      }

      if (
        nextAppState === 'active' &&
        (prevAppState === 'background' || backgroundedAtRef.current !== null)
      ) {
        const backgroundedAt = backgroundedAtRef.current;
        backgroundedAtRef.current = null;

        try {
          // Clear the session before waiting for storage or rendering a resumed screen.
          if (backgroundedAt !== null &&
              Date.now() - backgroundedAt >= AUTO_LOCK_GRACE_MS) {
            lockApp();
          }
          const isInit = await isKeyEnvelopeInitialized();
          if (disposed || appStateRef.current !== 'active' || !isInit) {
            return;
          }

          if (!isAppUnlocked()) {
            const currentRoot = segmentsRef.current[0] as string | undefined;
            if (currentRoot !== '(auth)') {
              if (router.canDismiss?.()) {
                router.dismissAll();
              }
              router.replace('/(auth)/lock');
            }
          }
        } catch (error) {
          logger.warn('Failed to evaluate auto-lock state on foreground resume:', error);
        }
      }
    });

    return () => {
      disposed = true;
      subscription.remove();
    };
  }, [router]);
}
