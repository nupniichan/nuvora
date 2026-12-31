import { Colors } from '@/constants/theme';
import { StyleSheet } from 'react-native';

export const createTransactionRowsStyles = (theme: typeof Colors.light) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingVertical: 8 },
    rowDivider: { borderTopWidth: 1, borderTopColor: theme.backgroundElement },
    info: { flex: 1, gap: 2 },
    title: { fontSize: 14, fontWeight: '600', color: theme.text },
    subtitle: { fontSize: 12, color: theme.textSecondary },
    amount: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  });

export type TransactionRowsStyles = ReturnType<typeof createTransactionRowsStyles>;
