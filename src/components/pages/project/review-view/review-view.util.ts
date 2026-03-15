import type { Change, ChangeResult } from '@/api';

/** The changes to keep as drafts after an apply: everything not reported as applied. */
export const unappliedChanges = (changes: Change[], results: ChangeResult[]) =>
  changes.filter((_, index) => results[index]?.type !== 'applied');
