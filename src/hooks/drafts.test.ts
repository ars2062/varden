import type { Change, Variable } from '@/api';

import { removeDraft, upsertDraft } from './drafts.util';

const variable = (key: string, scope: string, value: string): Variable => ({
  meta: {
    key,
    scope,
    kind: 'Env',
    flags: { protected: false, masked: false, hidden: false, raw: false },
    version: 'v0',
  },
  value,
});

const update = (
  key: string,
  scope: string,
  value: string,
  baseVersion: string,
): Change => ({
  type: 'update',
  var: variable(key, scope, value),
  baseVersion,
});

describe('upsertDraft', () => {
  it('replaces an earlier edit of the same key and scope', () => {
    const drafts = upsertDraft(
      [update('A', '*', 'x', 'h0')],
      update('A', '*', 'y', 'h0'),
    );
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({ type: 'update', var: { value: 'y' } });
  });

  it('keeps different scopes apart', () => {
    const drafts = upsertDraft(
      [update('A', '*', 'x', 'h0')],
      update('A', 'main', 'y', 'h1'),
    );
    expect(drafts).toHaveLength(2);
  });

  it('keeps the original base hash across edits', () => {
    const drafts = upsertDraft(
      [update('A', '*', 'x', 'h0')],
      update('A', '*', 'y', 'h-other'),
    );
    expect(drafts[0]).toMatchObject({ baseVersion: 'h0' });
  });

  it('keeps a new key a create when edited again', () => {
    const create: Change = { type: 'create', var: variable('NEW', '*', 'x') };
    const drafts = upsertDraft([create], update('NEW', '*', 'y', 'ignored'));
    expect(drafts).toEqual([
      { type: 'create', var: variable('NEW', '*', 'y') },
    ]);
  });

  it('drops a create that is then deleted', () => {
    const create: Change = { type: 'create', var: variable('NEW', '*', 'x') };
    const drafts = upsertDraft([create], {
      type: 'delete',
      key: 'NEW',
      scope: '*',
      baseVersion: 'v0',
    });
    expect(drafts).toEqual([]);
  });

  it('turns an edited update into a delete with the original base', () => {
    const drafts = upsertDraft([update('A', '*', 'x', 'h0')], {
      type: 'delete',
      key: 'A',
      scope: '*',
      baseVersion: 'h-other',
    });
    expect(drafts).toEqual([
      { type: 'delete', key: 'A', scope: '*', baseVersion: 'h0' },
    ]);
  });
});

describe('removeDraft', () => {
  it('removes only the matching key and scope', () => {
    const drafts = removeDraft(
      [update('A', '*', 'x', 'h0'), update('A', 'main', 'y', 'h1')],
      'A',
      '*',
    );
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({ var: { meta: { scope: 'main' } } });
  });
});
