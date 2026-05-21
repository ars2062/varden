import { notifications } from '@mantine/notifications';
import { createContext, type ReactNode, use, useMemo, useState } from 'react';

import type { Change, ChangeResult } from '@/api';

import {
  changeTarget,
  dropApplied,
  rebaseDraft,
  removeDraft,
  upsertDraft,
} from './drafts.util';

export type LastApply = { changes: Change[]; results: ChangeResult[] };

export type Drafts = {
  changes: Change[];
  lastApply: LastApply | null;
  upsert: (change: Change) => void;
  discard: (key: string, scope: string) => void;
  clear: () => void;
  rebase: (key: string, scope: string, currentVersion: string | null) => void;
  /** Records an apply's results and removes the drafts it wrote. Safe to call after unmount. */
  settleApply: (sent: Change[], results: ChangeResult[]) => void;
  draftFor: (key: string, scope: string) => Change | undefined;
};

const applySummary = (results: ChangeResult[]) => {
  const applied = results.filter((r) => r.type === 'applied').length;
  const problems = results.length - applied;
  return problems === 0
    ? {
        color: 'teal',
        title: 'Applied',
        message: `${applied} change${applied === 1 ? '' : 's'} written to GitLab.`,
      }
    : {
        color: 'yellow',
        title: `${problems} change${problems === 1 ? '' : 's'} need attention`,
        message: `${applied} applied. See Review for details.`,
      };
};

const DraftsContext = createContext<Drafts | null>(null);

export type DraftsProviderProps = {
  children: ReactNode;
};

/** Holds drafted changes for one project, in memory only (drafts may contain values). */
export const DraftsProvider = (props: DraftsProviderProps) => {
  const { children } = props;
  const [changes, setChanges] = useState<Change[]>([]);
  const [lastApply, setLastApply] = useState<LastApply | null>(null);

  const drafts = useMemo<Drafts>(() => {
    const upsert = (change: Change) =>
      setChanges((c) => upsertDraft(c, change));
    const discard = (key: string, scope: string) =>
      setChanges((c) => removeDraft(c, key, scope));
    const clear = () => setChanges([]);
    const rebase = (
      key: string,
      scope: string,
      currentVersion: string | null,
    ) => setChanges((c) => rebaseDraft(c, key, scope, currentVersion));
    const settleApply = (sent: Change[], results: ChangeResult[]) => {
      setLastApply({ changes: sent, results });
      notifications.show(applySummary(results));
      setChanges((c) => dropApplied(c, sent, results));
    };
    const draftFor = (key: string, scope: string) =>
      changes.find((c) => {
        const target = changeTarget(c);
        return target.key === key && target.scope === scope;
      });
    return {
      changes,
      lastApply,
      upsert,
      discard,
      clear,
      rebase,
      settleApply,
      draftFor,
    };
  }, [changes, lastApply]);

  return <DraftsContext value={drafts}>{children}</DraftsContext>;
};

export const useDrafts = () => {
  const drafts = use(DraftsContext);
  if (!drafts) throw new globalThis.Error('useDrafts needs a DraftsProvider');
  return drafts;
};
