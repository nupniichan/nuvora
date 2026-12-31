import { MaterialIcons } from '@expo/vector-icons';
import { Redirect, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Colors } from '@/constants/theme';
import { clearOnboardingDraft, getOnboardingDraft } from '@/features/onboarding/onboarding-draft';
import { completeOnboarding } from '@/features/onboarding/onboarding-service';
import { getAppLanguage } from '@/i18n';
import { isBiometricsAvailable } from '@/services/security/auth-service';
import { logger } from '@/shared/logger';

export default function SetupBiometricScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const draft = getOnboardingDraft();

  const [available, setAvailable] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [completed, setCompleted] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    async function checkBiometricsSupport() {
      const isSupported = await isBiometricsAvailable();
      if (!cancelled) {
        setAvailable(isSupported);
      }
    }
    void checkBiometricsSupport();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!draft.masterPassword && !completed) {
    return <Redirect href="/(auth)/setup-password" />;
  }

  const handleChoice = async (enable: boolean) => {
    if (loading) return;
    const currentDraft = getOnboardingDraft();
    if (!currentDraft.masterPassword) {
      router.replace('/(auth)/setup-password');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const language = currentDraft.lang ?? getAppLanguage();
      const defaultCurrency = language === 'en' ? 'USD' : 'VND';

      await completeOnboarding({
        masterPassword: currentDraft.masterPassword,
        enableBiometrics: enable,
        currency: currentDraft.currency || defaultCurrency,
        language,
        templateOption: currentDraft.templateOption || 'personal',
      });

      setCompleted(true);
      clearOnboardingDraft();
      router.replace('/(main)');
    } catch (err: unknown) {
      logger.error('Failed onboarding completion', err);
      setError(err instanceof Error && err.message ? err.message : t('common.error'));
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>{t('onboarding.biometricTitle')}</Text>
          <Text style={styles.subtitle}>{t('onboarding.biometricSubtitle')}</Text>
        </View>

        <Card style={styles.card}>
          <View style={styles.iconCircle}>
            <MaterialIcons name="fingerprint" size={36} color={Colors.primaryDark} />
          </View>
          <Text style={styles.infoText}>
            {t(available ? 'onboarding.biometricAvailable' : 'onboarding.biometricUnavailable')}
          </Text>
        </Card>

        {error ? (
          <Text accessibilityRole="alert" style={styles.errorText}>
            {error}
          </Text>
        ) : null}
      </View>

      <View style={styles.footer}>
        {available ? (
          <Button
            title={t('onboarding.enableBiometrics')}
            onPress={() => handleChoice(true)}
            variant="primary"
            loading={loading}
            disabled={loading}
          />
        ) : null}
        <Button
          title={t('onboarding.skipForNow')}
          onPress={() => handleChoice(false)}
          variant="outline"
          loading={loading}
          disabled={loading}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'center',
    gap: 24,
  },
  header: {
    gap: 8,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: Colors.light.text,
  },
  subtitle: {
    fontSize: 14,
    color: Colors.light.textSecondary,
    lineHeight: 20,
  },
  card: {
    alignItems: 'center',
    paddingVertical: 32,
    gap: 16,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.primaryFaded,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoText: {
    fontSize: 14,
    color: Colors.light.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 16,
  },
  errorText: {
    fontSize: 13,
    color: Colors.error,
    textAlign: 'center',
  },
  footer: {
    padding: 24,
    gap: 12,
  },
});
