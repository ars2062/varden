import type { Change } from '@/api';

import { unappliedChanges } from './review-view.util';

const del = (key: string): Change => ({
  type: 'delete',
  key,
  scope: '*',
  baseHash: null,
});

describe('unappliedChanges', () => {
  it('keeps every change that was not applied', () => {
    expect(
      unappliedChanges(
        [del('A'), del('B'), del('C')],
        [
          { type: 'applied' },
          { type: 'conflict', currentHash: null },
          { type: 'applied' },
        ],
      ),
    ).toEqual([del('B')]);
  });
});
