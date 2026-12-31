import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { useLocale } from '@/hooks/use-locale';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { formatMinorForInput, parseAndFormatInput } from '@/shared/money';

export interface MoneyInputProps {
  label?: string;
  currency: string;
  valueMinor: number;
  onChangeMinor: (minor: number) => void;
  error?: string;
  placeholder?: string;
}

export function MoneyInput({
  label,
  currency,
  valueMinor,
  onChangeMinor,
  error,
  placeholder = '0',
}: MoneyInputProps) {
  const { localeTag: locale } = useLocale();
  const theme = useTheme();
  const styles = useThemedStyles(createMoneyInputStyles);

  const [draft, setDraft] = useState(() => ({
    text: formatMinorForInput(valueMinor, currency, locale),
    minor: valueMinor,
    currency,
    locale,
  }));
  const textValue =
    draft.minor === valueMinor && draft.currency === currency && draft.locale === locale
      ? draft.text
      : formatMinorForInput(valueMinor, currency, locale);

  const handleChangeText = (text: string) => {
    const { formatted, minor } = parseAndFormatInput(text, currency, locale);
    setDraft({ text: formatted, minor, currency, locale });
    onChangeMinor(minor);
  };

  return (
    <View style={styles.container}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={[styles.inputRow, error ? styles.inputError : null]}>
        <TextInput
          style={styles.textInput}
          value={textValue}
          accessibilityLabel={label}
          onChangeText={handleChangeText}
          keyboardType="numeric"
          placeholder={placeholder}
          placeholderTextColor={theme.textSecondary}
        />
        <Text style={styles.currencyBadge}>{currency}</Text>
      </View>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

const createMoneyInputStyles = (theme: typeof Colors.light) =>
  StyleSheet.create({
    container: {
      gap: 6,
      alignSelf: 'stretch',
    },
    label: {
      fontSize: 14,
      fontWeight: '500',
      color: theme.text,
    },
    inputRow: {
      height: 52,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      borderWidth: 1.5,
      borderColor: Colors.primary,
      borderRadius: 12,
      paddingHorizontal: 14,
      backgroundColor: theme.surface,
    },
    textInput: {
      flex: 1,
      minWidth: 0,
      fontSize: 22,
      fontWeight: '700',
      color: theme.text,
    },
    currencyBadge: {
      flexShrink: 0,
      fontSize: 14,
      fontWeight: '600',
      color: Colors.primaryStrong,
      backgroundColor: Colors.primaryFaded,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 8,
    },
    inputError: {
      borderColor: Colors.error,
    },
    errorText: {
      fontSize: 12,
      color: Colors.error,
    },
  });
