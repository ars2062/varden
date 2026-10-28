import { useLocalStorage } from '@mantine/hooks';
import { useCallback } from 'react';

import type { Collection } from '@/api';
import { sameCollection } from '@/utils';

export type RecentCollection = {
  connectionId: string;
  collection: Collection;
  path: string;
};

const MAX_RECENT = 8;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isCollection = (value: unknown): value is Collection =>
  isRecord(value) &&
  (value.kind === 'project' || value.kind === 'group') &&
  typeof value.id === 'number';

/**
 * Reads stored entries, converting v0.3 project entries (`projectId`) and dropping anything
 * malformed.
 */
export const normalizeRecent = (stored: unknown[]): RecentCollection[] =>
  stored.flatMap((entry): RecentCollection[] => {
    if (
      !isRecord(entry) ||
      typeof entry.connectionId !== 'string' ||
      typeof entry.path !== 'string'
    )
      return [];
    const { connectionId, path } = entry;
    if (isCollection(entry.collection))
      return [{ connectionId, collection: entry.collection, path }];
    if (typeof entry.projectId === 'number')
      return [
        {
          connectionId,
          collection: { kind: 'project', id: entry.projectId },
          path,
        },
      ];
    return [];
  });

/** Puts `entry` first, removing an earlier entry for the same collection. */
export const rememberRecent = (
  list: RecentCollection[],
  entry: RecentCollection,
): RecentCollection[] =>
  [
    entry,
    ...list.filter(
      (r) =>
        !(
          r.connectionId === entry.connectionId &&
          sameCollection(r.collection, entry.collection)
        ),
    ),
  ].slice(0, MAX_RECENT);

/**
 * Projects and groups opened lately, newest first. Stored per viewer in localStorage (ids and
 * paths only), under the v0.3 key so earlier entries carry over.
 */
export const useRecentCollections = () => {
  const [stored, setStored] = useLocalStorage<unknown[]>({
    key: 'varden:recent-projects',
    defaultValue: [],
  });
  const recent = normalizeRecent(Array.isArray(stored) ? stored : []);

  const remember = useCallback(
    (entry: RecentCollection) =>
      setStored((current) =>
        rememberRecent(
          normalizeRecent(Array.isArray(current) ? current : []),
          entry,
        ),
      ),
    [setStored],
  );

  const forgetConnection = useCallback(
    (connectionId: string) =>
      setStored((current) =>
        normalizeRecent(Array.isArray(current) ? current : []).filter(
          (r) => r.connectionId !== connectionId,
        ),
      ),
    [setStored],
  );

  return { recent, remember, forgetConnection };
};
