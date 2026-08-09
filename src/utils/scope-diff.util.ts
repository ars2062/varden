import type { VariableMeta } from '@/api';

export type ScopeDiff = {
  onlyInA: VariableMeta[];
  onlyInB: VariableMeta[];
  different: [VariableMeta, VariableMeta][];
  same: VariableMeta[];
  /** Hidden in both scopes: GitLab returns no value, so they can't be compared. */
  hidden: VariableMeta[];
};

/**
 * Compares the variables set exactly in scopes `a` and `b`, by key. Uses version fingerprints,
 * which cover kind, flags and value, so no values are needed.
 */
export const compareScopes = (
  vars: VariableMeta[],
  a: string,
  b: string,
): ScopeDiff => {
  const inScope = (scope: string) =>
    new Map(vars.filter((v) => v.scope === scope).map((v) => [v.key, v]));
  const left = inScope(a);
  const right = inScope(b);
  const keys = [...new Set([...left.keys(), ...right.keys()])].sort();
  const diff: ScopeDiff = {
    onlyInA: [],
    onlyInB: [],
    different: [],
    same: [],
    hidden: [],
  };
  for (const key of keys) {
    const x = left.get(key);
    const y = right.get(key);
    if (x && !y) diff.onlyInA.push(x);
    else if (y && !x) diff.onlyInB.push(y);
    else if (x && y) {
      if (x.flags.hidden && y.flags.hidden) diff.hidden.push(x);
      else if (x.version === y.version) diff.same.push(x);
      else diff.different.push([x, y]);
    }
  }
  return diff;
};
