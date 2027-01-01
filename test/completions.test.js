'use strict';

const assert = require('node:assert/strict');
const { KEYWORDS, TYPES, contextAt, invalidate } = require('../src/completions');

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

for (const word of ['async', 'await', 'match', 'trait', 'impl', 'self']) assert(KEYWORDS.includes(word));
for (const type of ['isize', 'usize']) assert(TYPES.includes(type));
assert.deepEqual(atCaret('Vec<i64>.ze|'), { kind: 'member', receiver: 'Vec' });
assert.equal(atCaret('`plain prin|`'), null);
assert.equal(atCaret('`escaped \\` prin|`'), null);
assert.equal(atCaret('`escaped \\${prin|}`'), null);
assert.equal(atCaret('`first\n@target("lin|'), null);
assert.equal(atCaret('`first\n// literal\n${prin|}`').kind, 'global');
assert.equal(atCaret('`${"prin|"}`'), null);
assert.equal(atCaret('`${match (x) { 1 => "}", _ => prin| }}`').kind, 'global');
assert.equal(atCaret('`${match (x) { 1 => "}", _ => 2 }} prin|`'), null);
assert.equal(atCaret('`${// }\nprin|}`').kind, 'global');
assert.equal(atCaret('`${/* }\nprin| */ }`'), null);
assert.equal(atCaret('`${/* }\n*/ prin|}`').kind, 'global');
assert.deepEqual(atCaret('`nested ${`inner ${io.op|}`}`'), { kind: 'member', receiver: 'io' });
assert.equal(atCaret('`nested ${`inner`} text|`'), null);
assert.equal(atCaret('`finished`; prin|').kind, 'global');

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
lines[0] = 'const s = `first';
lines[1] = 'second';
invalidate({ document: doc, contentChanges: [edit(0)] });
assert.equal(contextAt(doc, pos), null);
lines[1] = '${';
invalidate({ document: doc, contentChanges: [edit(1)] });
assert.equal(contextAt(doc, pos).kind, 'global');
lines[1] = 'second';
invalidate({ document: doc, contentChanges: [edit(1)] });
assert.equal(contextAt(doc, pos), null);
console.log('PASS completion contexts, UTF-16 ranges, templates, interpolation and block comment edits');
