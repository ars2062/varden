import { useState } from 'react';

import type { Change, VariableMeta } from '@/api';
import { changeTarget } from '@/hooks';

import { FlagBadges } from '../flag-badges';
import { RevealValue } from '../reveal-value';
import styles from './change-diff.module.scss';

export type ChangeDiffProps = {
  change: Change;
  current?: VariableMeta;
  onDiscard: () => void;
};

const NewValue = (props: { value: string | null }) => {
  const { value } = props;
  const [isShown, setIsShown] = useState(false);
  if (value === null)
    return <span className={styles['change-diff__muted']}>unchanged</span>;
  return isShown ? (
    <code className={styles['change-diff__value']}>{value}</code>
  ) : (
    <button type="button" onClick={() => setIsShown(true)}>
      Show new value
    </button>
  );
};

export const ChangeDiff = (props: ChangeDiffProps) => {
  const { change, current, onDiscard } = props;
  const { key, scope } = changeTarget(change);
  return (
    <li className={styles['change-diff']}>
      <span className={styles[`change-diff__type--${change.type}`]}>
        {change.type}
      </span>
      <code
        className={styles['change-diff__target']}
      >{`${key} @ ${scope}`}</code>
      <span className={styles['change-diff__values']}>
        {current && <RevealValue meta={current} />}
        {change.type !== 'delete' && (
          <>
            {current && '→'}
            <FlagBadges
              kind={change.var.meta.kind}
              flags={change.var.meta.flags}
            />
            <NewValue value={change.var.value} />
          </>
        )}
      </span>
      <button type="button" onClick={onDiscard}>
        Discard
      </button>
    </li>
  );
};
