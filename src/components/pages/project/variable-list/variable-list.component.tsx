import { useState } from 'react';

import type { VariableMeta } from '@/api';
import { useDrafts } from '@/hooks';

import type { EditorTarget } from '../editor-dialog';
import { FlagBadges } from '../flag-badges';
import { RevealValue } from '../reveal-value';
import styles from './variable-list.module.scss';
import { filterVariables, type ListFilter } from './variable-list.util';

export type VariableListProps = {
  variables: VariableMeta[];
  onEdit: (target: EditorTarget) => void;
};

export const VariableList = (props: VariableListProps) => {
  const { variables, onEdit } = props;
  const [filter, setFilter] = useState<ListFilter>({
    search: '',
    kind: 'all',
    flag: 'any',
  });
  const drafts = useDrafts();
  const rows = filterVariables(variables, filter);

  return (
    <div className={styles['variable-list']}>
      <div className={styles['variable-list__filters']}>
        <input
          placeholder="Search keys"
          value={filter.search}
          onChange={(e) => setFilter({ ...filter, search: e.target.value })}
        />
        <select
          value={filter.kind}
          onChange={(e) =>
            setFilter({ ...filter, kind: e.target.value as ListFilter['kind'] })
          }
        >
          <option value="all">All types</option>
          <option value="Env">Variables</option>
          <option value="File">Files</option>
        </select>
        <select
          value={filter.flag}
          onChange={(e) =>
            setFilter({ ...filter, flag: e.target.value as ListFilter['flag'] })
          }
        >
          <option value="any">Any flags</option>
          <option value="protected">Protected</option>
          <option value="masked">Masked</option>
          <option value="hidden">Hidden</option>
          <option value="raw">Raw</option>
        </select>
      </div>
      <table>
        <thead>
          <tr>
            <th>Key</th>
            <th>Scope</th>
            <th>Flags</th>
            <th>Value</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((meta) => (
            <tr key={`${meta.key}@${meta.scope}`}>
              <td className={styles['variable-list__key']}>{meta.key}</td>
              <td>{meta.scope}</td>
              <td>
                <FlagBadges kind={meta.kind} flags={meta.flags} />
              </td>
              <td>
                <RevealValue meta={meta} />
              </td>
              <td className={styles['variable-list__actions']}>
                {drafts.draftFor(meta.key, meta.scope) && (
                  <span className={styles['variable-list__draft']}>draft</span>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onEdit({ key: meta.key, scope: meta.scope, meta })
                  }
                >
                  Edit
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
