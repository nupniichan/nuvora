import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { forwardRef, useCallback, useImperativeHandle, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PRESET_COLORS } from '@/components/ui/color-picker';
import { Colors } from '@/constants/theme';
import { FundRow, TransactionRow } from '@/database/types';
import {
  createFund,
  deleteFund,
  depositToFund,
  getAllFunds,
  getAssetSummary,
  getFundTransactions,
  reorderFunds,
  transferBetweenFunds,
  updateFund,
  withdrawFromFund,
} from '@/features/funds/fund-queries';
import { useTheme } from '@/hooks/use-theme';
import { alertMessage, confirmAction } from '@/shared/dialog';
import { formatMoney } from '@/shared/money';
import { createFundsManagerStyles } from './funds-manager.styles';
import { FundCard } from './funds/fund-card';
import { FundDeleteModal } from './funds/fund-delete-modal';
import { FundFormModal } from './funds/fund-form-modal';
import { FundHistoryModal } from './funds/fund-history-modal';
import { FundTransferModal } from './funds/fund-transfer-modal';

export interface FundsManagerHandle {
  openCreate: () => void;
}

export interface FundsManagerContentProps {
  hideSectionCreateButton?: boolean;
}

export const FundsManagerContent = forwardRef<FundsManagerHandle, FundsManagerContentProps>(
  function FundsManagerContent({ hideSectionCreateButton = false }, ref) {
    const { t, i18n } = useTranslation();
    const theme = useTheme();
    const styles = createFundsManagerStyles(theme);
    const locale = i18n.resolvedLanguage === 'en' ? 'en-US' : 'vi-VN';

    const [funds, setFunds] = useState<FundRow[]>([]);
    const [assetSummary, setAssetSummary] = useState<{
      walletBalance: number;
      fundsBalance: number;
      totalAssets: number;
      currency: string;
    } | null>(null);

    const [formVisible, setFormVisible] = useState(false);
    const [editingFund, setEditingFund] = useState<FundRow | null>(null);
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [icon, setIcon] = useState('savings');
    const [color, setColor] = useState(PRESET_COLORS[9]);
    const [hasTarget, setHasTarget] = useState(false);
    const [targetAmount, setTargetAmount] = useState<number>(5000000);
    const [saving, setSaving] = useState(false);

    const [transferModalVisible, setTransferModalVisible] = useState(false);
    const [transferType, setTransferType] = useState<'deposit' | 'withdraw' | 'transfer'>('deposit');
    const [activeFund, setActiveFund] = useState<FundRow | null>(null);
    const [targetFundId, setTargetFundId] = useState<string>('');
    const [transferAmount, setTransferAmount] = useState<number>(0);
    const [transferNote, setTransferNote] = useState('');
    const [transferring, setTransferring] = useState(false);

    const [deleteModalVisible, setDeleteModalVisible] = useState(false);
    const [deletingFund, setDeletingFund] = useState<FundRow | null>(null);
    const [deleteAction, setDeleteAction] = useState<'refund_to_wallet' | 'transfer_to_fund'>('refund_to_wallet');
    const [deleteTargetFundId, setDeleteTargetFundId] = useState<string>('');
    const [deleting, setDeleting] = useState(false);

    const [historyModalVisible, setHistoryModalVisible] = useState(false);
    const [historyFund, setHistoryFund] = useState<FundRow | null>(null);
    const [historyTransactions, setHistoryTransactions] = useState<TransactionRow[]>([]);
    const [loadingHistory, setLoadingHistory] = useState(false);

    const loadData = useCallback(async () => {
      try {
        const [allFunds, summary] = await Promise.all([
          getAllFunds(false),
          getAssetSummary(),
        ]);
        setFunds(allFunds);
        setAssetSummary(summary);
      } catch (e) {
        console.warn('Failed to load funds', e);
      }
    }, [setFunds, setAssetSummary]);

    useFocusEffect(
      useCallback(() => {
        void loadData();
      }, [loadData])
    );

    const openCreateModal = useCallback(() => {
      setEditingFund(null);
      setName('');
      setDescription('');
      setIcon('savings');
      setColor(PRESET_COLORS[9]);
      setHasTarget(false);
      setTargetAmount(5000000);
      setFormVisible(true);
    }, []);

    useImperativeHandle(ref, () => ({ openCreate: openCreateModal }), [openCreateModal]);

    const openEditModal = (fund: FundRow) => {
      setEditingFund(fund);
      setName(fund.name);
      setDescription(fund.description || '');
      setIcon(fund.icon || 'savings');
      setColor(fund.color || PRESET_COLORS[9]);
      setHasTarget(fund.target_amount !== null && fund.target_amount > 0);
      setTargetAmount(fund.target_amount || 5000000);
      setFormVisible(true);
    };

    const handleSaveFund = async () => {
      if (saving) return;
      if (!name.trim()) {
        alertMessage(t('common.notice'), t('funds.nameRequired'));
        return;
      }

      setSaving(true);
      try {
        if (editingFund) {
          await updateFund(editingFund.id, {
            name: name.trim(),
            description: description.trim() || null,
            icon,
            color,
            targetAmount: hasTarget && targetAmount > 0 ? targetAmount : null,
          });
        } else {
          await createFund({
            name: name.trim(),
            description: description.trim() || null,
            icon,
            color,
            targetAmount: hasTarget && targetAmount > 0 ? targetAmount : null,
            currency: assetSummary?.currency,
          });
        }
        setFormVisible(false);
        await loadData();
      } catch {
        alertMessage(t('common.error'), t('funds.saveError'));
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
      await reorderFunds(reordered.map((f) => f.id));
    };

    const openTransferModal = (fund: FundRow, type: 'deposit' | 'withdraw' | 'transfer') => {
      setActiveFund(fund);
      setTransferType(type);
      setTransferAmount(0);
      setTransferNote('');
      const otherFunds = funds.filter((f) => f.id !== fund.id);
      setTargetFundId(otherFunds[0]?.id || '');
      setTransferModalVisible(true);
    };

    const handleExecuteTransfer = async () => {
      if (!activeFund || transferring) return;
      if (transferAmount <= 0) {
        alertMessage(t('common.notice'), t('funds.amountRequired'));
        return;
      }

      setTransferring(true);
      try {
        if (transferType === 'deposit') {
          if ((assetSummary?.walletBalance ?? 0) < transferAmount) {
            alertMessage(t('common.error'), t('funds.errors.insufficientWallet'));
            return;
          }
          await depositToFund({
            fundId: activeFund.id,
            amount: transferAmount,
            note: transferNote.trim() || undefined,
          });
        } else if (transferType === 'withdraw') {
          if (activeFund.balance < transferAmount) {
            alertMessage(t('common.error'), t('funds.errors.insufficientFund'));
            return;
          }
          await withdrawFromFund({
            fundId: activeFund.id,
            amount: transferAmount,
            note: transferNote.trim() || undefined,
          });
        } else if (transferType === 'transfer') {
          if (!targetFundId || targetFundId === activeFund.id) {
            alertMessage(t('common.notice'), t('funds.targetFundRequired'));
            return;
          }
          if (activeFund.balance < transferAmount) {
            alertMessage(t('common.error'), t('funds.errors.insufficientFund'));
            return;
          }
          await transferBetweenFunds({
            fromFundId: activeFund.id,
            toFundId: targetFundId,
            amount: transferAmount,
            note: transferNote.trim() || undefined,
          });
        }

        setTransferModalVisible(false);
        await loadData();
      } catch (err: any) {
        alertMessage(t('common.error'), err.message || t('funds.saveError'));
      } finally {
        setTransferring(false);
      }
    };

    const handleDeleteFund = (fund: FundRow) => {
      if (fund.balance > 0) {
        setDeletingFund(fund);
        setDeleteAction('refund_to_wallet');
        const otherFunds = funds.filter((f) => f.id !== fund.id);
        setDeleteTargetFundId(otherFunds[0]?.id || '');
        setDeleteModalVisible(true);
      } else {
        confirmAction(
          t('funds.deleteTitle'),
          t('funds.deleteConfirm', { name: fund.name }),
          async () => {
            try {
              await deleteFund(fund.id);
              await loadData();
            } catch {
              alertMessage(t('common.error'), t('funds.errors.deleteError'));
            }
          },
          t('common.delete'),
          t('common.cancel')
        );
      }
    };

    const handleConfirmDeleteWithBalance = async () => {
      if (!deletingFund || deleting) return;
      if (deleteAction === 'transfer_to_fund' && (!deleteTargetFundId || deleteTargetFundId === deletingFund.id)) {
        alertMessage(t('common.notice'), t('funds.targetFundRequired'));
        return;
      }

      setDeleting(true);
      try {
        await deleteFund(deletingFund.id, {
          action: deleteAction,
          targetFundId: deleteAction === 'transfer_to_fund' ? deleteTargetFundId : undefined,
        });
        setDeleteModalVisible(false);
        setDeletingFund(null);
        await loadData();
      } catch (e: any) {
        alertMessage(t('common.error'), e.message || t('funds.errors.deleteError'));
      } finally {
        setDeleting(false);
      }
    };

    const openHistoryModal = async (fund: FundRow) => {
      setHistoryFund(fund);
      setHistoryModalVisible(true);
      setLoadingHistory(true);
      try {
        const txs = await getFundTransactions(fund.id);
        setHistoryTransactions(txs);
      } catch (e) {
        console.warn('Failed to load fund history', e);
      } finally {
        setLoadingHistory(false);
      }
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
                  {formatMoney(assetSummary.fundsBalance, currency, locale)}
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
                locale={locale}
                theme={theme}
                styles={styles}
                t={t}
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
          isEditing={Boolean(editingFund)}
          name={name}
          description={description}
          icon={icon}
          color={color}
          hasTarget={hasTarget}
          targetAmount={targetAmount}
          currency={currency}
          saving={saving}
          theme={theme}
          styles={styles}
          t={t}
          onChangeName={setName}
          onChangeDescription={setDescription}
          onChangeIcon={setIcon}
          onChangeColor={setColor}
          onToggleTarget={() => setHasTarget((prev) => !prev)}
          onChangeTargetAmount={setTargetAmount}
          onSave={handleSaveFund}
          onClose={() => setFormVisible(false)}
        />

        <FundTransferModal
          visible={transferModalVisible}
          transferType={transferType}
          activeFund={activeFund}
          funds={funds}
          targetFundId={targetFundId}
          walletBalance={assetSummary?.walletBalance ?? 0}
          amount={transferAmount}
          note={transferNote}
          currency={currency}
          locale={locale}
          transferring={transferring}
          theme={theme}
          styles={styles}
          t={t}
          onSelectTargetFund={setTargetFundId}
          onChangeAmount={setTransferAmount}
          onChangeNote={setTransferNote}
          onConfirm={handleExecuteTransfer}
          onClose={() => setTransferModalVisible(false)}
        />

        <FundDeleteModal
          visible={deleteModalVisible}
          deletingFund={deletingFund}
          funds={funds}
          deleteAction={deleteAction}
          deleteTargetFundId={deleteTargetFundId}
          currency={currency}
          locale={locale}
          deleting={deleting}
          theme={theme}
          styles={styles}
          t={t}
          onSelectAction={setDeleteAction}
          onSelectTargetFund={setDeleteTargetFundId}
          onConfirm={handleConfirmDeleteWithBalance}
          onClose={() => setDeleteModalVisible(false)}
        />

        <FundHistoryModal
          visible={historyModalVisible}
          historyFund={historyFund}
          transactions={historyTransactions}
          loading={loadingHistory}
          locale={locale}
          theme={theme}
          styles={styles}
          t={t}
          onClose={() => setHistoryModalVisible(false)}
        />
      </>
    );
  }
);
