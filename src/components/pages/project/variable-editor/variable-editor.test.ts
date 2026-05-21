import type { Change, VariableMeta } from '@/api';

import { initialForm, toChange } from './variable-editor.util';

const meta = (hidden = false): VariableMeta => ({
  key: 'API_URL',
  scope: 'develop',
  kind: 'Env',
  flags: { protected: true, masked: hidden, hidden, raw: false },
  version: 'v0',
});

const target = { key: 'API_URL', scope: 'develop' };

describe('variable editor', () => {
  it('starts from the current server value', () => {
    expect(initialForm(meta(), undefined, target, 'https://a.test').value).toBe(
      'https://a.test',
    );
  });

  it('does not send an unchanged value', () => {
    const form = initialForm(meta(), undefined, target, 'https://a.test');
    expect(
      toChange(
        { ...form, flags: { ...form.flags, raw: true } },
        meta(),
        'https://a.test',
      ),
    ).toMatchObject({
      type: 'update',
      baseVersion: 'v0',
      var: { value: null, meta: { flags: { raw: true } } },
    });
  });

  it('sends a changed value', () => {
    const form = initialForm(meta(), undefined, target, 'https://a.test');
    expect(
      toChange({ ...form, value: 'https://b.test' }, meta(), 'https://a.test'),
    ).toMatchObject({ var: { value: 'https://b.test' } });
  });

  it('sends a value cleared to empty', () => {
    const form = initialForm(meta(), undefined, target, 'https://a.test');
    expect(
      toChange({ ...form, value: '' }, meta(), 'https://a.test'),
    ).toMatchObject({
      var: { value: '' },
    });
  });

  it('keeps a hidden value unless a new one is typed', () => {
    const form = initialForm(meta(true), undefined, target, null);
    expect(form.value).toBe('');
    expect(toChange(form, meta(true), null)).toMatchObject({
      var: { value: null },
    });
    expect(
      toChange({ ...form, value: 'new-secret-1' }, meta(true), null),
    ).toMatchObject({
      var: { value: 'new-secret-1' },
    });
  });

  it('starts from a pending draft over the server value', () => {
    const draft: Change = {
      type: 'update',
      baseVersion: 'v0',
      var: {
        meta: { ...meta(), version: '' },
        value: 'drafted',
      },
    };
    expect(initialForm(meta(), draft, target, 'https://a.test').value).toBe(
      'drafted',
    );
  });

  it('creates a new variable in the target scope', () => {
    const form = initialForm(
      undefined,
      undefined,
      { key: 'NEW', scope: 'main' },
      null,
    );
    expect(toChange({ ...form, value: 'x' }, undefined, null)).toMatchObject({
      type: 'create',
      var: { value: 'x', meta: { key: 'NEW', scope: 'main' } },
    });
  });

  it('defaults an empty scope to *', () => {
    const form = initialForm(
      undefined,
      undefined,
      { key: 'A', scope: ' ' },
      null,
    );
    expect(toChange(form, undefined, null)).toMatchObject({
      var: { meta: { scope: '*' } },
    });
  });
});
