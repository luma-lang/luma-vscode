'use strict';

const assert = require('assert');
const vscode = require('vscode');

async function pickTemplate(action) {
  const pick = vscode.commands.executeCommand('luma.newFile');
  // Activation may still be in progress on the first request.
  const timer = setInterval(() => vscode.commands.executeCommand(action), 250);
  let timeout;
  const deadline = new Promise((_, reject) => {
    timeout = setTimeout(() => reject(new Error('Template picker timed out')), 10000);
  });
  try {
    await Promise.race([pick, deadline]);
  } finally {
    clearTimeout(timeout);
    clearInterval(timer);
  }
}

async function checkNames() {
  const prefix = 'const text = "แสง 🌙"; ';
  const doc = await vscode.workspace.openTextDocument({
    language: 'luma',
    content: ['@tar', '@tar("linux-kernel")', '@target("linux-k")', prefix + 'prin',
      'printl(value)', '/*', 'prin'].join('\n'),
  });
  const editor = await vscode.window.showTextDocument(doc);
  async function suggestions(line, character = doc.lineAt(line).text.length) {
    const result = await vscode.commands.executeCommand('vscode.executeCompletionItemProvider',
      doc.uri, new vscode.Position(line, character));
    // Word suggestions from other open documents must not satisfy these checks.
    return result.items.filter(item => item.kind !== vscode.CompletionItemKind.Text);
  }
  async function insert(item, replaced) {
    const range = item.range.replacing || item.range;
    assert.strictEqual(doc.getText(range), replaced);
    if (item.insertText instanceof vscode.SnippetString) {
      assert(await editor.insertSnippet(item.insertText, range));
      await vscode.commands.executeCommand('leaveSnippet');
    } else {
      assert(await editor.edit(edit => edit.replace(range, item.insertText || item.label)));
    }
  }

  const directives = await suggestions(0);
  const version = directives.find(item => item.label === '@luma');
  assert(version.insertText.value.includes('0.11.0'));
  const directive = directives.find(item => item.label === '@target');
  assert.strictEqual(directive.filterText, 'target');
  assert.match(directive.insertText.value, /linux-kernel,linux-kernel-c,/);
  await insert(directive, 'tar');
  assert.strictEqual(doc.lineAt(0).text, '@target("x86_64")');
  const existing = (await suggestions(1, 4)).find(item => item.label === '@target');
  await insert(existing, 'tar');
  assert.strictEqual(doc.lineAt(1).text, '@target("linux-kernel")');
  const targets = await suggestions(2, '@target("linux-k'.length);
  assert(targets.some(item => item.label === 'windows-arm64'));
  assert(targets.some(item => item.label === 'linux-kernel-c'));
  await insert(targets.find(item => item.label === 'linux-kernel'), 'linux-k');
  assert.strictEqual(doc.lineAt(2).text, '@target("linux-kernel")');

  const names = await suggestions(3);
  for (const name of ['async', 'await', 'match', 'trait', 'isize', 'usize']) {
    assert(names.some(entry => entry.label === name && entry.documentation), name);
  }
  for (const name of ['print', 'println']) {
    const item = names.find(entry => entry.label === name);
    assert.strictEqual(item.kind, vscode.CompletionItemKind.Function);
    assert.strictEqual(item.insertText.value, name + '(${1:value})');
  }
  await insert(names.find(item => item.label === 'println'), 'prin');
  assert.strictEqual(doc.lineAt(3).text, prefix + 'println(value)');
  const hover = await vscode.commands.executeCommand('vscode.executeHoverProvider',
    doc.uri, new vscode.Position(3, prefix.length + 1));
  assert(hover.some(h => h.contents.some(md => md.value.includes('println(value)'))));
  await insert((await suggestions(4, 6)).find(item => item.label === 'println'), 'printl');
  assert.strictEqual(doc.lineAt(4).text, 'println(value)');

  assert(!(await suggestions(6)).some(item => item.label === 'println'));
  await editor.edit(edit => edit.replace(doc.lineAt(5).range, '//'));
  assert((await suggestions(6)).some(item => item.label === 'println'));
}

async function checkModules() {
  const doc = await vscode.workspace.openTextDocument({
    language: 'luma',
    content: [
      'import * as io from "std/fs";',
      'import * as sys from "std/os";',
      'import * as workers from "sync";',
      'import * as m from "luma/math";',
      'const label = `plain println',
      'import * as io from "net";',
      '${io.openRead("sample")} text`;',
      'sys.', 'workers.', 'm.', 'Vec<u8>.', 'usize.',
    ].join('\n'),
  });
  await vscode.window.showTextDocument(doc);
  async function choices(line, character = doc.lineAt(line).text.length) {
    const result = await vscode.commands.executeCommand('vscode.executeCompletionItemProvider',
      doc.uri, new vscode.Position(line, character));
    return result.items.filter(item => item.kind !== vscode.CompletionItemKind.Text).map(item => item.label);
  }
  async function hover(line, character, text) {
    const result = await vscode.commands.executeCommand('vscode.executeHoverProvider',
      doc.uri, new vscode.Position(line, character));
    return result.some(item => item.contents.some(md => md.value.includes(text)));
  }
  assert(!(await choices(4)).includes('println'));
  assert(!(await hover(4, 23, 'println(value)')));
  const methods = await choices(6, '${io.'.length);
  for (const name of ['openRead', 'openWrite', 'openAppend', 'read', 'write', 'close']) {
    assert(methods.includes(name), name);
  }
  assert(!methods.includes('recvBytes'));
  assert(await hover(6, '${io.op'.length, 'openRead(path: str): i64'));
  assert((await choices(7)).includes('argc'));
  const sync = await choices(8);
  for (const name of ['spawn', 'join', 'atomicCas', 'mutexUnlock', 'chanRecv']) assert(sync.includes(name), name);
  assert((await choices(9)).includes('sqrt'));
  assert((await choices(10)).includes('zeroed'));
  assert((await choices(11)).includes('MAX'));
}

async function run() {
  const original = await vscode.workspace.openTextDocument({ language: 'plaintext', content: 'Keep this document.' });
  await vscode.window.showTextDocument(original);
  await pickTemplate('workbench.action.closeQuickOpen');
  assert.strictEqual(vscode.window.activeTextEditor.document, original);
  await pickTemplate('workbench.action.acceptSelectedQuickOpenItem');
  const created = vscode.window.activeTextEditor.document;
  assert(created.isUntitled);
  assert.strictEqual(created.languageId, 'luma');
  assert.match(created.getText(), /os\.arg\(1\)/);
  assert.strictEqual(original.getText(), 'Keep this document.');

  await checkNames();
  await checkModules();

  const doc = await vscode.workspace.openTextDocument({
    language: 'luma',
    content: 'import * as socket from "net";\nconst message = "แสง 🌙"; socket.rec',
  });
  const editor = await vscode.window.showTextDocument(doc);
  const last = doc.lineAt(doc.lineCount - 1);
  const result = await vscode.commands.executeCommand('vscode.executeCompletionItemProvider', doc.uri, last.range.end);
  const choices = result.items.map(item => item.label);
  for (const name of ['recvBytes', 'waitReadable', 'sendBytes', 'tcpListenReuse', 'udpRecvFrom6']) {
    assert(choices.includes(name), name);
  }
  assert(!choices.includes('readFile') && !choices.includes('println'));
  const cursor = last.range.end;
  await editor.edit(edit => edit.insert(cursor, 'vBytes'));
  const hover = await vscode.commands.executeCommand('vscode.executeHoverProvider', doc.uri, cursor);
  assert(hover.some(h => h.contents.some(md => md.value.includes('recvBytes(fd:'))));
  await editor.edit(edit => edit.replace(doc.lineAt(0).range, 'import * as socket from "fs";'));
  const changed = await vscode.commands.executeCommand('vscode.executeCompletionItemProvider', doc.uri, cursor);
  assert(changed.items.some(item => item.label === 'readFile'));
  assert(!changed.items.some(item => item.label === 'recvBytes'));
  console.log('PASS editor completions, hover, edits, template picker, cancellation and unsaved documents');
}

module.exports = { run };
