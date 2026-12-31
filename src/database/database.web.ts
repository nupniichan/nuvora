import { decryptAesGcm, encryptAesGcm } from '@/services/security/crypto.web';

const STORAGE_KEY = 'nuvora_web_db_tables';
const DEK_HEX_PATTERN = /^[0-9a-f]{64}$/i;

interface EncryptedTableStore {
  format: 'nuvora-web-db';
  version: 1;
  ciphertextHex: string;
  nonceHex: string;
  authTagHex: string;
}

type TableRow = Record<string, unknown>;

interface TableStore {
  [table: string]: TableRow[];
}

function parseLiteral(value: string): string | number | null {
  const trimmed = value.trim();
  if (/^NULL$/i.test(trimmed)) return null;
  if (/^'.*'$/.test(trimmed)) return trimmed.slice(1, -1);
  const num = Number(trimmed);
  return Number.isNaN(num) ? trimmed : num;
}

function compareValues(actual: unknown, op: string, expected: unknown): boolean {
  if (op === '=') return actual === expected;
  if (actual === null || actual === undefined || expected === null || expected === undefined) {
    return false;
  }
  if (op === '>=') return (actual as string | number) >= (expected as string | number);
  if (op === '<=') return (actual as string | number) <= (expected as string | number);
  if (op === '>') return (actual as string | number) > (expected as string | number);
  if (op === '<') return (actual as string | number) < (expected as string | number);
  return false;
}

class WebSQLiteDatabase {
  private exclusiveQueue: Promise<void> = Promise.resolve();
  private exclusiveActive = false;
  private persist = true;
  private keyHex: string | null = null;
  private persistenceQueue: Promise<void> = Promise.resolve();
  private revision = 0;
  private tables: TableStore = {
    app_settings: [],
    accounts: [],
    category_groups: [],
    categories: [],
    recurring_rules: [],
    automation_occurrences: [],
    transactions: [],
    budgets: [],
    budget_allocations: [],
    financial_goals: [],
    goal_contributions: [],
    audit_logs: [],
    funds: [],
  };

  async initializeStorage(keyHex: string): Promise<void> {
    this.keyHex = keyHex;
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const stored: unknown = JSON.parse(raw);
      const encrypted = typeof stored === 'object' && stored !== null && 'format' in stored;
      let tables: unknown = stored;
      if (encrypted) {
        const envelope = stored as EncryptedTableStore;
        if (
          envelope.format !== 'nuvora-web-db' || envelope.version !== 1 ||
          typeof envelope.ciphertextHex !== 'string' ||
          !/^[0-9a-f]+$/i.test(envelope.ciphertextHex) ||
          !/^[0-9a-f]{24}$/i.test(envelope.nonceHex) ||
          !/^[0-9a-f]{32}$/i.test(envelope.authTagHex)
        ) throw new Error('Invalid encrypted web database.');
        tables = JSON.parse(await decryptAesGcm(
          envelope.ciphertextHex, keyHex, envelope.nonceHex, envelope.authTagHex
        ));
      }
      if (!tables || typeof tables !== 'object' || Array.isArray(tables)) {
        throw new Error('Invalid web database tables.');
      }
      for (const [name, rows] of Object.entries(tables)) {
        if (!Object.hasOwn(this.tables, name) || !Array.isArray(rows) ||
          rows.some((row) => !row || typeof row !== 'object' || Array.isArray(row))) {
          throw new Error('Invalid web database tables.');
        }
      }
      this.tables = { ...this.tables, ...tables as TableStore };
      // A legacy plaintext store is replaced only after the user has supplied
      // the DEK and encryption plus durable storage both succeed.
      if (!encrypted) await this.saveToStorage();
    }
  }

  private async saveToStorage(tables = this.tables): Promise<void> {
    if (!this.persist) return;
    if (typeof window !== 'undefined' && window.localStorage) {
      const keyHex = this.keyHex;
      if (!keyHex) throw new Error('Web database must be unlocked before persistence.');
      const plaintext = JSON.stringify(tables);
      const operation = this.persistenceQueue.then(async () => {
        const encrypted = await encryptAesGcm(plaintext, keyHex);
        const envelope: EncryptedTableStore = {
          format: 'nuvora-web-db', version: 1, ...encrypted,
        };
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(envelope));
      });
      this.persistenceQueue = operation.catch(() => undefined);
      await operation;
    }
  }

  async execAsync(_sql: string): Promise<void> {
    return;
  }

  async runAsync(
    sql: string,
    params: unknown[] = []
  ): Promise<{ lastInsertRowId: number; changes: number }> {
    if (this.exclusiveActive) throw new Error('database is locked');
    const previousTables = this.persist ? structuredClone(this.tables) : null;
    try {
      return await this.runStatementAsync(sql, params);
    } catch (error) {
      if (previousTables) this.tables = previousTables;
      throw error;
    }
  }

  private async runStatementAsync(
    sql: string,
    params: unknown[]
  ): Promise<{ lastInsertRowId: number; changes: number }> {
    const trimmed = sql.trim();
    let changes = 0;

    if (/^INSERT/i.test(trimmed)) {
      const match = trimmed.match(
        /INSERT(?:\s+OR\s+REPLACE)?\s+INTO\s+([a-zA-Z0-9_]+)\s*\(([^)]+)\)\s*VALUES\s*\(([^)]+)\)/i
      );
      if (match) {
        const tableName = match[1].toLowerCase();
        const columns = match[2].split(',').map((c) => c.trim());
        const rawValues = match[3].split(',').map((v) => v.trim());

        if (!this.tables[tableName]) {
          this.tables[tableName] = [];
        }

        const row: TableRow = {};
        let paramIdx = 0;

        for (let i = 0; i < columns.length; i++) {
          const col = columns[i];
          const valExpr = rawValues[i];
          if (valExpr === '?') {
            row[col] = params[paramIdx++];
          } else {
            row[col] = parseLiteral(valExpr);
          }
        }

        const primaryKey = row.id ? 'id' : row.key ? 'key' : null;
        if (primaryKey) {
          const existingIdx = this.tables[tableName].findIndex(
            (r) => r[primaryKey] === row[primaryKey]
          );
          if (existingIdx >= 0) {
            this.tables[tableName][existingIdx] = { ...this.tables[tableName][existingIdx], ...row };
          } else {
            this.tables[tableName].push(row);
          }
        } else {
          this.tables[tableName].push(row);
        }

        changes = 1;
        await this.saveToStorage();
      }
    } else if (/^UPDATE/i.test(trimmed)) {
      const updateMatch = trimmed
        .replace(/;$/, '')
        .match(/^UPDATE\s+([a-zA-Z0-9_]+)\s+SET\s+([\s\S]+)$/i);

      if (updateMatch) {
        const tableName = updateMatch[1].toLowerCase();
        const setAndWhere = updateMatch[2];
        const whereMatch = setAndWhere.match(/^([\s\S]*?)\s+WHERE\s+([\s\S]+)$/i);
        const setClause = (whereMatch?.[1] ?? setAndWhere).trim();
        const whereClause = whereMatch?.[2]?.trim();

        if (this.tables[tableName]) {
          const assignments = setClause.split(',').map((assignment) => assignment.trim());
          const setParamCount = assignments.reduce(
            (count, assignment) => count + (assignment.match(/\?/g) || []).length,
            0
          );
          const setParams = params.slice(0, setParamCount);
          const whereParams = params.slice(setParamCount);
          const whereConditions = whereClause?.split(/\s+AND\s+/i) ?? [];

          this.tables[tableName] = this.tables[tableName].map((row) => {
            let whereParamIndex = 0;
            const matchesWhere = whereConditions.every((condition) => {
              const trimmedCond = condition.trim();
              const parameterMatch = trimmedCond.match(
                /^(?:[a-zA-Z0-9_]+\.)?([a-zA-Z0-9_]+)\s*=\s*\?$/
              );
              if (parameterMatch) {
                return row[parameterMatch[1]] === whereParams[whereParamIndex++];
              }

              const literalMatch = trimmedCond.match(
                /^(?:[a-zA-Z0-9_]+\.)?([a-zA-Z0-9_]+)\s*=\s*(.+)$/
              );
              return literalMatch
                ? row[literalMatch[1]] === parseLiteral(literalMatch[2])
                : false;
            });

            if (!matchesWhere) return row;

            const updated: TableRow = { ...row };
            let setParamIndex = 0;
            for (const assignment of assignments) {
              const plusMatch = assignment.match(/([a-zA-Z0-9_]+)\s*=\s*\1\s*\+\s*\?/);
              const minusMatch = assignment.match(/([a-zA-Z0-9_]+)\s*=\s*\1\s*-\s*\?/);
              const parameterMatch = assignment.match(/([a-zA-Z0-9_]+)\s*=\s*\?/);
              const literalMatch = assignment.match(/([a-zA-Z0-9_]+)\s*=\s*([^?]+)$/);

              if (plusMatch) {
                const column = plusMatch[1];
                updated[column] =
                  (Number(updated[column]) || 0) + Number(setParams[setParamIndex++]);
              } else if (minusMatch) {
                const column = minusMatch[1];
                updated[column] =
                  (Number(updated[column]) || 0) - Number(setParams[setParamIndex++]);
              } else if (parameterMatch) {
                updated[parameterMatch[1]] = setParams[setParamIndex++];
              } else if (literalMatch) {
                updated[literalMatch[1]] = parseLiteral(literalMatch[2]);
              }
            }
            changes++;
            return updated;
          });

          await this.saveToStorage();
        }
      }
    } else if (/^DELETE/i.test(trimmed)) {
      const deleteMatch = trimmed
        .replace(/;$/, '')
        .match(/^DELETE\s+FROM\s+([a-zA-Z0-9_]+)(?:\s+WHERE\s+([\s\S]+))?$/i);
      if (deleteMatch) {
        const tableName = deleteMatch[1].toLowerCase();
        const whereClause = deleteMatch[2]?.trim();
        if (this.tables[tableName]) {
          const initialLen = this.tables[tableName].length;
          if (!whereClause) {
            this.tables[tableName] = [];
          } else {
            const whereConditions = whereClause.split(/\s+AND\s+/i);
            this.tables[tableName] = this.tables[tableName].filter((row) => {
              let whereParamIndex = 0;
              const matchesWhere = whereConditions.every((condition) => {
                const trimmedCond = condition.trim();
                const parameterMatch = trimmedCond.match(
                  /^(?:[a-zA-Z0-9_]+\.)?([a-zA-Z0-9_]+)\s*=\s*\?$/
                );
                if (parameterMatch) {
                  return row[parameterMatch[1]] === params[whereParamIndex++];
                }
                const literalMatch = trimmedCond.match(
                  /^(?:[a-zA-Z0-9_]+\.)?([a-zA-Z0-9_]+)\s*=\s*(.+)$/
                );
                return literalMatch
                  ? row[literalMatch[1]] === parseLiteral(literalMatch[2])
                  : false;
              });
              return !matchesWhere;
            });
          }
          changes = initialLen - this.tables[tableName].length;
          await this.saveToStorage();
        }
      }
    }

    if (changes > 0) this.revision += 1;
    return { lastInsertRowId: 1, changes };
  }

  async getAllAsync<T = TableRow>(sql: string, params: unknown[] = []): Promise<T[]> {
    const trimmed = sql.trim();
    const fromMatch = trimmed.match(/FROM\s+([a-zA-Z0-9_]+)/i);
    if (!fromMatch) return [];

    const tableName = fromMatch[1].toLowerCase();
    let rows: TableRow[] = [...(this.tables[tableName] || [])];

    if (/JOIN\s+categories/i.test(trimmed)) {
      const categories = this.tables.categories || [];
      const groups = this.tables.category_groups || [];
      rows = rows.map((r) => {
        const cat = categories.find((c) => c.id === r.category_id);
        const grp = cat ? groups.find((g) => g.id === cat.group_id) : null;
        return {
          ...r,
          category_name: cat ? cat.name : null,
          category_icon: cat ? cat.icon : null,
          category_color: cat ? cat.color : null,
          group_id: cat ? cat.group_id : null,
          group_name: grp ? grp.name : 'General',
          group_type: grp ? grp.type : 'expense',
        };
      });
    }

    if (/JOIN\s+category_groups/i.test(trimmed) && !/JOIN\s+categories/i.test(trimmed)) {
      const isLeftJoin = /LEFT\s+(?:OUTER\s+)?JOIN\s+category_groups/i.test(trimmed);
      const groups = this.tables.category_groups || [];
      const joined: TableRow[] = [];
      for (const r of rows) {
        const grp = groups.find((g) => g.id === r.group_id);
        if (!grp) {
          if (isLeftJoin) {
            joined.push({
              ...r,
              group_name: null,
              group_type: null,
              group_is_archived: 0,
            });
          }
          continue;
        }
        joined.push({
          ...r,
          group_name: grp.name,
          group_type: grp.type,
          group_is_archived: grp.is_archived ?? 0,
        });
      }
      rows = joined;
    }

    if (tableName === 'recurring_rules' && /JOIN\s+accounts/i.test(trimmed)) {
      const accounts = this.tables.accounts || [];
      const categories = this.tables.categories || [];
      rows = rows.map((r) => {
        const acc = accounts.find((a) => a.id === r.account_id);
        const cat = categories.find((c) => c.id === r.category_id);
        return {
          ...r,
          account_name: acc ? acc.name : 'Unknown',
          category_name: cat ? cat.name : null,
        };
      });
    }

    if (tableName === 'automation_occurrences' && /JOIN\s+recurring_rules/i.test(trimmed)) {
      const rules = this.tables.recurring_rules || [];
      const accounts = this.tables.accounts || [];
      const categories = this.tables.categories || [];
      rows = rows.map((r) => {
        const rule = rules.find((rl) => rl.id === r.recurring_rule_id);
        const acc = rule ? accounts.find((a) => a.id === rule.account_id) : null;
        const cat = rule ? categories.find((c) => c.id === rule.category_id) : null;
        return {
          ...r,
          rule_name: rule ? rule.name : 'Unknown',
          rule_type: rule ? rule.type : 'expense',
          rule_amount: rule ? rule.amount : 0,
          rule_currency: rule ? rule.currency : 'VND',
          account_id: rule ? rule.account_id : '',
          account_name: acc ? acc.name : 'Unknown',
          category_id: rule ? rule.category_id : null,
          category_name: cat ? cat.name : null,
        };
      });
    }

    const resolveColumn = (alias: string | undefined, col: string): string => {
      if (alias?.toLowerCase() === 'cg' && col === 'type') return 'group_type';
      if (alias?.toLowerCase() === 'cg' && col === 'is_archived') return 'group_is_archived';
      return col;
    };

    const getRowValue = (row: TableRow, col: string): unknown => {
      if (col === 'is_archived' || col === 'is_deleted' || col === 'group_is_archived') {
        return row[col] ?? 0;
      }
      if (col === 'status' && tableName === 'transactions') {
        return row[col] ?? 'confirmed';
      }
      return row[col];
    };

    let pIdx = 0;
    const whereMatch = trimmed.match(
      /\bWHERE\s+([\s\S]+?)(?=\s+(?:GROUP\s+BY|ORDER\s+BY|LIMIT)\b|;?\s*$)/i
    );

    if (whereMatch) {
      const conditions = whereMatch[1].trim().split(/\s+AND\s+/i);

      for (const rawCondition of conditions) {
        const condition = rawCondition.trim();

        const orParamMatch = condition.match(
          /^\(\s*(?:([a-zA-Z0-9_]+)\.)?([a-zA-Z0-9_]+)\s*=\s*\?\s+OR\s+(?:([a-zA-Z0-9_]+)\.)?([a-zA-Z0-9_]+)\s*=\s*\?\s*\)$/i
        );
        if (orParamMatch) {
          const col1 = resolveColumn(orParamMatch[1], orParamMatch[2]);
          const col2 = resolveColumn(orParamMatch[3], orParamMatch[4]);
          const val1 = params[pIdx++];
          const val2 = params[pIdx++];
          rows = rows.filter(
            (r) => getRowValue(r, col1) === val1 || getRowValue(r, col2) === val2
          );
          continue;
        }

        const inMatch = condition.match(
          /^(?:([a-zA-Z0-9_]+)\.)?([a-zA-Z0-9_]+)\s+IN\s*\(([^)]+)\)$/i
        );
        if (inMatch) {
          const col = resolveColumn(inMatch[1], inMatch[2]);
          const items = inMatch[3].split(',').map((item) => item.trim());
          const allowed = new Set<unknown>(
            items.map((item) => (item === '?' ? params[pIdx++] : parseLiteral(item)))
          );
          rows = rows.filter((r) => allowed.has(getRowValue(r, col)));
          continue;
        }

        const paramCmpMatch = condition.match(
          /^(?:([a-zA-Z0-9_]+)\.)?([a-zA-Z0-9_]+)\s*(>=|<=|>|<|=)\s*\?$/i
        );
        if (paramCmpMatch) {
          const col = resolveColumn(paramCmpMatch[1], paramCmpMatch[2]);
          const op = paramCmpMatch[3];
          const val = params[pIdx++];
          rows = rows.filter((r) => compareValues(getRowValue(r, col), op, val));
          continue;
        }

        const literalCmpMatch = condition.match(
          /^(?:([a-zA-Z0-9_]+)\.)?([a-zA-Z0-9_]+)\s*(>=|<=|>|<|=)\s*(.+)$/i
        );
        if (literalCmpMatch) {
          const col = resolveColumn(literalCmpMatch[1], literalCmpMatch[2]);
          const op = literalCmpMatch[3];
          const val = parseLiteral(literalCmpMatch[4]);
          rows = rows.filter((r) => compareValues(getRowValue(r, col), op, val));
        }
      }
    }

    if (/GROUP\s+BY\s+category_id/i.test(trimmed)) {
      const groupMap = new Map<string, number>();
      for (const row of rows) {
        if (typeof row.category_id === 'string' && row.category_id) {
          const current = groupMap.get(row.category_id) || 0;
          groupMap.set(row.category_id, current + (Number(row.amount) || 0));
        }
      }
      const aggregated = Array.from(groupMap.entries()).map(([category_id, total_spent]) => ({
        category_id,
        total_spent,
      }));
      return aggregated as unknown as T[];
    }

    if (/SUM\(amount\)\s+as\s+total_spent/i.test(trimmed)) {
      const total_spent = rows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
      return [{ total_spent }] as unknown as T[];
    }

    if (/COUNT\(\*\)\s+as\s+count/i.test(trimmed)) {
      return [{ count: rows.length }] as unknown as T[];
    }

    if (/ORDER\s+BY/i.test(trimmed)) {
      if (/sort_order\s+ASC/i.test(trimmed)) {
        rows.sort(
          (a, b) =>
            (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0) ||
            String(a.name || a.category_name || '').localeCompare(
              String(b.name || b.category_name || '')
            )
        );
      } else if (/sort_order\s+DESC/i.test(trimmed)) {
        rows.sort((a, b) => (Number(b.sort_order) || 0) - (Number(a.sort_order) || 0));
      } else if (/created_at\s+DESC/i.test(trimmed) && !/date\s+DESC/i.test(trimmed)) {
        rows.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
      } else if (/date\s+DESC,\s*created_at\s+DESC/i.test(trimmed)) {
        rows.sort(
          (a, b) =>
            String(b.date || '').localeCompare(String(a.date || '')) ||
            String(b.created_at || '').localeCompare(String(a.created_at || ''))
        );
      } else if (/scheduled_date\s+ASC/i.test(trimmed)) {
        rows.sort((a, b) =>
          String(a.scheduled_date || '').localeCompare(String(b.scheduled_date || ''))
        );
      }
    }

    const limitParamMatch = trimmed.match(/\bLIMIT\s+\?/i);
    if (limitParamMatch) {
      const limit = Number(params[pIdx++]);
      if (Number.isFinite(limit) && limit >= 0) {
        rows = rows.slice(0, limit);
      }
    } else {
      const limitMatch = trimmed.match(/\bLIMIT\s+(\d+)/i);
      if (limitMatch) {
        const limit = parseInt(limitMatch[1], 10);
        rows = rows.slice(0, limit);
      }
    }

    return rows as T[];
  }

  async getFirstAsync<T = TableRow>(sql: string, params: unknown[] = []): Promise<T | null> {
    const results = await this.getAllAsync<T>(sql, params);
    return results.length > 0 ? results[0] : null;
  }

  async withTransactionAsync(cb: () => Promise<void>): Promise<void> {
    const previousTables = structuredClone(this.tables);
    const previousRevision = this.revision;
    const previousPersist = this.persist;
    this.persist = false;
    try {
      await cb();
      this.persist = previousPersist;
      if (this.revision !== previousRevision) await this.saveToStorage();
    } catch (error) {
      this.tables = previousTables;
      this.revision = previousRevision;
      throw error;
    } finally {
      this.persist = previousPersist;
    }
  }

  async withExclusiveTransactionAsync(
    cb: (txn: WebSQLiteDatabase) => Promise<void>
  ): Promise<void> {
    const operation = this.exclusiveQueue.then(async () => {
      this.exclusiveActive = true;
      const txn = new WebSQLiteDatabase();
      txn.tables = structuredClone(this.tables);
      txn.persist = false;
      try {
        await cb(txn);
        if (txn.revision > 0) {
          await this.saveToStorage(txn.tables);
          this.tables = txn.tables;
          this.revision += 1;
        }
      } finally {
        this.exclusiveActive = false;
      }
    });
    this.exclusiveQueue = operation.catch(() => undefined);
    await operation;
  }

  async closeAsync(): Promise<void> {
    await this.exclusiveQueue;
    await this.persistenceQueue;
    this.persist = false;
    this.keyHex = null;
    this.tables = {};
  }
}

let dbInstance: WebSQLiteDatabase | null = null;
let databaseGeneration = 0;
let closingDatabase: Promise<void> = Promise.resolve();
let initialization: { keyHex: string; promise: Promise<WebSQLiteDatabase> } | null = null;

export async function initDatabase(dekKeyHex: string): Promise<WebSQLiteDatabase> {
  if (!DEK_HEX_PATTERN.test(dekKeyHex ?? '')) {
    throw new Error('Invalid or missing database encryption key.');
  }
  await closingDatabase;
  if (dbInstance) return dbInstance;
  if (initialization) {
    if (initialization.keyHex !== dekKeyHex) throw new Error('Database initialization is in progress.');
    return initialization.promise;
  }
  const generation = databaseGeneration;
  const promise = (async () => {
    const database = new WebSQLiteDatabase();
    await database.initializeStorage(dekKeyHex);
    if (generation !== databaseGeneration) {
      await database.closeAsync();
      throw new Error('Database initialization was cancelled.');
    }
    dbInstance = database;
    return database;
  })();
  initialization = { keyHex: dekKeyHex, promise };
  try {
    return await promise;
  } finally {
    if (initialization?.promise === promise) initialization = null;
  }
}

export function getDatabase(): WebSQLiteDatabase {
  if (!dbInstance) {
    // Domain unit tests use the adapter without a browser, purely in memory.
    // Browsers always require the authenticated initialization path.
    if (typeof window !== 'undefined' && window.localStorage) {
      throw new Error('Database has not been initialized. Call initDatabase first.');
    }
    dbInstance = new WebSQLiteDatabase();
  }
  return dbInstance;
}

export async function withWriteTransaction(
  task: (txn: WebSQLiteDatabase) => Promise<void>
): Promise<void> {
  await getDatabase().withExclusiveTransactionAsync(task);
}

export const withGoalTransaction = withWriteTransaction;

export async function closeDatabase(): Promise<void> {
  databaseGeneration += 1;
  const database = dbInstance;
  const opening = initialization?.promise;
  dbInstance = null;
  const operation = closingDatabase.then(async () => {
    await opening?.catch(() => undefined);
    await database?.closeAsync();
  });
  closingDatabase = operation.catch(() => undefined);
  await operation;
}

export async function deleteDatabase(): Promise<void> {
  await closeDatabase();
  if (typeof window !== 'undefined') window.localStorage?.removeItem(STORAGE_KEY);
}
