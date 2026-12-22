/** Comma-separated tag text -> trimmed, non-empty tags. */
export function parseTags(text: string): string[] {
  return text
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
}
