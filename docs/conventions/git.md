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

| Path                                    | Scope                 |
| --------------------------------------- | --------------------- |
| `src/…`                                 | `app`                 |
| `src-tauri/…`                           | `core`                |
| `.github/workflows/…`, `scripts/…`      | `ci`                  |
| root configs, `docs/`, lockfiles, …     | none (omit the scope) |

- One scope per commit; split commits that touch several. A change to a Tauri command and its UI caller may go in one `feat` without scope only when they can't build apart.
- `!` = breaking change (e.g. changed command signature, snapshot format).
- Types: `build chore ci docs feat fix perf refactor revert style test`.
- Checked by `.husky/commit-msg` → `scripts/lint/commit-msg.sh`.

**Agents:** suggest the commit(s) after a job; commit only after the developer accepts. No `Co-Authored-By` trailer.

## Releases

Tag `vX.Y.Z` on `main` (SemVer; the version in `package.json`, `src-tauri/Cargo.toml` and `tauri.conf.json` must match). The release workflow builds macOS (`.dmg`), Linux (`.AppImage`, `.deb`) and Android (`.apk`) and attaches them to a GitHub Release.

## CI (GitHub Actions)

| Trigger       | Runs                                                      |
| ------------- | --------------------------------------------------------- |
| PR into main  | lint, typecheck, `vitest`, `cargo clippy`, `cargo test`   |
| Tag `v*`      | the above + `tauri-action` builds for all targets         |
