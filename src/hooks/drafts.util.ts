import type { Change } from '@/api';

/** The `(key, scope)` a change applies to. */
export const changeTarget = (change: Change) =>
  change.type === 'delete'
    ? { key: change.key, scope: change.scope }
    : { key: change.var.meta.key, scope: change.var.meta.scope };

const isTarget = (change: Change, key: string, scope: string) => {
  const target = changeTarget(change);
  return target.key === key && target.scope === scope;
};

/** Merges `next` into an earlier draft for the same target, keeping what was loaded from the server. */
const merge = (previous: Change, next: Change): Change | null => {
  if (previous.type === 'create') {
    return next.type === 'delete' ? null : { type: 'create', var: next.var };
  }
  return { ...next, baseVersion: previous.baseVersion } as Change;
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
