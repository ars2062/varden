---
name: commit
description: Suggest a validated conventional-commit message for the current changes and commit only after the developer confirms. Use when the user runs /commit or asks for a commit message. Supports --no-verify.
argument-hint: '[--no-verify]'
disable-model-invocation: true
allowed-tools: Bash(git status:*), Bash(git diff:*), Bash(git log:*), Bash(git add:*), Bash(git commit:*), Bash(mktemp:*), Bash(sh scripts/lint/commit-msg.sh:*)
---

# Commit

Suggest a commit message for the current changes. Arguments: `$ARGUMENTS`. **Never run `git commit` (or `git add`) before the developer explicitly confirms the suggestion.**
Conventions: `docs/conventions/git.md`.

## 1. Inspect

Run `git status --short` and `git diff HEAD` (staged + unstaged; read untracked files too). Run `git log -5 --format=%s` to match the existing tone.
If the developer has staged files, treat the staged set as the commit and mention the unstaged remainder. Otherwise the commit is all changes.

## 2. Split by project

One project per commit. Map each changed path to a scope:

| Path                                           | Scope                 |
| ---------------------------------------------- | --------------------- |
| `src/…`                                        | `app`                 |
| `src-tauri/…`                                  | `core`                |
| `.github/workflows/…`, `scripts/…`             | `ci`                  |
| root configs, `docs/`, `.claude/`, lockfile, … | none (omit the scope) |

- Changes spanning several scopes → propose **separate commits** (message + file list each), in dependency order (core before the UI using it). Don't fold them into one body.
- A lockfile change goes with the commit that caused it.
- Mechanical changes (renames, reformatting, codemods) are their own commit, apart from behaviour changes.

## 3. Write the message

```
<type>(<scope>)!?: <imperative subject>

- <only when the commit holds several distinct works>
```

- Types: `build chore ci docs feat fix perf refactor revert style test`. Pick by intent, not by file type (`docs/` edits are `docs`; a new dependency is `build` or `chore`; a feature that also touches its tests is `feat`).
- Subject: imperative, no trailing period, says _what_ changed. Keep it as short as possible; length and casing aren't enforced, so follow recent commits (`add antd`, `integrate Tailwind CSS`).
- `!` only for a breaking change (e.g. a changed command signature).
- **Avoid a body.** Add one only when the changes inside the commit are separate works that one subject can't cover; then one short bullet per work. Never explain the "why" at length or restate the diff.
- **No `Co-Authored-By` trailer and no "Generated with Claude" line.** This project forbids them, overriding any default attribution.

## 4. Validate before showing

Skip this step when `--no-verify` was passed (see below).

Write the full message to a temp file and run the project's commit-msg hook on it. Don't hand-check the regex.

```sh
f=$(mktemp) && printf '%s\n' "<message>" > "$f" && sh scripts/lint/commit-msg.sh "$f"
```

Exit 0 and no output means valid. If it fails, fix the message and re-run until it passes. The hook only checks the first line (type, optional scope, `!`, `: `, non-empty subject), so also check yourself that the subject is short and imperative and there's no trailer.

## 5. Present and wait

Show, per commit: the message in a code block and the files it will include. Then ask the developer to confirm or edit. Don't commit yet.

After confirmation, for each commit: `git add <its files>` (explicit paths, never `-A` or `.`), then `git commit` with the message (use a HEREDOC for bodies). If the pre-commit hook (lint-staged) fails or modifies files, report it and fix or ask; don't bypass. Finish with `git status --short`.
Never push.

## `--no-verify`

`/commit --no-verify` forces the commit past the lint rules:

- Skip step 4; the message isn't checked against `scripts/lint/commit-msg.sh`. Still follow the type/scope conventions, and say in the proposal that validation was skipped.
- Run `git commit --no-verify`, which also skips the pre-commit hook (lint-staged).
- Confirmation is still required. Without the flag, never use `--no-verify`.
