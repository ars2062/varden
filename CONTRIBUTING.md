# Contributing

Read this once; after that, the [conventions docs](docs/conventions/) answer "how do we do X here?".

## Setup

1. Node 24, pnpm 11, Rust stable (`rustup`), and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS. Android builds also need Android Studio, the NDK and `rustup target add aarch64-linux-android`.
2. `pnpm install` (also installs the git hooks).
3. Desktop: `pnpm tauri dev`. Android: `pnpm tauri android dev`.

To try it without a real GitLab, run `docker run -p 8080:80 gitlab/gitlab-ce`, create a project, and use a personal access token with the `api` scope.

## Workflow

1. Branch from `main`: `<type>/<name>`, e.g. `feat/scope-matrix`.
2. Conventional commits with a scope: `feat(app): add scope matrix`. The commit-msg hook checks this.
3. Open a PR into `main`. CI runs lint, typecheck and tests for both the UI and the core.

Full rules: [git.md](docs/conventions/git.md). Code layout: [code.md](docs/conventions/code.md).

## Security

Never paste real tokens or variable values into issues, tests, fixtures or screenshots. Report vulnerabilities privately through GitHub's security advisories, not public issues.
