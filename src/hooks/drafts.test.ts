import type { Change, Variable } from '@/api';

import {
  changeTarget,
  dropApplied,
  rebaseDraft,
  removeDraft,
  upsertDraft,
} from './drafts.util';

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

describe('dropApplied', () => {
  it('removes applied targets and keeps conflicts and drafts added meanwhile', () => {
    const sent = [update('A', '*', 'x', 'h0'), update('B', '*', 'x', 'h0')];
    const addedDuringApply = update('C', '*', 'x', 'h0');
    const drafts = dropApplied([...sent, addedDuringApply], sent, [
      { type: 'applied' },
      { type: 'conflict', currentVersion: 'h1' },
    ]);
    expect(drafts.map((d) => changeTarget(d).key)).toEqual(['B', 'C']);
  });

  it('keeps a target that was edited again while applying', () => {
    const sent = [update('A', '*', 'x', 'h0')];
    const reEdited = update('A', '*', 'y', 'h0');
    expect(dropApplied([reEdited], sent, [{ type: 'applied' }])).toEqual([
      reEdited,
    ]);
  });
});

describe('rebaseDraft', () => {
  it('moves an update onto the current server version', () => {
    const drafts = rebaseDraft([update('A', '*', 'x', 'h0')], 'A', '*', 'h1');
    expect(drafts[0]).toMatchObject({ type: 'update', baseVersion: 'h1' });
  });

  it('turns a create that now exists into an update', () => {
    const create: Change = { type: 'create', var: variable('A', '*', 'x') };
    expect(rebaseDraft([create], 'A', '*', 'h1')[0]).toMatchObject({
      type: 'update',
      baseVersion: 'h1',
      var: { value: 'x' },
    });
  });

  it('turns an update of a deleted variable into a create', () => {
    expect(
      rebaseDraft([update('A', '*', 'x', 'h0')], 'A', '*', null)[0],
    ).toMatchObject({
      type: 'create',
    });
  });

  it('drops a delete of a variable that is already gone', () => {
    const del: Change = {
      type: 'delete',
      key: 'A',
      scope: '*',
      baseVersion: 'h0',
    };
    expect(rebaseDraft([del], 'A', '*', null)).toEqual([]);
  });
});

describe('copy drafts', () => {
  const copy = (baseVersion: string | null): Change => ({
    type: 'copy',
    key: 'A',
    fromScope: 'develop',
    toScope: 'main',
    baseVersion,
  });

  it('targets the destination scope', () => {
    expect(changeTarget(copy(null))).toEqual({ key: 'A', scope: 'main' });
  });

  it('turns into a create when edited and the target did not exist', () => {
    const drafts = upsertDraft(
      [copy(null)],
      update('A', 'main', 'y', 'ignored'),
    );
    expect(drafts).toEqual([
      { type: 'create', var: variable('A', 'main', 'y') },
    ]);
  });

  it('turns into an update on the original base when edited', () => {
    const drafts = upsertDraft(
      [copy('h0')],
      update('A', 'main', 'y', 'ignored'),
    );
    expect(drafts[0]).toMatchObject({ type: 'update', baseVersion: 'h0' });
  });

  it('is dropped when deleted before it existed', () => {
    const del: Change = {
      type: 'delete',
      key: 'A',
      scope: 'main',
      baseVersion: 'x',
    };
    expect(upsertDraft([copy(null)], del)).toEqual([]);
  });

  it('rebases onto the current target version', () => {
    expect(rebaseDraft([copy(null)], 'A', 'main', 'h1')[0]).toMatchObject({
      type: 'copy',
      baseVersion: 'h1',
    });
    expect(rebaseDraft([copy('h0')], 'A', 'main', null)[0]).toMatchObject({
      type: 'copy',
      baseVersion: null,
    });
  });
});

describe('restore drafts', () => {
  const restore = (baseVersion: string | null): Change => ({
    type: 'restore',
    snapshotId: '1764170000000-ab12cd34',
    key: 'A',
    scope: 'main',
    baseVersion,
  });

  it('targets its own scope', () => {
    expect(changeTarget(restore(null))).toEqual({ key: 'A', scope: 'main' });
  });

  it('keeps the loaded base when it replaces an earlier draft', () => {
    const drafts = upsertDraft(
      [update('A', 'main', 'y', 'h0')],
      restore('ignored'),
    );
    expect(drafts).toEqual([restore('h0')]);
  });

  it('turns into a create when edited and the target did not exist', () => {
    const drafts = upsertDraft(
      [restore(null)],
      update('A', 'main', 'y', 'ignored'),
    );
    expect(drafts).toEqual([
      { type: 'create', var: variable('A', 'main', 'y') },
    ]);
  });

  it('turns into an update on the original base when edited', () => {
    const drafts = upsertDraft(
      [restore('h0')],
      update('A', 'main', 'y', 'ignored'),
    );
    expect(drafts[0]).toMatchObject({ type: 'update', baseVersion: 'h0' });
  });

  it('rebases onto the current target version', () => {
    expect(rebaseDraft([restore(null)], 'A', 'main', 'h1')[0]).toMatchObject({
      type: 'restore',
      baseVersion: 'h1',
    });
    expect(rebaseDraft([restore('h0')], 'A', 'main', null)[0]).toMatchObject({
      type: 'restore',
      baseVersion: null,
    });
  });
});

describe('transfer drafts', () => {
  const transfer = (baseVersion: string | null): Change => ({
    type: 'transfer',
    transferId: 'demo-transfer',
    meta: variable('A', 'main', '').meta,
    baseVersion,
  });

  it('targets metadata and preserves the original destination base', () => {
    expect(changeTarget(transfer(null))).toEqual({ key: 'A', scope: 'main' });
    expect(
      upsertDraft([update('A', 'main', 'x', 'base')], transfer('ignored')),
    ).toEqual([transfer('base')]);
  });

  it('can discard a transferred creation by deleting it', () => {
    expect(
      upsertDraft([transfer(null)], {
        type: 'delete',
        key: 'A',
        scope: 'main',
        baseVersion: 'ignored',
      }),
    ).toEqual([]);
  });

  it('rebases without losing the transfer reference', () => {
    expect(rebaseDraft([transfer(null)], 'A', 'main', 'new')).toEqual([
      transfer('new'),
    ]);
    expect(rebaseDraft([transfer('old')], 'A', 'main', null)).toEqual([
      transfer(null),
    ]);
  });
});
