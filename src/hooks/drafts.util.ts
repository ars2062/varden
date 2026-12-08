import type { Change, ChangeResult } from '@/api';

/** The `(key, scope)` a change applies to. */
export const changeTarget = (change: Change) => {
  switch (change.type) {
    case 'delete':
    case 'restore':
      return { key: change.key, scope: change.scope };
    case 'transfer':
      return { key: change.meta.key, scope: change.meta.scope };
    case 'copy':
      return { key: change.key, scope: change.toScope };
    default:
      return { key: change.var.meta.key, scope: change.var.meta.scope };
  }
};

const isTarget = (change: Change, key: string, scope: string) => {
  const target = changeTarget(change);
  return target.key === key && target.scope === scope;
};

/** Merges `next` into an earlier draft for the same target, keeping what was loaded from the server. */
const merge = (previous: Change, next: Change): Change | null => {
  const base = previous.type === 'create' ? null : previous.baseVersion;
  if (
    next.type === 'copy' ||
    next.type === 'restore' ||
    next.type === 'transfer'
  )
    return { ...next, baseVersion: base };
  if (base === null) {
    return next.type === 'delete' ? null : { type: 'create', var: next.var };
  }
  return next.type === 'delete'
    ? { ...next, baseVersion: base }
    : { type: 'update', var: next.var, baseVersion: base };
};

/**
 * Adds a change to the drafts, combining it with any earlier draft for the same key and scope.
 *
 * @returns a new array; the input is not mutated
 */
export const upsertDraft = (drafts: Change[], next: Change): Change[] => {
  const { key, scope } = changeTarget(next);
  const index = drafts.findIndex((d) => isTarget(d, key, scope));
  if (index === -1) return [...drafts, next];
  const merged = merge(drafts[index], next);
  return merged
    ? drafts.map((d, i) => (i === index ? merged : d))
    : drafts.filter((_, i) => i !== index);
};

export const removeDraft = (drafts: Change[], key: string, scope: string) =>
  drafts.filter((d) => !isTarget(d, key, scope));

const sameChange = (a: Change, b: Change) =>
  JSON.stringify(a) === JSON.stringify(b);

/**
 * Removes the drafts an apply wrote, leaving conflicts, failures, drafts added while the apply
 * ran, and drafts edited again since they were sent.
 *
 * @param sent the changes passed to the apply, in order
 * @param results one result per sent change
 */
export const dropApplied = (
  drafts: Change[],
  sent: Change[],
  results: ChangeResult[],
) => {
  const applied = sent.filter((_, index) => results[index]?.type === 'applied');
  return drafts.filter(
    (draft) => !applied.some((change) => sameChange(change, draft)),
  );
};

/**
 * Re-targets a conflicted draft at the server's current state, so applying it overwrites
 * whatever changed there.
 *
 * @param currentVersion the server's current version, `null` when the variable no longer exists
 */
export const rebaseDraft = (
  drafts: Change[],
  key: string,
  scope: string,
  currentVersion: string | null,
): Change[] =>
  drafts.flatMap((draft): Change[] => {
    if (!isTarget(draft, key, scope)) return [draft];
    if (
      draft.type === 'copy' ||
      draft.type === 'restore' ||
      draft.type === 'transfer'
    )
      return [{ ...draft, baseVersion: currentVersion }];
    if (draft.type === 'delete') {
      return currentVersion === null
        ? []
        : [{ ...draft, baseVersion: currentVersion }];
    }
    return currentVersion === null
      ? [{ type: 'create', var: draft.var }]
      : [{ type: 'update', var: draft.var, baseVersion: currentVersion }];
  });
