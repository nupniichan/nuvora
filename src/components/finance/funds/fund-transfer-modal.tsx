import { MaterialIcons } from '@expo/vector-icons';
import { useState } from 'react';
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
import { Card } from '@/components/ui/card';
import { MoneyInput } from '@/components/ui/money-input';
import { Colors } from '@/constants/theme';
import { FundRow } from '@/database/types';
import { useLocale } from '@/hooks/use-locale';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { alertMessage } from '@/shared/dialog';
import { resolveMaterialIcon } from '@/shared/material-icons';
import { formatMoney } from '@/shared/money';
import { createFundsManagerStyles } from '../funds-manager.styles';

export interface FundTransferValues {
  amount: number;
  note?: string;
  targetFundId?: string;
}

export interface FundTransferModalProps {
  visible: boolean;
  transferType: 'deposit' | 'withdraw' | 'transfer';
  activeFund: FundRow | null;
  funds: FundRow[];
  walletBalance: number;
  currency: string;
  transferring: boolean;
  onSubmit: (values: FundTransferValues) => void | Promise<void>;
  onClose: () => void;
}

function getDefaultTargetFundId(funds: FundRow[], activeFund: FundRow | null): string {
  return funds.find((f) => f.id !== activeFund?.id)?.id ?? '';
}

export function FundTransferModal(props: FundTransferModalProps) {
  return props.visible ? (
    <FundTransferDraft key={`${props.activeFund?.id}:${props.transferType}`} {...props} />
  ) : null;
}

function FundTransferDraft({
  visible,
  transferType,
  activeFund,
  funds,
  walletBalance,
  currency,
  transferring,
  onSubmit,
  onClose,
}: FundTransferModalProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { localeTag } = useLocale();
  const styles = useThemedStyles(createFundsManagerStyles);

  const [amount, setAmount] = useState<number>(0);
  const [note, setNote] = useState('');
  const [targetFundId, setTargetFundId] = useState<string>(() =>
    getDefaultTargetFundId(funds, activeFund)
  );

  const handleConfirm = () => {
    if (!activeFund || transferring) return;
    if (amount <= 0) {
      alertMessage(t('common.notice'), t('funds.amountRequired'));
      return;
    }
    if (transferType === 'transfer' && (!targetFundId || targetFundId === activeFund.id)) {
      alertMessage(t('common.notice'), t('funds.targetFundRequired'));
      return;
    }
    void onSubmit({
      amount,
      note: note.trim() || undefined,
      targetFundId: transferType === 'transfer' ? targetFundId : undefined,
    });
  };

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
          <TouchableOpacity
            hitSlop={8}
            onPress={onClose}
            style={styles.closeBtn}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
          >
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
                      {t('funds.sourceWallet')} ({formatMoney(walletBalance, currency, localeTag)})
                    </Text>
                  </Text>
                  <Text style={styles.contextLabel}>
                    {t('funds.toFund')}:{' '}
                    <Text style={styles.contextValue}>
                      {activeFund?.name} ({formatMoney(activeFund?.balance ?? 0, currency, localeTag)})
                    </Text>
                  </Text>
                </>
              )}
              {transferType === 'withdraw' && (
                <>
                  <Text style={styles.contextLabel}>
                    {t('funds.fromFund')}:{' '}
                    <Text style={styles.contextValue}>
                      {activeFund?.name} ({formatMoney(activeFund?.balance ?? 0, currency, localeTag)})
                    </Text>
                  </Text>
                  <Text style={styles.contextLabel}>
                    {t('funds.toFund')}:{' '}
                    <Text style={styles.contextValue}>
                      {t('funds.destinationWallet')} ({formatMoney(walletBalance, currency, localeTag)})
                    </Text>
                  </Text>
                </>
              )}
              {transferType === 'transfer' && (
                <Text style={styles.contextLabel}>
                  {t('funds.fromFund')}:{' '}
                  <Text style={styles.contextValue}>
                    {activeFund?.name} ({formatMoney(activeFund?.balance ?? 0, currency, localeTag)})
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
                          hitSlop={8}
                          key={f.id}
                          style={[
                            styles.fundSelectOption,
                            isSelected && styles.fundSelectOptionActive,
                          ]}
                          onPress={() => setTargetFundId(f.id)}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: isSelected }}
                        >
                          <View
                            style={[
                              styles.fundOptionBadge,
                              { backgroundColor: f.color || Colors.primaryDark },
                            ]}
                          >
                            <MaterialIcons
                              name={resolveMaterialIcon(f.icon, 'savings')}
                              size={16}
                              color="#FFF"
                            />
                          </View>
                          <View style={styles.fundOptionDetails}>
                            <Text
                              style={[
                                styles.fundOptionName,
                                isSelected && styles.fundOptionNameActive,
                              ]}
                            >
                              {f.name}
                            </Text>
                            <Text style={styles.fundOptionBalance}>
                              {formatMoney(f.balance, f.currency, localeTag)}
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
                onChangeMinor={setAmount}
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>{t('funds.note')}</Text>
              <TextInput
                style={styles.textInput}
                placeholder={t('funds.notePlaceholder')}
                placeholderTextColor={theme.textSecondary}
                value={note}
                onChangeText={setNote}
              />
            </View>
          </ScrollView>

          <View style={styles.modalFooter}>
            <Button
              title={t('common.confirm')}
              variant="primary"
              onPress={handleConfirm}
              loading={transferring}
              disabled={amount <= 0}
            />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
