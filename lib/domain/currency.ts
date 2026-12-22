const INR = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/**
 * INR formatter with optional compact (lakh/crore) grouping. Ported from the
 * Paisa design's tokens.jsx — keep this byte-equivalent so screens that match
 * the design exactly render the right strings.
 */
export function formatINR(
  n: number,
  opts: { compact?: boolean } = {},
): string {
  const { compact = false } = opts;
  const abs = Math.abs(n);
  if (compact) {
    if (abs >= 10000000) {
      return '₹' + (n / 10000000).toFixed(1).replace(/\.0$/, '') + 'Cr';
    }
    if (abs >= 100000) {
      return '₹' + (n / 100000).toFixed(1).replace(/\.0$/, '') + 'L';
    }
    if (abs >= 1000) {
      return '₹' + (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    }
  }
  return '₹' + INR.format(n);
}

/**
 * Cleans raw amount-field text: digits and one dot only, at most 8 integer
 * digits and 2 decimals. Keeps a trailing '.' so the user can keep typing.
 */
export function sanitizeAmountText(s: string): string {
  const cleaned = s.replace(/[^0-9.]/g, '');
  const dot = cleaned.indexOf('.');
  if (dot === -1) return cleaned.slice(0, 8);
  const int = cleaned.slice(0, dot).slice(0, 8);
  const dec = cleaned.slice(dot + 1).replace(/\./g, '').slice(0, 2);
  return `${int}.${dec}`;
}
