import type { Change, TransferSummary, VariableMeta } from '@/api';

export const variableId = (meta: VariableMeta) =>
  JSON.stringify([meta.key, meta.scope]);

/** Builds review drafts without replacing existing drafts or unapproved destination variables. */
export const transferChanges = (
  transfer: TransferSummary,
  variables: VariableMeta[],
  drafted: Set<string>,
  canOverwrite: boolean,
): Change[] =>
  transfer.variables.flatMap((meta): Change[] => {
    if (drafted.has(variableId(meta))) return [];
    const current = variables.find((v) => variableId(v) === variableId(meta));
    if (current && !canOverwrite) return [];
    return [
      {
        type: 'transfer',
        transferId: transfer.id,
        meta,
        baseVersion: current?.version ?? null,
      },
    ];
  });
