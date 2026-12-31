import { StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';

export interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  helperText?: string;
}

export function Input({ label, error, helperText, style, ...props }: InputProps) {
  const theme = useTheme();
  const styles = useThemedStyles(createInputStyles);

  return (
    <View style={styles.container}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TextInput
        accessibilityLabel={label}
        style={[styles.input, error ? styles.inputError : null, style]}
        placeholderTextColor={theme.textSecondary}
        {...props}
      />
      {error ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const createInputStyles = (theme: typeof Colors.light) =>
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
    input: {
      height: 48,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 10,
      paddingHorizontal: 14,
      fontSize: 16,
      color: theme.text,
      backgroundColor: theme.surface,
    },
    inputError: {
      borderColor: Colors.error,
    },
    errorText: {
      fontSize: 12,
      color: Colors.error,
    },
    helperText: {
      fontSize: 12,
      color: theme.textSecondary,
    },
  });
