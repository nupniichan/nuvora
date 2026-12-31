import { MaterialIcons } from '@expo/vector-icons';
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
import { Card } from '@/components/ui/card';
import { MoneyInput } from '@/components/ui/money-input';
import { Colors } from '@/constants/theme';
import { FundRow } from '@/database/types';
import { formatMoney } from '@/shared/money';
import { FundsManagerStyles } from '../funds-manager.styles';

export interface FundTransferModalProps {
  visible: boolean;
  transferType: 'deposit' | 'withdraw' | 'transfer';
  activeFund: FundRow | null;
  funds: FundRow[];
  targetFundId: string;
  walletBalance: number;
  amount: number;
  note: string;
  currency: string;
  locale: string;
  transferring: boolean;
  theme: typeof Colors.light;
  styles: FundsManagerStyles;
  t: (key: string, options?: any) => string;
  onSelectTargetFund: (fundId: string) => void;
  onChangeAmount: (value: number) => void;
  onChangeNote: (value: string) => void;
  onConfirm: () => void;
  onClose: () => void;
}

export function FundTransferModal({
  visible,
  transferType,
  activeFund,
  funds,
  targetFundId,
  walletBalance,
  amount,
  note,
  currency,
  locale,
  transferring,
  theme,
  styles,
  t,
  onSelectTargetFund,
  onChangeAmount,
  onChangeNote,
  onConfirm,
  onClose,
}: FundTransferModalProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.modalRoot} edges={['top', 'left', 'right']}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>
            {transferType === 'deposit'
              ? t('funds.depositTitle')
              : transferType === 'withdraw'
                ? t('funds.withdrawTitle')
                : t('funds.transferTitle')}
          </Text>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <MaterialIcons name="close" size={22} color={theme.text} />
          </TouchableOpacity>
        </View>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardAvoid}
        >
          <ScrollView
            contentContainerStyle={styles.modalContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Card variant="flat" style={styles.contextBanner}>
              {transferType === 'deposit' && (
                <>
                  <Text style={styles.contextLabel}>
                    {t('funds.fromFund')}:{' '}
                    <Text style={styles.contextValue}>
                      {t('funds.sourceWallet')} ({formatMoney(walletBalance, currency, locale)})
                    </Text>
                  </Text>
                  <Text style={styles.contextLabel}>
                    {t('funds.toFund')}:{' '}
                    <Text style={styles.contextValue}>
                      {activeFund?.name} ({formatMoney(activeFund?.balance ?? 0, currency, locale)})
                    </Text>
                  </Text>
                </>
              )}
              {transferType === 'withdraw' && (
                <>
                  <Text style={styles.contextLabel}>
                    {t('funds.fromFund')}:{' '}
                    <Text style={styles.contextValue}>
                      {activeFund?.name} ({formatMoney(activeFund?.balance ?? 0, currency, locale)})
                    </Text>
                  </Text>
                  <Text style={styles.contextLabel}>
                    {t('funds.toFund')}:{' '}
                    <Text style={styles.contextValue}>
                      {t('funds.destinationWallet')} ({formatMoney(walletBalance, currency, locale)})
                    </Text>
                  </Text>
                </>
              )}
              {transferType === 'transfer' && (
                <Text style={styles.contextLabel}>
                  {t('funds.fromFund')}:{' '}
                  <Text style={styles.contextValue}>
                    {activeFund?.name} ({formatMoney(activeFund?.balance ?? 0, currency, locale)})
                  </Text>
                </Text>
              )}
            </Card>

            {transferType === 'transfer' && (
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>{t('funds.selectTargetFund')}</Text>
                <View style={styles.targetFundsList}>
                  {funds
                    .filter((f) => f.id !== activeFund?.id)
                    .map((f) => {
                      const isSelected = f.id === targetFundId;
                      return (
                        <TouchableOpacity
                          key={f.id}
                          style={[styles.fundSelectOption, isSelected && styles.fundSelectOptionActive]}
                          onPress={() => onSelectTargetFund(f.id)}
                        >
                          <View style={[styles.fundOptionBadge, { backgroundColor: f.color || Colors.primaryDark }]}>
                            <MaterialIcons name={(f.icon as any) || 'savings'} size={16} color="#FFF" />
                          </View>
                          <View style={styles.fundOptionDetails}>
                            <Text style={[styles.fundOptionName, isSelected && styles.fundOptionNameActive]}>
                              {f.name}
                            </Text>
                            <Text style={styles.fundOptionBalance}>
                              {formatMoney(f.balance, f.currency, locale)}
                            </Text>
                          </View>
                          {isSelected && (
                            <MaterialIcons name="check" size={18} color={Colors.primaryStrong} />
                          )}
                        </TouchableOpacity>
                      );
                    })}
                </View>
              </View>
            )}

            <View style={styles.formGroup}>
              <MoneyInput
                label={t('funds.amount')}
                currency={currency}
                valueMinor={amount}
                onChangeMinor={onChangeAmount}
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>{t('funds.note')}</Text>
              <TextInput
                style={styles.textInput}
                placeholder={t('funds.notePlaceholder')}
                placeholderTextColor={theme.textSecondary}
                value={note}
                onChangeText={onChangeNote}
              />
            </View>
          </ScrollView>

          <View style={styles.modalFooter}>
            <Button
              title={t('common.confirm')}
              variant="primary"
              onPress={onConfirm}
              loading={transferring}
              disabled={amount <= 0}
            />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
