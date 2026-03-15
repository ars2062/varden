import { createContext, type ReactNode, use, useMemo, useState } from 'react';

import type { Change } from '@/api';

import { changeTarget, removeDraft, upsertDraft } from './drafts.util';

export type Drafts = {
  changes: Change[];
  upsert: (change: Change) => void;
  discard: (key: string, scope: string) => void;
  clear: () => void;
  replaceAll: (changes: Change[]) => void;
  draftFor: (key: string, scope: string) => Change | undefined;
};

const DraftsContext = createContext<Drafts | null>(null);

export type DraftsProviderProps = {
  children: ReactNode;
};

/** Holds drafted changes for one project, in memory only (drafts may contain values). */
export const DraftsProvider = (props: DraftsProviderProps) => {
  const { children } = props;
  const [changes, setChanges] = useState<Change[]>([]);

  const drafts = useMemo<Drafts>(() => {
    const upsert = (change: Change) =>
      setChanges((c) => upsertDraft(c, change));
    const discard = (key: string, scope: string) =>
      setChanges((c) => removeDraft(c, key, scope));
    const clear = () => setChanges([]);
    const replaceAll = (next: Change[]) => setChanges(next);
    const draftFor = (key: string, scope: string) =>
      changes.find((c) => {
        const target = changeTarget(c);
        return target.key === key && target.scope === scope;
      });
    return { changes, upsert, discard, clear, replaceAll, draftFor };
  }, [changes]);

  return <DraftsContext value={drafts}>{children}</DraftsContext>;
};

export const useDrafts = () => {
  const drafts = use(DraftsContext);
  if (!drafts) throw new globalThis.Error('useDrafts needs a DraftsProvider');
  return drafts;
};
