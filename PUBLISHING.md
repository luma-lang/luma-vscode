# Publishing Luma for VS Code

The workflow builds one VSIX for Visual Studio Marketplace, Open VSX and GitHub Releases. A maintainer starts it manually. After the selected store uploads succeed, a separate job publishes the same VSIX and its SHA-256 checksum on GitHub. Branch pushes, pull requests, tags and **package-only** runs never publish a release.

## One-time publisher setup

Use the organization publisher `luma-lang` for both registries. Confirm that you control the publisher on each store before uploading there. The stores can be set up independently. The extension ID is `luma-lang.luma-vscode`. If you installed a development VSIX as `blueskychan-dev.luma-lang` or `luma-lang.luma-lang`, uninstall that copy separately to avoid duplicate providers.

1. Create or select the publisher in [Marketplace management](https://marketplace.visualstudio.com/manage). Add a [Trusted Publishing policy](https://code.visualstudio.com/api/working-with-extensions/publishing-extension#publish-with-github-actions-and-trusted-publishing).
2. Follow the [Open VSX account and namespace setup](https://github.com/eclipse/openvsx/wiki/Publishing-Extensions). Sign the publisher agreement, create the namespace and claim ownership. Register the workflow under [Trusted Publishers](https://open-vsx.org/user-settings/trusted-publishers).
3. In GitHub, restrict the `release` environment to the `main` branch. Configure a required reviewer if the organization wants a separate approval.

Use these values in both registries. The publishing job requests short-lived credentials through GitHub Actions. No long-lived store tokens are needed in the repository.

| Setting | Value |
| --- | --- |
| Repository owner | `luma-lang` |
| Repository | `luma-vscode` |
| Workflow filename | `publish.yml` |
| GitHub environment | `release` |

## Release steps

1. Check the version in `package.json`. Every new release needs an unused version. Update the VSIX example in the README to match.
2. Run **Actions → Package and publish Luma** on `main` with **package-only**. Download and extract the `luma-vsix` artifact. Run `sha256sum -c SHA256SUMS.txt` and install `luma-vscode-<version>.vsix` in a clean profile. Check a template, completion, formatting and a diagnostic.
3. To publish, dispatch the workflow on the same `main` revision, select **marketplace**, **open-vsx** or **both** and enter the exact version without a leading `v`. The workflow runs the integration tests again, builds and verifies the VSIX, then submits that file to the selected registries.
4. Verify the version and install from each selected store. On [GitHub Releases](https://github.com/luma-lang/luma-vscode/releases), check that `v<version>` points to the workflow commit and offers both files. Update the [website’s VSIX link and checksum](https://github.com/luma-lang/website/blob/main/public/learn/get-started/index.html) together.

## Retrying a release

If a store fails, check which listings went live. Select **marketplace** or **open-vsx** to retry only the missing store from the same revision. A later store upload preserves an existing GitHub release. If only the GitHub job fails, use **Re-run failed jobs** on that run to reuse the tested artifact. Investigate any existing tag, draft or incomplete release before retrying. The workflow never replaces published assets.
