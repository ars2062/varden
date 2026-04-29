import type { Change } from '@/api';

import { unappliedChanges } from './review-view.util';

const del = (key: string): Change => ({
  type: 'delete',
  key,
  scope: '*',
  baseVersion: 'v0',
});

describe('unappliedChanges', () => {
  it('keeps every change that was not applied', () => {
    expect(
      unappliedChanges(
        [del('A'), del('B'), del('C')],
        [
          { type: 'applied' },
          { type: 'conflict', currentVersion: null },
          { type: 'applied' },
        ],
      ),
    ).toEqual([del('B')]);
  });
});
