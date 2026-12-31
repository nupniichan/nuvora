import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { KeyboardAwareView } from '@/components/ui/keyboard-aware-view';
import { Colors } from '@/constants/theme';
import { setOnboardingDraft } from '@/features/onboarding/onboarding-draft';
import { getCurrentLanguage } from '@/i18n/language-state';
import { validatePassword } from '@/shared/validators';

export default function SetupPasswordScreen() {
  const { t } = useTranslation();
  const router = useRouter();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleNext = () => {
    setError(null);
    const valid = validatePassword(password);
    if (!valid.isValid) {
      const errorKey = valid.errorKey ?? 'onboarding.passwordTooShort';
      if (errorKey === 'onboarding.passwordTooLong') {
        const fallback =
          getCurrentLanguage() === 'en'
            ? 'Password must be at most 256 characters'
            : 'Mật khẩu tối đa 256 ký tự';
        const translated = t(errorKey, { defaultValue: fallback });
        setError(translated === errorKey ? fallback : translated);
      } else {
        setError(t(errorKey));
      }
      return;
    }
    if (password !== confirmPassword) {
      setError(t('onboarding.passwordMismatch'));
      return;
    }

    setOnboardingDraft({ masterPassword: password });
    router.push('/(auth)/setup-currency');
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAwareView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>{t('onboarding.createPasswordTitle')}</Text>
          <Text style={styles.subtitle}>{t('onboarding.createPasswordSubtitle')}</Text>
        </View>

        <Card style={styles.card}>
          <Input
            label={t('onboarding.createPasswordTitle')}
            placeholder={t('onboarding.passwordPlaceholder')}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="newPassword"
            value={password}
            onChangeText={setPassword}
          />

          <Input
            label={t('common.confirm')}
            placeholder={t('onboarding.confirmPasswordPlaceholder')}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="newPassword"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            error={error ?? undefined}
          />
        </Card>

        <Card variant="flat" style={styles.noticeCard}>
          <MaterialIcons name="lightbulb-outline" size={24} color={Colors.primary} />
          <Text style={styles.noticeText}>{t('onboarding.passwordTip')}</Text>
        </Card>

        <View style={styles.footer}>
          <Button title={t('common.next')} onPress={handleNext} variant="primary" />
        </View>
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
    paddingHorizontal: 24,
    paddingVertical: 16,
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
    gap: 16,
  },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    backgroundColor: Colors.primaryFaded,
    borderRadius: 12,
  },
  noticeText: {
    flex: 1,
    fontSize: 13,
    color: Colors.light.text,
    lineHeight: 18,
  },
  footer: {
    padding: 24,
  },
});
