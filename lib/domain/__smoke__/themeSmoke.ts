/**
 * Smoke tests for theme colour contrast (WCAG 2.x) and withAlpha.
 *
 * Run: `node --experimental-strip-types lib/domain/__smoke__/themeSmoke.ts`
 *
 * A failure means a palette or accent edit made some text or control
 * unreadable in light or dark mode.
 */

import { strict as assert } from 'node:assert';

import {
  accentFor,
  ACCENTS,
  CATEGORY_COLORS,
  THEME,
  withAlpha,
} from '../../../constants/theme.ts';

const checks: { name: string; run: () => void }[] = [];
const check = (name: string, run: () => void) => checks.push({ name, run });

function luminance(hex: string): number {
  const h = hex.slice(1);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const atLeast = (fg: string, bg: string, min: number) => {
  const r = contrast(fg, bg);
  assert.ok(r >= min, `${fg} on ${bg} is ${r.toFixed(2)}:1, needs ${min}:1`);
};

const schemes = ['light', 'dark'] as const;
const accentKeys = Object.keys(ACCENTS) as (keyof typeof ACCENTS)[];

check('contrast() matches the WCAG reference points', () => {
  assert.equal(contrast('#000000', '#FFFFFF').toFixed(1), '21.0');
  assert.equal(contrast('#777777', '#777777'), 1);
});

check('withAlpha appends a hex alpha to #RGB and #RRGGBB', () => {
  assert.equal(withAlpha('#0F9D8C', 0.13), '#0F9D8C21');
  assert.equal(withAlpha('#abc', 1), '#aabbccff');
  assert.equal(withAlpha('#abc', 0), '#aabbcc00');
  assert.equal(withAlpha('#0F9D8C', 2), '#0F9D8Cff');
  assert.equal(withAlpha('red', 0.5), 'red');
});

for (const scheme of schemes) {
  const p = THEME[scheme];
  for (const key of accentKeys) {
    const a = accentFor(key, scheme);
    check(`${scheme} ${key}: text on the accent fill ≥ 4.5`, () =>
      atLeast(a.onFill, a.fill, 4.5),
    );
    check(`${scheme} ${key}: accent fill on surface ≥ 3`, () =>
      atLeast(a.fill, p.surface, 3),
    );
    check(`${scheme} ${key}: accent ink on bg and surface ≥ 4.5`, () => {
      atLeast(a.ink, p.bg, 4.5);
      atLeast(a.ink, p.surface, 4.5);
    });
  }
  check(`${scheme}: inkSoft on bg and surface ≥ 4.5`, () => {
    atLeast(p.inkSoft, p.bg, 4.5);
    atLeast(p.inkSoft, p.surface, 4.5);
  });
  check(`${scheme}: positive on bg and surface ≥ 4.5`, () => {
    atLeast(p.positive, p.bg, 4.5);
    atLeast(p.positive, p.surface, 4.5);
  });
  check(`${scheme}: onNegative on negative ≥ 4.5`, () =>
    atLeast(p.onNegative, p.negative, 4.5),
  );
  check(`${scheme}: toggle off track (inkSoft) on surface ≥ 3`, () =>
    atLeast(p.inkSoft, p.surface, 3),
  );
}

check('dark accent soft is a dim tint, not a light pastel', () => {
  for (const key of accentKeys) {
    const soft = accentFor(key, 'dark').soft;
    assert.ok(
      contrast(soft, THEME.dark.surface) < 2,
      `${key} soft ${soft} glares on the dark card`,
    );
  }
});

check('CATEGORY_COLORS are ten distinct #RRGGBB colours', () => {
  assert.equal(new Set(CATEGORY_COLORS).size, 10);
  for (const c of CATEGORY_COLORS) assert.match(c, /^#[0-9A-F]{6}$/i);
});

let failed = 0;
for (const c of checks) {
  try {
    c.run();
    console.log(`✓ ${c.name}`);
  } catch (e) {
    failed += 1;
    console.error(`✗ ${c.name} — ${e instanceof Error ? e.message : String(e)}`);
  }
}

if (failed > 0) {
  console.error(`\n${failed} of ${checks.length} theme check(s) failed`);
  process.exit(1);
}
