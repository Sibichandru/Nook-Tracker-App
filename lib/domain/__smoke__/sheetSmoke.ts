import assert from 'node:assert/strict';

import { parseTags } from '../../../components/addTxn/parseTags.ts';

assert.deepEqual(parseTags(''), []);
assert.deepEqual(parseTags('work'), ['work']);
assert.deepEqual(parseTags(' work , lunch,, '), ['work', 'lunch']);
assert.deepEqual(parseTags('work,'), ['work']);
console.log('sheetSmoke: ok');
