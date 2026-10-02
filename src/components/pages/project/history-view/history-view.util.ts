import type { Change, SnapshotEntryMeta, VariableMeta } from '@/api';

/**
 * The restore drafts that put `entries` back, based on the current server state.
 *
 * Hidden entries can't be restored and absent entries that are still absent need nothing,
 * so both are left out.
 */
export const restoreChanges = (
  snapshotId: string,
  entries: SnapshotEntryMeta[],
  variables: VariableMeta[],
): Change[] =>
  entries.flatMap((entry): Change[] => {
    const current = variables.find(
      (v) => v.key === entry.key && v.scope === entry.scope,
    );
    if (entry.state === 'hidden' || (entry.state === 'absent' && !current))
      return [];
    return [
      {
        type: 'restore',
        snapshotId,
        key: entry.key,
        scope: entry.scope,
        baseVersion: current?.version ?? null,
      },
    ];
  });
