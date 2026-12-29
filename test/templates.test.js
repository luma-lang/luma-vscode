'use strict';

const assert = require('assert');
const cp = require('child_process');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { once } = require('events');
const { setTimeout: delay } = require('timers/promises');

const root = path.resolve(__dirname, '..');
const manifest = require('../package.json');
const language = manifest.contributes.languages.find(({ id }) => id === 'luma');
assert(language.extensions.includes('.lm'));
for (const icon of [manifest.icon, language.icon.light, language.icon.dark]) {
  assert(fs.statSync(path.join(root, icon)).size > 0);
}
assert(manifest.contributes.commands.some(c => c.command === 'luma.newFile'));

const compiler = process.env.LUMA || path.join(root, '..', 'luma', 'build', 'luma');
const http = path.join(root, '..', 'luma-library', 'network', 'http');
const template = name => path.join(root, 'templates', name + '.lm');

async function testServer(dir) {
  cp.execFileSync(compiler, ['new', 'demo'], { cwd: dir, timeout: 15000 });
  const project = path.join(dir, 'demo');
  const run = (...args) => cp.execFileSync(compiler, args, { cwd: project, timeout: 15000 });
  run('install', '--path', http);
  const source = fs.readFileSync(template('http'), 'utf8');
  const probe = net.createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const port = probe.address().port;
  probe.close();
  await once(probe, 'close');
  fs.writeFileSync(path.join(project, 'src', 'main.lm'), source.replace('serve(8080,', 'serve(' + port + ','));
  const server = path.join(dir, 'server');
  run('build', 'src/main.lm', '-o', server);
  const proc = cp.spawn(server, [], { cwd: project, stdio: 'inherit' });
  const exit = once(proc, 'exit');
  try {
    const base = 'http://127.0.0.1:' + port;
    for (let attempt = 0; ; attempt++) {
      assert.strictEqual(proc.exitCode, null, 'server exited before serving a request');
      try {
        const res = await fetch(base + '/health', { signal: AbortSignal.timeout(3000) });
        assert.strictEqual(res.status, 200);
        assert.deepStrictEqual(await res.json(), { ok: true });
        break;
      } catch (err) {
        if (err.cause?.code !== 'ECONNREFUSED' || attempt >= 50) throw err;
        await delay(20);
      }
    }
    const missing = await fetch(base + '/missing', { signal: AbortSignal.timeout(3000) });
    assert.strictEqual(missing.status, 404);
    console.log('Local HTTP starter served JSON and a 404.');
  } finally {
    proc.kill();
    await exit;
  }
}

async function main() {
  if (!fs.existsSync(compiler)) {
    console.log('Skipping starter programs. Set LUMA to an absolute compiler path.');
    return;
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'luma-edit-'));
  try {
    const run = (...args) => cp.execFileSync(compiler, args, { cwd: dir, encoding: 'utf8', timeout: 15000 });
    run('fmt', '--check', template('script'), template('tests'), template('http'));
    assert.strictEqual(run(template('script')), 'Hello, Luma!\n');
    assert.strictEqual(run(template('script'), 'แสง'), 'Hello, แสง!\n');
    assert.strictEqual(run(template('tests')), '42\n');
    assert.match(run('test', template('tests')), /2 passed; 0 failed/);
    console.log('Script and two unit tests passed.');
    if (fs.existsSync(http)) await testServer(dir);
    else console.log('Skipping HTTP starter. Check out a sibling luma-library directory to enable it.');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
