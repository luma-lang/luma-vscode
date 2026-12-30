# Luma for Visual Studio Code

Open a `.lm` file in VS Code or VSCodium to get [Luma](https://luma.mindhas403.dev)
syntax highlighting, completions and hover help. These work without a compiler.

## Install version 0.8.2

In the Extensions view, open **…** and choose **Install from VSIX…**.
Select `luma-lang-0.8.2.vsix`. You can also run one of these commands from
the directory containing the package.

```sh
code --install-extension ./luma-lang-0.8.2.vsix
codium --install-extension ./luma-lang-0.8.2.vsix
```

If an open window still uses the old version, run **Developer: Reload Window**.
Install the [Luma compiler](https://luma.mindhas403.dev/learn/get-started/)
to check, format, run and build programs. Set `luma.compilerPath` to its
absolute path if your editor cannot find `luma` on `PATH`.

## Start a file

Open the Command Palette and choose **Luma: New File from Template**. The
template opens in an untitled editor. Save it as a `.lm` file before running
it. Selecting a template leaves your files and dependencies untouched.

| Template | What to try |
| --- | --- |
| Script | Save as `hello.lm` and run `luma hello.lm Ada` to print `Hello, Ada!`. |
| Unit tests | Select **Luma: Run Tests**. Change one assertion and run the tests again. |
| Local HTTP server | Follow the setup below and visit [the health endpoint](http://127.0.0.1:8080/health). |

For the HTTP example, create a project with the full Luma compiler 0.10.11 or later.

```sh
luma new demo
cd demo
luma install http@0.1.0
```

Save the template as `health.lm` alongside `luma.toml` and run
`luma health.lm`. The server listens on loopback. Run
`curl http://127.0.0.1:8080/health` from another terminal to see
`{"ok":true}`. Press Ctrl+C in the server terminal to stop it.

## Editing

The extension includes light and dark icons for `.lm` files. Your file
icon theme decides whether to use them. The extension icon uses the
[Luma logo](https://github.com/luma-lang/luma/blob/main/bench/race/luma.svg).

- **Functions and keywords** appear as you type. Try `prin` in an empty file,
  choose `println` and replace the selected `value`. Completing a function name
  before an existing argument list keeps the arguments intact.
- **Directives** appear after `@`. Type `@tar` and accept `@target` to choose a
  target. Press Ctrl+Space inside the quotes to reopen the list. The choices
  include `linux-kernel` and `linux-kernel-c`. The latter requires a development
  compiler that supports it.
- **Members and hover** cover built-in types and modules. If you write
  `import * as socket from "net";`, type `socket.` to list network functions.
  Hover over `socket.waitReadable` for its arguments and return values.
  Suggestions for collection methods cover several possible receiver types.
- **Snippets** include `main`, `fn`, `test`, `for`, `struct`, `vec`, `map`,
  `impfs`, `impos`, `impnet` and `imphttp`.
- **Diagnostics** run `luma check` when you open or save a file. The Problems
  panel shows locations, suggested fixes and links to related definitions.
- **Format Document** and **Format on Save** use `luma fmt --stdin` on the
  current editor contents.

## Commands

The editor toolbar has buttons for **Run Current File** and **Run Tests**.
The Command Palette also includes **Check Current File**, **Format Current
File**, **Build Current File**, **Build Release Binary** and **Build Shared
Library**. Search for `Luma` to see the available commands.

## Settings

| Setting | Default | Description |
| :--- | :--- | :--- |
| `luma.compilerPath` | `"luma"` | Path to the `luma` binary (auto-detects `./build/luma` inside the Luma repo). |
| `luma.diagnostics.enable` | `true` | Enable live `luma check` diagnostics on open and save. |
| `luma.diagnostics.singleCore` | `false` | Pass `--single-core` when running or checking files. |
| `luma.format.enable` | `true` | Enable Format Document and Format on Save using `luma fmt --stdin`. |

## Development

Report extension bugs in [luma-lang/luma-vscode](https://github.com/luma-lang/luma-vscode/issues).
Use Node.js 18 or newer for the tests. Build the compiler in a sibling
directory named `luma` for integration tests. A sibling checkout of
[luma-library](https://github.com/luma-lang/library) enables the HTTP
test without a network download.

```sh
npm test
npx @vscode/vsce package
```

To exercise the picker, completions and hover in a separate editor profile,
run the following from the extension root. For VSCodium, replace `code` with
`codium`.

```sh
profile=$(mktemp -d)
code --wait --disable-extensions --user-data-dir "$profile" \
  --extensionDevelopmentPath="$PWD" --extensionTestsPath="$PWD/test/editor-host.js"
```

## License

MIT — see [LICENSE](LICENSE).
