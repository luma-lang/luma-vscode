# Luma for Visual Studio Code

This extension adds [Luma](https://luma.mindhas403.dev) support to VS Code. Open a `.lm` file to get syntax highlighting and completions. Install the [Luma compiler](https://luma.mindhas403.dev/learn/get-started/) to check, format, run and build your code.

## Features

- **Syntax Highlighting**: Full TextMate grammar for Luma v0.8 (`const`/`let`, `function`/`fn`, `struct`, `enum`, `switch`, `try`/`catch`, `T?`, `??`, `Result<T, E>`, `?`, `Vec<T>`, `Map<K, V>`, `Set<T>`, `StringBuilder`, `mut` params, `unsafe`, `asm`, `@target`/`@singleCore`/`@packed`/`@test`/`@luma`, wrapping/saturating operators `+%`/`+|`, range `..`/`..=`, x86 `inb`/`outb`, and built-in `fs`/`os`/`net`/`uefi` modules).
- **Diagnostics** run `luma check` when you open or save a file. The Problems panel shows the error location, suggested fixes and links to related definitions.
- **Format Document** and **Format on Save** use `luma fmt --stdin` on the current editor contents.
- **Hover Documentation & Dot Completions**: Built-in hover info for primitives, `Vec<T>`, `Map<K, V>`, `Set<T>`, `StringBuilder`, `assert`, `asm`, `inb`/`outb`, `addrOf`/`fnPtr`, and directives (`@test`, `@target` incl. `linux-arm32`, `linux-x86`, `windows-x86`, `windows-arm64`, `windows-arm32`, `uefi-arm64`, `riscv64`, `riscv32`, `arm-cortex-m`/`pico`), plus dot-completions for `fs.*`, `os.*`, `net.*`, `uefi.*`, `Vec`/`Map`/`Set`/`StringBuilder`/`str` methods, and integer `MIN`/`MAX`/`parse()`.
- **Snippets**: Quick prefixes (`main`, `fn`, `efn`, `exportc`, `extern`, `struct`, `pstruct`, `enum`, `for`, `fori`, `switch`, `try`, `unsafe`, `asm`, `test`, `vec`, `map`, `set`, `sb`, `impfs`, `impos`, `impnet`).
- **One-Click Commands**:
  - `Luma: Run Current File` (editor title play button)
  - `Luma: Run Tests` (editor title beaker button — runs `luma test` on `@test` / `test_*` functions)
  - `Luma: Check Current File`
  - `Luma: Format Current File`
  - `Luma: Build Current File`
  - `Luma: Build Release Binary`
  - `Luma: Build Shared Library (.so)` (`luma build --lib`)

## Settings

| Setting | Default | Description |
| :--- | :--- | :--- |
| `luma.compilerPath` | `"luma"` | Path to the `luma` binary (auto-detects `./build/luma` inside the Luma repo). |
| `luma.diagnostics.enable` | `true` | Enable live `luma check` diagnostics on open and save. |
| `luma.diagnostics.singleCore` | `false` | Pass `--single-core` when running or checking files. |
| `luma.format.enable` | `true` | Enable Format Document and Format on Save using `luma fmt --stdin`. |

## Development and installation

Report extension bugs in [luma-lang/luma-vscode](https://github.com/luma-lang/luma-vscode/issues). To run the integration tests, build Luma in a sibling directory named `luma`.

```bash
git clone https://github.com/luma-lang/luma-vscode.git
cd luma-vscode

# Run grammar, diagnostics, formatter, and test-runner integration tests
npm test

# Install locally in VS Code (symlink or copy into ~/.vscode/extensions)
ln -s "$PWD" ~/.vscode/extensions/blueskychan-dev.luma-lang-0.8.0

# Package a .vsix for Marketplace / Open VSX
npx @vscode/vsce package
```

## License

MIT — see [LICENSE](LICENSE).
