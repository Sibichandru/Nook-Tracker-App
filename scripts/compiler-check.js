// Fails if React Compiler skips a hot component (in-memory run, writes nothing).
const path = require('path');
const fs = require('fs');
const root = path.join(__dirname, '..');
const babel = require('@babel/core');
const compiler = require('babel-plugin-react-compiler');
const files = [
  'app/(app)/dashboard.tsx', 'app/(app)/search.tsx', 'components/addTxn/AddTxnSheet.tsx',
  'components/dashboard/PendingRow.tsx', 'components/dashboard/TxnRow.tsx',
  'components/dashboard/TransactionsPane.tsx', 'lib/useBusy.ts',
  'components/dashboard/PendingTray.tsx', 'lib/auth-context.tsx',
];
let bad = 0;
for (const rel of files) {
  const abs = path.join(root, rel);
  const events = [];
  const logger = { logEvent: (_f, ev) => events.push(ev) };
  babel.transformSync(fs.readFileSync(abs, 'utf8'), {
    filename: abs, babelrc: false, configFile: false, code: false,
    plugins: [
      ['@babel/plugin-syntax-typescript', { isTSX: true }],
      [compiler, { target: '19', panicThreshold: 'none', logger }],
    ],
  });
  // No success event at all means the check saw nothing (plugin API changed?): fail.
  if (!events.some((ev) => ev.kind === 'CompileSuccess')) {
    console.error(`NOT CHECKED ${rel}: the compiler reported no compiled component`);
    bad++;
  }
  for (const ev of events) {
    if (ev.kind === 'CompileSuccess') continue;
    const d = ev.detail || {};
    const reason = String(d.reason || (d.options && d.options.reason) || ev.reason || ev.kind).split('\n')[0];
    console.error(`SKIPPED ${rel}:${ev.fnLoc?.start?.line ?? '?'} ${reason}`);
    bad++;
  }
}
if (bad) process.exit(1);
console.log(`React Compiler compiles all of ${files.length} files`);
