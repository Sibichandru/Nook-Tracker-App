import { randomUUID } from 'expo-crypto';

import type {
  Expense,
  ExpenseStatus,
  Filters,
  PaymentMethod,
  Source,
  TxnType,
} from '@/lib/types';

import { getDatabase } from '../database';

type ExpenseRow = {
  id: string;
  amount: number;
  type: string;
  category_id: string;
  merchant: string | null;
  payment_method: string;
  note: string | null;
  tags: string;
  date: string;
  time: string;
  source: string;
  status: string;
  recurring_id: string | null;
  created_at: string;
  updated_at: string;
};

const rowToExpense = (r: ExpenseRow): Expense => ({
  id: r.id,
  amount: r.amount,
  type: r.type as TxnType,
  categoryId: r.category_id,
  merchant: r.merchant,
  paymentMethod: r.payment_method as PaymentMethod,
  note: r.note,
  tags: safeParseStringArray(r.tags),
  date: r.date,
  time: r.time,
  source: r.source as Source,
  status: (r.status as ExpenseStatus) ?? 'confirmed',
  recurringId: r.recurring_id,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

function safeParseStringArray(s: string): string[] {
  try {
    const parsed = JSON.parse(s) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === 'string')
      : [];
  } catch {
    return [];
  }
}

type SqlParam = string | number | null;

type NewExpense = Omit<Expense, 'id' | 'createdAt' | 'updatedAt'>;

const INSERT_SQL = `INSERT INTO expenses
         (id, amount, type, category_id, merchant, payment_method, note,
          tags, date, time, source, status, recurring_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

const withIdentity = (input: NewExpense): Expense => {
  const now = new Date().toISOString();
  return { ...input, id: randomUUID(), createdAt: now, updatedAt: now };
};

const insertParams = (e: Expense): SqlParam[] => [
  e.id,
  e.amount,
  e.type,
  e.categoryId,
  e.merchant,
  e.paymentMethod,
  e.note,
  JSON.stringify(e.tags),
  e.date,
  e.time,
  e.source,
  e.status,
  e.recurringId,
  e.createdAt,
  e.updatedAt,
];

/** Most rows `search` returns; the search screen says when it hits this. */
export const SEARCH_LIMIT = 200;

export const ExpensesRepo = {
  async create(input: NewExpense): Promise<Expense> {
    const db = await getDatabase();
    const expense = withIdentity(input);
    await db.runAsync(INSERT_SQL, insertParams(expense));
    return expense;
  },

  /**
   * Inserts every row in one transaction, in order, through one prepared
   * statement. All or none: if a row fails, the transaction rolls back and
   * the error propagates.
   */
  async createMany(inputs: NewExpense[]): Promise<Expense[]> {
    const db = await getDatabase();
    const created: Expense[] = [];
    await db.withTransactionAsync(async () => {
      const statement = await db.prepareAsync(INSERT_SQL);
      try {
        for (const input of inputs) {
          const expense = withIdentity(input);
          await statement.executeAsync(insertParams(expense));
          created.push(expense);
        }
      } finally {
        await statement.finalizeAsync();
      }
    });
    return created;
  },

  async get(id: string): Promise<Expense | null> {
    const db = await getDatabase();
    const row = await db.getFirstAsync<ExpenseRow>(
      'SELECT * FROM expenses WHERE id = ?',
      [id],
    );
    return row ? rowToExpense(row) : null;
  },

  async update(
    id: string,
    patch: Partial<Omit<Expense, 'id' | 'createdAt'>>,
  ): Promise<void> {
    const db = await getDatabase();
    const fields: string[] = ['updated_at = ?'];
    const params: SqlParam[] = [new Date().toISOString()];

    const set = (col: string, value: SqlParam) => {
      fields.push(`${col} = ?`);
      params.push(value);
    };

    if (patch.amount !== undefined) set('amount', patch.amount);
    if (patch.type !== undefined) set('type', patch.type);
    if (patch.categoryId !== undefined) set('category_id', patch.categoryId);
    if (patch.merchant !== undefined) set('merchant', patch.merchant);
    if (patch.paymentMethod !== undefined) set('payment_method', patch.paymentMethod);
    if (patch.note !== undefined) set('note', patch.note);
    if (patch.tags !== undefined) set('tags', JSON.stringify(patch.tags));
    if (patch.date !== undefined) set('date', patch.date);
    if (patch.time !== undefined) set('time', patch.time);
    if (patch.source !== undefined) set('source', patch.source);
    if (patch.status !== undefined) set('status', patch.status);
    if (patch.recurringId !== undefined) set('recurring_id', patch.recurringId);

    params.push(id);
    await db.runAsync(
      `UPDATE expenses SET ${fields.join(', ')} WHERE id = ?`,
      params,
    );
  },

  async delete(id: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('DELETE FROM expenses WHERE id = ?', [id]);
  },

  async list(filters: Partial<Filters> = {}): Promise<Expense[]> {
    const db = await getDatabase();
    const where: string[] = [];
    const params: SqlParam[] = [];

    if (filters.startDate) {
      where.push('date >= ?');
      params.push(filters.startDate);
    }
    if (filters.endDate) {
      where.push('date <= ?');
      params.push(filters.endDate);
    }
    if (filters.categoryIds?.length) {
      const placeholders = filters.categoryIds.map(() => '?').join(', ');
      where.push(`category_id IN (${placeholders})`);
      params.push(...filters.categoryIds);
    }
    if (filters.paymentMethods?.length) {
      const placeholders = filters.paymentMethods.map(() => '?').join(', ');
      where.push(`payment_method IN (${placeholders})`);
      params.push(...filters.paymentMethods);
    }
    if (filters.minAmount !== undefined) {
      where.push('amount >= ?');
      params.push(filters.minAmount);
    }
    if (filters.maxAmount !== undefined) {
      where.push('amount <= ?');
      params.push(filters.maxAmount);
    }

    const whereSQL = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = await db.getAllAsync<ExpenseRow>(
      `SELECT * FROM expenses ${whereSQL} ORDER BY date DESC, time DESC`,
      params,
    );
    return rows.map(rowToExpense);
  },

  async recentN(n: number): Promise<Expense[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<ExpenseRow>(
      'SELECT * FROM expenses ORDER BY date DESC, time DESC LIMIT ?',
      [n],
    );
    return rows.map(rowToExpense);
  },

  /**
   * Returns total expense amount per category between [start, end] inclusive.
   * Income rows are excluded. Pending and rejected rows are excluded —
   * aggregates count only confirmed spend.
   */
  async sumByCategory(
    start: string,
    end: string,
  ): Promise<Map<string, number>> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<{ category_id: string; total: number }>(
      `SELECT category_id, SUM(amount) as total
         FROM expenses
        WHERE type = 'expense'
          AND status = 'confirmed'
          AND date >= ?
          AND date <= ?
        GROUP BY category_id`,
      [start, end],
    );
    return new Map(rows.map((r) => [r.category_id, r.total]));
  },

  async search(text: string): Promise<Expense[]> {
    const db = await getDatabase();
    const pattern = `%${text}%`;
    const rows = await db.getAllAsync<ExpenseRow>(
      `SELECT * FROM expenses
        WHERE (merchant LIKE ? OR note LIKE ?) AND status = 'confirmed'
        ORDER BY date DESC, time DESC
        LIMIT ?`,
      [pattern, pattern, SEARCH_LIMIT],
    );
    return rows.map(rowToExpense);
  },
};
