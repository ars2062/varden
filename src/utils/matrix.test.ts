import type { VariableMeta } from '@/api';

import { buildMatrix, resolveScope, scopeMatches } from './matrix.util';

const meta = (key: string, scope: string): VariableMeta => ({
  key,
  scope,
  kind: 'Env',
  flags: { protected: false, masked: false, hidden: false, raw: false },
  valueHash: null,
});

describe('buildMatrix', () => {
  const matrix = buildMatrix([
    meta('API_URL', '*'),
    meta('API_URL', 'main'),
    meta('ONLY_MAIN', 'main'),
    meta('API_URL', 'develop'),
  ]);

  it('orders * first, then scopes alphabetically, keys alphabetically', () => {
    expect(matrix.scopes).toEqual(['*', 'develop', 'main']);
    expect(matrix.keys).toEqual(['API_URL', 'ONLY_MAIN']);
  });

  it('marks set, inherited and missing cells', () => {
    expect(matrix.cell('API_URL', 'main').state).toBe('set');
    expect(matrix.cell('API_URL', 'main').meta?.scope).toBe('main');
    expect(
      buildMatrix([meta('A', '*'), meta('B', 'develop')]).cell('A', 'develop')
        .state,
    ).toBe('inherited');
    expect(matrix.cell('ONLY_MAIN', 'develop').state).toBe('missing');
    expect(matrix.cell('ONLY_MAIN', '*').state).toBe('missing');
  });
});

describe('scopeMatches', () => {
  it('matches like GitLab environment scopes', () => {
    expect(scopeMatches('*', 'develop')).toBe(true);
    expect(scopeMatches('develop', 'develop')).toBe(true);
    expect(scopeMatches('review/*', 'review/app')).toBe(true);
    expect(scopeMatches('review/*', 'develop')).toBe(false);
    expect(scopeMatches('prod-*', 'prod-eu')).toBe(true);
    expect(scopeMatches('develop', 'develop-2')).toBe(false);
  });
});

describe('resolveScope', () => {
  const vars = [
    meta('API_URL', '*'),
    meta('API_URL', 'review/*'),
    meta('API_URL', 'review/app'),
  ];
  const scopeFor = (env: string) => resolveScope(vars, env)[0].scope;

  it('prefers exact over wildcard over *', () => {
    expect(scopeFor('review/app')).toBe('review/app');
    expect(scopeFor('review/x')).toBe('review/*');
    expect(scopeFor('develop')).toBe('*');
  });

  it('prefers the longest wildcard', () => {
    expect(
      resolveScope([meta('A', 'r*'), meta('A', 'review/*')], 'review/x')[0]
        .scope,
    ).toBe('review/*');
  });

  it('omits keys without a matching scope', () => {
    expect(
      resolveScope([meta('A', '*'), meta('B', 'main')], 'develop').map(
        (v) => v.key,
      ),
    ).toEqual(['A']);
  });
});
