import { describe, expect, it } from 'vitest';

import {
  normalizeRecent,
  type RecentCollection,
  rememberRecent,
} from './recent-collections.hook';

const project7: RecentCollection = {
  connectionId: 'demo',
  collection: { kind: 'project', id: 7 },
  path: 'demo/web-app',
};
const group7: RecentCollection = {
  connectionId: 'demo',
  collection: { kind: 'group', id: 7 },
  path: 'demo/platform',
};

describe('normalizeRecent', () => {
  it('reads v0.3 entries as projects', () => {
    expect(
      normalizeRecent([
        { connectionId: 'demo', projectId: 7, path: 'demo/web-app' },
      ]),
    ).toEqual([project7]);
  });

  it('keeps current entries and drops malformed ones', () => {
    expect(
      normalizeRecent([group7, null, { connectionId: 'demo' }, 'x']),
    ).toEqual([group7]);
  });
});

describe('rememberRecent', () => {
  it('keeps a project and a group with the same id apart', () => {
    expect(rememberRecent([project7], group7)).toEqual([group7, project7]);
  });

  it('moves a reopened entry to the front without duplicating it', () => {
    expect(rememberRecent([group7, project7], project7)).toEqual([
      project7,
      group7,
    ]);
  });
});
