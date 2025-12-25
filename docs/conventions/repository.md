# Repository map

| Path                     | What                                                        |
| ------------------------ | ----------------------------------------------------------- |
| `src/`                   | React UI (Vite). Talks to the core only through `src/api/`  |
| `src/api/generated/`     | Types exported from Rust. Generated, don't edit             |
| `src-tauri/`             | Rust core: commands, backends, secret storage               |
| `src-tauri/gen/android/` | Generated Android project (`tauri android init`)            |
| `scripts/lint/`          | Git hook scripts                                            |
| `docs/conventions/`      | How we do things here (index: [AGENTS.md](../../AGENTS.md)) |
| `.github/`               | Issue templates, workflows                                  |
