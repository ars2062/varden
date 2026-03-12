import type { VariableMeta } from '@/api';

/** Whether GitLab environment scope `pattern` applies to `env`; `*` matches any run of characters. */
export const scopeMatches = (pattern: string, env: string) => {
  const escaped = pattern
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`^${escaped.join('.*')}$`).test(env);
};

/** Mirrors the core's `resolve` ranking: exact, then longest wildcard, then `*`. */
const specificity = (pattern: string, env: string): number | null => {
  if (pattern === env) return Number.MAX_SAFE_INTEGER;
  if (pattern === '*') return 0;
  return scopeMatches(pattern, env) ? pattern.length : null;
};

/** The variables a pipeline in environment `env` receives: one per key, the most specific scope. */
export const resolveScope = (
  vars: VariableMeta[],
  env: string,
): VariableMeta[] => {
  const best = new Map<string, { meta: VariableMeta; rank: number }>();
  for (const meta of vars) {
    const rank = specificity(meta.scope, env);
    if (rank === null) continue;
    const current = best.get(meta.key);
    if (!current || rank > current.rank) best.set(meta.key, { meta, rank });
  }
  return [...best.values()]
    .map((b) => b.meta)
    .sort((a, b) => a.key.localeCompare(b.key));
};

export type CellState = 'set' | 'inherited' | 'missing';
export type MatrixCell = { state: CellState; meta?: VariableMeta };

export type Matrix = {
  keys: string[];
  scopes: string[];
  cell: (key: string, scope: string) => MatrixCell;
};

const sortScopes = (scopes: Iterable<string>) =>
  [...new Set(scopes)].sort((a, b) =>
    a === '*' ? -1 : b === '*' ? 1 : a.localeCompare(b),
  );

/**
 * Builds the key × scope grid. A cell is `set` when the key has that exact scope, `inherited`
 * when another of its scopes (`*` or a wildcard) applies there, `missing` otherwise.
 *
 * @param extraScopes columns to show even when no variable uses them yet
 */
export const buildMatrix = (
  vars: VariableMeta[],
  extraScopes: string[] = [],
): Matrix => {
  const byKey = new Map<string, VariableMeta[]>();
  for (const meta of vars)
    byKey.set(meta.key, [...(byKey.get(meta.key) ?? []), meta]);
  return {
    keys: [...byKey.keys()].sort(),
    scopes: sortScopes([...vars.map((v) => v.scope), ...extraScopes]),
    cell: (key, scope) => {
      const entries = byKey.get(key) ?? [];
      const exact = entries.find((m) => m.scope === scope);
      if (exact) return { state: 'set', meta: exact };
      const source = resolveScope(entries, scope)[0];
      return source && scope !== '*'
        ? { state: 'inherited', meta: source }
        : { state: 'missing' };
    },
  };
};
