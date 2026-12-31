import { AccountRow } from '@/database/types';
import { getTransactions } from '@/features/transactions/transaction-queries';
import { BalanceComparison, buildBalanceComparisons } from './balance-comparison';

// The preview adapter deliberately supports a limited SQL grammar.
export async function getBalanceComparisons(
  accounts: AccountRow[], asOf: Date = new Date()
): Promise<BalanceComparison[]> {
  return buildBalanceComparisons(accounts, await getTransactions(), asOf);
}
