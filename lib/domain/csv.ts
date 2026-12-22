/**
 * Pure CSV serializer + parser for expenses. Handles RFC 4180-ish quoting:
 * fields containing commas, double-quotes, or newlines are wrapped in quotes,
 * and embedded quotes are doubled. The expense `id`, `date`, `time`, etc. are
 * already safe primitives — only merchant/note/tags need escaping.
 */

import type {
  Category,
  Expense,
  ExpenseStatus,
  PaymentMethod,
  Source,
  TxnType,
} from '@/lib/types';

import { parseISODate, toISODate } from './dates.ts';

const HEADER = [
  'id',
  'date',
  'time',
  'type',
  'amount',
  'category',
  'merchant',
  'payment_method',
  'note',
  'tags',
  'source',
  'status',
];

// A cell starting with one of these is run as a formula by spreadsheet apps.
// Merchant and note text can come from a notification, i.e. from someone else,
// so export prefixes such cells with an apostrophe and import strips it again.
const FORMULA_START = /^'*[=+\-@\t\r]/;

function csvEscape(raw: string | null): string {
  if (raw === null || raw === undefined) return '';
  const value = FORMULA_START.test(raw) ? `'${raw}` : raw;
  if (/["\n\r,]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

// Tags are joined with '|'. Tag escaping rule: inside a tag, '\\' becomes '\\\\'
// and '|' becomes '\\|'. On import a backslash only escapes '\\' or '|'; any
// other backslash stays literal, and a tag with neither character is written
// unchanged, so exports made before this rule still import the same.
// Known incompatibility: a pre-escaping file whose tag ended in a backslash and was
// followed by another tag now imports as one tag.
const escapeTag = (t: string): string => t.replace(/[\\|]/g, '\\$&');

function splitTags(raw: string): string[] {
  const tags: string[] = [];
  let buf = '';
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '\\' && (raw[i + 1] === '\\' || raw[i + 1] === '|')) {
      buf += raw[i + 1];
      i += 1;
    } else if (ch === '|') {
      tags.push(buf);
      buf = '';
    } else {
      buf += ch;
    }
  }
  tags.push(buf);
  return tags;
}

export function expensesToCSV(
  expenses: Expense[],
  categoriesById: Map<string, Category>,
): string {
  const headerLine = HEADER.join(',');
  const lines = expenses.map((e) => {
    const cat = categoriesById.get(e.categoryId);
    return [
      e.id,
      e.date,
      e.time,
      e.type,
      e.amount.toString(),
      csvEscape(cat?.name ?? ''),
      csvEscape(e.merchant),
      e.paymentMethod,
      csvEscape(e.note),
      csvEscape(e.tags.map(escapeTag).join('|')),
      e.source,
      e.status,
    ].join(',');
  });
  return [headerLine, ...lines].join('\n');
}

// ───────────────────────────────────────────────────────────────────────────
// Import
// ───────────────────────────────────────────────────────────────────────────

/** Expense-like object ready to insert; `id`/`createdAt`/`updatedAt` are
 * assigned by the repo. Category is resolved to an id (or `'uncategorized'`
 * if the source name didn't match a known category). */
export type ImportedExpense = Omit<Expense, 'id' | 'createdAt' | 'updatedAt'>;

export type ImportRowError = {
  /** 1-based row number in the source file (header is row 1). */
  row: number;
  reason: string;
};

export type ImportResult = {
  valid: ImportedExpense[];
  invalid: ImportRowError[];
};

type DedupeFields = Pick<Expense, 'date' | 'time' | 'amount' | 'type' | 'merchant'>;
type ExistingFields = DedupeFields & Pick<Expense, 'status'>;

const dedupeKey = (e: DedupeFields): string =>
  `${e.date}|${e.time}|${e.amount}|${e.type}|${e.merchant ?? ''}`;

/**
 * Drops rows that already exist in the app, so re-importing an export (or an
 * overlapping one) doesn't duplicate everything. Matches only against
 * `existing`, one-for-one: two equal coffees on the same minute are
 * legitimate, so each existing row absorbs at most one imported twin.
 * Rejected rows are skipped: they are hidden, never exported, and have their
 * merchant cleared, so they could only swallow a genuinely new row.
 */
export function dedupeImport(
  rows: ImportedExpense[],
  existing: ExistingFields[],
): { fresh: ImportedExpense[]; skipped: number } {
  const known = new Map<string, number>();
  for (const e of existing) {
    if (e.status === 'rejected') continue;
    const k = dedupeKey(e);
    known.set(k, (known.get(k) ?? 0) + 1);
  }
  const fresh = rows.filter((r) => {
    const k = dedupeKey(r);
    const left = known.get(k) ?? 0;
    if (left === 0) return true;
    known.set(k, left - 1);
    return false;
  });
  return { fresh, skipped: rows.length - fresh.length };
}

const VALID_TYPES: ReadonlySet<TxnType> = new Set(['expense', 'income']);
const VALID_METHODS: ReadonlySet<PaymentMethod> = new Set([
  'cash',
  'card',
  'upi',
  'bank',
]);
const VALID_SOURCES: ReadonlySet<Source> = new Set([
  'manual',
  'sms',
  'recurring',
  'notification',
]);
const VALID_STATUSES: ReadonlySet<ExpenseStatus> = new Set([
  'confirmed',
  'pending',
  'rejected',
]);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

/**
 * Parse a single CSV line into an array of fields, honoring quoted strings
 * with doubled-quote escapes. Returns null on malformed input (e.g.
 * unterminated quote).
 */
function parseCSVLine(line: string): string[] | null {
  const fields: string[] = [];
  let buf = '';
  let i = 0;
  let inQuotes = false;
  while (i < line.length) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          buf += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      buf += ch;
      i += 1;
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      i += 1;
      continue;
    }
    if (ch === ',') {
      fields.push(buf);
      buf = '';
      i += 1;
      continue;
    }
    buf += ch;
    i += 1;
  }
  if (inQuotes) return null;
  fields.push(buf);
  return fields;
}

/**
 * Split a CSV blob into logical lines, respecting newlines inside quoted
 * fields. Handles LF, CRLF and CR. Blank lines are dropped, but each line
 * keeps its 1-based physical line number in the file so error rows match it.
 */
function splitCSVLines(csv: string): { text: string; row: number }[] {
  const lines: { text: string; row: number }[] = [];
  let buf = '';
  let inQuotes = false;
  let row = 1;
  let startRow = 1;
  for (let i = 0; i < csv.length; i += 1) {
    const ch = csv[i];
    if (ch === '"') {
      // toggle (a doubled "" inside quotes also lands here twice, which
      // correctly flips back-and-forth and leaves us still "in quotes")
      inQuotes = !inQuotes;
      buf += ch;
      continue;
    }
    if (ch === '\n' || ch === '\r') {
      const crlf = ch === '\r' && csv[i + 1] === '\n';
      row += 1;
      if (inQuotes) {
        buf += crlf ? '\r\n' : ch;
        if (crlf) i += 1;
        continue;
      }
      if (crlf) i += 1;
      if (buf.length > 0) lines.push({ text: buf, row: startRow });
      buf = '';
      startRow = row;
      continue;
    }
    buf += ch;
  }
  if (buf.length > 0) lines.push({ text: buf, row: startRow });
  return lines;
}

/**
 * Parses a CSV blob produced by {@link expensesToCSV} (or by any tool that
 * follows the same column layout) into a set of insert-ready drafts. Unknown
 * categories fall back to `'uncategorized'`; bad rows go in `invalid` with a
 * reason so the UI can show the user what was dropped.
 */
export function expensesFromCSV(
  csv: string,
  categories: Category[],
): ImportResult {
  const result: ImportResult = { valid: [], invalid: [] };
  const lines = splitCSVLines(csv);
  if (lines.length === 0) return result;

  const header = parseCSVLine(lines[0].text);
  if (!header) {
    result.invalid.push({ row: lines[0].row, reason: 'Malformed header line' });
    return result;
  }
  const colIndex: Record<string, number> = {};
  header.forEach((name, i) => {
    colIndex[name.trim().toLowerCase()] = i;
  });

  // We only need date and amount to construct a usable row. Everything else
  // has a sensible fallback. If those two columns are missing, refuse.
  if (colIndex.date === undefined || colIndex.amount === undefined) {
    result.invalid.push({
      row: lines[0].row,
      reason: 'Missing required column: date or amount',
    });
    return result;
  }

  const catByName = new Map<string, Category>();
  // Same name twice (e.g. a custom "Food" next to the built-in): the built-in
  // wins, otherwise the first in the list. Never the last one silently.
  categories.forEach((c) => {
    const key = c.name.trim().toLowerCase();
    const have = catByName.get(key);
    if (!have || (have.custom && !c.custom)) catByName.set(key, c);
  });

  for (let li = 1; li < lines.length; li += 1) {
    const rowNum = lines[li].row;
    const fields = parseCSVLine(lines[li].text);
    if (!fields) {
      result.invalid.push({ row: rowNum, reason: 'Malformed CSV (unterminated quote?)' });
      continue;
    }
    // Free text (merchant, note) is kept as written, spaces included; every
    // other cell is trimmed so stray spaces in numbers, dates and enums are fine.
    const get = (col: string, keepSpaces = false): string => {
      const idx = colIndex[col];
      if (idx === undefined || idx >= fields.length) return '';
      const v = keepSpaces ? fields[idx] : fields[idx].trim();
      return v[0] === "'" && FORMULA_START.test(v.slice(1)) ? v.slice(1) : v;
    };

    const rawAmount = get('amount');
    // Zero, negative, non-numeric (and anything that rounds to 0) is a row error.
    const amount = Math.round(parseFloat(rawAmount.replace(/,/g, '')) * 100) / 100;
    if (!Number.isFinite(amount) || amount <= 0) {
      result.invalid.push({ row: rowNum, reason: `Invalid amount "${rawAmount}"` });
      continue;
    }

    const date = get('date');
    if (!DATE_RE.test(date) || toISODate(parseISODate(date)) !== date) {
      result.invalid.push({ row: rowNum, reason: `Invalid date "${date}" (expected YYYY-MM-DD)` });
      continue;
    }

    const rawTime = get('time');
    const time = TIME_RE.test(rawTime) ? rawTime : '00:00';

    const rawType = get('type').toLowerCase();
    const type: TxnType = VALID_TYPES.has(rawType as TxnType)
      ? (rawType as TxnType)
      : 'expense';

    const rawMethod = get('payment_method').toLowerCase();
    const paymentMethod: PaymentMethod = VALID_METHODS.has(
      rawMethod as PaymentMethod,
    )
      ? (rawMethod as PaymentMethod)
      : 'cash';

    const categoryName = get('category');
    const matchedCategory = categoryName
      ? catByName.get(categoryName.toLowerCase())
      : undefined;
    const categoryId = matchedCategory ? matchedCategory.id : 'uncategorized';

    const merchant = get('merchant', true) || null;
    const note = get('note', true) || null;
    const tagsRaw = get('tags');
    const tags = tagsRaw
      ? splitTags(tagsRaw)
          .map((t) => t.trim())
          .filter((t) => t.length > 0)
      : [];

    const rawSource = get('source').toLowerCase();
    const source: Source = VALID_SOURCES.has(rawSource as Source)
      ? (rawSource as Source)
      : 'manual';

    const rawStatus = get('status').toLowerCase();
    const status: ExpenseStatus = VALID_STATUSES.has(rawStatus as ExpenseStatus)
      ? (rawStatus as ExpenseStatus)
      : 'confirmed';

    result.valid.push({
      amount,
      type,
      categoryId,
      merchant,
      paymentMethod,
      note,
      tags,
      date,
      time,
      source,
      status,
      recurringId: null,
    });
  }

  return result;
}
