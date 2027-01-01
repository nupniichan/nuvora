import { AccountRow, TransactionRow } from '@/database/types';
import { formatDateISO, getDaysInMonth } from '@/shared/date-utils';

export type BalanceComparisonPeriod = 'month' | 'year';

export interface BalanceChange {
  date: string;
  previousBalance: number | null;
  amount: number | null;
  percent: number | null;
}

export interface BalanceComparison {
  currency: string;
  balance: number;
  month: BalanceChange;
  year: BalanceChange;
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}/.test(value)) return false;
  const dateOnly = value.includes('T') ? value.split('T')[0] : value;
  const [year, month, day] = dateOnly.split('-').map(Number);
  return month >= 1 && month <= 12 && day >= 1 && day <= getDaysInMonth(year, month);
}

export function buildBalanceComparisons(
  accounts: AccountRow[],
  transactions: TransactionRow[],
  asOf: Date = new Date(),
): BalanceComparison[] {
  const todayDateOnly = formatDateISO(asOf);
  const monthEndDateOnly = formatDateISO(new Date(asOf.getFullYear(), asOf.getMonth(), 0));
  const yearEndDateOnly = formatDateISO(new Date(asOf.getFullYear() - 1, 11, 31));

  // Exclusive starts include the whole last day, including fractional seconds.
  const tomorrow = formatDateISO(new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate() + 1));
  const monthStart = formatDateISO(new Date(asOf.getFullYear(), asOf.getMonth(), 1));
  const yearStart = `${asOf.getFullYear()}-01-01`;

  const totals = new Map<string, { balance: number; month: number; year: number; monthKnown: boolean; yearKnown: boolean }>();
  const confirmed = transactions.filter((tx) => tx.status === 'confirmed'
    && Number.isSafeInteger(tx.amount) && tx.amount > 0 && validDate(tx.date));

  for (const account of accounts) {
    if (account.is_archived || !Number.isSafeInteger(account.balance)) continue;
    let balance = account.balance;
    let month = account.balance;
    let year = account.balance;
    const createdDate = account.created_at ? formatDateISO(new Date(account.created_at)) : '';
    let knownSince = validDate(createdDate) ? createdDate : todayDateOnly;

    for (const tx of confirmed) {
      if (tx.currency !== account.currency) continue;
      let effect = 0;
      if (tx.account_id === account.id) {
        if (tx.type === 'income' && !tx.fund_id) effect += tx.amount;
        if (tx.type === 'expense' && !tx.fund_id) effect -= tx.amount;
        if (tx.type === 'fund_deposit') effect -= tx.amount;
        if (tx.type === 'fund_withdrawal') effect += tx.amount;
        if (tx.type === 'transfer') effect -= tx.amount;
      }
      if (tx.type === 'transfer' && tx.to_account_id === account.id) effect += tx.amount;
      if (!effect) continue;
      if (tx.date < knownSince) knownSince = tx.date;

      if (tx.date >= tomorrow) balance -= effect;
      if (tx.date >= monthStart) month -= effect;
      if (tx.date >= yearStart) year -= effect;
    }

    const total = totals.get(account.currency)
      || { balance: 0, month: 0, year: 0, monthKnown: false, yearKnown: false };
    total.balance += balance;
    if (knownSince < monthStart) {
      total.month += month;
      total.monthKnown = true;
    }
    if (knownSince < yearStart) {
      total.year += year;
      total.yearKnown = true;
    }
    totals.set(account.currency, total);
  }

  function change(balance: number, previous: number, known: boolean, date: string): BalanceChange {
    const amount = balance - previous;
    return {
      date,
      previousBalance: known ? previous : null,
      amount: known ? amount : null,
      percent: known && previous !== 0 ? amount / Math.abs(previous) * 100 : null,
    };
  }

  return Array.from(totals, ([currency, total]) => ({
    currency,
    balance: total.balance,
    month: change(total.balance, total.month, total.monthKnown, monthEndDateOnly),
    year: change(total.balance, total.year, total.yearKnown, yearEndDateOnly),
  }));
}
