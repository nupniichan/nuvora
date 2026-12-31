import { Colors } from '@/constants/theme';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Text, TouchableOpacity, View } from 'react-native';
import { DashboardStyles } from '../dashboard.styles';

export interface DashboardQuickActionsProps {
  styles: DashboardStyles;
  compact: boolean;
  theme: typeof Colors.light;
  t: (key: string, options?: { defaultValue: string }) => string;
}

export function DashboardQuickActions({
  styles,
  compact,
  theme,
  t,
}: DashboardQuickActionsProps) {
  const router = useRouter();

  const actions = [
    {
      key: 'funds',
      icon: 'savings' as const,
      label: t('funds.shortcut', { defaultValue: 'Quỹ tiết kiệm' }),
      onPress: () => router.navigate({ pathname: '/(main)/transactions', params: { tab: 'funds' } }),
    },
    {
      key: 'limits',
      icon: 'tune' as const,
      label: t('monthlyLimit.shortcut', { defaultValue: 'Hạn mức' }),
      onPress: () => router.push('/(modal)/manage-budget'),
    },
    {
      key: 'goals',
      icon: 'outlined-flag' as const,
      label: t('goals.shortcut', { defaultValue: 'Mục tiêu' }),
      onPress: () => router.navigate({ pathname: '/(main)/transactions', params: { tab: 'goals' } }),
    },
    {
      key: 'recurring',
      icon: 'event-repeat' as const,
      label: t('dashboard.recurringShortcut', { defaultValue: 'Định kỳ' }),
      onPress: () => router.push('/(modal)/manage-recurring'),
    },
  ] as const;

  return (
    <View style={styles.shortcuts}>
      {actions.map((action) => (
        <TouchableOpacity
          key={action.key}
          accessibilityRole="button"
          style={styles.shortcut}
          onPress={action.onPress}
          activeOpacity={0.75}
        >
          <View
            style={[
              styles.shortcutIcon,
              compact && styles.compactShortcutIcon,
              { backgroundColor: theme.backgroundElement },
            ]}
          >
            <MaterialIcons name={action.icon} size={24} color={theme.textSecondary} />
          </View>
          <Text style={styles.shortcutLabel}>{action.label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}
