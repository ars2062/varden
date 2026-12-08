<div align="center">

<img src="src-tauri/icons/128x128@2x.png" width="128" height="128" alt="Varden icon">

# Varden

**A desktop GitLab CI/CD variable manager for projects with too many environments.**

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Platforms](https://img.shields.io/badge/platforms-macOS%20%7C%20Linux%20%7C%20Windows%20%7C%20Android-lightgrey)
![Tauri 2](https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-core-B7410E?logo=rust&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)

</div>

## Why

GitLab stores every CI/CD variable as a `key` + `environment_scope` pair and shows them as one flat list.
Once a project has `develop`, `stage` and `main` scopes, plus file variables that are really whole `.env` files, that list stops being manageable.
And GitLab keeps no history of variables: one wrong save is gone for good.

## Features

| Feature               | What it does                                                                                                                                                            |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Matrix view           | Keys × scopes in one grid. Missing values and values inherited from `*` are visible at a glance.                                                                        |
| List and scope views  | Search and filter the flat list, or see exactly what a pipeline in one scope receives.                                                                                  |
| `.env` file variables | Edit file variables in `.env` format entry by entry, and compare their entries across scopes.                                                                           |
| Scope compare         | Diff two scopes side by side, copy single keys or clone one scope into another. Copied values are read by the core at apply time.                                       |
| Review before apply   | Every edit is a draft. Review shows the diff, and apply checks each change against the server so a concurrent edit becomes a conflict instead of being overwritten.     |
| Validation            | Key format, GitLab's masking rules, and a warning for unescaped `$` in non-raw values.                                                                                  |
| Snapshots and History | Before every apply, the current state of each target is saved in an encrypted local snapshot (newest 50 per project). History lists them and queues restores as drafts. |
| Quick search          | `⌘K` jumps to any variable.                                                                                                                                             |
| Safe quit             | Quitting with unsaved drafts asks first.                                                                                                                                |
| Group variables       | Groups open in every view, just like projects, with their own snapshots and history. One search finds both.                                                             |
| Self-hosted friendly  | Several GitLab instances, each with an optional custom CA certificate.                                                                                                  |

## Screenshots

All screenshots use demo data.

**Matrix:** every key in every scope, with inherited and missing values marked.

![Matrix view](docs/images/matrix.png)

**Variable transfers:** select saved variables to copy or export, with separate value-only copying and keyboard shortcuts.

![Variable transfer controls](docs/images/variable-transfer.png)

**Paste preview:** preserve scopes, types and flags; choose whether to overwrite existing variables before staging review drafts.

![Paste variables preview](docs/images/paste-variables.png)

**`.env` file variables:** a file variable edited entry by entry.

![Editor drawer with the .env Entries tab](docs/images/editor-dotenv.png)

**Scope compare:** what differs between two scopes, with copy and clone.

![Scope compare](docs/images/scope-compare.png)

**History:** snapshots taken before each apply. Restores are queued as drafts.

![History view](docs/images/history.png)

**Review:** every pending change before it reaches GitLab.

![Review](docs/images/review.png)

**On a phone:** the same app, laid out for a narrow screen: a menu button for instances, bottom tabs for the views, and variable rows on two lines.

<p align="center">
  <img src="docs/images/phone-matrix.png" width="250" alt="Matrix on a phone">
  <img src="docs/images/phone-list.png" width="250" alt="List on a phone">
  <img src="docs/images/phone-review.png" width="250" alt="Review on a phone">
</p>

## How it works

```mermaid
flowchart LR
  UI["React UI<br/>(Mantine, TanStack Query)"] -- "typed commands<br/>(tauri-specta)" --> CMD["Tauri commands"]
  CMD --> CORE["Rust core<br/>validate · conflict check · apply"]
  CORE -- "REST /api/v4" --> GL[("GitLab")]
  CORE <--> KC[["OS keychain<br/>tokens + snapshot key"]]
  CORE <--> SNAP[["Encrypted snapshots<br/>XChaCha20-Poly1305"]]
```

The UI only talks to the core through typed Tauri commands generated from the Rust types.
The core owns everything sensitive: it calls the GitLab API, keeps tokens in the macOS Keychain or Linux Secret Service, and writes snapshots sealed with a key that also lives in the keychain.

> **Values never reach the UI unless you reveal them.** Listing returns metadata and a keyed fingerprint only. A value crosses to the UI only through an explicit reveal, copies and restores are resolved inside the core, and values are never logged, put in URLs or written to disk unencrypted.

## Install

Download the installer for your OS from the latest GitHub Release. The desktop builds aren't code-signed yet, so the OS asks before the first launch:

- **macOS** (`.dmg`, universal): drag Varden to Applications. If macOS says the app is damaged or from an unidentified developer, run `xattr -dr com.apple.quarantine /Applications/Varden.app` once. Varden reads each token from the Keychain once per launch; choose **Always Allow** at that prompt to stop it repeating.
- **Windows** (`.exe` or `.msi`): if SmartScreen stops the installer, choose **More info → Run anyway**.
- **Linux**: `.deb`, `.rpm`, or the `.AppImage` (`chmod +x` it first).
- **Android** (`.apk`, arm64, Android 7+): allow installing from your browser or file manager when asked. Varden locks itself with your fingerprint, face or device PIN when it opens and after a minute in the background. Its content stays hidden in the app switcher, screenshots and screen recordings. The layout adapts to the phone screen.

## Build from source

**Prerequisites:** Node 24, pnpm 11, Rust stable, and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS.

```bash
pnpm install
```

```bash
pnpm tauri dev
```

```bash
pnpm tauri build
```

## Usage

1. Create a GitLab personal access token with the **`api`** scope. Managing project variables needs the **Maintainer** role on the project; group variables need **Owner** on the group.
2. Add a connection (instance URL, token, optional CA certificate). The token is checked against the instance before it is saved to the keychain.
3. Pick a project or group, edit in any view, then open **Review** and apply.
4. If an apply went wrong, open **History**, restore the entries you need and apply again. Hidden variables are recorded as hidden: GitLab never returns their values, so they can't be restored.

## Roadmap

- [x] v0.1: connections, list, matrix and scope views, editing, review and apply
- [x] v0.2: `.env` file-variable editor, scope compare and clone, validation
- [x] v0.3: encrypted snapshots before every apply, History view, restore through drafts
- [x] v0.4: group variables in every view, with snapshots
- [ ] Inherited group variables shown inside project views
- [x] Android build with an app lock (fingerprint, face or device PIN)
- [x] Responsive layout for phones and narrow windows
- [ ] Kubernetes Secrets and ConfigMaps (namespace as scope) on the same provider-neutral core

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for setup and workflow, and [AGENTS.md](AGENTS.md) for the conventions index.

## License

[MIT](LICENSE)
