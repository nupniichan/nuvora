import { getDatabase } from '@/database/database';
import { AccountRow, TransactionRow } from '@/database/types';
import { getTransactions } from '@/features/transactions/transaction-queries';
import { formatDateISO } from '@/shared/date-utils';
import { BalanceComparison, buildBalanceComparisons } from './balance-comparison';

interface AccountEffects {
  account_id: string;
  future_effect: number;
  month_effect: number;
  year_effect: number;
  absolute_effect: number;
  earliest_date: string | null;
  noncanonical_count: number;
}

// Only canonical date parts are evaluated in SQL. The pure implementation also
// accepts some legacy numeric suffixes; those exceptional records use its exact
// behavior rather than approximating JavaScript's Number/date parsing in SQL.
const CANONICAL_DATE = `(
  typeof(date) = 'text' AND instr(date, char(0)) = 0 AND
  substr(date, 1, 10) GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND
  (length(date) = 10 OR substr(date, 11, 1) = 'T')
)`;

function syntheticTransaction(account: AccountRow, date: string, effect: number): TransactionRow {
  return {
    id: `balance:${account.id}:${date}`, type: effect > 0 ? 'income' : 'expense',
    amount: Math.abs(effect), currency: account.currency, account_id: account.id,
    to_account_id: null, fund_id: null, to_fund_id: null, category_id: null,
    recurring_rule_id: null, occurrence_id: null, note: null, date, status: 'confirmed',
    created_at: '', updated_at: '',
  };
}

/** Returns only one aggregate per account across the native bridge. */
export async function getBalanceComparisons(
  accounts: AccountRow[], asOf: Date = new Date()
): Promise<BalanceComparison[]> {
  const eligibleAccounts = accounts.filter((account) => !account.is_archived && Number.isSafeInteger(account.balance));
  if (!eligibleAccounts.length) return [];
  const todayDate = formatDateISO(asOf);
  const monthEndDate = formatDateISO(new Date(asOf.getFullYear(), asOf.getMonth(), 0));
  const tomorrow = formatDateISO(new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate() + 1));
  const monthStart = formatDateISO(new Date(asOf.getFullYear(), asOf.getMonth(), 1));
  const yearStart = `${asOf.getFullYear()}-01-01`;
  const synthetic: TransactionRow[] = [];
  const fallback = async () => buildBalanceComparisons(accounts, await getTransactions(), asOf);

  // Keep the bind count below SQLite's limit even for unusually large imports.
  for (let start = 0; start < eligibleAccounts.length; start += 400) {
    const batch = eligibleAccounts.slice(start, start + 400);
    const accountValues = batch.map(() => '(?, ?)').join(', ');
    let effects: AccountEffects[];
    try {
      effects = await getDatabase().getAllAsync<AccountEffects>(`
        WITH account_inputs(id, currency) AS (VALUES ${accountValues}),
        candidates AS (
          SELECT a.id AS account_id, t.date,
            COALESCE(${CANONICAL_DATE}, 0) AS canonical,
            CAST(substr(t.date, 1, 4) AS INTEGER) AS year,
            CAST(substr(t.date, 6, 2) AS INTEGER) AS month,
            CAST(substr(t.date, 9, 2) AS INTEGER) AS day,
            CASE WHEN t.account_id = a.id THEN
              CASE
                WHEN t.type IN ('income', 'expense') AND
                  (t.fund_id IS NULL OR t.fund_id = '' OR
                    (typeof(t.fund_id) IN ('integer', 'real') AND t.fund_id = 0))
                  THEN CASE WHEN t.type = 'income' THEN t.amount ELSE -t.amount END
                WHEN t.type = 'fund_deposit' THEN -t.amount
                WHEN t.type = 'fund_withdrawal' THEN t.amount
                WHEN t.type = 'transfer' THEN -t.amount
                ELSE 0 END
              ELSE 0 END +
            CASE WHEN t.type = 'transfer' AND t.to_account_id = a.id THEN t.amount ELSE 0 END AS effect
          FROM account_inputs a
          JOIN transactions t ON t.currency = a.currency AND
            (t.account_id = a.id OR t.to_account_id = a.id)
          WHERE t.status = 'confirmed' AND typeof(t.amount) IN ('integer', 'real')
            AND t.amount > 0 AND t.amount <= 9007199254740991
            AND t.amount = CAST(t.amount AS INTEGER)
        ), valid_candidates AS (
          SELECT *, canonical AND month BETWEEN 1 AND 12 AND day BETWEEN 1 AND
            CASE
              WHEN month IN (4, 6, 9, 11) THEN 30
              WHEN month = 2 THEN 28 +
                (((CASE WHEN year < 100 THEN year + 1900 ELSE year END) % 4 = 0) AND
                 ((CASE WHEN year < 100 THEN year + 1900 ELSE year END) % 100 != 0 OR
                  (CASE WHEN year < 100 THEN year + 1900 ELSE year END) % 400 = 0))
              ELSE 31 END AS valid_date
          FROM candidates
        )
        SELECT account_id,
          SUM(CASE WHEN valid_date AND date >= ? THEN effect ELSE 0 END) AS future_effect,
          SUM(CASE WHEN valid_date AND date >= ? THEN effect ELSE 0 END) AS month_effect,
          SUM(CASE WHEN valid_date AND date >= ? THEN effect ELSE 0 END) AS year_effect,
          SUM(CASE WHEN valid_date THEN ABS(effect) * 1.0 ELSE 0 END) AS absolute_effect,
          MIN(CASE WHEN valid_date AND effect != 0 THEN date END) AS earliest_date,
          SUM(CASE WHEN NOT canonical AND effect != 0 THEN 1 ELSE 0 END) AS noncanonical_count
        FROM valid_candidates GROUP BY account_id;
      `, [...batch.flatMap((account) => [account.id, account.currency]), tomorrow, monthStart, yearStart]);
    } catch (error) {
      const message = error && typeof error === 'object' && 'message' in error
        ? String(error.message) : '';
      if (/integer overflow/i.test(message)) return fallback();
      throw error;
    }
    const byAccount = new Map(effects.map((effect) => [effect.account_id, effect]));
    for (const account of batch) {
      const effect = byAccount.get(account.id);
      if (!effect) continue;
      // Under this bound all intermediate integer additions/subtractions are
      // exact, so regrouping them has the same result as the ordered JS oracle.
      if (effect.noncanonical_count || effect.absolute_effect >
        Number.MAX_SAFE_INTEGER - Math.abs(account.balance) - 16) return fallback();
      const buckets = [
        { date: tomorrow, effect: effect.future_effect },
        { date: `${todayDate}T00:00:00`, effect: effect.month_effect - effect.future_effect },
        { date: `${monthEndDate}T00:00:00`, effect: effect.year_effect - effect.month_effect },
      ];
      if (effect.earliest_date) {
        // Preserve imported tracking history without returning historical rows.
        synthetic.push(syntheticTransaction(account, effect.earliest_date, 1));
        const bucket = effect.earliest_date >= tomorrow ? 0 : effect.earliest_date >= monthStart ? 1 : effect.earliest_date >= yearStart ? 2 : -1;
        if (bucket >= 0) buckets[bucket].effect -= 1;
      }
      for (const bucket of buckets) {
        if (bucket.effect) synthetic.push(syntheticTransaction(account, bucket.date, bucket.effect));
      }
    }
  }
  return buildBalanceComparisons(accounts, synthetic, asOf);
}
