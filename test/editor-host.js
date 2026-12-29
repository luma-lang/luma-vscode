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

  const doc = await vscode.workspace.openTextDocument({
    language: 'luma',
    content: 'import * as socket from "net";\nconst message = "แสง 🌙"; socket.rec',
  });
  const editor = await vscode.window.showTextDocument(doc);
  const last = doc.lineAt(doc.lineCount - 1);
  const result = await vscode.commands.executeCommand('vscode.executeCompletionItemProvider', doc.uri, last.range.end);
  const choices = result.items.map(item => item.label);
  assert(choices.includes('recvBytes') && choices.includes('waitReadable'));
  assert(!choices.includes('readFile'));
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
