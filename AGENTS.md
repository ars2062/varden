# Agent guide — Varden

Tauri 2 app (Rust core in `src-tauri/`, React + TypeScript UI in `src/`) for managing GitLab CI/CD variables across environment scopes. Targets macOS, Linux, Windows and Android.
This file is a **router**: find your task below and read only the linked doc. Don't scan the repo to rediscover conventions.

## Rules for agents

1. **Keep these docs current.** When a convention changes, a new one is agreed, or the user asks to "add a rule", update the matching file in `docs/conventions/` (and this router if a new task appears) in the same job. When you fix an item from `docs/conventions/todo.md`, remove it.
2. **Deviation found?** Follow the documented convention in new code; add the old spot to `docs/conventions/todo.md` instead of fixing unrelated code.
3. **Commits:** after finishing a job, _suggest_ a commit (message + files). Only commit after the developer accepts. **No `Co-Authored-By` trailer.** Format: [git.md](docs/conventions/git.md).
4. **Secrets never leave the core.** Tokens and variable values are handled in Rust; the UI receives values only on explicit reveal. Never log a value, never put one in a URL, never write one to disk unencrypted.
5. **Public repo.** No real hostnames, project IDs, variable names or values from any employer. Use the demo data in fixtures.

## Decision tree

| I need to…                                              | Read                                                                |
| ------------------------------------------------------- | ------------------------------------------------------------------- |
| Find where something lives / what a module does         | [repository.md](docs/conventions/repository.md)                     |
| Create a file, component, hook, type, `index.ts`        | [code.md](docs/conventions/code.md)                                 |
| Add a Tauri command or touch the Rust core              | [code.md → Rust core](docs/conventions/code.md#rust-core-src-tauri) |
| Name a branch, write a commit, understand CI / releases | [git.md](docs/conventions/git.md)                                   |
| Know what's inconsistent and pending cleanup            | [todo.md](docs/conventions/todo.md)                                 |

Enforced by tooling (don't re-check by hand): commit messages (commit-msg hook); ESLint `--fix` (import order), Prettier and `rustfmt` on staged files (lint-staged pre-commit).
