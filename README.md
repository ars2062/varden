# Varden

**A GitLab CI/CD variable manager for people who have too many environments.**

GitLab stores every variable as a `key` + `environment_scope` pair and shows them as one long list. Once a project has `develop`, `stage` and `main` scopes, plus file variables that are really whole `.env` files, that list stops being manageable. Varden gives you better views of the same data and lets you review every change before it's saved.

> 🚧 Early development. See the roadmap below.

<!-- screenshot / demo gif goes here -->

## Features

- **Matrix view:** keys × scopes in one grid. Missing and inherited (`*`) values are visible at a glance, and you can edit one key in every scope at once.
- **Scope view:** see exactly what a pipeline in `develop` will receive.
- **List and single-variable views:** search, filter by type, protected, masked or raw.
- **Structured file variables:** edit `.env`-format file variables line by line and compare their entries across scopes.
- **Review before apply:** changes are drafted, shown as a diff, and checked for conflicting edits before anything is written.
- **Validation:** masking rules, key format, and unescaped `$` warnings.
- **Local history:** encrypted snapshots before every apply, with restore, since GitLab keeps none.
- **Secure by default:** tokens live in the macOS Keychain, Secret Service on Linux, or the Android Keystore. Values stay hidden until you reveal them.
- **Self-hosted friendly:** custom CA certificates, multiple instances.

## Platforms

macOS · Linux · Android

## Tech

- [Tauri 2](https://v2.tauri.app/): one codebase for desktop and mobile
- **Rust core:** GitLab API client, secret storage, encrypted snapshots, behind a provider-neutral backend trait
- **React + TypeScript UI** (Vite, TanStack Query)
- GitHub Actions for builds and releases

The core is provider-neutral on purpose: the planned Kubernetes backend (Secrets and ConfigMaps, with namespace as scope) reuses the same views.

## Roadmap

- [x] v0.1: connections, list, matrix and scope views, edit, review and apply
- [x] v0.2: `.env` file-variable editor, compare and clone scopes, validation
- [x] v0.3: encrypted snapshots before every apply, History view, restore through drafts
- [ ] Android build with biometric unlock, `.env` import/export, group variables
- [ ] Required-variables contract file, run pipeline
- [ ] Kubernetes Secrets and ConfigMaps

## Development

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
