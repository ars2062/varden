# Git, commits, CI

## Which branch?

```
main                   → always releasable, protected
<type>/<name>          → branch from main, PR into main (squash-merge)
Release                → tag vX.Y.Z on main
```

- `<type>`: a conventional-commit type (`feat`, `fix`, `refactor`, `chore`, `docs`, …). Not `feature`.
- `<name>`: kebab-case description. Examples: `feat/scope-matrix`, `fix/keychain-linux`, `docs/readme-screenshots`.
- Rebase on `main` before merging: `git pull --rebase origin main`.

## Commit message

```
<type>(<scope>)!?: <imperative subject>
```

| Path                                | Scope                 |
| ----------------------------------- | --------------------- |
| `src/…`                             | `app`                 |
| `src-tauri/…`                       | `core`                |
| `.github/workflows/…`, `scripts/…`  | `ci`                  |
| root configs, `docs/`, lockfiles, … | none (omit the scope) |

- One scope per commit; split commits that touch several. A change to a Tauri command and its UI caller may go in one `feat` without scope only when they can't build apart.
- `!` = breaking change (e.g. changed command signature, snapshot format).
- Types: `build chore ci docs feat fix perf refactor revert style test`.
- Checked by `.husky/commit-msg` → `scripts/lint/commit-msg.sh`.

**Agents:** suggest the commit(s) after a job; commit only after the developer accepts. No `Co-Authored-By` trailer.

## Releases

Releases are cut by [release-please](https://github.com/googleapis/release-please) from the conventional commits on `main`; never tag or bump versions by hand.

1. Every push to `main` updates an open release PR with the next version (SemVer; pre-1.0 `feat` and breaking changes bump the minor) and `CHANGELOG.md`.
2. The release PR bumps `package.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` and `tauri.conf.json`; merging it tags `vX.Y.Z` and publishes the GitHub Release.
3. The same workflow then builds macOS (universal `.dmg`), Linux (`.AppImage`, `.deb`, `.rpm`), Windows (`.exe`, `.msi`) and a signed Android arm64 `.apk`, and attaches them. Desktop builds are unsigned for now; the Android job runs only when its signing secrets exist.

Android signing secrets (repository → Settings → Secrets and variables → Actions):

```bash
keytool -genkeypair -keystore varden.jks -alias varden -keyalg RSA -keysize 4096 -validity 10000
```

- `ANDROID_KEYSTORE_BASE64`: `base64 -i varden.jks`
- `ANDROID_KEYSTORE_PASSWORD`: the keystore password (also the key's, in the default PKCS12 format)
- `ANDROID_KEY_ALIAS`: `varden`

Keep `varden.jks` and its password safe outside the repo: Android only installs updates signed with the same key.

Config: `release-please-config.json`, `.release-please-manifest.json`. After the first release (`0.4.0`), remove `release-as` from the config.

## CI (GitHub Actions)

| Trigger      | Runs                                                                             |
| ------------ | -------------------------------------------------------------------------------- |
| PR into main | lint, typecheck, `vitest`, `cargo clippy`, `cargo test`; `cargo test` on Windows |
| Push to main | the above + release-please; on a release, `tauri-action` builds for all targets  |
