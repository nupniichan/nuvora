import { getDatabase, withWriteTransaction } from '@/database/database';
import { enqueueDbWrite } from '@/database/write-queue';
import { FundRow, TransactionRow, TransactionType } from '@/database/types';
import { generateUUID } from '@/shared/uuid';
import { requireMonthlyLimitApproval } from '@/features/budgets/monthly-limits';
import { formatDateTimeISO } from '@/shared/date-utils';

export interface TransactionFilter {
  accountId?: string;
  fundId?: string;
  categoryId?: string;
  type?: TransactionType;
  startDate?: string;
  startDateExclusive?: string;
  endDate?: string;
  limit?: number;
}

export async function getTransactions(filter: TransactionFilter = {}): Promise<TransactionRow[]> {
  const db = getDatabase();
  const conditions: string[] = [];
  const params: (string | number | null)[] = [];

  if (filter.accountId) {
    conditions.push('(account_id = ? OR to_account_id = ?)');
    params.push(filter.accountId, filter.accountId);
  }
  if (filter.fundId) {
    conditions.push('(fund_id = ? OR to_fund_id = ?)');
    params.push(filter.fundId, filter.fundId);
  }
  if (filter.categoryId) {
    conditions.push('category_id = ?');
    params.push(filter.categoryId);
  }
  if (filter.type) {
    conditions.push('type = ?');
    params.push(filter.type);
  }
  if (filter.startDate) {
    conditions.push('date >= ?');
    params.push(filter.startDate);
  }
  if (filter.startDateExclusive) {
    conditions.push('date > ?');
    params.push(filter.startDateExclusive);
  }
  if (filter.endDate) {
    conditions.push('date <= ?');
    params.push(filter.endDate.includes('T') ? filter.endDate : `${filter.endDate}T23:59:59`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  let limitClause = '';
  if (filter.limit !== undefined) {
    if (!Number.isInteger(filter.limit) || filter.limit <= 0) {
      throw new Error('INVALID_LIMIT');
    }
    limitClause = 'LIMIT ?';
    params.push(filter.limit);
  }

  const sql = `SELECT * FROM transactions ${whereClause} ORDER BY date DESC, created_at DESC ${limitClause};`;
  return await db.getAllAsync<TransactionRow>(sql, params);
}

export async function getTransactionById(id: string): Promise<TransactionRow | null> {
  const db = getDatabase();
  return await db.getFirstAsync<TransactionRow>('SELECT * FROM transactions WHERE id = ?;', [id]);
}

export function createTransaction(
  data: Parameters<typeof createTransactionOnce>[0]
): Promise<TransactionRow> {
  return enqueueDbWrite(() => createTransactionOnce(data));
}

async function createTransactionOnce(data: {
  type: TransactionType;
  amount: number;
  currency: string;
  accountId: string;
  fundId?: string | null;
  toFundId?: string | null;
  categoryId?: string;
  recurringRuleId?: string;
  occurrenceId?: string;
  note?: string;
  date: string;
  monthlyLimitApproval?: string;
}): Promise<TransactionRow> {
  if (
    data.type === 'transfer' ||
    (data.type !== 'income' &&
      data.type !== 'expense' &&
      data.type !== 'fund_deposit' &&
      data.type !== 'fund_withdrawal' &&
      data.type !== 'fund_transfer')
  ) {
    throw new Error('Transfers are no longer supported.');
  }
  const db = getDatabase();
  if (data.occurrenceId) {
    const existing = await db.getFirstAsync<TransactionRow>(
      'SELECT * FROM transactions WHERE occurrence_id = ?;',
      [data.occurrenceId]
    );
    if (existing) return existing;
  }
  const id = generateUUID();
  const now = new Date().toISOString();
  const txDate = data.date.includes('T') ? data.date : formatDateTimeISO(data.date);

  await db.withTransactionAsync(async () => {
    await requireMonthlyLimitApproval(
      { ...data, date: txDate, operation: `create:${data.accountId}` },
      data.monthlyLimitApproval
    );

    if (data.type === 'expense' && data.fundId) {
      const fund = await db.getFirstAsync<FundRow>('SELECT * FROM funds WHERE id = ?;', [
        data.fundId,
      ]);
      if (!fund || fund.is_deleted) throw new Error('FUND_NOT_FOUND');
      if (fund.balance < data.amount) throw new Error('INSUFFICIENT_FUND_BALANCE');
    }

    await db.runAsync(
      `INSERT INTO transactions (id, type, amount, currency, account_id, to_account_id, fund_id, to_fund_id, category_id, recurring_rule_id, occurrence_id, note, date, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?);`,
      [
        id,
        data.type,
        data.amount,
        data.currency,
        data.accountId,
        null,
        data.fundId || null,
        data.toFundId || null,
        data.categoryId || null,
        data.recurringRuleId || null,
        data.occurrenceId || null,
        data.note || null,
        txDate,
        now,
        now,
      ]
    );

    if (data.type === 'income') {
      if (data.fundId) {
        await db.runAsync('UPDATE funds SET balance = balance + ?, updated_at = ? WHERE id = ?;', [
          data.amount,
          now,
          data.fundId,
        ]);
      } else {
        await db.runAsync('UPDATE accounts SET balance = balance + ?, updated_at = ? WHERE id = ?;', [
          data.amount,
          now,
          data.accountId,
        ]);
      }
    } else if (data.type === 'expense') {
      if (data.fundId) {
        await db.runAsync('UPDATE funds SET balance = balance - ?, updated_at = ? WHERE id = ?;', [
          data.amount,
          now,
          data.fundId,
        ]);
      } else {
        await db.runAsync('UPDATE accounts SET balance = balance - ?, updated_at = ? WHERE id = ?;', [
          data.amount,
          now,
          data.accountId,
        ]);
      }
    } else if (data.type === 'fund_deposit') {
      await db.runAsync('UPDATE accounts SET balance = balance - ?, updated_at = ? WHERE id = ?;', [
        data.amount,
        now,
        data.accountId,
      ]);
      if (data.toFundId) {
        await db.runAsync('UPDATE funds SET balance = balance + ?, updated_at = ? WHERE id = ?;', [
          data.amount,
          now,
          data.toFundId,
        ]);
      }
    } else if (data.type === 'fund_withdrawal') {
      if (data.fundId) {
        await db.runAsync('UPDATE funds SET balance = balance - ?, updated_at = ? WHERE id = ?;', [
          data.amount,
          now,
          data.fundId,
        ]);
      }
      await db.runAsync('UPDATE accounts SET balance = balance + ?, updated_at = ? WHERE id = ?;', [
        data.amount,
        now,
        data.accountId,
      ]);
    } else if (data.type === 'fund_transfer') {
      if (data.fundId) {
        await db.runAsync('UPDATE funds SET balance = balance - ?, updated_at = ? WHERE id = ?;', [
          data.amount,
          now,
          data.fundId,
        ]);
      }
      if (data.toFundId) {
        await db.runAsync('UPDATE funds SET balance = balance + ?, updated_at = ? WHERE id = ?;', [
          data.amount,
          now,
          data.toFundId,
        ]);
      }
    }

    if (data.occurrenceId) {
      await db.runAsync(
        "UPDATE automation_occurrences SET status = 'confirmed', transaction_id = ?, processed_at = ? WHERE id = ?;",
        [id, now, data.occurrenceId]
      );
    }
  });

  const created = await getTransactionById(id);
  if (!created) {
    throw new Error('Failed to retrieve newly created transaction.');
  }
  return created;
}

export function isGoalCompletionTransaction(id: string): boolean {
  return id.startsWith('goal-completion:');
}

export function isEditableTransaction(transaction: Pick<TransactionRow, 'id' | 'type'>): boolean {
  return (
    (transaction.type === 'income' || transaction.type === 'expense') &&
    !isGoalCompletionTransaction(transaction.id)
  );
}

export async function deleteTransaction(id: string): Promise<void> {
  if (isGoalCompletionTransaction(id)) {
    return enqueueDbWrite(async () => {
      await withWriteTransaction(async (txn) => {
        const entry = await txn.getFirstAsync<TransactionRow>(
          'SELECT * FROM transactions WHERE id = ?;',
          [id]
        );
        if (!entry) return;
        const now = new Date().toISOString();
        await txn.runAsync('UPDATE accounts SET balance = balance + ?, updated_at = ? WHERE id = ?;', [
          entry.amount,
          now,
          entry.account_id,
        ]);
        await txn.runAsync(
          "UPDATE financial_goals SET status = 'active', current_amount = 0, updated_at = ? WHERE id = ?;",
          [now, id.slice('goal-completion:'.length)]
        );
        await txn.runAsync('DELETE FROM goal_contributions WHERE transaction_id = ?;', [id]);
        await txn.runAsync('DELETE FROM transactions WHERE id = ?;', [id]);
      });
    });
  }

  return enqueueDbWrite(async () => {
    const now = new Date().toISOString();

    await withWriteTransaction(async (txn) => {
      const tx = await txn.getFirstAsync<TransactionRow>(
        'SELECT * FROM transactions WHERE id = ?;',
        [id]
      );
      if (!tx) return;

      if (tx.type === 'income') {
        if (tx.fund_id) {
          await txn.runAsync('UPDATE funds SET balance = balance - ?, updated_at = ? WHERE id = ?;', [
            tx.amount,
            now,
            tx.fund_id,
          ]);
        } else {
          await txn.runAsync(
            'UPDATE accounts SET balance = balance - ?, updated_at = ? WHERE id = ?;',
            [tx.amount, now, tx.account_id]
          );
        }
      } else if (tx.type === 'expense') {
        if (tx.fund_id) {
          await txn.runAsync('UPDATE funds SET balance = balance + ?, updated_at = ? WHERE id = ?;', [
            tx.amount,
            now,
            tx.fund_id,
          ]);
        } else {
          await txn.runAsync(
            'UPDATE accounts SET balance = balance + ?, updated_at = ? WHERE id = ?;',
            [tx.amount, now, tx.account_id]
          );
        }
      } else if (tx.type === 'fund_deposit' && tx.to_fund_id) {
        await txn.runAsync('UPDATE accounts SET balance = balance + ?, updated_at = ? WHERE id = ?;', [
          tx.amount,
          now,
          tx.account_id,
        ]);
        await txn.runAsync('UPDATE funds SET balance = balance - ?, updated_at = ? WHERE id = ?;', [
          tx.amount,
          now,
          tx.to_fund_id,
        ]);
      } else if (tx.type === 'fund_withdrawal' && tx.fund_id) {
        await txn.runAsync('UPDATE funds SET balance = balance + ?, updated_at = ? WHERE id = ?;', [
          tx.amount,
          now,
          tx.fund_id,
        ]);
        await txn.runAsync('UPDATE accounts SET balance = balance - ?, updated_at = ? WHERE id = ?;', [
          tx.amount,
          now,
          tx.account_id,
        ]);
      } else if (tx.type === 'fund_transfer' && tx.fund_id && tx.to_fund_id) {
        await txn.runAsync('UPDATE funds SET balance = balance + ?, updated_at = ? WHERE id = ?;', [
          tx.amount,
          now,
          tx.fund_id,
        ]);
        await txn.runAsync('UPDATE funds SET balance = balance - ?, updated_at = ? WHERE id = ?;', [
          tx.amount,
          now,
          tx.to_fund_id,
        ]);
      } else if (tx.type === 'transfer' && tx.to_account_id) {
        await txn.runAsync('UPDATE accounts SET balance = balance + ?, updated_at = ? WHERE id = ?;', [
          tx.amount,
          now,
          tx.account_id,
        ]);
        await txn.runAsync('UPDATE accounts SET balance = balance - ?, updated_at = ? WHERE id = ?;', [
          tx.amount,
          now,
          tx.to_account_id,
        ]);
      }

      await txn.runAsync('DELETE FROM transactions WHERE id = ?;', [id]);
    });
  });
}

export function updateTransaction(
  id: string,
  data: Parameters<typeof updateTransactionOnce>[1]
): Promise<TransactionRow> {
  return enqueueDbWrite(() => updateTransactionOnce(id, data));
}

async function updateTransactionOnce(
  id: string,
  data: {
    type?: TransactionType;
    amount?: number;
    currency?: string;
    accountId?: string;
    fundId?: string | null;
    categoryId?: string | null;
    note?: string | null;
    date?: string;
    monthlyLimitApproval?: string;
  }
): Promise<TransactionRow> {
  if (isGoalCompletionTransaction(id)) throw new Error('goalCompletionLocked');
  const db = getDatabase();
  const oldTx = await getTransactionById(id);
  if (!oldTx) throw new Error('Giao dịch không tồn tại');

  if (
    oldTx.type === 'transfer' ||
    (data.type !== undefined && data.type !== 'income' && data.type !== 'expense')
  ) {
    throw new Error('Transfers are no longer supported.');
  }

  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    await requireMonthlyLimitApproval(
      {
        type: data.type ?? oldTx.type,
        date: data.date ?? oldTx.date,
        currency: data.currency ?? oldTx.currency,
        amount: data.amount ?? oldTx.amount,
        excludeTransactionId: id,
        operation: `update:${id}`,
      },
      data.monthlyLimitApproval
    );

    // Revert old effect
    if (oldTx.type === 'income') {
      if (oldTx.fund_id) {
        await db.runAsync('UPDATE funds SET balance = balance - ?, updated_at = ? WHERE id = ?;', [
          oldTx.amount,
          now,
          oldTx.fund_id,
        ]);
      } else {
        await db.runAsync('UPDATE accounts SET balance = balance - ?, updated_at = ? WHERE id = ?;', [
          oldTx.amount,
          now,
          oldTx.account_id,
        ]);
      }
    } else if (oldTx.type === 'expense') {
      if (oldTx.fund_id) {
        await db.runAsync('UPDATE funds SET balance = balance + ?, updated_at = ? WHERE id = ?;', [
          oldTx.amount,
          now,
          oldTx.fund_id,
        ]);
      } else {
        await db.runAsync('UPDATE accounts SET balance = balance + ?, updated_at = ? WHERE id = ?;', [
          oldTx.amount,
          now,
          oldTx.account_id,
        ]);
      }
    }

    const newType = data.type !== undefined ? data.type : oldTx.type;
    const newAmount = data.amount !== undefined ? data.amount : oldTx.amount;
    const newCurrency = data.currency !== undefined ? data.currency : oldTx.currency;
    const newAccountId = data.accountId !== undefined ? data.accountId : oldTx.account_id;
    const newFundId = data.fundId !== undefined ? data.fundId : oldTx.fund_id;
    const newCategoryId = data.categoryId !== undefined ? data.categoryId : oldTx.category_id;
    const newNote = data.note !== undefined ? data.note : oldTx.note;
    const newDate =
      data.date !== undefined
        ? data.date.includes('T')
          ? data.date
          : formatDateTimeISO(data.date)
        : oldTx.date;

    // Apply new effect
    if (newType === 'income') {
      if (newFundId) {
        await db.runAsync('UPDATE funds SET balance = balance + ?, updated_at = ? WHERE id = ?;', [
          newAmount,
          now,
          newFundId,
        ]);
      } else {
        await db.runAsync('UPDATE accounts SET balance = balance + ?, updated_at = ? WHERE id = ?;', [
          newAmount,
          now,
          newAccountId,
        ]);
      }
    } else if (newType === 'expense') {
      if (newFundId) {
        const fund = await db.getFirstAsync<FundRow>('SELECT * FROM funds WHERE id = ?;', [
          newFundId,
        ]);
        if (!fund || fund.is_deleted) throw new Error('FUND_NOT_FOUND');
        if (fund.balance < newAmount) throw new Error('INSUFFICIENT_FUND_BALANCE');
        await db.runAsync('UPDATE funds SET balance = balance - ?, updated_at = ? WHERE id = ?;', [
          newAmount,
          now,
          newFundId,
        ]);
      } else {
        await db.runAsync('UPDATE accounts SET balance = balance - ?, updated_at = ? WHERE id = ?;', [
          newAmount,
          now,
          newAccountId,
        ]);
      }
    }

    await db.runAsync(
      `UPDATE transactions
       SET type = ?, amount = ?, currency = ?, account_id = ?, to_account_id = ?, fund_id = ?,
           category_id = ?, note = ?, date = ?, updated_at = ?
       WHERE id = ?;`,
      [
        newType,
        newAmount,
        newCurrency,
        newAccountId,
        null,
        newFundId || null,
        newCategoryId || null,
        newNote || null,
        newDate,
        now,
        id,
      ]
    );
  });

  const updated = await getTransactionById(id);
  if (!updated) throw new Error('Không thể tải giao dịch sau khi cập nhật');
  return updated;
}
