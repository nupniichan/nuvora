import { MaterialIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Colors } from '@/constants/theme';
import { FundRow } from '@/database/types';
import { useLocale } from '@/hooks/use-locale';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { alertMessage } from '@/shared/dialog';
import { resolveMaterialIcon } from '@/shared/material-icons';
import { formatMoney } from '@/shared/money';
import { createFundsManagerStyles } from '../funds-manager.styles';

export interface FundDeleteValues {
  action: 'refund_to_wallet' | 'transfer_to_fund';
  targetFundId?: string;
}

export interface FundDeleteModalProps {
  visible: boolean;
  deletingFund: FundRow | null;
  funds: FundRow[];
  currency: string;
  deleting: boolean;
  onSubmit: (values: FundDeleteValues) => void | Promise<void>;
  onClose: () => void;
}

function getDefaultTargetFundId(funds: FundRow[], deletingFund: FundRow | null): string {
  return funds.find((f) => f.id !== deletingFund?.id)?.id ?? '';
}

export function FundDeleteModal(props: FundDeleteModalProps) {
  return props.visible ? <FundDeleteDraft key={props.deletingFund?.id} {...props} /> : null;
}

function FundDeleteDraft({
  visible,
  deletingFund,
  funds,
  currency,
  deleting,
  onSubmit,
  onClose,
}: FundDeleteModalProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { localeTag } = useLocale();
  const styles = useThemedStyles(createFundsManagerStyles);

  const [deleteAction, setDeleteAction] = useState<'refund_to_wallet' | 'transfer_to_fund'>(
    'refund_to_wallet'
  );
  const [deleteTargetFundId, setDeleteTargetFundId] = useState<string>(() =>
    getDefaultTargetFundId(funds, deletingFund)
  );

  const otherFunds = funds.filter((f) => f.id !== deletingFund?.id);

  const handleConfirm = () => {
    if (!deletingFund || deleting) return;
    if (
      deleteAction === 'transfer_to_fund' &&
      (!deleteTargetFundId || deleteTargetFundId === deletingFund.id)
    ) {
      alertMessage(t('common.notice'), t('funds.targetFundRequired'));
      return;
    }
    void onSubmit({
      action: deleteAction,
      targetFundId: deleteAction === 'transfer_to_fund' ? deleteTargetFundId : undefined,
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
          <Text style={styles.modalTitle}>{t('funds.deleteTitle')}</Text>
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

        <ScrollView contentContainerStyle={styles.modalContent} showsVerticalScrollIndicator={false}>
          <View style={styles.warningBox}>
            <MaterialIcons name="warning" size={24} color={Colors.expense} />
            <Text style={styles.warningBoxText}>
              {t('funds.deleteNonEmptyPrompt', {
                amount: formatMoney(deletingFund?.balance ?? 0, currency, localeTag),
              })}
            </Text>
          </View>

          <TouchableOpacity
            hitSlop={8}
            style={[
              styles.deleteOptionCard,
              deleteAction === 'refund_to_wallet' && styles.deleteOptionCardActive,
            ]}
            onPress={() => setDeleteAction('refund_to_wallet')}
            accessibilityRole="radio"
            accessibilityState={{ selected: deleteAction === 'refund_to_wallet' }}
          >
            <View style={styles.radioRow}>
              <MaterialIcons
                name={
                  deleteAction === 'refund_to_wallet'
                    ? 'radio-button-checked'
                    : 'radio-button-unchecked'
                }
                size={20}
                color={
                  deleteAction === 'refund_to_wallet' ? Colors.primaryStrong : theme.textSecondary
                }
              />
              <Text style={styles.deleteOptionTitle}>{t('funds.refundToWallet')}</Text>
            </View>
            <Text style={styles.deleteOptionDesc}>
              {formatMoney(deletingFund?.balance ?? 0, currency, localeTag)} →{' '}
              {t('funds.sourceWallet')}
            </Text>
          </TouchableOpacity>

          {otherFunds.length > 0 && (
            <TouchableOpacity
              hitSlop={8}
              style={[
                styles.deleteOptionCard,
                deleteAction === 'transfer_to_fund' && styles.deleteOptionCardActive,
              ]}
              onPress={() => setDeleteAction('transfer_to_fund')}
              accessibilityRole="radio"
              accessibilityState={{ selected: deleteAction === 'transfer_to_fund' }}
            >
              <View style={styles.radioRow}>
                <MaterialIcons
                  name={
                    deleteAction === 'transfer_to_fund'
                      ? 'radio-button-checked'
                      : 'radio-button-unchecked'
                  }
                  size={20}
                  color={
                    deleteAction === 'transfer_to_fund' ? Colors.primaryStrong : theme.textSecondary
                  }
                />
                <Text style={styles.deleteOptionTitle}>{t('funds.transferToAnother')}</Text>
              </View>

              {deleteAction === 'transfer_to_fund' && (
                <View style={styles.targetFundsList}>
                  {otherFunds.map((f) => {
                    const isSelected = f.id === deleteTargetFundId;
                    return (
                      <TouchableOpacity
                        hitSlop={8}
                        key={f.id}
                        style={[
                          styles.fundSelectOption,
                          isSelected && styles.fundSelectOptionActive,
                        ]}
                        onPress={() => setDeleteTargetFundId(f.id)}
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
              )}
            </TouchableOpacity>
          )}
        </ScrollView>

        <View style={styles.modalFooter}>
          <Button
            title={t('common.confirm')}
            variant="primary"
            onPress={handleConfirm}
            loading={deleting}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}
