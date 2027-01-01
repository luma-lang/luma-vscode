# Publishing Luma for VS Code

The workflow builds a single VSIX for Visual Studio Marketplace and Open VSX. Running it requires a manual dispatch. Branch pushes, pull requests and tags never upload a store release.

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
2. Run **Actions → Package and publish Luma** on `main` with **package-only**. Download the `luma-vsix` artifact, extract `luma.vsix` and install it in a clean profile. Check a template, completion, formatting and a diagnostic.
3. To publish, dispatch the workflow on the same `main` revision, select **marketplace**, **open-vsx** or **both** and enter the exact version without a leading `v`. The workflow runs the integration tests again, builds and verifies the VSIX, then submits that file to the selected registries.
4. Verify the version and install from each selected store. If a store fails, first check which listings actually went live. Select **marketplace** or **open-vsx** to retry only the missing store from the same revision.
