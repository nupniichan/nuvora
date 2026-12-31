import { MaterialIcons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { CategoryPicker } from '@/components/ui/category-picker';
import { DatePicker } from '@/components/ui/date-picker';
import { MoneyInput } from '@/components/ui/money-input';
import { EntryType, TransactionRow } from '@/database/types';
import { withMonthlyLimitConfirmation } from '@/features/budgets/confirm-monthly-limit';
import { isValidTransactionDate } from '@/features/budgets/monthly-limits';
import {
  deleteTransaction,
  getTransactionById,
  isEditableTransaction,
  isGoalCompletionTransaction,
  updateTransaction,
} from '@/features/transactions/transaction-queries';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { appendCurrentTime, formatDateTimeISO } from '@/shared/date-utils';
import { alertMessage, confirmAction } from '@/shared/dialog';
import { createTransactionEditModalStyles } from './transaction-edit-modal.styles';

interface FormProps {
  transaction: TransactionRow;
  onClose: () => void;
  onDelete: (id: string) => void;
  onSaved: () => void | Promise<void>;
}

function TransactionEditForm({ transaction, onClose, onDelete, onSaved }: FormProps) {
  const theme = useTheme();
  const styles = useThemedStyles(createTransactionEditModalStyles);
  const { t } = useTranslation();

  const [type, setType] = useState<EntryType>(transaction.type as EntryType);
  const [amount, setAmount] = useState<number>(transaction.amount || 0);
  const [categoryId, setCategoryId] = useState<string | null>(transaction.category_id);
  const [note, setNote] = useState<string>(transaction.note || '');
  const [date, setDate] = useState<string>(
    transaction.date ? appendCurrentTime(transaction.date) : formatDateTimeISO(new Date())
  );
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (saving) return;
    if (!(amount > 0)) {
      alertMessage(t('common.notice'), t('transactions.amountRequired'));
      return;
    }
    setSaving(true);
    try {
      const savedDate = date.trim()
        ? appendCurrentTime(date.trim())
        : formatDateTimeISO(new Date());
      if (!isValidTransactionDate(savedDate)) {
        alertMessage(t('common.error'), t('monthlyLimit.invalidDate'));
        return;
      }
      const saved = await withMonthlyLimitConfirmation(
        (monthlyLimitApproval) =>
          updateTransaction(transaction.id, {
            type,
            amount,
            categoryId: categoryId || null,
            note: note.trim() || null,
            date: savedDate,
            monthlyLimitApproval,
          }),
        t
      );
      if (!saved) return;
      onClose();
      await onSaved();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : '';
      alertMessage(
        t('common.error'),
        message === 'goalCompletionLocked'
          ? t('transactions.goalCompletionLocked')
          : message || t('transactions.updateError')
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.keyboardAvoid}
    >
      <View style={styles.modalHeader}>
        <Text style={styles.modalTitle}>{t('transactions.editTitle')}</Text>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={onClose}
        >
          <MaterialIcons name="close" size={22} color={theme.text} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.modalContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.segmentRow}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ selected: type === 'expense' }}
            style={[styles.segmentBtn, type === 'expense' && styles.activeExpense]}
            onPress={() => setType('expense')}
          >
            <Text style={[styles.segmentText, type === 'expense' && styles.activeText]}>
              {t('transactions.expense')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ selected: type === 'income' }}
            style={[styles.segmentBtn, type === 'income' && styles.activeIncome]}
            onPress={() => setType('income')}
          >
            <Text style={[styles.segmentText, type === 'income' && styles.activeText]}>
              {t('transactions.income')}
            </Text>
          </TouchableOpacity>
        </View>

        <MoneyInput
          label={t('transactions.amount')}
          currency={transaction.currency}
          valueMinor={amount}
          onChangeMinor={setAmount}
        />

        <View style={styles.formGroup}>
          <DatePicker
            mode="datetime"
            label={t('transactions.date')}
            value={date}
            onChange={setDate}
            placeholder={t('datePicker.placeholder')}
          />
        </View>

        <CategoryPicker
          type={type}
          selectedCategoryId={categoryId}
          onSelectCategory={setCategoryId}
          allowClear
        />

        <View style={styles.formGroup}>
          <Text style={styles.formLabel}>{t('transactions.note')}</Text>
          <TextInput
            style={styles.textInput}
            placeholder={t('transactions.notePlaceholder')}
            placeholderTextColor={theme.textSecondary}
            value={note}
            onChangeText={setNote}
          />
        </View>
      </ScrollView>

      <View style={styles.modalFooter}>
        <Button
          title={t('transactions.deleteThis')}
          variant="outline"
          onPress={() => onDelete(transaction.id)}
          style={styles.deleteTxBtn}
        />
        <Button
          title={t('common.update')}
          variant="primary"
          loading={saving}
          onPress={handleSave}
          style={styles.saveTxBtn}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

/** Shared edit/delete flow, so a transaction opens the same form wherever it is listed. */
export function useTransactionEditor(onChanged: () => void | Promise<void>) {
  const styles = useThemedStyles(createTransactionEditModalStyles);
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  // Kept while the sheet slides away; formKey resets the form on every open.
  const [editing, setEditing] = useState<{ transaction: TransactionRow; formKey: number } | null>(
    null
  );

  const close = () => setVisible(false);

  const openEditor = async (id: string) => {
    try {
      const transaction = await getTransactionById(id);
      if (!transaction || !isEditableTransaction(transaction)) return;
      setEditing((previous) => ({ transaction, formKey: (previous?.formKey ?? 0) + 1 }));
      setVisible(true);
    } catch {
      alertMessage(t('common.error'), t('categoryDetail.loadError'));
    }
  };

  const confirmDelete = (id: string) => {
    confirmAction(
      t('transactions.deleteTitle'),
      t(
        isGoalCompletionTransaction(id)
          ? 'transactions.deleteGoalCompletionDescription'
          : 'transactions.deleteDescription'
      ),
      async () => {
        await deleteTransaction(id);
        close();
        await onChanged();
      },
      t('common.delete'),
      t('common.cancel')
    );
  };

  const editor = (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={close}
    >
      <SafeAreaView style={styles.modalRoot} edges={['top', 'left', 'right']}>
        {editing && (
          <TransactionEditForm
            key={editing.formKey}
            transaction={editing.transaction}
            onClose={close}
            onDelete={confirmDelete}
            onSaved={onChanged}
          />
        )}
      </SafeAreaView>
    </Modal>
  );

  return { openEditor, confirmDelete, editor };
}
