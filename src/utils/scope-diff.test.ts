import type { VariableMeta } from '@/api';

import { compareScopes } from './scope-diff.util';

const meta = (key: string, scope: string, version: string): VariableMeta => ({
  key,
  scope,
  kind: 'Env',
  flags: { protected: false, masked: false, hidden: false, raw: false },
  version,
});

describe('compareScopes', () => {
  const vars = [
    meta('SAME', 'develop', 'v1'),
    meta('SAME', 'main', 'v1'),
    meta('DIFF', 'develop', 'v1'),
    meta('DIFF', 'main', 'v2'),
    meta('ONLY_DEV', 'develop', 'v1'),
    meta('ONLY_MAIN', 'main', 'v1'),
    meta('STAR', '*', 'v1'),
  ];

  it('groups keys by exact scope', () => {
    const diff = compareScopes(vars, 'develop', 'main');
    expect(diff.onlyInA.map((m) => m.key)).toEqual(['ONLY_DEV']);
    expect(diff.onlyInB.map((m) => m.key)).toEqual(['ONLY_MAIN']);
    expect(
      diff.different.map(([a, b]) => [a.key, a.version, b.version]),
    ).toEqual([['DIFF', 'v1', 'v2']]);
    expect(diff.same.map((m) => m.key)).toEqual(['SAME']);
  });
});

describe('compareScopes with hidden variables', () => {
  it('never reports two hidden values as identical', () => {
    const hidden = (scope: string): VariableMeta => ({
      ...meta('SECRET', scope, 'same-flags-version'),
      flags: { protected: false, masked: true, hidden: true, raw: false },
    });
    const diff = compareScopes(
      [hidden('develop'), hidden('main')],
      'develop',
      'main',
    );
    expect(diff.same).toEqual([]);
    expect(diff.hidden.map((m) => m.key)).toEqual(['SECRET']);
  });
});
