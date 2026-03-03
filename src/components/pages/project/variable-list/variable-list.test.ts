import type { VariableMeta } from '@/api';

import { filterVariables } from './variable-list.util';

const meta = (
  key: string,
  scope: string,
  extra: Partial<VariableMeta> = {},
): VariableMeta => ({
  key,
  scope,
  kind: 'Env',
  flags: { protected: false, masked: false, hidden: false, raw: false },
  valueHash: null,
  ...extra,
});

const keys = (vars: VariableMeta[]) => vars.map((v) => `${v.key}@${v.scope}`);

describe('filterVariables', () => {
  const vars = [
    meta('DB_ENV', 'main', { kind: 'File' }),
    meta('API_URL', 'main'),
    meta('API_URL', '*', {
      flags: { protected: true, masked: false, hidden: false, raw: false },
    }),
  ];
  const all = { search: '', kind: 'all', flag: 'any' } as const;

  it('sorts by key then scope', () => {
    expect(keys(filterVariables(vars, all))).toEqual([
      'API_URL@*',
      'API_URL@main',
      'DB_ENV@main',
    ]);
  });

  it('searches keys case-insensitively', () => {
    expect(keys(filterVariables(vars, { ...all, search: 'db' }))).toEqual([
      'DB_ENV@main',
    ]);
  });

  it('filters by kind and flag', () => {
    expect(keys(filterVariables(vars, { ...all, kind: 'File' }))).toEqual([
      'DB_ENV@main',
    ]);
    expect(keys(filterVariables(vars, { ...all, flag: 'protected' }))).toEqual([
      'API_URL@*',
    ]);
  });
});
