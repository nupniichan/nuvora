import { Colors, MaxContentWidth } from '@/constants/theme';
import { StyleSheet } from 'react-native';

export const createCategoryTransactionsStyles = (theme: typeof Colors.light) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.background,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 14,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
    },
    title: {
      flex: 1,
      fontSize: 20,
      fontWeight: '800',
      color: theme.text,
    },
    closeBtn: {
      padding: 6,
    },
    content: {
      width: '100%',
      maxWidth: MaxContentWidth,
      alignSelf: 'center',
      padding: 20,
      gap: 14,
      paddingBottom: 40,
    },
    monthNav: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.backgroundElement,
      borderRadius: 12,
      paddingHorizontal: 8,
      paddingVertical: 4,
    },
    navArrowBtn: {
      padding: 6,
    },
    monthNavTitle: {
      fontSize: 15,
      fontWeight: '800',
      color: theme.text,
    },
    summaryCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 16,
    },
    summaryIcon: {
      width: 44,
      height: 44,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.backgroundElement,
    },
    summaryInfo: {
      flex: 1,
      gap: 2,
    },
    summaryLabel: {
      fontSize: 12,
      fontWeight: '600',
      color: theme.textSecondary,
    },
    summaryAmount: {
      fontSize: 22,
      fontWeight: '800',
      fontVariant: ['tabular-nums'],
    },
    dayCard: {
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    dayHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingBottom: 4,
    },
    dayLabel: {
      fontSize: 13,
      fontWeight: '700',
      color: theme.textSecondary,
    },
    emptyCard: {
      padding: 24,
      alignItems: 'center',
      gap: 10,
    },
    emptyText: {
      fontSize: 13,
      color: theme.textSecondary,
      textAlign: 'center',
    },
  });
