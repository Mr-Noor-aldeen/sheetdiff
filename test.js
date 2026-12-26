/* Run with: node test.js */
const assert = require('assert');
const S = require('./core.js');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('ok   ' + name);
  } catch (err) {
    console.error('FAIL ' + name);
    console.error('     ' + err.message);
    process.exitCode = 1;
  }
}

const lastMonth = [
  ['sku', 'price', 'stock'],
  ['A-1', '10.00', '4'],
  ['A-2', '12.50', '0'],
  ['A-3', '9.99', '7']
];

const thisMonth = [
  ['sku', 'price', 'stock'],
  ['A-1', '10.00', '6'],
  ['A-3', '9.99', '7'],
  ['A-4', '5.00', '2']
];

test('finds a row that appeared', () => {
  const result = S.diff(lastMonth, thisMonth, { leftKey: 0, rightKey: 0 });
  assert.strictEqual(result.added.length, 1);
  assert.strictEqual(result.added[0].key, 'a-4');
});

test('finds a row that disappeared', () => {
  const result = S.diff(lastMonth, thisMonth, { leftKey: 0, rightKey: 0 });
  assert.strictEqual(result.removed.length, 1);
  assert.strictEqual(result.removed[0].key, 'a-2');
});

test('finds the cell that changed', () => {
  const result = S.diff(lastMonth, thisMonth, { leftKey: 0, rightKey: 0 });
  assert.strictEqual(result.changed.length, 1);
  assert.strictEqual(result.changed[0].column, 'stock');
  assert.strictEqual(result.changed[0].before, '4');
  assert.strictEqual(result.changed[0].after, '6');
});

test('counts the rows that did not change', () => {
  const result = S.diff(lastMonth, thisMonth, { leftKey: 0, rightKey: 0 });
  assert.strictEqual(result.unchanged, 1);
});

test('matches keys regardless of case and spaces by default', () => {
  const left = [['sku', 'price'], ['A-1', '10']];
  const right = [['sku', 'price'], [' a-1 ', '10']];
  const result = S.diff(left, right, { leftKey: 0, rightKey: 0 });
  assert.strictEqual(result.added.length, 0);
  assert.strictEqual(result.removed.length, 0);
  assert.strictEqual(result.unchanged, 1);
});

test('can be told to respect case', () => {
  const left = [['sku'], ['A-1']];
  const right = [['sku'], ['a-1']];
  const result = S.diff(left, right, { leftKey: 0, rightKey: 0, ignoreCase: false });
  assert.strictEqual(result.added.length, 1);
  assert.strictEqual(result.removed.length, 1);
});

test('only compares the columns it is given', () => {
  const result = S.diff(lastMonth, thisMonth, { leftKey: 0, rightKey: 0, compare: [2] });
  assert.strictEqual(result.changed.length, 1);
  assert.strictEqual(result.changed[0].column, 'stock');
});

test('does not report a change in a column the files do not share', () => {
  const left = [['sku', 'note'], ['A-1', 'x']];
  const right = [['sku', 'other'], ['A-1', 'y']];
  const result = S.diff(left, right, { leftKey: 0, rightKey: 0 });
  assert.strictEqual(result.changed.length, 0);
});

test('reports a duplicate key in either file', () => {
  const left = [['sku'], ['A-1'], ['A-1']];
  const right = [['sku'], ['A-1']];
  const result = S.diff(left, right, { leftKey: 0, rightKey: 0 });
  assert.deepStrictEqual(result.duplicatesLeft, ['a-1']);
});

test('ignores rows with an empty key', () => {
  const left = [['sku'], ['']];
  const right = [['sku'], ['A-1']];
  const result = S.diff(left, right, { leftKey: 0, rightKey: 0 });
  assert.strictEqual(result.removed.length, 0);
});

test('builds a change report with one line per change', () => {
  const result = S.diff(lastMonth, thisMonth, { leftKey: 0, rightKey: 0 });
  const rows = S.reportRows(result);
  assert.deepStrictEqual(rows[0], ['change', 'key', 'column', 'before', 'after']);
  assert.strictEqual(rows.length, 4);
  assert.ok(rows.some(r => r[0] === 'added'));
  assert.ok(rows.some(r => r[0] === 'removed'));
  assert.ok(rows.some(r => r[0] === 'changed'));
});

test('handles a file with an extra column on the right', () => {
  const left = [['sku', 'price'], ['A-1', '10']];
  const right = [['sku', 'price', 'note'], ['A-1', '10', 'new']];
  const result = S.diff(left, right, { leftKey: 0, rightKey: 0 });
  assert.strictEqual(result.unchanged, 1);
  assert.strictEqual(result.changed.length, 0);
});

test('normalises a value the way the options ask', () => {
  assert.strictEqual(S.normalize('  A-1 ', {}), 'a-1');
  assert.strictEqual(S.normalize('  A-1 ', { ignoreCase: false }), 'A-1');
});

test('reads a UTF-16 file the way Excel writes one for Arabic', () => {
  const text = '\u0627\u0644\u0627\u0633\u0645';
  const bytes = new Uint8Array(2 + text.length * 2);
  bytes[0] = 0xFF; bytes[1] = 0xFE;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    bytes[2 + i * 2] = code & 0xFF;
    bytes[3 + i * 2] = code >> 8;
  }
  const out = S.decodeBytes(bytes);
  assert.strictEqual(out.encoding, 'utf-16le');
  assert.strictEqual(out.text, text);
});

test('still guesses Windows-1256 for a page of Arabic bytes', () => {
  const out = S.decodeBytes(new Uint8Array([0xE3, 0xCD, 0xE3, 0xCF]));
  assert.strictEqual(out.encoding, 'windows-1256');
  assert.strictEqual(out.text, '\u0645\u062D\u0645\u062F');
});

console.log('\n' + passed + ' checks passed');
