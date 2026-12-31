import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { forwardRef, useCallback, useImperativeHandle, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Colors } from '@/constants/theme';
import { FundRow } from '@/database/types';
import {
  createFund,
  deleteFund,
  depositToFund,
  getAllFunds,
  getAssetSummary,
  reorderFunds,
  transferBetweenFunds,
  updateFund,
  withdrawFromFund,
} from '@/features/funds/fund-queries';
import { useLocale } from '@/hooks/use-locale';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { alertMessage, confirmAction } from '@/shared/dialog';
import { logger } from '@/shared/logger';
import { formatMoney } from '@/shared/money';
import { createFundsManagerStyles } from './funds-manager.styles';
import { FundCard } from './funds/fund-card';
import { FundDeleteModal, FundDeleteValues } from './funds/fund-delete-modal';
import { FundFormModal, FundFormValues } from './funds/fund-form-modal';
import { FundHistoryModal } from './funds/fund-history-modal';
import { FundTransferModal, FundTransferValues } from './funds/fund-transfer-modal';

export interface FundsManagerHandle {
  openCreate: () => void;
}

export interface FundsManagerContentProps {
  hideSectionCreateButton?: boolean;
}

export const FundsManagerContent = forwardRef<FundsManagerHandle, FundsManagerContentProps>(
  function FundsManagerContent({ hideSectionCreateButton = false }, ref) {
    const { t } = useTranslation();
    const theme = useTheme();
    const { localeTag } = useLocale();
    const styles = useThemedStyles(createFundsManagerStyles);

    const [funds, setFunds] = useState<FundRow[]>([]);
    const [assetSummary, setAssetSummary] = useState<{
      walletBalance: number;
      fundsBalance: number;
      totalAssets: number;
      currency: string;
    } | null>(null);

    const [formVisible, setFormVisible] = useState(false);
    const [editingFund, setEditingFund] = useState<FundRow | null>(null);
    const [saving, setSaving] = useState(false);

    const [transferModalVisible, setTransferModalVisible] = useState(false);
    const [transferType, setTransferType] = useState<'deposit' | 'withdraw' | 'transfer'>('deposit');
    const [activeFund, setActiveFund] = useState<FundRow | null>(null);
    const [transferring, setTransferring] = useState(false);

    const [deleteModalVisible, setDeleteModalVisible] = useState(false);
    const [deletingFund, setDeletingFund] = useState<FundRow | null>(null);
    const [deleting, setDeleting] = useState(false);

    const [historyModalVisible, setHistoryModalVisible] = useState(false);
    const [historyFund, setHistoryFund] = useState<FundRow | null>(null);
    const focusedRef = useRef(false);
    const loadRequestRef = useRef(0);

    const getFundErrorMessage = (error: unknown, fallback: string): string => {
      const code = error instanceof Error ? error.message : '';
      switch (code) {
        case 'INVALID_AMOUNT':
          return t('funds.errors.invalidAmount');
        case 'CURRENCY_MISMATCH':
          return t('funds.errors.currencyMismatch');
        case 'FUND_NOT_FOUND':
          return t('funds.errors.notFound');
        case 'INSUFFICIENT_FUND_BALANCE':
          return t('funds.errors.insufficientFund');
        case 'INSUFFICIENT_WALLET_BALANCE':
          return t('funds.errors.insufficientWallet');
        case 'INVALID_FUND_TRANSFER':
          return t('funds.errors.invalidTransfer');
        default:
          return fallback;
      }
    };

    const loadData = useCallback(async () => {
      const request = ++loadRequestRef.current;
      try {
        const [allFunds, summary] = await Promise.all([
          getAllFunds(false),
          getAssetSummary(),
        ]);
        if (!focusedRef.current || request !== loadRequestRef.current) return;
        setFunds(allFunds);
        setAssetSummary(summary);
      } catch (e: unknown) {
        logger.warn('Failed to load funds', e);
      }
    }, []);

    useFocusEffect(
      useCallback(() => {
        focusedRef.current = true;
        void loadData();
        return () => {
          focusedRef.current = false;
          loadRequestRef.current += 1;
        };
      }, [loadData])
    );

    const openCreateModal = useCallback(() => {
      setEditingFund(null);
      setFormVisible(true);
    }, []);

    useImperativeHandle(ref, () => ({ openCreate: openCreateModal }), [openCreateModal]);

    const openEditModal = (fund: FundRow) => {
      setEditingFund(fund);
      setFormVisible(true);
    };

    const handleSaveFund = async (values: FundFormValues) => {
      if (saving) return;

      setSaving(true);
      try {
        if (editingFund) {
          await updateFund(editingFund.id, values);
        } else {
          await createFund({
            ...values,
            currency: assetSummary?.currency,
          });
        }
        setFormVisible(false);
        await loadData();
      } catch (error: unknown) {
        alertMessage(t('common.error'), getFundErrorMessage(error, t('funds.saveError')));
      } finally {
        setSaving(false);
      }
    };

    const handleMove = async (fromIndex: number, toIndex: number) => {
      if (toIndex < 0 || toIndex >= funds.length) return;
      const reordered = [...funds];
      const temp = reordered[fromIndex];
      reordered[fromIndex] = reordered[toIndex];
      reordered[toIndex] = temp;
      setFunds(reordered);
      try {
        await reorderFunds(reordered.map((f) => f.id));
      } catch (error: unknown) {
        logger.warn('Failed to reorder funds', error);
        await loadData();
      }
    };

    const openTransferModal = (fund: FundRow, type: 'deposit' | 'withdraw' | 'transfer') => {
      setActiveFund(fund);
      setTransferType(type);
      setTransferModalVisible(true);
    };

    const handleExecuteTransfer = async (values: FundTransferValues) => {
      if (!activeFund || transferring) return;
      if (values.amount <= 0) {
        alertMessage(t('common.notice'), t('funds.amountRequired'));
        return;
      }

      setTransferring(true);
      try {
        if (transferType === 'deposit') {
          if ((assetSummary?.walletBalance ?? 0) < values.amount) {
            alertMessage(t('common.error'), t('funds.errors.insufficientWallet'));
            return;
          }
          await depositToFund({
            fundId: activeFund.id,
            amount: values.amount,
            note: values.note,
          });
        } else if (transferType === 'withdraw') {
          if (activeFund.balance < values.amount) {
            alertMessage(t('common.error'), t('funds.errors.insufficientFund'));
            return;
          }
          await withdrawFromFund({
            fundId: activeFund.id,
            amount: values.amount,
            note: values.note,
          });
        } else if (transferType === 'transfer') {
          if (!values.targetFundId || values.targetFundId === activeFund.id) {
            alertMessage(t('common.notice'), t('funds.targetFundRequired'));
            return;
          }
          if (activeFund.balance < values.amount) {
            alertMessage(t('common.error'), t('funds.errors.insufficientFund'));
            return;
          }
          await transferBetweenFunds({
            fromFundId: activeFund.id,
            toFundId: values.targetFundId,
            amount: values.amount,
            note: values.note,
          });
        }

        setTransferModalVisible(false);
        await loadData();
      } catch (error: unknown) {
        alertMessage(t('common.error'), getFundErrorMessage(error, t('funds.saveError')));
      } finally {
        setTransferring(false);
      }
    };

    const handleDeleteFund = (fund: FundRow) => {
      if (fund.balance > 0) {
        setDeletingFund(fund);
        setDeleteModalVisible(true);
      } else {
        confirmAction(
          t('funds.deleteTitle'),
          t('funds.deleteConfirm', { name: fund.name }),
          async () => {
            try {
              await deleteFund(fund.id);
              await loadData();
            } catch (error: unknown) {
              alertMessage(
                t('common.error'),
                getFundErrorMessage(error, t('funds.errors.deleteError'))
              );
            }
          },
          t('common.delete'),
          t('common.cancel')
        );
      }
    };

    const handleConfirmDeleteWithBalance = async (values: FundDeleteValues) => {
      if (!deletingFund || deleting) return;
      if (
        values.action === 'transfer_to_fund' &&
        (!values.targetFundId || values.targetFundId === deletingFund.id)
      ) {
        alertMessage(t('common.notice'), t('funds.targetFundRequired'));
        return;
      }

      setDeleting(true);
      try {
        await deleteFund(deletingFund.id, {
          action: values.action,
          targetFundId: values.action === 'transfer_to_fund' ? values.targetFundId : undefined,
        });
        setDeleteModalVisible(false);
        setDeletingFund(null);
        await loadData();
      } catch (error: unknown) {
        alertMessage(
          t('common.error'),
          getFundErrorMessage(error, t('funds.errors.deleteError'))
        );
      } finally {
        setDeleting(false);
      }
    };

    const openHistoryModal = (fund: FundRow) => {
      setHistoryFund(fund);
      setHistoryModalVisible(true);
    };

    const currency = assetSummary?.currency || 'VND';

    return (
      <>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {assetSummary && (
            <Card style={styles.summaryCard}>
              <View style={styles.summaryTop}>
                <View style={styles.summaryBadge}>
                  <MaterialIcons name="savings" size={16} color={Colors.primaryStrong} />
                  <Text style={styles.summaryBadgeText}>{t('funds.totalFunds')}</Text>
                </View>
                <Text style={styles.totalAssetsAmount}>
                  {formatMoney(assetSummary.fundsBalance, currency, localeTag)}
                </Text>
              </View>
            </Card>
          )}

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{t('funds.fundsCount', { count: funds.length })}</Text>
            {!hideSectionCreateButton && (
              <TouchableOpacity
                style={styles.createBtnHeader}
                onPress={openCreateModal}
                accessibilityRole="button"
                accessibilityLabel={t('funds.createTitle')}
              >
                <MaterialIcons name="add" size={18} color={Colors.primaryStrong} />
                <Text style={styles.createBtnHeaderText}>{t('funds.createFundNow')}</Text>
              </TouchableOpacity>
            )}
          </View>

          {funds.length === 0 ? (
            <Card variant="flat" style={styles.emptyCard}>
              <MaterialIcons name="savings" size={48} color={theme.textSecondary} />
              <Text style={styles.emptyTitle}>{t('funds.emptyTitle')}</Text>
              <Text style={styles.emptyDesc}>{t('funds.emptyDescription')}</Text>
              <Button
                title={t('funds.createFundNow')}
                icon={<MaterialIcons name="add" size={18} color={Colors.primaryStrong} />}
                onPress={openCreateModal}
                variant="primary"
                style={styles.emptyActionBtn}
              />
            </Card>
          ) : (
            funds.map((fund, index) => (
              <FundCard
                key={fund.id}
                fund={fund}
                index={index}
                totalCount={funds.length}
                onMoveUp={(i) => handleMove(i, i - 1)}
                onMoveDown={(i) => handleMove(i, i + 1)}
                onDeposit={(f) => openTransferModal(f, 'deposit')}
                onWithdraw={(f) => openTransferModal(f, 'withdraw')}
                onTransfer={(f) => openTransferModal(f, 'transfer')}
                onOpenHistory={openHistoryModal}
                onEdit={openEditModal}
                onDelete={handleDeleteFund}
              />
            ))
          )}
        </ScrollView>

        <FundFormModal
          visible={formVisible}
          initialFund={editingFund}
          currency={currency}
          saving={saving}
          onSubmit={handleSaveFund}
          onClose={() => setFormVisible(false)}
        />

        <FundTransferModal
          visible={transferModalVisible}
          transferType={transferType}
          activeFund={activeFund}
          funds={funds}
          walletBalance={assetSummary?.walletBalance ?? 0}
          currency={currency}
          transferring={transferring}
          onSubmit={handleExecuteTransfer}
          onClose={() => setTransferModalVisible(false)}
        />

        <FundDeleteModal
          visible={deleteModalVisible}
          deletingFund={deletingFund}
          funds={funds}
          currency={currency}
          deleting={deleting}
          onSubmit={handleConfirmDeleteWithBalance}
          onClose={() => setDeleteModalVisible(false)}
        />

        <FundHistoryModal
          visible={historyModalVisible}
          historyFund={historyFund}
          onClose={() => setHistoryModalVisible(false)}
        />
      </>
    );
  }
);
