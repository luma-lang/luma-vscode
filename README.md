# Luma for Visual Studio Code

This extension adds syntax highlighting, completions, snippets and hover
help for `.lm` files in VS Code and VSCodium. These features work without
a compiler. [Install Luma](https://luma-lang.org/learn/get-started/) to
check, format, run, test and build programs from the editor.

## Installation

In VS Code, open Extensions and search for `@id:luma-lang.luma-vscode`.
You can also install from the command line.

```sh
code --install-extension luma-lang.luma-vscode
```

For VSCodium or an offline installation, download the `.vsix` file from
[GitHub Releases](https://github.com/luma-lang/luma-vscode/releases/latest).
To check the download, save `SHA256SUMS.txt` from the same release beside it
and run `sha256sum -c SHA256SUMS.txt` on Linux or `shasum -a 256 -c SHA256SUMS.txt`
on macOS. In PowerShell, compare the output of `Get-FileHash .\luma-vscode-0.9.0.vsix`
with the checksum for your version.
Open the Extensions view, choose **… → Install from VSIX…** and select the file.

To build from source, use Node.js 22 or later and npm. For VSCodium, replace
`code` with `codium`.

```sh
npx @vscode/vsce@4.1.1 package --no-dependencies
code --install-extension ./luma-vscode-0.9.0.vsix
```

If the editor can't find `luma` on your `PATH`, set `luma.compilerPath` to
the absolute path of the compiler.

## Getting started

Open **Luma: New File from Template** in the Command Palette and save the
new file with a `.lm` extension.

- **Script** reads a command-line argument. Save it as `hello.lm` and run
  `luma hello.lm Ada` to print `Hello, Ada!`.
- **Unit tests** includes two assertions. Run **Luma: Run Tests** from the
  editor toolbar, change an assertion and try it again.
- **Local HTTP server** needs the full Luma compiler 0.10.11 or later. Run
  `luma install http@0.1.0` in a Luma project, save the template as `health.lm`
  next to `luma.toml` and run `luma health.lm`. Open
  [the health endpoint](http://127.0.0.1:8080/health) to see `{"ok":true}`.

Type `@` for directives or `prin` to complete `println`. After
`import * as io from "std/fs";`, type `io.` to see file operations.
Template strings highlight embedded Luma expressions. Search for `Luma`
in the Command Palette to find the run, test and build commands.

## Settings

| Setting | Default | Effect |
| --- | --- | --- |
| `luma.compilerPath` | `"luma"` | Uses `./build/luma` if available in the workspace, then searches `PATH`. |
| `luma.diagnostics.enable` | `true` | Runs `luma check` when you open or save a file. |
| `luma.diagnostics.singleCore` | `false` | Passes `--single-core` when running or checking files. |
| `luma.format.enable` | `true` | Enables Format Document and Format on Save with `luma fmt --stdin`. |

## Contributing

CI tests against Luma 0.11.0. Run `npm test` with Node.js 18 or later.
For integration tests, build the compiler at `../luma/build/luma` and check out the
[library repository](https://github.com/luma-lang/library) at `../luma-library`
for the HTTP template. [Report extension bugs here](https://github.com/luma-lang/luma-vscode/issues).

To test the template picker, completions and hover help in a separate
editor profile, run this from the extension root.

```sh
profile=$(mktemp -d)
code --wait --disable-extensions --user-data-dir "$profile" \
  --extensionDevelopmentPath="$PWD" --extensionTestsPath="$PWD/test/editor-host.js"
```

## License

[MIT](LICENSE)
