import { Colors } from '@/constants/theme';
import { StyleSheet } from 'react-native';

export const createMonthlyLimitCardStyles = (theme: typeof Colors.light) =>
  StyleSheet.create({
    card: { padding: 18, gap: 12 },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    title: { flex: 1, fontSize: 16, fontWeight: '700', color: theme.text },
    amount: { fontSize: 18, fontWeight: '700', color: theme.text },
    detail: { fontSize: 13, color: theme.textSecondary },
    detailOver: { color: Colors.expense },
    track: { height: 7, borderRadius: 8, backgroundColor: theme.backgroundElement, overflow: 'hidden' },
    fill: { height: 7, borderRadius: 8 },
  });

export type MonthlyLimitCardStyles = ReturnType<typeof createMonthlyLimitCardStyles>;
