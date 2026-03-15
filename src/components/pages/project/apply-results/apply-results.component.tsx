import type { Change, ChangeResult } from '@/api';
import { ErrorMessage } from '@/components/error-message';
import { changeTarget } from '@/hooks';

import styles from './apply-results.module.scss';

export type ApplyResultsProps = {
  changes: Change[];
  results: ChangeResult[];
};

const Outcome = (props: { result: ChangeResult }) => {
  const { result } = props;
  switch (result.type) {
    case 'applied':
      return <span className={styles['apply-results__applied']}>Applied</span>;
    case 'conflict':
      return (
        <span className={styles['apply-results__conflict']}>
          Changed on the server since you loaded it. Reload and redo.
        </span>
      );
    case 'invalid':
      return (
        <span className={styles['apply-results__conflict']}>
          {result.issues.map((issue) => issue.message).join(' ')}
        </span>
      );
    case 'failed':
      return <ErrorMessage error={result.error} />;
  }
};

export const ApplyResults = (props: ApplyResultsProps) => {
  const { changes, results } = props;
  return (
    <ul className={styles['apply-results']}>
      {changes.map((change, index) => {
        const { key, scope } = changeTarget(change);
        return (
          <li key={`${key}@${scope}`} className={styles['apply-results__item']}>
            <code>{`${key} @ ${scope}`}</code>
            <Outcome result={results[index]} />
          </li>
        );
      })}
    </ul>
  );
};
