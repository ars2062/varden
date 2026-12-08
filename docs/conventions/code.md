# Code: files, components, exports

## Which file do I create? (UI, `src/`)

Name = `<kebab-name>.<kind>.<ext>`. The kind suffix is **singular**, except `constants`.

| Creating…                            | File                        | Example                      |
| ------------------------------------ | --------------------------- | ---------------------------- |
| React component                      | `x.component.tsx`           | `scope-matrix.component.tsx` |
| Its styles (only if Mantine can't)   | `x.module.scss` (same stem) | `scope-matrix.module.scss`   |
| Route page                           | `x.page.tsx`                | `variables.page.tsx`         |
| Hook                                 | `x.hook.ts` / `.hook.tsx`   | `pending-changes.hook.ts`    |
| Types only                           | `x.type.ts`                 | `variable.type.ts`           |
| Constants                            | `x.constants.ts`            | `routes.constants.ts`        |
| Pure helpers                         | `x.util.ts`                 | `dotenv.util.ts`             |
| Validation schemas                   | `x.validation.ts`           | `variable.validation.ts`     |
| Tauri command wrappers + query hooks | `x.query.ts`                | `variables.query.ts`         |
| React provider                       | `x.provider.tsx`            | `session.provider.tsx`       |
| Router config                        | `x.router.tsx`              | `app.router.tsx`             |
| Mock/fixture data                    | `x.mock.ts`                 | `variables.mock.ts`          |
| Unit test                            | `x.test.ts`                 | `dotenv.test.ts`             |

Exceptions (framework-fixed names): `main.tsx`, `app.tsx`, config files, `index.ts`.

## Every directory has an `index.ts`

It re-exports the directory's public contents: `export * from './scope-matrix.component';`. Import from the directory, not the file.
Skip only for asset-only dirs and `pages/` (lazy-loaded; a barrel would merge route chunks).
Inside a directory, import siblings by file (`./matrix-cell.component`), not via the parent barrel, to avoid import cycles.

## Import paths

`@/` aliases `src/` (`tsconfig.json` `paths` + `vite.config.ts` `resolve.alias`, keep both in sync). Reach outside the current folder with `@/…`; never write a `../../..` chain. Siblings stay `./…`.

## Component shape

```tsx
import { Badge } from '@mantine/core';

export type ScopeBadgeProps = {
  scope: string;
  isInherited?: boolean;
};

export const ScopeBadge = (props: ScopeBadgeProps) => {
  const { scope, isInherited } = props;
  return <Badge variant={isInherited ? 'outline' : 'light'}>{scope}</Badge>;
};
```

- Props: `export type XProps = {…}` (not `interface`).
- Named `const` arrow export, `props` param, destructure on the first line. No `export function`, no destructuring in the signature.
- No long inline JSX or callbacks: extract them into their own component/hook/function.
- Booleans read as booleans: `isMasked`, `hasDraft`, `canEdit`.
- Default exports only for `*.page.tsx` (lazy routes).
- Class names: `clsx` for conditionals.

## UI and styling

- **Build with Mantine first** (`@mantine/core`, plus `notifications`, `spotlight`, `hooks`). Layout and spacing go through Mantine components and style props (`<Stack gap="md">`, `<Text c="dimmed">`), not hand-written CSS. Theme lives in `src/theme.ts`.
- Icons: `@tabler/icons-react`, `size={16}` in menus/buttons, `18`–`20` standalone.
- **Sass modules only for what Mantine can't express** (e.g. the sticky matrix column): BEM, nested with `&__element` / `&--modifier`, accessed as `styles['block__element']`, colours and radii from Mantine CSS variables (`var(--mantine-color-body)`), never hex values.
- Monospace input text: `styles={monoInput}` from `@/theme` (keeps the label in the UI font).
- Component tests render through `render` from `@/test.utils`, which wraps the Mantine provider.
- App icon: edit `src-tauri/icons/app-icon.svg` and its Android layers (`app-icon-android-bg.svg`, `-fg.svg`, `-mono.svg`: background, glyph within the centre 66% safe zone, themed-icon mask), then regenerate every size from the manifest with `pnpm tauri icon src-tauri/icons/app-icon.json` (delete the generated `ios/` folder). The in-app mark is `components/logo`.

## App folders

```
src/pages/                      # one flat <name>.page.tsx per route
src/components/<component>/     # shared components
src/components/pages/<feature>/ # a page's components grouped together
src/hooks/ src/constants/ src/utils/
src/api/                        # *.query.ts: typed invoke() wrappers + TanStack Query hooks
```

Each component gets its own folder: `x.component.tsx`, `index.ts`, plus optional `x.module.scss` (see UI and styling), `x.type.ts` / `x.util.ts`.

## Rust core (`src-tauri/`)

```
src-tauri/src/
  commands/     # #[tauri::command] fns, thin: validate input, call a backend, map errors
  backend/      # Backend trait + one module per provider (gitlab/, later k8s/)
  model/        # provider-neutral types: Collection, Variable, Scope, Change
  secrets/      # keychain / keystore access
  snapshots/    # encrypted pre-apply snapshots (SnapshotStore) and their key
  apply.rs      # applies changes with conflict checks; resolves Copy/Restore; captures snapshots
```

- The UI talks only to `commands/`. Commands never return raw values unless the call is an explicit reveal.
- Errors: one `thiserror` enum, serialized to the UI as `{ code, message }`. Messages never contain values or tokens.
- Provider-neutral first: `model/` knows nothing about GitLab. GitLab field names (`environment_scope`, `variable_type`) stay inside `backend/gitlab/`.
- Types shared with the UI are exported with `tauri-specta` into `src/api/generated/bindings.ts` (committed). Regenerate with `pnpm bindings` (also runs on every `pnpm tauri dev`); don't hand-write mirrors.
- New command: add it to `commands/handlers.rs` (thin, delegates to `AppState`), register it in `commands::builder()`, run `pnpm bindings`.

## Variable transfers

- Full-variable copy/paste uses immutable session-only Rust batches, not the system clipboard. UI drafts carry a batch ID and metadata, never transferred values. A new copy must not change earlier paste drafts.
- Paste/import preserves keys, scopes, kinds and flags; it stages drafts for Review. Existing destination variables require explicit overwrite approval; existing drafts are skipped. Normal conflict checks and encrypted pre-apply snapshots still apply.
- Import/export uses versioned, password-encrypted `.varden` archives (Argon2id, XChaCha20-Poly1305); plaintext exports are not supported. Archive parsing is bounded to 16 MiB and errors must not echo file contents or passwords. Hidden/unavailable values cannot be transferred.
- Copy value is an explicit disclosure to the native system clipboard, with a plaintext/history warning; the command returns no value. Full copy and value-only copy have distinct shortcuts. Project shortcuts ignore text inputs and open dialogs: Ctrl/⌘+Shift+C/V copies/pastes variables, Ctrl/⌘+Alt+C copies one value, Ctrl/⌘+Shift+E/I exports/imports.
