import { getDatabase, withWriteTransaction } from '@/database/database';
import { enqueueDbWrite } from '@/database/write-queue';
import { AccountRow, FundRow, TransactionRow } from '@/database/types';
import { getDefaultAccount } from '@/features/accounts/account-queries';
import { getCurrentLanguage } from '@/i18n/language-state';
import { formatDateTimeISO } from '@/shared/date-utils';
import { generateUUID } from '@/shared/uuid';

export async function getAllFunds(includeDeleted: boolean = false): Promise<FundRow[]> {
  const db = getDatabase();
  const sql = includeDeleted
    ? 'SELECT * FROM funds ORDER BY sort_order ASC, created_at ASC;'
    : 'SELECT * FROM funds WHERE is_deleted = 0 ORDER BY sort_order ASC, created_at ASC;';
  return await db.getAllAsync<FundRow>(sql);
}

export async function getFundById(id: string): Promise<FundRow | null> {
  const db = getDatabase();
  return await db.getFirstAsync<FundRow>('SELECT * FROM funds WHERE id = ?;', [id]);
}

function validateTargetAmount(amount: number | null | undefined): void {
  if (amount != null && (!Number.isSafeInteger(amount) || amount < 0)) {
    throw new Error('INVALID_AMOUNT');
  }
}

function requireMatchingCurrency(first: string, second: string): void {
  if (first !== second) throw new Error('CURRENCY_MISMATCH');
}

function requireSafeBalance(balance: number, allowNegative = false): void {
  if (!Number.isSafeInteger(balance) || (!allowNegative && balance < 0)) throw new Error('INVALID_AMOUNT');
}

export function createFund(data: Parameters<typeof createFundOnce>[0]): Promise<FundRow> {
  return enqueueDbWrite(() => createFundOnce(data));
}

async function createFundOnce(data: {
  name: string;
  description?: string | null;
  icon?: string | null;
  color?: string | null;
  targetAmount?: number | null;
  currency?: string;
}): Promise<FundRow> {
  validateTargetAmount(data.targetAmount);
  const id = generateUUID();
  const now = new Date().toISOString();

  let currency = data.currency;
  if (!currency) {
    const defaultAcc = await getDefaultAccount();
    currency = defaultAcc.currency || 'VND';
  }

  let created: FundRow | null = null;
  await withWriteTransaction(async (db) => {
    const existingFunds = await db.getAllAsync<FundRow>('SELECT * FROM funds;');
    const nextSortOrder =
      existingFunds.length > 0
        ? Math.max(...existingFunds.map((f) => f.sort_order ?? 0)) + 1
        : 1;

    const target =
      data.targetAmount !== undefined && data.targetAmount !== null && data.targetAmount > 0
        ? data.targetAmount
        : null;

    await db.runAsync(
      `INSERT INTO funds (id, name, description, icon, color, target_amount, balance, currency, sort_order, is_deleted, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, 0, ?, ?);`,
      [
        id,
        data.name.trim(),
        data.description?.trim() || null,
        data.icon || 'savings',
        data.color || '#4CAF7D',
        target,
        currency,
        nextSortOrder,
        now,
        now,
      ]
    );

    created = await db.getFirstAsync<FundRow>('SELECT * FROM funds WHERE id = ?;', [id]);
  });
  if (!created) throw new Error('Failed to retrieve newly created fund.');
  return created;
}

export function updateFund(
  id: string,
  data: Parameters<typeof updateFundOnce>[1]
): Promise<FundRow> {
  return enqueueDbWrite(() => updateFundOnce(id, data));
}

async function updateFundOnce(
  id: string,
  data: {
    name?: string;
    description?: string | null;
    icon?: string | null;
    color?: string | null;
    targetAmount?: number | null;
  }
): Promise<FundRow> {
  validateTargetAmount(data.targetAmount);
  let updated: FundRow | null = null;
  await withWriteTransaction(async (db) => {
    const existing = await db.getFirstAsync<FundRow>('SELECT * FROM funds WHERE id = ?;', [id]);
    if (!existing || existing.is_deleted) throw new Error('FUND_NOT_FOUND');

    const now = new Date().toISOString();
    const newName = data.name !== undefined ? data.name.trim() : existing.name;
    const newDesc =
      data.description !== undefined
        ? data.description
          ? data.description.trim()
          : null
        : existing.description;
    const newIcon = data.icon !== undefined ? data.icon : existing.icon;
    const newColor = data.color !== undefined ? data.color : existing.color;
    const newTarget =
      data.targetAmount !== undefined
        ? data.targetAmount !== null && data.targetAmount > 0
          ? data.targetAmount
          : null
        : existing.target_amount;

    await db.runAsync(
      `UPDATE funds
       SET name = ?, description = ?, icon = ?, color = ?, target_amount = ?, updated_at = ?
       WHERE id = ?;`,
      [newName, newDesc, newIcon, newColor, newTarget, now, id]
    );

    updated = await db.getFirstAsync<FundRow>('SELECT * FROM funds WHERE id = ?;', [id]);
  });
  if (!updated) throw new Error('Failed to retrieve updated fund.');
  return updated;
}

export async function reorderFunds(orderedFundIds: string[]): Promise<void> {
  return enqueueDbWrite(async () => {
    const now = new Date().toISOString();
    await withWriteTransaction(async (txn) => {
      for (let i = 0; i < orderedFundIds.length; i++) {
        await txn.runAsync('UPDATE funds SET sort_order = ?, updated_at = ? WHERE id = ?;', [
          i + 1,
          now,
          orderedFundIds[i],
        ]);
      }
    });
  });
}

export async function depositToFund(data: {
  fundId: string;
  amount: number;
  note?: string;
  date?: string;
}): Promise<TransactionRow> {
  if (!Number.isSafeInteger(data.amount) || data.amount <= 0) {
    throw new Error('INVALID_AMOUNT');
  }

  return enqueueDbWrite(async () => {
    const db = getDatabase();
    const defaultWallet = await getDefaultAccount();
    const txId = generateUUID();
    const now = new Date().toISOString();
    const txDate = data.date
      ? data.date.includes('T')
        ? data.date
        : formatDateTimeISO(data.date)
      : now;

    await withWriteTransaction(async (txn) => {
      const fund = await txn.getFirstAsync<FundRow>('SELECT * FROM funds WHERE id = ?;', [
        data.fundId,
      ]);
      if (!fund || fund.is_deleted) throw new Error('FUND_NOT_FOUND');

      const wallet = await txn.getFirstAsync<AccountRow>('SELECT * FROM accounts WHERE id = ?;', [
        defaultWallet.id,
      ]);
      if (!wallet || wallet.balance < data.amount) {
        throw new Error('INSUFFICIENT_WALLET_BALANCE');
      }
      requireMatchingCurrency(fund.currency, wallet.currency);
      requireSafeBalance(wallet.balance);
      requireSafeBalance(fund.balance + data.amount);

      await txn.runAsync('UPDATE accounts SET balance = balance - ?, updated_at = ? WHERE id = ?;', [
        data.amount,
        now,
        wallet.id,
      ]);
      await txn.runAsync('UPDATE funds SET balance = balance + ?, updated_at = ? WHERE id = ?;', [
        data.amount,
        now,
        fund.id,
      ]);
      await txn.runAsync(
        `INSERT INTO transactions (id, type, amount, currency, account_id, to_account_id, fund_id, to_fund_id, category_id, recurring_rule_id, occurrence_id, note, date, status, created_at, updated_at)
         VALUES (?, 'fund_deposit', ?, ?, ?, NULL, NULL, ?, NULL, NULL, NULL, ?, ?, 'confirmed', ?, ?);`,
        [
          txId,
          data.amount,
          fund.currency,
          wallet.id,
          fund.id,
          data.note || null,
          txDate,
          now,
          now,
        ]
      );
    });

    const tx = await db.getFirstAsync<TransactionRow>('SELECT * FROM transactions WHERE id = ?;', [
      txId,
    ]);
    if (!tx) throw new Error('Failed to retrieve deposit transaction.');
    return tx;
  });
}

export async function withdrawFromFund(data: {
  fundId: string;
  amount: number;
  note?: string;
  date?: string;
}): Promise<TransactionRow> {
  if (!Number.isSafeInteger(data.amount) || data.amount <= 0) {
    throw new Error('INVALID_AMOUNT');
  }

  return enqueueDbWrite(async () => {
    const db = getDatabase();
    const defaultWallet = await getDefaultAccount();
    const txId = generateUUID();
    const now = new Date().toISOString();
    const txDate = data.date
      ? data.date.includes('T')
        ? data.date
        : formatDateTimeISO(data.date)
      : now;

    await withWriteTransaction(async (txn) => {
      const fund = await txn.getFirstAsync<FundRow>('SELECT * FROM funds WHERE id = ?;', [
        data.fundId,
      ]);
      if (!fund || fund.is_deleted) throw new Error('FUND_NOT_FOUND');
      requireMatchingCurrency(fund.currency, defaultWallet.currency);
      requireSafeBalance(fund.balance);
      requireSafeBalance(defaultWallet.balance + data.amount, true);

      if (fund.balance < data.amount) {
        throw new Error('INSUFFICIENT_FUND_BALANCE');
      }

      await txn.runAsync('UPDATE funds SET balance = balance - ?, updated_at = ? WHERE id = ?;', [
        data.amount,
        now,
        fund.id,
      ]);
      await txn.runAsync('UPDATE accounts SET balance = balance + ?, updated_at = ? WHERE id = ?;', [
        data.amount,
        now,
        defaultWallet.id,
      ]);
      await txn.runAsync(
        `INSERT INTO transactions (id, type, amount, currency, account_id, to_account_id, fund_id, to_fund_id, category_id, recurring_rule_id, occurrence_id, note, date, status, created_at, updated_at)
         VALUES (?, 'fund_withdrawal', ?, ?, ?, NULL, ?, NULL, NULL, NULL, NULL, ?, ?, 'confirmed', ?, ?);`,
        [
          txId,
          data.amount,
          fund.currency,
          defaultWallet.id,
          fund.id,
          data.note || null,
          txDate,
          now,
          now,
        ]
      );
    });

    const tx = await db.getFirstAsync<TransactionRow>('SELECT * FROM transactions WHERE id = ?;', [
      txId,
    ]);
    if (!tx) throw new Error('Failed to retrieve withdrawal transaction.');
    return tx;
  });
}

export async function transferBetweenFunds(data: {
  fromFundId: string;
  toFundId: string;
  amount: number;
  note?: string;
  date?: string;
}): Promise<TransactionRow> {
  if (data.fromFundId === data.toFundId) {
    throw new Error('INVALID_FUND_TRANSFER');
  }
  if (!Number.isSafeInteger(data.amount) || data.amount <= 0) {
    throw new Error('INVALID_AMOUNT');
  }

  return enqueueDbWrite(async () => {
    const db = getDatabase();
    const defaultWallet = await getDefaultAccount();
    const txId = generateUUID();
    const now = new Date().toISOString();
    const txDate = data.date
      ? data.date.includes('T')
        ? data.date
        : formatDateTimeISO(data.date)
      : now;

    await withWriteTransaction(async (txn) => {
      const fromFund = await txn.getFirstAsync<FundRow>('SELECT * FROM funds WHERE id = ?;', [
        data.fromFundId,
      ]);
      const toFund = await txn.getFirstAsync<FundRow>('SELECT * FROM funds WHERE id = ?;', [
        data.toFundId,
      ]);

      if (!fromFund || fromFund.is_deleted || !toFund || toFund.is_deleted) {
        throw new Error('FUND_NOT_FOUND');
      }
      requireMatchingCurrency(fromFund.currency, toFund.currency);
      requireSafeBalance(fromFund.balance);
      requireSafeBalance(toFund.balance + data.amount);

      if (fromFund.balance < data.amount) {
        throw new Error('INSUFFICIENT_FUND_BALANCE');
      }

      await txn.runAsync('UPDATE funds SET balance = balance - ?, updated_at = ? WHERE id = ?;', [
        data.amount,
        now,
        fromFund.id,
      ]);
      await txn.runAsync('UPDATE funds SET balance = balance + ?, updated_at = ? WHERE id = ?;', [
        data.amount,
        now,
        toFund.id,
      ]);
      await txn.runAsync(
        `INSERT INTO transactions (id, type, amount, currency, account_id, to_account_id, fund_id, to_fund_id, category_id, recurring_rule_id, occurrence_id, note, date, status, created_at, updated_at)
         VALUES (?, 'fund_transfer', ?, ?, ?, NULL, ?, ?, NULL, NULL, NULL, ?, ?, 'confirmed', ?, ?);`,
        [
          txId,
          data.amount,
          fromFund.currency,
          defaultWallet.id,
          fromFund.id,
          toFund.id,
          data.note || null,
          txDate,
          now,
          now,
        ]
      );
    });

    const tx = await db.getFirstAsync<TransactionRow>('SELECT * FROM transactions WHERE id = ?;', [
      txId,
    ]);
    if (!tx) throw new Error('Failed to retrieve fund transfer transaction.');
    return tx;
  });
}

export async function deleteFund(
  id: string,
  options?: {
    action: 'refund_to_wallet' | 'transfer_to_fund';
    targetFundId?: string;
  }
): Promise<void> {
  return enqueueDbWrite(async () => {
    const defaultWallet = options?.action ? await getDefaultAccount() : null;
    const now = new Date().toISOString();
    const isEn = getCurrentLanguage() === 'en';

    await withWriteTransaction(async (txn) => {
      const fund = await txn.getFirstAsync<FundRow>('SELECT * FROM funds WHERE id = ?;', [id]);
      if (!fund || fund.is_deleted) throw new Error('FUND_NOT_FOUND');
      requireSafeBalance(fund.balance);

      if (fund.balance > 0) {
        if (!options || !options.action) {
          throw new Error('FUND_NON_ZERO_BALANCE_ON_DELETE');
        }

        if (options.action === 'refund_to_wallet') {
          if (!defaultWallet) throw new Error('Failed to initialize the default account.');
          requireMatchingCurrency(fund.currency, defaultWallet.currency);
          requireSafeBalance(defaultWallet.balance + fund.balance, true);
          const txId = generateUUID();
          const refundNote = isEn
            ? 'Refund remaining balance to wallet on fund deletion'
            : 'Hoàn số dư về ví khi xóa quỹ';
          await txn.runAsync('UPDATE funds SET balance = 0, updated_at = ? WHERE id = ?;', [
            now,
            fund.id,
          ]);
          await txn.runAsync(
            'UPDATE accounts SET balance = balance + ?, updated_at = ? WHERE id = ?;',
            [fund.balance, now, defaultWallet.id]
          );
          await txn.runAsync(
            `INSERT INTO transactions (id, type, amount, currency, account_id, to_account_id, fund_id, to_fund_id, category_id, recurring_rule_id, occurrence_id, note, date, status, created_at, updated_at)
             VALUES (?, 'fund_withdrawal', ?, ?, ?, NULL, ?, NULL, NULL, NULL, NULL, ?, ?, 'confirmed', ?, ?);`,
            [
              txId,
              fund.balance,
              fund.currency,
              defaultWallet.id,
              fund.id,
              refundNote,
              now,
              now,
              now,
            ]
          );
        } else if (options.action === 'transfer_to_fund') {
          if (!options.targetFundId || options.targetFundId === fund.id) {
            throw new Error('INVALID_FUND_TRANSFER');
          }
          const targetFund = await txn.getFirstAsync<FundRow>('SELECT * FROM funds WHERE id = ?;', [
            options.targetFundId,
          ]);
          if (!targetFund || targetFund.is_deleted) throw new Error('FUND_NOT_FOUND');
          requireMatchingCurrency(fund.currency, targetFund.currency);
          requireSafeBalance(targetFund.balance + fund.balance);
          if (!defaultWallet) throw new Error('Failed to initialize the default account.');

          const txId = generateUUID();
          const transferNote = isEn
            ? `Transfer remaining balance to "${targetFund.name}" on fund deletion`
            : `Chuyển số dư sang quỹ "${targetFund.name}" khi xóa quỹ`;
          await txn.runAsync('UPDATE funds SET balance = 0, updated_at = ? WHERE id = ?;', [
            now,
            fund.id,
          ]);
          await txn.runAsync(
            'UPDATE funds SET balance = balance + ?, updated_at = ? WHERE id = ?;',
            [fund.balance, now, targetFund.id]
          );
          await txn.runAsync(
            `INSERT INTO transactions (id, type, amount, currency, account_id, to_account_id, fund_id, to_fund_id, category_id, recurring_rule_id, occurrence_id, note, date, status, created_at, updated_at)
             VALUES (?, 'fund_transfer', ?, ?, ?, NULL, ?, ?, NULL, NULL, NULL, ?, ?, 'confirmed', ?, ?);`,
            [
              txId,
              fund.balance,
              fund.currency,
              defaultWallet.id,
              fund.id,
              targetFund.id,
              transferNote,
              now,
              now,
              now,
            ]
          );
        }
      }

      await txn.runAsync('UPDATE funds SET is_deleted = 1, updated_at = ? WHERE id = ?;', [
        now,
        id,
      ]);
    });
  });
}

export async function getFundTransactions(fundId: string): Promise<TransactionRow[]> {
  const db = getDatabase();
  const sql = `SELECT * FROM transactions
               WHERE (fund_id = ? OR to_fund_id = ?)
               ORDER BY date DESC, created_at DESC;`;
  return await db.getAllAsync<TransactionRow>(sql, [fundId, fundId]);
}

export async function getTotalFundsBalance(currency?: string): Promise<number> {
  const activeFunds = await getAllFunds(false);
  return activeFunds.reduce((sum, fund) =>
    currency && fund.currency !== currency ? sum : sum + (Number(fund.balance) || 0), 0);
}

export async function getAssetSummary(): Promise<{
  walletBalance: number;
  fundsBalance: number;
  totalAssets: number;
  currency: string;
}> {
  const wallet = await getDefaultAccount();
  const fundsBalance = await getTotalFundsBalance(wallet.currency);

  const walletBalance = Number(wallet.balance) || 0;
  return {
    walletBalance,
    fundsBalance,
    totalAssets: walletBalance + fundsBalance,
    currency: wallet.currency || 'VND',
  };
}
