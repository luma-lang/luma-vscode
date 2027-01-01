'use strict';

const vscode = require('vscode');
const cp = require('child_process');
const fs = require('fs');
const path = require('path');
const { parseLumaDiagnostics, resolveFilePath } = require('./diagnostics');
const { TARGETS, DIRECTIVES, FUNCTIONS, KEYWORDS, TYPES, contextAt, inCode, invalidate } = require('./completions');

const TEMPLATES = [
  { label: 'Script', file: 'script.lm', description: 'Read a command-line argument and print a greeting' },
  { label: 'Unit tests', file: 'tests.lm', description: 'Check a small function with two assertions' },
  { label: 'Local HTTP server', file: 'http.lm', description: 'Requires Luma 0.10.11+ and luma install http@0.1.0' },
];

async function newFile() {
  const choice = await vscode.window.showQuickPick(TEMPLATES, { placeHolder: 'Choose a Luma template' });
  if (!choice) return;
  const content = fs.readFileSync(path.join(__dirname, '..', 'templates', choice.file), 'utf8');
  const doc = await vscode.workspace.openTextDocument({ language: 'luma', content });
  await vscode.window.showTextDocument(doc, { preview: false });
}

const HOVER_DOCS = {
  // Types
  i8: '`i8` — 8-bit signed integer (`-128` .. `127`). Checked overflow by default.',
  i16: '`i16` — 16-bit signed integer (`-32768` .. `32767`). Checked overflow by default.',
  i32: '`i32` — 32-bit signed integer. Checked overflow by default.',
  i64: '`i64` — 64-bit signed integer (default integer literal type). Checked overflow by default.',
  u8: '`u8` — 8-bit unsigned integer (`0` .. `255`). Returned by string byte indexing `s[i]`.',
  u16: '`u16` — 16-bit unsigned integer (`0` .. `65535`).',
  u32: '`u32` — 32-bit unsigned integer.',
  u64: '`u64` — 64-bit unsigned integer (`0` .. `18446744073709551615`).',
  isize: '`isize` — Alias for the signed 64-bit type `i64`.',
  usize: '`usize` — Alias for the unsigned 64-bit type `u64`.',
  f32: '`f32` — IEEE-754 32-bit floating-point number.',
  f64: '`f64` — IEEE-754 64-bit floating-point number (default float literal type).',
  bool: '`bool` — Boolean (`true` or `false`).',
  str: '`str` — Immutable UTF-8 NUL-terminated string with `.len()`, `==`, `+`, `s[i]`, `.slice()`, `.split()`, `.trim()`, `.replace()`, `.toUpper()`, `.toLower()`, `.startsWith()`, `.endsWith()`, `.contains()`, `.indexOf()`.',
  ptr: '`ptr` — 64-bit raw memory/function address for `unsafe` hardware and C/Rust FFI.',
  Vec: '`Vec<T>` — Owned heap-backed growable array with `.push()`, `.pop()`, `.len()`, `.cap()`, `.isEmpty()`, `.clear()`, bounds-checked `v[i]`, slice coercion, and deterministic zero-GC auto-drop.',
  Map: '`Map<K, V>` — Owned zero-GC hash map with `.set(k, v)`, `.get(k): V?`, `.has(k)`, `.remove(k)`, `.len()`, `.isEmpty()`, `.clear()`, and deterministic auto-drop.',
  Set: '`Set<T>` — Owned zero-GC hash set with `.add(v)`, `.has(v)`, `.remove(v)`, `.len()`, `.isEmpty()`, `.clear()`, and deterministic auto-drop.',
  StringBuilder: '`StringBuilder` — Owned mutable UTF-8 string builder with `.append()`, `.appendByte()`, `.appendInt()`, `.len()`, `.isEmpty()`, `.clear()`, `.toString()`, and deterministic auto-drop.',
  Result: '`Result<T, E>` — Tagged result constructed with `ok(v)` or `err(e)`. Supports exhaustive `switch`, `?` propagation, and `try { ... } catch (e) { ... }`.',
  // Keywords & directives
  print: '`print(value)` writes a value without a trailing newline.',
  println: '`println(value)` writes a value followed by a newline.',
  const: '`const` — Immutable binding (default safe binding in Luma).',
  let: '`let` — Mutable binding. Reassignment and in-place field/element mutation are allowed.',
  mut: '`mut` — Mutable struct/Vec/Map/Set/StringBuilder parameter modifier (`function f(mut m: Map<str, i64>)`), passing by mutable reference.',
  match: '`match (value) { 1 => a, _ => b }` selects a result expression. The first explicit case sets the result type.',
  async: '`async function` declares a function whose result can be used with `await`.',
  await: '`await task` reads the result of an async call. If a function named `await` is in scope, `await(task)` calls it.',
  trait: '`trait` declares a set of methods that a type can implement.',
  impl: '`impl Type { ... }` defines methods on a type. Use `impl Trait for Type` to implement a trait.',
  self: '`self` is the receiver of an instance method. Use `mut self` to modify its fields.',
  unsafe: '`unsafe` — Explicitly gates raw memory (`memRead`/`memWrite`), inline assembly (`asm`), x86 port I/O (`inb`/`outb`), `addrOf`, `fnPtr`, `extern "C"`, and `unsafe function` calls.',
  asm: '`asm(insns: str): void` (`unsafe`) — Emits native hardware instructions directly for x86_64/linux-kernel (`cli`, `hlt`, `mfence`, `.byte 0xNN`), ARM64 (`wfi`, `dsb sy`, `isb`), RISC-V (`fence`, `wfi`, `ebreak`), and ARM Cortex-M (`dsb`, `isb`, `cpsid i`).',
  panic: '`panic(msg: str)` — Prints `error: panic: <msg>` to stderr and exits with code `101` (or `ud2` on `linux-kernel`).',
  assert: '`assert(cond: bool [, msg: str])` — Panics with exit code `101` if `cond` is false. Used inside `@test` functions and runtime invariants.',
  inb: '`inb(port: u16): u8` (`unsafe`, x86/x86_64 only) — Reads 1 byte from an x86 hardware I/O port (`in al, dx`).',
  outb: '`outb(port: u16, val: u8): void` (`unsafe`, x86/x86_64 only) — Writes 1 byte to an x86 hardware I/O port (`out dx, al`).',
  addrOf: '`addrOf(lvalue): ptr` (`unsafe`) — Returns the raw memory address of a local variable, struct, struct field, or array element for C/Rust FFI.',
  fnPtr: '`fnPtr(funcName): ptr` (`unsafe`) — Returns the raw code pointer of a defined Luma function for C/GUI callbacks.',
  toString: '`toString(x): str` — Converts integers, floats, bools, or strings to a `str`. Also available as `x.toString()`.',
  '@target': '`@target("...")` selects a compilation target. Choices include ' + TARGETS.map(t => '`' + t + '`').join(', ') + '.',
  '@singleCore': '`@singleCore` — Opts out of default multi-core parallelization for this file.',
  '@packed': '`@packed` — Sets 1-byte alignment (zero padding) on the following `struct` for hardware registers and network protocols.',
  '@test': '`@test` — Marks a zero-argument function as a unit test discovered and executed in isolation by `luma test`.',
  '@luma': '`@luma("0.11.0")` sets the minimum compiler version.',
};

const MODULE_COMPLETIONS = {
  fs: [
    ['openRead', 'openRead(path: str): i64', 'Open a file for reading. Returns a handle or negative errno.'],
    ['openWrite', 'openWrite(path: str): i64', 'Create or truncate a file for writing. Returns a handle or negative errno.'],
    ['openAppend', 'openAppend(path: str): i64', 'Open a file for appending. Returns a handle or negative errno.'],
    ['read', 'read(fd: i64, buf: u8[], offset: i64, count: i64): i64', 'Read into a mutable buffer at offset. Returns a byte count, zero at EOF or negative errno.'],
    ['write', 'write(fd: i64, buf: readonly u8[], offset: i64, count: i64): i64', 'Write from the buffer at offset. Returns a byte count or negative errno.'],
    ['close', 'close(fd: i64): i64', 'Close a file handle once, including after a read or write error.'],
    ['readFile', 'readFile(path: str): Result<str, i64>', 'Read a UTF-8 file into a string (zero libc).'],
    ['writeFile', 'writeFile(path: str, data: str): Result<i64, i64>', 'Create/truncate and write a UTF-8 file, returning bytes written.'],
    ['readBytes', 'readBytes(path: str, buf: u8[]): i64', 'Read raw binary bytes (NUL-safe) into a mutable u8[] buffer, returning bytes read or -1.'],
    ['writeBytes', 'writeBytes(path: str, buf: readonly u8[], len: i64): i64', 'Write raw binary bytes (0644) to a file, returning bytes written or -1.'],
    ['writeExec', 'writeExec(path: str, buf: readonly u8[], len: i64): i64', 'Write raw binary bytes with executable permissions (0755 on POSIX), returning bytes written or -1.'],
    ['exists', 'exists(path: str): bool', 'Return true if path exists.'],
    ['remove', 'remove(path: str): Result<i64, i64>', 'Delete a file.'],
    ['readLine', 'readLine(): str?', 'Read one line from stdin (stripping CR/LF), or return null on EOF.'],
    ['mkdir', 'mkdir(path: str): Result<i64, i64>', 'Create a directory (0755 on POSIX).'],
    ['rmdir', 'rmdir(path: str): Result<i64, i64>', 'Remove an empty directory.'],
    ['isDir', 'isDir(path: str): bool', 'Return true if path is a directory.'],
    ['isFile', 'isFile(path: str): bool', 'Return true if path is a regular file.'],
    ['fileSize', 'fileSize(path: str): Result<i64, i64>', 'Return file size in bytes.'],
    ['rename', 'rename(oldPath: str, newPath: str): Result<i64, i64>', 'Rename or move a file/directory.'],
    ['listDir', 'listDir(path: str): Vec<str>', 'List entry names in a directory.'],
  ],
  Vec: [
    ['new', 'new(): Vec<T>', 'Create an empty vector. Set the type in Vec<T>.new() or on the binding.'],
    ['zeroed', 'zeroed(count: i64): Vec<T>', 'Allocate a vector with count zero-initialized elements.'],
  ],
  StringBuilder: [
    ['new', 'new(): StringBuilder', 'Create an empty owned StringBuilder.'],
  ],
  Map: [
    ['new', 'new(): Map<K, V>', 'Create an empty owned Map<K, V> (type inferred from annotation).'],
  ],
  Set: [
    ['new', 'new(): Set<T>', 'Create an empty owned Set<T> (type inferred from annotation).'],
  ],
  os: [
    ['cpuCount', 'cpuCount(): i64', 'Return the CPU count.'],
    ['platform', 'platform(): str', 'Return the operating system name.'],
    ['arch', 'arch(): str', 'Return the processor architecture.'],
    ['tempDir', 'tempDir(): str', 'Return the temporary directory path.'],
    ['kill', 'kill(pid: i64, signal: i64): i64', 'Send a signal to a process.'],
    ['strMark', 'strMark(mark: i64[]): void', 'Save the current string allocation position in a mutable mark buffer.'],
    ['strRewind', 'strRewind(mark: i64[]): void', 'Reclaim strings allocated since a mark. Do not use those strings after rewinding.'],
    ['strAlloc', 'strAlloc(n: i64): ptr', 'Allocate storage for a string.'],
    ['ptrToStr', 'ptrToStr(p: ptr): str', 'Interpret a pointer to NUL-terminated bytes as a string.'],
    ['argc', 'argc(): i64', 'Return the command-line argument count.'],
    ['arg', 'arg(index: i64): str?', 'Return argument at index, or null if out of range.'],
    ['argStr', 'argStr(index: i64): str', 'Return argument at index, or "" if out of range.'],
    ['env', 'env(name: str): str?', 'Read an environment variable, or null if unset.'],
    ['nowMs', 'nowMs(): i64', 'Return current timestamp in milliseconds.'],
    ['exit', 'exit(code: i64): void', 'Terminate the process immediately with exit code.'],
    ['fork', 'fork(): i64', 'Fork before starting threads on 64-bit Linux or macOS. Returns the child PID in the parent, zero in the child, or a negative value on failure.'],
    ['pid', 'pid(): i64', 'Return the current process ID.'],
    ['sleepMs', 'sleepMs(ms: i64): void', 'Sleep for the given number of milliseconds.'],
    ['cwd', 'cwd(): str', 'Return the current working directory path.'],
    ['chdir', 'chdir(path: str): Result<i64, i64>', 'Change the current working directory.'],
    ['exec', 'exec(cmd: str): i64', 'Execute a command synchronously and return its exit code.'],
    ['execOutput', 'execOutput(cmd: str): Result<str, i64>', 'Execute a command and capture its stdout output.'],
  ],
  sync: [
    ['spawn', 'spawn(worker: (i64) => i64, arg: i64): i64', 'Start a worker thread with a named function and one integer argument.'],
    ['join', 'join(handle: i64): i64', 'Wait for the worker and return its result.'],
    ['atomicNew', 'atomicNew(value: i64): i64', 'Create an atomic integer and return its handle.'],
    ['atomicLoad', 'atomicLoad(handle: i64): i64', 'Load the current atomic value.'],
    ['atomicStore', 'atomicStore(handle: i64, value: i64): void', 'Store an integer atomically.'],
    ['atomicAdd', 'atomicAdd(handle: i64, delta: i64): i64', 'Add a signed delta atomically.'],
    ['atomicCas', 'atomicCas(handle: i64, expected: i64, desired: i64): bool', 'Replace the value only if it equals expected.'],
    ['atomicFree', 'atomicFree(handle: i64): void', 'Release an atomic handle after its last use.'],
    ['mutexNew', 'mutexNew(): i64', 'Create a mutex and return its handle.'],
    ['mutexLock', 'mutexLock(handle: i64): void', 'Wait for and acquire the mutex.'],
    ['mutexUnlock', 'mutexUnlock(handle: i64): void', 'Unlock the mutex.'],
    ['mutexFree', 'mutexFree(handle: i64): void', 'Release a mutex after its last use.'],
    ['chanNew', 'chanNew(capacity: i64): i64', 'Create a bounded channel of integers.'],
    ['chanSend', 'chanSend(channel: i64, value: i64): bool', 'Send one value. Returns false for a closed channel.'],
    ['chanRecv', 'chanRecv(channel: i64): i64?', 'Receive one value or null when the channel is closed and empty.'],
    ['chanClose', 'chanClose(channel: i64): void', 'Close a channel to further sends.'],
    ['chanFree', 'chanFree(channel: i64): void', 'Release a channel after its last use.'],
  ],
  math: [
    ...['sqrt', 'abs', 'floor', 'ceil', 'round', 'trunc', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan',
      'exp', 'ln', 'log2', 'log10'].map(name => [name, name + '(x: T): T', 'Accepts f32 or f64 and preserves the input precision.']),
    ...['min', 'max', 'fmod', 'pow'].map(name => [name, name + '(x: T, y: T): T', 'Use two f32 or two f64 arguments.']),
    ['atan2', 'atan2(y: T, x: T): T', 'Return the angle in radians for coordinates (x, y).'],
    ['isNaN', 'isNaN(x: T): bool', 'Test whether a floating-point value is NaN.'],
    ['isInf', 'isInf(x: T): bool', 'Test whether a floating-point value is infinite.'],
    ['pi', 'pi(): f64', 'Return π.'],
    ['e', 'e(): f64', 'Return the base of the natural logarithm.'],
  ],
  uefi: [
    ['print', 'print(s: str): void', 'Print UTF-8 text to the UEFI console.'],
    ['clearScreen', 'clearScreen(): void', 'Clear the UEFI text console.'],
    ['readKey', 'readKey(): i64', 'Read a keystroke from UEFI SimpleTextInput.'],
    ['stall', 'stall(us: i64): void', 'Busy-wait via UEFI BootServices Stall(microseconds).'],
    ['gopInit', 'gopInit(): bool', 'Initialize the UEFI Graphics Output Protocol (GOP) framebuffer.'],
    ['gopWidth', 'gopWidth(): i64', 'Return GOP framebuffer horizontal resolution.'],
    ['gopHeight', 'gopHeight(): i64', 'Return GOP framebuffer vertical resolution.'],
    ['gopPutPixel', 'gopPutPixel(x: i64, y: i64, rgb: i64): void', 'Draw a pixel to the UEFI GOP framebuffer.'],
    ['exitBootServices', 'exitBootServices(mapKey: i64): i64', 'Transition from UEFI Boot Services to OS kernel control.'],
    ['shutdown', 'shutdown(): void', 'Power off the machine via UEFI RuntimeServices ResetSystem.'],
    ['reboot', 'reboot(): void', 'Reboot the machine via UEFI RuntimeServices ResetSystem.'],
  ],
  net: [
    ['tcpListen', 'tcpListen(port: i64): i64', 'Bind and listen on a TCP port (or `(ip, port)`).'],
    ['tcpListenReuse', 'tcpListenReuse(ip: str, port: i64): i64', 'Listen with port reuse. Also accepts a port alone.'],
    ['tcpAccept', 'tcpAccept(serverFd: i64): i64', 'Accept an incoming TCP client connection.'],
    ['tcpConnect', 'tcpConnect(ip: str, port: i64): i64', 'Open a TCP connection to `ip:port`.'],
    ['send', 'send(fd: i64, data: str): i64', 'Send bytes on a socket.'],
    ['sendBytes', 'sendBytes(fd: i64, buf: readonly u8[], len: i64): i64', 'Send up to len bytes. Check for short writes or errors.'],
    ['copyBytes', 'copyBytes(dst: u8[], dstOff: i64, src: readonly u8[], len: i64): i64', 'Copy bytes into the destination buffer at dstOff.'],
    ['findHeaderEnd', 'findHeaderEnd(buf: readonly u8[], start: i64, limit: i64): i64', 'Search the buffer for the end of HTTP headers.'],
    ['eqBytes', 'eqBytes(buf: readonly u8[], offA: i64, offB: i64, len: i64): bool', 'Compare two ranges of the same buffer.'],
    ['readU32BE', 'readU32BE(buf: readonly u8[], offset: i64): i64', 'Read a big-endian 32-bit word.'],
    ['writeU32BE', 'writeU32BE(buf: u8[], offset: i64, value: i64): void', 'Write a big-endian 32-bit word.'],
    ['readU64BE', 'readU64BE(buf: readonly u8[], offset: i64): i64', 'Read a big-endian 64-bit word.'],
    ['writeU64BE', 'writeU64BE(buf: u8[], offset: i64, value: i64): void', 'Write a big-endian 64-bit word.'],
    ['recv', 'recv(fd: i64, maxBytes: i64): str', 'Receive up to `maxBytes` into a UTF-8 string.'],
    ['recvBytes', 'recvBytes(fd: i64, buf: u8[]): i64', 'Read once into a mutable buffer. Returns the number of bytes read or a negative value on failure.'],
    ['waitReadable', 'waitReadable(fd: i64, timeoutMs: i64): i64', 'Wait for a socket or listener. Returns 1 for ready, 0 for timeout or a negative value on failure.'],
    ['setNonBlocking', 'setNonBlocking(fd: i64): i64', 'Enable nonblocking I/O on Linux x86-64 or ARM64.'],
    ['epollCreate', 'epollCreate(): i64', 'Create a Linux epoll instance.'],
    ['epollAdd', 'epollAdd(ep: i64, fd: i64, events: i64): i64', 'Start monitoring a descriptor with Linux epoll.'],
    ['epollMod', 'epollMod(ep: i64, fd: i64, events: i64): i64', 'Change which events Linux epoll monitors.'],
    ['epollDel', 'epollDel(ep: i64, fd: i64): i64', 'Stop monitoring a descriptor with Linux epoll.'],
    ['epollWait', 'epollWait(ep: i64, outFds: i64[], timeoutMs: i64): i64', 'Wait for ready descriptors in a Linux epoll instance.'],
    ['peerIpv4', 'peerIpv4(fd: i64): i64', 'Get the IPv4 address of the connected peer.'],
    ['shutdown', 'shutdown(fd: i64, how: i64): i64', 'Shut down one or both directions of a socket.'],
    ['close', 'close(fd: i64): i64', 'Close a socket descriptor.'],
    ['udpBind', 'udpBind(port: i64): i64', 'Bind a UDP socket.'],
    ['udpSendTo', 'udpSendTo(fd: i64, ip: str, port: i64, msg: str): i64', 'Send a UDP datagram.'],
    ['udpRecv', 'udpRecv(fd: i64, maxBytes: i64): str', 'Receive a UDP datagram.'],
    ['udpRecvFrom', 'udpRecvFrom(fd: i64, buf: u8[], peer: u8[]): i64', 'Receive a datagram and store the sender address in peer.'],
    ['udpSendToBytes', 'udpSendToBytes(fd: i64, buf: readonly u8[], len: i64, peer: readonly u8[]): i64', 'Send bytes to the supplied peer address.'],
    ['udpRecvBatch', 'udpRecvBatch(fd: i64, bufs: u8[], peers: u8[], lens: i64[], stride: i64): i64', 'Receive multiple datagrams into fixed-stride storage.'],
    ['udpSendBatch', 'udpSendBatch(fd: i64, bufs: readonly u8[], peers: readonly u8[], lens: readonly i64[], count: i64, stride: i64): i64', 'Send multiple datagrams from fixed-stride storage.'],
    ['resolve', 'resolve(host: str): str', 'Resolve a hostname to an IPv4 address.'],
    ['resolve6', 'resolve6(host: str): str', 'Resolve a hostname to an IPv6 address.'],
    ['tcpListen6', 'tcpListen6(addr: str, port: i64): i64', 'Listen for TCP connections over IPv6.'],
    ['tcpConnect6', 'tcpConnect6(host: str, port: i64): i64', 'Connect to a TCP server over IPv6.'],
    ['udpBind6', 'udpBind6(addr: str, port: i64): i64', 'Bind an IPv6 UDP socket.'],
    ['udpSendTo6', 'udpSendTo6(fd: i64, buf: readonly u8[], len: i64, host: str, port: i64): i64', 'Send a datagram over IPv6.'],
    ['udpRecvFrom6', 'udpRecvFrom6(fd: i64, buf: u8[]): i64', 'Receive an IPv6 datagram into a mutable buffer.'],
  ],
};

const INT_TYPES = new Set(['i8', 'i16', 'i32', 'i64', 'u8', 'u16', 'u32', 'u64', 'isize', 'usize']);

function nameCompletions(ctx, line) {
  const kinds = vscode.CompletionItemKind;
  const range = new vscode.Range(line, ctx.start, line, ctx.end);
  const make = (name, kind) => {
    const item = new vscode.CompletionItem(name, kind);
    item.range = range;
    if (HOVER_DOCS[name]) item.documentation = new vscode.MarkdownString(HOVER_DOCS[name]);
    return item;
  };
  if (ctx.kind === 'target') return TARGETS.map(name => make(name, kinds.Value));
  if (ctx.kind === 'directive') {
    return DIRECTIVES.map(name => {
      const item = make('@' + name, kinds.Keyword);
      // Leave the typed @ outside the edit and match only the identifier.
      item.filterText = name;
      item.insertText = name;
      if (!ctx.hasArgs && name === 'target') {
        item.insertText = new vscode.SnippetString('target("').appendChoice(TARGETS).appendText('")');
      } else if (!ctx.hasArgs && name === 'luma') {
        item.insertText = new vscode.SnippetString('luma("').appendPlaceholder('0.11.0').appendText('")');
      }
      return item;
    });
  }
  const functions = Object.entries(FUNCTIONS).map(([name, args]) => {
    const item = make(name, kinds.Function);
    item.detail = name + '(' + args.join(', ') + ')';
    if (!ctx.hasArgs) {
      const snippet = new vscode.SnippetString(name + '(');
      args.forEach((arg, i) => {
        if (i) snippet.appendText(', ');
        snippet.appendPlaceholder(arg);
      });
      item.insertText = snippet.appendText(')');
    }
    return item;
  });
  return [...functions, ...TYPES.map(name => make(name, kinds.Class)),
    ...KEYWORDS.map(name => make(name, kinds.Keyword))];
}

// Keep namespace imports private to each live editor buffer.
const namespaces = new WeakMap();

function moduleMembers(document, name) {
  let cached = namespaces.get(document);
  if (!cached || cached.version !== document.version) {
    const imports = new Map();
    const declaration = /^[ \t]*import[ \t]+\*[ \t]+as[ \t]+(\w+)[ \t]+from[ \t]+"([^"\r\n]+)"/gm;
    for (const match of document.getText().matchAll(declaration)) {
      if (!inCode(document, document.positionAt(match.index))) continue;
      const [, alias, source] = match;
      imports.set(alias, source.replace(/^(?:std|luma)\//, ''));
    }
    cached = { version: document.version, imports };
    namespaces.set(document, cached);
  }
  const source = cached.imports.get(name) || name;
  return Object.prototype.hasOwnProperty.call(MODULE_COMPLETIONS, source) ? MODULE_COMPLETIONS[source] : null;
}

let terminal = null;

function resolveCompilerPath(docUri) {
  const cfg = vscode.workspace.getConfiguration('luma');
  const configured = (cfg.get('compilerPath') || 'luma').trim();
  if (configured !== 'luma') return configured;

  const folder = docUri
    ? vscode.workspace.getWorkspaceFolder(docUri)
    : (vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders[0]);
  if (folder) {
    const localBin = path.join(folder.uri.fsPath, 'build', process.platform === 'win32' ? 'luma.exe' : 'luma');
    if (fs.existsSync(localBin)) return localBin;
  }
  return 'luma';
}

function getTerminal() {
  if (terminal && terminal.exitStatus === undefined) {
    return terminal;
  }
  terminal = vscode.window.createTerminal('Luma');
  return terminal;
}

function shellQuote(arg) {
  return `'${String(arg).replace(/'/g, "'\\''")}'`;
}

function runCheck(doc, collection) {
  if (!doc || doc.languageId !== 'luma' || doc.uri.scheme !== 'file') return;
  const cfg = vscode.workspace.getConfiguration('luma');
  if (!cfg.get('diagnostics.enable', true)) {
    collection.delete(doc.uri);
    return;
  }

  const compiler = resolveCompilerPath(doc.uri);
  const args = ['check'];
  if (cfg.get('diagnostics.singleCore', false)) {
    args.push('--single-core');
  }
  args.push(doc.uri.fsPath);

  const cwd = path.dirname(doc.uri.fsPath);
  cp.execFile(compiler, args, { cwd, maxBuffer: 2 * 1024 * 1024 }, (err, stdout, stderr) => {
    if (err && err.code === 'ENOENT') {
      return;
    }
    const combined = `${stdout || ''}\n${stderr || ''}`;
    const parsed = parseLumaDiagnostics(combined, doc.uri.fsPath);

    // Group diagnostics by normalized file URI so multi-file import errors map accurately
    const byFile = new Map();
    byFile.set(doc.uri.fsPath, []);

    for (const d of parsed) {
      const targetPath = resolveFilePath(d.file, cwd);
      if (!byFile.has(targetPath)) byFile.set(targetPath, []);
      const range = new vscode.Range(d.line, d.col, d.line, d.col + d.length);
      const diag = new vscode.Diagnostic(range, d.message, vscode.DiagnosticSeverity.Error);
      diag.source = 'luma';
      diag.code = d.code;
      if (d.related) {
        const relPath = resolveFilePath(d.related.file, cwd);
        const relLoc = new vscode.Location(
          vscode.Uri.file(relPath),
          new vscode.Position(d.related.line, d.related.col)
        );
        diag.relatedInformation = [
          new vscode.DiagnosticRelatedInformation(relLoc, d.related.label),
        ];
      }
      byFile.get(targetPath).push(diag);
    }

    for (const [filePath, list] of byFile.entries()) {
      collection.set(vscode.Uri.file(filePath), list);
    }
  });
}

function activate(context) {
  const diagnostics = vscode.languages.createDiagnosticCollection('luma');
  context.subscriptions.push(diagnostics);

  context.subscriptions.push(
    vscode.workspace.onDidChangeTextDocument(invalidate),
    vscode.workspace.onDidOpenTextDocument((doc) => runCheck(doc, diagnostics)),
    vscode.workspace.onDidSaveTextDocument((doc) => runCheck(doc, diagnostics)),
    vscode.workspace.onDidCloseTextDocument((doc) => diagnostics.delete(doc.uri))
  );

  for (const doc of vscode.workspace.textDocuments) {
    runCheck(doc, diagnostics);
  }

  // Hover provider for Luma primitives, keywords, builtins, and directives
  context.subscriptions.push(
    vscode.languages.registerHoverProvider('luma', {
      provideHover(document, position) {
        const range = document.getWordRangeAtPosition(position, /@?[A-Za-z_][A-Za-z0-9_]*/);
        if (!range || !inCode(document, range.start)) return null;
        const word = document.getText(range);
        const prefix = document.lineAt(position).text.slice(0, range.start.character);
        const dot = prefix.match(/\b(\w+)\.\s*$/);
        if (dot) {
          const members = moduleMembers(document, dot[1]);
          const entry = members && members.find(([name]) => name === word);
          if (entry) {
            const md = new vscode.MarkdownString();
            md.appendCodeblock(entry[1], 'luma');
            md.appendMarkdown(entry[2]);
            return new vscode.Hover(md, range);
          }
        }
        const doc = Object.prototype.hasOwnProperty.call(HOVER_DOCS, word) && HOVER_DOCS[word];
        if (!doc) return null;
        return new vscode.Hover(new vscode.MarkdownString(doc), range);
      },
    })
  );

  // Offer the same members after a dot and when reopening suggestions partway through a name.
  context.subscriptions.push(
    vscode.languages.registerCompletionItemProvider(
      'luma',
      {
        provideCompletionItems(document, position) {
          const ctx = contextAt(document, position);
          if (!ctx) return null;
          if (ctx.kind !== 'member') return nameCompletions(ctx, position.line);
          const lhs = ctx.receiver;

          const members = moduleMembers(document, lhs);
          if (members) {
            return members.map(([name, detail, doc]) => {
              const item = new vscode.CompletionItem(name, vscode.CompletionItemKind.Function);
              item.detail = detail;
              item.documentation = new vscode.MarkdownString(doc);
              return item;
            });
          }

          if (INT_TYPES.has(lhs)) {
            const minItem = new vscode.CompletionItem('MIN', vscode.CompletionItemKind.Constant);
            minItem.detail = `${lhs}.MIN`;
            const maxItem = new vscode.CompletionItem('MAX', vscode.CompletionItemKind.Constant);
            maxItem.detail = `${lhs}.MAX`;
            const parseItem = new vscode.CompletionItem('parse', vscode.CompletionItemKind.Method);
            parseItem.detail = `${lhs}.parse(s: str): Result<${lhs}, str>`;
            parseItem.insertText = new vscode.SnippetString('parse($1)');
            return [minItem, maxItem, parseItem];
          }

          const methods = [
            ['len', 'len(): i64', 'Byte length (str/StringBuilder) or element count (arrays/slices/Vec/Map/Set).'],
            ['map', 'map(f: (T) => U)', 'Transform each collection element or the value of a present optional.'],
            ['filter', 'filter(f: (T) => bool): Vec<T>', 'Keep elements that satisfy the predicate.'],
            ['reduce', 'reduce(initial: U, f: (U, T) => U): U', 'Accumulate the elements from an initial value.'],
            ['fold', 'fold(initial: U, f: (U, T) => U): U', 'Accumulate the elements from an initial value.'],
            ['forEach', 'forEach(f: (T) => void): void', 'Call a function for every element.'],
            ['any', 'any(f: (T) => bool): bool', 'Check whether at least one element satisfies the predicate.'],
            ['all', 'all(f: (T) => bool): bool', 'Check whether every element satisfies the predicate.'],
            ['find', 'find(f: (T) => bool): T?', 'Return the first matching element or null.'],
            ['unwrapOr', 'unwrapOr(fallback: T): T', 'Use the fallback when the optional is null.'],
            ['cap', 'cap(): i64', 'Allocated capacity (Vec<T>).'],
            ['isEmpty', 'isEmpty(): bool', 'Return true if length is 0 (Vec/Map/Set/StringBuilder).'],
            ['push', 'push(value: T): void', 'Append an element to a mutable Vec<T>.'],
            ['sum', 'sum(): T', 'Sum an integer vector in order. An empty vector returns zero.'],
            ['sort', 'sort(): void', 'Sort a mutable numeric vector in place.'],
            ['reverse', 'reverse(): void', 'Reverse a mutable vector in place.'],
            ['toReversed', 'toReversed(): Vec<T>', 'Return a reversed copy of the vector.'],
            ['pop', 'pop(): T?', 'Remove and return the last element of a mutable Vec<T>, or null.'],
            ['set', 'set(key: K, val: V): void', 'Insert or update a key-value pair in a mutable Map<K, V>.'],
            ['get', 'get(key: K): V?', 'Look up a key in Map<K, V>, returning V or null.'],
            ['has', 'has(key: K): bool', 'Return true if key/value exists in Map<K, V> or Set<T>.'],
            ['add', 'add(val: T): bool', 'Insert a value into a mutable Set<T>; returns true if newly added.'],
            ['remove', 'remove(key: K): bool', 'Remove a key from Map<K, V> or Set<T>; returns true if present.'],
            ['clear', 'clear(): void', 'Reset length to 0 without freeing capacity (Vec/Map/Set/StringBuilder).'],
            ['append', 'append(s: str): void', 'Append a UTF-8 string to a mutable StringBuilder.'],
            ['appendByte', 'appendByte(b: u8): void', 'Append a single byte to a mutable StringBuilder.'],
            ['appendInt', 'appendInt(n: i64): void', 'Append a decimal integer to a mutable StringBuilder.'],
            ['slice', 'slice(start: i64, end: i64): str', 'Bounds-checked UTF-8 byte slice.'],
            ['split', 'split(delim: str): Vec<str>', 'Split string on delimiter into an owned Vec<str>.'],
            ['trim', 'trim(): str', 'Return a copy with leading and trailing ASCII whitespace removed.'],
            ['replace', 'replace(from: str, to: str): str', 'Return a copy with all occurrences of `from` replaced by `to`.'],
            ['toUpper', 'toUpper(): str', 'Return a copy with ASCII lowercase letters converted to uppercase.'],
            ['toLower', 'toLower(): str', 'Return a copy with ASCII uppercase letters converted to lowercase.'],
            ['startsWith', 'startsWith(prefix: str): bool', 'Return true if string starts with prefix.'],
            ['endsWith', 'endsWith(suffix: str): bool', 'Return true if string ends with suffix.'],
            ['contains', 'contains(sub: str): bool', 'Return true if string contains substring.'],
            ['indexOf', 'indexOf(sub: str): i64?', 'Return byte index of first match, or null.'],
            ['toString', 'toString(): str', 'Convert value or StringBuilder to a UTF-8 string.'],
          ];
          return methods.map(([name, detail, doc]) => {
            const item = new vscode.CompletionItem(name, vscode.CompletionItemKind.Method);
            item.detail = detail;
            item.documentation = new vscode.MarkdownString(doc);
            return item;
          });
        },
      },
      '.', '@', '"'
    )
  );

  // Format the active document from its in-memory contents.
  context.subscriptions.push(
    vscode.languages.registerDocumentFormattingEditProvider('luma', {
      provideDocumentFormattingEdits(document) {
        const cfg = vscode.workspace.getConfiguration('luma');
        if (!cfg.get('format.enable', true)) return [];

        const compiler = resolveCompilerPath(document.uri);
        const input = document.getText();
        const cwd = document.uri.scheme === 'file' ? path.dirname(document.uri.fsPath) : undefined;
        const res = cp.spawnSync(compiler, ['fmt', '--stdin'], {
          input,
          cwd,
          encoding: 'utf8',
          maxBuffer: 4 * 1024 * 1024,
        });
        if (res.error || res.status !== 0 || typeof res.stdout !== 'string') {
          return [];
        }
        if (res.stdout === input) {
          return [];
        }
        const lastLine = document.lineAt(document.lineCount - 1);
        const fullRange = new vscode.Range(new vscode.Position(0, 0), lastLine.range.end);
        return [vscode.TextEdit.replace(fullRange, res.stdout)];
      },
    })
  );

  // Commands
  const runInTerminal = (buildArgs) => async () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor || editor.document.languageId !== 'luma') {
      vscode.window.showWarningMessage('Open a Luma (.lm) file first.');
      return;
    }
    if (editor.document.isUntitled) {
      vscode.window.showWarningMessage('Save this file with a .lm extension first.');
      return;
    }
    if (editor.document.isDirty && !(await editor.document.save())) return;
    const compiler = resolveCompilerPath(editor.document.uri);
    const cfg = vscode.workspace.getConfiguration('luma');
    const sc = cfg.get('diagnostics.singleCore', false) ? ['--single-core'] : [];
    const args = buildArgs(editor.document.uri.fsPath, sc);
    const term = getTerminal();
    term.show(true);
    term.sendText([compiler, ...args].map(shellQuote).join(' '));
  };

  context.subscriptions.push(
    vscode.commands.registerCommand('luma.newFile', newFile),
    vscode.commands.registerCommand('luma.runFile', runInTerminal((f, sc) => [...sc, f])),
    vscode.commands.registerCommand('luma.runTests', runInTerminal((f) => ['test', f])),
    vscode.commands.registerCommand('luma.checkFile', async () => {
      const editor = vscode.window.activeTextEditor;
      if (editor && editor.document.languageId === 'luma') {
        if (editor.document.isDirty && !(await editor.document.save())) return;
        runCheck(editor.document, diagnostics);
      }
    }),
    vscode.commands.registerCommand('luma.formatFile', async () => {
      await vscode.commands.executeCommand('editor.action.formatDocument');
    }),
    vscode.commands.registerCommand('luma.buildFile', runInTerminal((f, sc) => ['build', ...sc, f])),
    vscode.commands.registerCommand(
      'luma.buildRelease',
      runInTerminal((f, sc) => ['build', '--release', ...sc, f])
    ),
    vscode.commands.registerCommand(
      'luma.buildSharedLib',
      runInTerminal((f, sc) => ['build', '--lib', ...sc, f])
    )
  );
}

function deactivate() {
  if (terminal) {
    terminal.dispose();
    terminal = null;
  }
}

module.exports = {
  activate,
  deactivate,
};
