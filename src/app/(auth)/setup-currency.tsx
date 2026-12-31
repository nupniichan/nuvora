import { MaterialIcons } from '@expo/vector-icons';
import { Redirect, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Colors } from '@/constants/theme';
import { getOnboardingDraft, setOnboardingDraft } from '@/features/onboarding/onboarding-draft';
import { getAppLanguage } from '@/i18n';
import { CURRENCIES } from '@/shared/currency-config';

export default function SetupCurrencyScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const draft = getOnboardingDraft();
  const effectiveLang = draft.lang ?? getAppLanguage();

  const [selectedCurrency, setSelectedCurrency] = useState<string>(
    draft.currency ?? (effectiveLang === 'en' ? 'USD' : 'VND')
  );

  if (!draft.masterPassword) {
    return <Redirect href="/(auth)/setup-password" />;
  }

  const handleNext = () => {
    if (!getOnboardingDraft().masterPassword) {
      router.replace('/(auth)/setup-password');
      return;
    }
    setOnboardingDraft({ currency: selectedCurrency });
    router.push('/(auth)/setup-categories');
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>{t('onboarding.currencyTitle')}</Text>
          <Text style={styles.subtitle}>{t('onboarding.currencySubtitle')}</Text>
        </View>

        <ScrollView contentContainerStyle={styles.currencyList}>
          {Object.values(CURRENCIES).map((currencyItem) => {
            const isSelected = selectedCurrency === currencyItem.code;
            return (
              <TouchableOpacity
                key={currencyItem.code}
                onPress={() => setSelectedCurrency(currencyItem.code)}
                activeOpacity={0.8}
              >
                <Card style={[styles.card, isSelected && styles.selectedCard]}>
                  <View style={styles.badge}>
                    <Text style={styles.symbol}>{currencyItem.symbol}</Text>
                  </View>
                  <View style={styles.info}>
                    <Text style={styles.code}>{currencyItem.code}</Text>
                    <Text style={styles.name}>{currencyItem.name}</Text>
                  </View>
                  {isSelected ? (
                    <MaterialIcons name="check" size={20} color={Colors.primaryStrong} />
                  ) : null}
                </Card>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <View style={styles.footer}>
        <Button title={t('common.next')} onPress={handleNext} variant="primary" />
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
    paddingTop: 24,
    gap: 20,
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
  currencyList: {
    gap: 12,
    paddingBottom: 16,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 16,
  },
  selectedCard: {
    borderColor: Colors.primaryStrong,
    borderWidth: 2,
    backgroundColor: Colors.primaryFaded,
  },
  badge: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  symbol: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1A1C2E',
  },
  info: {
    flex: 1,
    gap: 2,
  },
  code: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.light.text,
  },
  name: {
    fontSize: 13,
    color: Colors.light.textSecondary,
  },
  footer: {
    padding: 24,
  },
});
