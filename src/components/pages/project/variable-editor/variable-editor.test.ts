import type { VariableMeta } from '@/api';

import { initialForm, toChange } from './variable-editor.util';

const meta: VariableMeta = {
  key: 'API_URL',
  scope: 'develop',
  kind: 'Env',
  flags: { protected: true, masked: false, hidden: false, raw: false },
  version: 'h0',
};

describe('variable editor', () => {
  it('leaves the value untouched when editing an existing variable', () => {
    const form = initialForm(meta, undefined, { key: '', scope: '' });
    expect(form.value).toBeNull();
    expect(toChange(form, meta)).toMatchObject({
      type: 'update',
      baseVersion: 'h0',
      var: { value: null, meta: { flags: { protected: true } } },
    });
  });

  it('creates a new variable in the target scope', () => {
    const form = initialForm(undefined, undefined, {
      key: 'API_URL',
      scope: 'main',
    });
    expect(toChange({ ...form, value: 'x' }, undefined)).toMatchObject({
      type: 'create',
      var: { value: 'x', meta: { key: 'API_URL', scope: 'main' } },
    });
  });

  it('defaults an empty scope to *', () => {
    const form = initialForm(undefined, undefined, { key: 'A', scope: ' ' });
    expect(toChange(form, undefined)).toMatchObject({
      var: { meta: { scope: '*' } },
    });
  });
});
