import type { Flags, VariableKind, VariableMeta } from '@/api';

export type ListFilter = {
  search: string;
  kind: VariableKind | 'all';
  flag: keyof Flags | 'any';
};

export const filterVariables = (vars: VariableMeta[], filter: ListFilter) => {
  const search = filter.search.trim().toLowerCase();
  return vars
    .filter((v) => !search || v.key.toLowerCase().includes(search))
    .filter((v) => filter.kind === 'all' || v.kind === filter.kind)
    .filter((v) => filter.flag === 'any' || v.flags[filter.flag])
    .sort(
      (a, b) => a.key.localeCompare(b.key) || a.scope.localeCompare(b.scope),
    );
};
