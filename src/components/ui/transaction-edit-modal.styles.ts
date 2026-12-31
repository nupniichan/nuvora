import { Colors } from '@/constants/theme';
import { StyleSheet } from 'react-native';

export const createTransactionEditModalStyles = (theme: typeof Colors.light) =>
  StyleSheet.create({
    modalRoot: {
      flex: 1,
      backgroundColor: theme.background,
    },
    modalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 20,
      paddingTop: 18,
      paddingBottom: 14,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: theme.text,
    },
    modalContent: {
      padding: 20,
      gap: 16,
    },
    segmentRow: {
      flexDirection: 'row',
      backgroundColor: theme.backgroundElement,
      borderRadius: 12,
      padding: 4,
      gap: 4,
    },
    segmentBtn: {
      flex: 1,
      paddingVertical: 10,
      alignItems: 'center',
      borderRadius: 10,
    },
    segmentText: {
      fontSize: 13,
      fontWeight: '600',
      color: theme.textSecondary,
    },
    activeExpense: {
      backgroundColor: Colors.primary,
    },
    activeIncome: {
      backgroundColor: Colors.primary,
    },
    activeText: {
      color: theme.text,
      fontWeight: '700',
    },
    formGroup: {
      gap: 8,
    },
    formLabel: {
      fontSize: 13,
      fontWeight: '700',
      color: theme.textSecondary,
      textTransform: 'uppercase',
    },
    textInput: {
      backgroundColor: theme.backgroundElement,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 14,
      color: theme.text,
      borderWidth: 1,
      borderColor: theme.border,
    },
    modalFooter: {
      flexDirection: 'row',
      gap: 10,
      padding: 20,
      borderTopWidth: 1,
      borderTopColor: theme.border,
      backgroundColor: theme.background,
    },
    deleteTxBtn: {
      flex: 1,
      borderColor: Colors.expense,
    },
    saveTxBtn: {
      flex: 1,
    },
    keyboardAvoid: {
      flex: 1,
    },
  });
