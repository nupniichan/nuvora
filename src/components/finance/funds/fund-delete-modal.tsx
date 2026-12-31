import { MaterialIcons } from '@expo/vector-icons';
import { Modal, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Colors } from '@/constants/theme';
import { FundRow } from '@/database/types';
import { formatMoney } from '@/shared/money';
import { FundsManagerStyles } from '../funds-manager.styles';

export interface FundDeleteModalProps {
  visible: boolean;
  deletingFund: FundRow | null;
  funds: FundRow[];
  deleteAction: 'refund_to_wallet' | 'transfer_to_fund';
  deleteTargetFundId: string;
  currency: string;
  locale: string;
  deleting: boolean;
  theme: typeof Colors.light;
  styles: FundsManagerStyles;
  t: (key: string, options?: any) => string;
  onSelectAction: (action: 'refund_to_wallet' | 'transfer_to_fund') => void;
  onSelectTargetFund: (fundId: string) => void;
  onConfirm: () => void;
  onClose: () => void;
}

export function FundDeleteModal({
  visible,
  deletingFund,
  funds,
  deleteAction,
  deleteTargetFundId,
  currency,
  locale,
  deleting,
  theme,
  styles,
  t,
  onSelectAction,
  onSelectTargetFund,
  onConfirm,
  onClose,
}: FundDeleteModalProps) {
  const otherFunds = funds.filter((f) => f.id !== deletingFund?.id);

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
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <MaterialIcons name="close" size={22} color={theme.text} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.modalContent} showsVerticalScrollIndicator={false}>
          <View style={styles.warningBox}>
            <MaterialIcons name="warning" size={24} color="#C62828" />
            <Text style={styles.warningBoxText}>
              {t('funds.deleteNonEmptyPrompt', {
                amount: formatMoney(deletingFund?.balance ?? 0, currency, locale),
              })}
            </Text>
          </View>

          <TouchableOpacity
            style={[
              styles.deleteOptionCard,
              deleteAction === 'refund_to_wallet' && styles.deleteOptionCardActive,
            ]}
            onPress={() => onSelectAction('refund_to_wallet')}
          >
            <View style={styles.radioRow}>
              <MaterialIcons
                name={deleteAction === 'refund_to_wallet' ? 'radio-button-checked' : 'radio-button-unchecked'}
                size={20}
                color={deleteAction === 'refund_to_wallet' ? Colors.primaryStrong : theme.textSecondary}
              />
              <Text style={styles.deleteOptionTitle}>{t('funds.refundToWallet')}</Text>
            </View>
            <Text style={styles.deleteOptionDesc}>
              {formatMoney(deletingFund?.balance ?? 0, currency, locale)} → {t('funds.sourceWallet')}
            </Text>
          </TouchableOpacity>

          {otherFunds.length > 0 && (
            <TouchableOpacity
              style={[
                styles.deleteOptionCard,
                deleteAction === 'transfer_to_fund' && styles.deleteOptionCardActive,
              ]}
              onPress={() => onSelectAction('transfer_to_fund')}
            >
              <View style={styles.radioRow}>
                <MaterialIcons
                  name={deleteAction === 'transfer_to_fund' ? 'radio-button-checked' : 'radio-button-unchecked'}
                  size={20}
                  color={deleteAction === 'transfer_to_fund' ? Colors.primaryStrong : theme.textSecondary}
                />
                <Text style={styles.deleteOptionTitle}>{t('funds.transferToAnother')}</Text>
              </View>

              {deleteAction === 'transfer_to_fund' && (
                <View style={styles.targetFundsList}>
                  {otherFunds.map((f) => {
                    const isSelected = f.id === deleteTargetFundId;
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
              )}
            </TouchableOpacity>
          )}
        </ScrollView>

        <View style={styles.modalFooter}>
          <Button
            title={t('common.confirm')}
            variant="primary"
            onPress={onConfirm}
            loading={deleting}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}
