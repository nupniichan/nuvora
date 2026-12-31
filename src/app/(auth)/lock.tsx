import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { KeyboardAwareView } from '@/components/ui/keyboard-aware-view';
import { LockHeroScenery, LockStatus } from '@/components/scenery';
import { useSplash } from '@/components/splash/splash-context';
import { Colors } from '@/constants/theme';
import { getCurrentLanguage } from '@/i18n/language-state';
import { logger } from '@/shared/logger';
import {
  getUnlockCooldownRemainingMs,
  isBiometricsAvailable,
  isBiometricsEnabled,
  isPasswordAuthExpired,
  lockApp,
  unlockWithBiometrics,
  unlockWithPassword,
} from '@/services/security/auth-service';

export default function LockScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { isSplashFinished } = useSplash();

  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [canBiometric, setCanBiometric] = useState(false);
  const [isPeriodicPasswordRequired, setIsPeriodicPasswordRequired] = useState(false);
  const [lockStatus, setLockStatus] = useState<LockStatus>('locked');
  const hasPromptedBiometricsRef = useRef(false);
  const errorResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleUnlockComplete = useCallback(() => {
    router.replace('/(main)');
  }, [router]);

  const handleBiometric = useCallback(async () => {
    const success = await unlockWithBiometrics();
    if (success) {
      setPassword('');
      setLockStatus('unlocked');
    }
  }, []);

  useEffect(() => {
    lockApp();
    let cancelled = false;
    async function checkBiometrics() {
      try {
        const isAvailable = (await isBiometricsAvailable()) && (await isBiometricsEnabled());
        const isExpired = await isPasswordAuthExpired();
        if (cancelled) return;
        setCanBiometric(isAvailable && !isExpired);
        setIsPeriodicPasswordRequired(isAvailable && isExpired);
      } catch (error: unknown) {
        logger.warn('Failed to check biometric unlock settings', error);
      }
    }
    void checkBiometrics();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (canBiometric && isSplashFinished && !hasPromptedBiometricsRef.current) {
      hasPromptedBiometricsRef.current = true;
      void handleBiometric();
    }
  }, [canBiometric, isSplashFinished, handleBiometric]);

  useEffect(() => {
    return () => {
      if (errorResetTimerRef.current !== null) {
        clearTimeout(errorResetTimerRef.current);
        errorResetTimerRef.current = null;
      }
    };
  }, []);

  const scheduleErrorReset = () => {
    if (errorResetTimerRef.current !== null) {
      clearTimeout(errorResetTimerRef.current);
    }
    errorResetTimerRef.current = setTimeout(() => {
      errorResetTimerRef.current = null;
      setLockStatus('locked');
    }, 650);
  };

  const formatCooldownError = (remainingMs: number): string => {
    const seconds = Math.max(1, Math.ceil(remainingMs / 1000));
    const fallback =
      getCurrentLanguage() === 'en'
        ? `Too many failed attempts. Please try again in ${seconds}s.`
        : `Thử sai quá nhiều lần. Vui lòng thử lại sau ${seconds} giây.`;
    const translated = t('onboarding.unlockCooldown', {
      seconds,
      defaultValue: fallback,
    });
    return translated === 'onboarding.unlockCooldown' ? fallback : translated;
  };

  const handlePasswordUnlock = async () => {
    const cooldownRemaining =
      typeof getUnlockCooldownRemainingMs === 'function' ? getUnlockCooldownRemainingMs() : 0;
    if (cooldownRemaining > 0) {
      setError(formatCooldownError(cooldownRemaining));
      setLockStatus('error');
      scheduleErrorReset();
      return;
    }

    setLoading(true);
    setError(null);
    const success = await unlockWithPassword(password);
    setLoading(false);
    if (success) {
      setPassword('');
      setLockStatus('unlocked');
    } else {
      const postFailCooldown =
        typeof getUnlockCooldownRemainingMs === 'function' ? getUnlockCooldownRemainingMs() : 0;
      setError(
        postFailCooldown > 0
          ? formatCooldownError(postFailCooldown)
          : t('onboarding.passwordMismatch')
      );
      setLockStatus('error');
      scheduleErrorReset();
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAwareView contentContainerStyle={styles.content}>
        <View style={styles.heroSection}>
          <LockHeroScenery status={lockStatus} onUnlockComplete={handleUnlockComplete} />
          <Text style={styles.title}>Nuvora</Text>
          <Text style={styles.subtitle}>
            {isPeriodicPasswordRequired
              ? t('onboarding.periodicPasswordSubtitle')
              : t('onboarding.lockSubtitle')}
          </Text>
        </View>

        {isPeriodicPasswordRequired && (
          <View style={styles.noticeBox}>
            <MaterialIcons name="lock-clock" size={20} color={Colors.primaryDark} />
            <Text style={styles.noticeText}>{t('onboarding.periodicPasswordNotice')}</Text>
          </View>
        )}

        <Card style={styles.card}>
          <Input
            placeholder={t('onboarding.passwordPlaceholder')}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="password"
            value={password}
            onChangeText={setPassword}
            error={error ?? undefined}
          />
          <Button
            title={t('common.confirm')}
            onPress={handlePasswordUnlock}
            variant="primary"
            loading={loading}
          />
        </Card>

        {canBiometric ? (
          <Button
            title={t('onboarding.unlockBiometric')}
            icon={<MaterialIcons name="fingerprint" size={20} color={Colors.primaryDark} />}
            onPress={handleBiometric}
            variant="outline"
          />
        ) : null}
      </KeyboardAwareView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    paddingHorizontal: 24,
    paddingVertical: 24,
    justifyContent: 'center',
    gap: 32,
  },
  heroSection: {
    alignItems: 'center',
    gap: 12,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: Colors.light.text,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 15,
    color: Colors.light.textSecondary,
    textAlign: 'center',
    paddingHorizontal: 16,
    lineHeight: 22,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primaryFaded,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
    borderWidth: 1,
    borderColor: 'rgba(5, 150, 105, 0.15)',
  },
  noticeText: {
    flex: 1,
    fontSize: 13,
    color: Colors.primaryDark,
    lineHeight: 18,
    fontWeight: '500',
  },
  card: {
    gap: 16,
  },
});
