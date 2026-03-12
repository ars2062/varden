import { useState } from 'react';

import type { VariableMeta } from '@/api';
import { resolveScope } from '@/utils';

import type { EditorTarget } from '../editor-dialog';
import { FlagBadges } from '../flag-badges';
import { RevealValue } from '../reveal-value';
import styles from './scope-view.module.scss';

export type ScopeViewProps = {
  variables: VariableMeta[];
  onEdit: (target: EditorTarget) => void;
};

export const ScopeView = (props: ScopeViewProps) => {
  const { variables, onEdit } = props;
  const scopes = [...new Set(variables.map((v) => v.scope))]
    .filter((s) => s !== '*')
    .sort();
  const [env, setEnv] = useState(scopes[0] ?? '');
  const resolved = resolveScope(variables, env);

  return (
    <div className={styles['scope-view']}>
      <label className={styles['scope-view__picker']}>
        Environment
        <input
          list="scope-view-scopes"
          value={env}
          onChange={(e) => setEnv(e.target.value)}
        />
        <datalist id="scope-view-scopes">
          {scopes.map((scope) => (
            <option key={scope} value={scope} />
          ))}
        </datalist>
      </label>
      <table>
        <thead>
          <tr>
            <th>Key</th>
            <th>From scope</th>
            <th>Flags</th>
            <th>Value</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {resolved.map((meta) => (
            <tr key={meta.key}>
              <td className={styles['scope-view__key']}>{meta.key}</td>
              <td
                className={
                  meta.scope === env
                    ? undefined
                    : styles['scope-view__inherited']
                }
              >
                {meta.scope}
              </td>
              <td>
                <FlagBadges kind={meta.kind} flags={meta.flags} />
              </td>
              <td>
                <RevealValue meta={meta} />
              </td>
              <td>
                <button
                  type="button"
                  onClick={() =>
                    onEdit({
                      key: meta.key,
                      scope: env,
                      meta: meta.scope === env ? meta : undefined,
                    })
                  }
                >
                  {meta.scope === env ? 'Edit' : 'Override here'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
