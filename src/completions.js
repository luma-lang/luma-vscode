'use strict';

const TARGETS = [
  'x86_64', 'linux-kernel', 'linux-kernel-c', 'linux-arm64', 'linux-arm32', 'linux-x86',
  'macos-arm64', 'macos-x86_64', 'windows-x86_64', 'windows-x86',
  'windows-arm64', 'windows-arm32', 'riscv64', 'riscv32', 'arm-cortex-m',
  'pico', 'uefi', 'uefi-arm64', 'mbr', 'obj',
];

const DIRECTIVES = ['target', 'singleCore', 'packed', 'test', 'luma'];
const FUNCTIONS = {
  print: ['value'], println: ['value'], assert: ['condition'], panic: ['message'],
  ok: ['value'], err: ['error'], toString: ['value'], strEq: ['left', 'right'],
  asm: ['"instruction"'], inb: ['port'], outb: ['port', 'value'],
  addrOf: ['variable'], fnPtr: ['functionName'],
  memRead: ['address'], memWrite: ['address', 'value'],
  memRead8: ['address'], memWrite8: ['address', 'value'],
  memRead16: ['address'], memWrite16: ['address', 'value'],
  memRead32: ['address'], memWrite32: ['address', 'value'],
};
const KEYWORDS = [
  'const', 'let', 'mut', 'readonly', 'function', 'fn', 'struct', 'enum', 'trait', 'impl', 'self',
  'if', 'else', 'for', 'of', 'while', 'switch', 'match', 'case', 'default', 'break',
  'continue', 'return', 'try', 'catch', 'unsafe', 'import', 'from', 'as',
  'export', 'extern', 'async', 'await', 'true', 'false', 'null',
];
const TYPES = [
  'i8', 'i16', 'i32', 'i64', 'u8', 'u16', 'u32', 'u64', 'isize', 'usize', 'f32', 'f64',
  'bool', 'str', 'ptr', 'void', 'Vec', 'Map', 'Set', 'StringBuilder', 'Result',
];

// Each line starts with an immutable stack of open delimiters. A template
// can contain an interpolation with nested braces and more templates.
const lineStates = new WeakMap();

function invalidate({ document, contentChanges }) {
  const states = lineStates.get(document);
  if (!states) return;
  for (const change of contentChanges) {
    states.length = Math.min(states.length, change.range.start.line + 1);
  }
}

function scan(text, state, wholeLine = false) {
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const top = state.at(-1);
    if (top === '*') {
      if (c === '*' && text[i + 1] === '/') { state = state.slice(0, -1); i++; }
    } else if (top === '"' || top === '`') {
      if (c === '\\') i++;
      else if (c === top) state = state.slice(0, -1);
      else if (top === '`' && c === '$' && text[i + 1] === '{') { state += '{'; i++; }
    } else if (c === '/' && text[i + 1] === '/') {
      return wholeLine ? state : state + '/';
    } else if (c === '/' && text[i + 1] === '*') {
      state += '*';
      i++;
    } else if (c === '"' || c === '`') state += c;
    else if (top === '{' && c === '{') state += '{';
    else if (top === '{' && c === '}') state = state.slice(0, -1);
  }
  // An unfinished double-quoted string only affects its own line.
  return wholeLine && state.endsWith('"') ? state.slice(0, -1) : state;
}

function lineState(document, line) {
  let states = lineStates.get(document);
  if (!states) {
    states = [''];
    lineStates.set(document, states);
  }
  for (let i = states.length - 1; i < line; i++) {
    states.push(scan(document.lineAt(i).text, states[i], true));
  }
  return states[line];
}

function inCode(document, { line, character }) {
  const state = scan(document.lineAt(line).text.slice(0, character), lineState(document, line));
  return !state || state.endsWith('{');
}

function contextAt(document, position) {
  const { line, character } = position;
  const text = document.lineAt(line).text;
  const prefix = text.slice(0, character);
  const target = prefix.match(/^\s*@target\s*\(\s*"([\w-]*)$/);
  if (target && !lineState(document, line)) {
    const start = character - target[1].length;
    return { kind: 'target', start, end: start + text.slice(start).match(/^[\w-]*/)[0].length };
  }
  if (!inCode(document, position)) return null;

  const member = prefix.match(/\b([A-Za-z_]\w*)\.\s*\w*$/) ||
    prefix.match(/\b(Vec|Map|Set)\s*<[^;<>]+>\.\s*\w*$/);
  if (member) return { kind: 'member', receiver: member[1] };
  const word = prefix.match(/\w*$/)[0];
  const start = character - word.length;
  const before = prefix.slice(0, start);
  const directive = /^\s*@$/.test(before);
  if (!directive && (/[.@]\s*$/.test(before) || /^\d/.test(word))) return null;
  const end = character + text.slice(character).match(/^\w*/)[0].length;
  return { kind: directive ? 'directive' : 'global', start, end, hasArgs: /^\s*\(/.test(text.slice(end)) };
}

module.exports = { TARGETS, DIRECTIVES, FUNCTIONS, KEYWORDS, TYPES, contextAt, inCode, invalidate };
