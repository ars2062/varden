import type { SnapshotEntryMeta, VariableMeta } from '@/api';

import { restoreChanges } from './history-view.util';

const meta = (key: string, scope: string, version: string): VariableMeta => ({
  key,
  scope,
  kind: 'Env',
  flags: { protected: false, masked: false, hidden: false, raw: false },
  version,
});

const entry = (
  key: string,
  scope: string,
  state: SnapshotEntryMeta['state'],
): SnapshotEntryMeta => ({ key, scope, state });

describe('restoreChanges', () => {
  const id = '1764170000000-ab12cd34';
  const variables = [
    meta('API_URL', 'main', 'a2'),
    meta('NEW_FLAG', '*', 'n1'),
  ];

  it('bases each restore on the current version, or null when absent now', () => {
    expect(
      restoreChanges(
        id,
        [
          entry('API_URL', 'main', 'present'),
          entry('CDN_URL', '*', 'present'),
          entry('NEW_FLAG', '*', 'absent'),
        ],
        variables,
      ),
    ).toEqual([
      {
        type: 'restore',
        snapshotId: id,
        key: 'API_URL',
        scope: 'main',
        baseVersion: 'a2',
      },
      {
        type: 'restore',
        snapshotId: id,
        key: 'CDN_URL',
        scope: '*',
        baseVersion: null,
      },
      {
        type: 'restore',
        snapshotId: id,
        key: 'NEW_FLAG',
        scope: '*',
        baseVersion: 'n1',
      },
    ]);
  });

  it('skips hidden entries', () => {
    expect(
      restoreChanges(id, [entry('TOKEN', 'main', 'hidden')], variables),
    ).toEqual([]);
  });

  it('skips absent entries that are still absent', () => {
    expect(
      restoreChanges(id, [entry('GONE', '*', 'absent')], variables),
    ).toEqual([]);
  });
});
