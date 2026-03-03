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
  /** `null` means "leave the server value as it is". */
  value: string | null;
};

const noFlags: Flags = {
  protected: false,
  masked: false,
  hidden: false,
  raw: false,
};

/** Initial form state from a pending draft, an existing variable, or a new-variable target. */
export const initialForm = (
  meta: VariableMeta | undefined,
  draft: Change | undefined,
  target: { key: string; scope: string },
): EditorForm => {
  if (draft && draft.type !== 'delete') {
    const { key, scope, kind, flags } = draft.var.meta;
    return { key, scope, kind, flags, value: draft.var.value };
  }
  if (meta) {
    const { key, scope, kind, flags } = meta;
    return { key, scope, kind, flags, value: null };
  }
  return { ...target, kind: 'Env', flags: noFlags, value: '' };
};

export const toVariable = (form: EditorForm): Variable => ({
  meta: {
    key: form.key.trim(),
    scope: form.scope.trim() || '*',
    kind: form.kind,
    flags: form.flags,
    valueHash: null,
  },
  value: form.value,
});

/** The change that saving `form` produces: a create for new variables, an update otherwise. */
export const toChange = (
  form: EditorForm,
  meta: VariableMeta | undefined,
): Change =>
  meta
    ? { type: 'update', var: toVariable(form), baseHash: meta.valueHash }
    : { type: 'create', var: toVariable(form) };
