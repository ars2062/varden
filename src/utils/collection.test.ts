import { describe, expect, it } from 'vitest';

import {
  collectionPrefix,
  collectionUrl,
  sameCollection,
} from './collection.util';

describe('collection urls', () => {
  it('routes groups under /g/', () => {
    expect(
      collectionUrl(
        'demo',
        { kind: 'group', id: 12 },
        'matrix',
        'demo/platform',
      ),
    ).toBe('/c/demo/g/12/matrix?path=demo%2Fplatform');
  });

  it('keeps project urls unchanged', () => {
    expect(
      collectionUrl(
        'demo',
        { kind: 'project', id: 7 },
        'history',
        'demo/web-app',
      ),
    ).toBe('/c/demo/p/7/history?path=demo%2Fweb-app');
    expect(collectionPrefix('demo', { kind: 'project', id: 7 })).toBe(
      '/c/demo/p/7/',
    );
  });

  it('tells a project from a group with the same id', () => {
    expect(
      sameCollection({ kind: 'project', id: 7 }, { kind: 'group', id: 7 }),
    ).toBe(false);
    expect(
      sameCollection({ kind: 'group', id: 7 }, { kind: 'group', id: 7 }),
    ).toBe(true);
  });
});
