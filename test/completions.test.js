'use strict';

const assert = require('node:assert/strict');
const { contextAt, invalidate } = require('../src/completions');

function buffer(lines) {
  return { lineAt: line => ({ text: lines[line] }) };
}

// The marker represents the caret. Editor positions count UTF-16 code units.
function atCaret(source) {
  const [before, after] = source.split('|');
  const lines = before.split('\n');
  const line = lines.length - 1;
  const character = lines[line].length;
  lines[line] += after;
  return contextAt(buffer(lines), { line, character });
}

assert.deepEqual(atCaret('@|'), { kind: 'directive', start: 1, end: 1, hasArgs: false });
assert.deepEqual(atCaret('  @tar|get ("linux-kernel")'), {
  kind: 'directive', start: 3, end: 9, hasArgs: true,
});
assert.deepEqual(atCaret('@target("linux-k|ernel")'), { kind: 'target', start: 9, end: 21 });
assert.deepEqual(atCaret('@target("linux-kernel-|c")'), { kind: 'target', start: 9, end: 23 });
assert.deepEqual(atCaret('@target("|")'), { kind: 'target', start: 9, end: 9 });
const prefix = 'const text = "แสง 🌙"; ';
assert.deepEqual(atCaret(prefix + 'prin|tln(value)'), {
  kind: 'global', start: prefix.length, end: prefix.length + 7, hasArgs: true,
});
assert.deepEqual(atCaret('socket.rec|'), { kind: 'member', receiver: 'socket' });

for (const text of ['// prin|', '/* \n@tar|', '/*\n@target("linux-|', '"socket.rec|',
  '"escaped \\" prin|', 'a@tar|', '42|']) {
  assert.equal(atCaret(text), null, text);
}
assert.equal(atCaret('const s = "/*"; // /*\nprin|').kind, 'global');
assert.equal(atCaret('/*\n*/ prin|').kind, 'global');

// Edits above the cursor can add or remove a block comment. A second document
// with the same line numbers must keep its own comment state.
const lines = ['/*', 'note', 'prin'];
const doc = buffer(lines);
const other = buffer(['', '', 'prin']);
const pos = { line: 2, character: 4 };
assert.equal(contextAt(doc, pos), null);
assert.equal(contextAt(other, pos).kind, 'global');
const edit = line => ({ range: { start: { line } } });
lines[0] = '//';
lines[1] = '// note';
invalidate({ document: doc, contentChanges: [edit(1), edit(0)] });
assert.equal(contextAt(doc, pos).kind, 'global');
lines[1] = '/*';
invalidate({ document: doc, contentChanges: [edit(1)] });
assert.equal(contextAt(doc, pos), null);
assert.equal(contextAt(other, pos).kind, 'global');
console.log('PASS completion contexts, UTF-16 ranges and block comment edits');
