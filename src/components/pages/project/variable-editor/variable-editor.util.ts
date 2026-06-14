import type {
  Change,
  Flags,
  Variable,
  VariableKind,
  VariableMeta,
} from '@/api';

export type EditorForm = {
  key: string;
  scope: string;
  kind: VariableKind;
  flags: Flags;
  value: string;
};

const noFlags: Flags = {
  protected: false,
  masked: false,
  hidden: false,
  raw: false,
};

/**
 * Initial form state: a pending draft wins over the server value; a new variable starts empty.
 *
 * @param original the server value, `null` for hidden or new variables
 */
export const initialForm = (
  meta: VariableMeta | undefined,
  draft: Change | undefined,
  target: { key: string; scope: string },
  original: string | null,
): EditorForm => {
  if (draft && (draft.type === 'create' || draft.type === 'update')) {
    const { key, scope, kind, flags } = draft.var.meta;
    return {
      key,
      scope,
      kind,
      flags,
      value: draft.var.value ?? original ?? '',
    };
  }
  if (meta) {
    const { key, scope, kind, flags } = meta;
    return { key, scope, kind, flags, value: original ?? '' };
  }
  return { ...target, kind: 'Env', flags: noFlags, value: '' };
};

/**
 * Whether the form's value should be sent. An existing variable keeps its server value when the
 * field still holds it, or when a hidden variable's empty field was left alone.
 */
const isValueChanged = (
  form: EditorForm,
  meta: VariableMeta | undefined,
  original: string | null,
) => {
  if (!meta) return true;
  if (meta.flags.hidden) return form.value !== '';
  return form.value !== original;
};

export const toVariable = (
  form: EditorForm,
  meta?: VariableMeta,
  original: string | null = null,
): Variable => ({
  meta: {
    key: form.key.trim(),
    scope: form.scope.trim() || '*',
    kind: form.kind,
    flags: form.flags,
    version: '',
  },
  value: isValueChanged(form, meta, original) ? form.value : null,
});

/** The change that saving `form` produces: a create for new variables, an update otherwise. */
export const toChange = (
  form: EditorForm,
  meta: VariableMeta | undefined,
  original: string | null,
): Change =>
  meta
    ? {
        type: 'update',
        var: toVariable(form, meta, original),
        baseVersion: meta.version,
      }
    : { type: 'create', var: toVariable(form) };
