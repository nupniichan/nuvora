import { Colors } from '@/constants/theme';
import { StyleSheet } from 'react-native';

export const createMonthCategoryListStyles = (theme: typeof Colors.light) =>
  StyleSheet.create({
    card: { padding: 14, gap: 12 },
    heading: { gap: 2, paddingHorizontal: 4 },
    title: { fontSize: 15, fontWeight: '800', color: theme.text },
    caption: { fontSize: 12, color: theme.textSecondary },
    typeRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4, paddingBottom: 4 },
    typeLabel: { fontSize: 13, fontWeight: '700', color: theme.textSecondary },
    group: { borderRadius: 12, paddingHorizontal: 4 },
    groupOpen: { backgroundColor: theme.backgroundSelected },
    groupRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingVertical: 6 },
    icon: {
      width: 32,
      height: 32,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.backgroundElement,
    },
    info: { flex: 1, gap: 2 },
    name: { fontSize: 14, fontWeight: '700', color: theme.text },
    amount: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
    transactions: { paddingLeft: 42, paddingBottom: 6 },
  });

export type MonthCategoryListStyles = ReturnType<typeof createMonthCategoryListStyles>;
