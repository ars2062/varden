import type { Flags, VariableKind } from '@/api';

import styles from './flag-badges.module.scss';

export type FlagBadgesProps = {
  kind: VariableKind;
  flags: Flags;
};

const flagNames = ['protected', 'masked', 'hidden', 'raw'] as const;

export const FlagBadges = (props: FlagBadgesProps) => {
  const { kind, flags } = props;
  return (
    <span className={styles['flag-badges']}>
      {kind === 'File' && (
        <span className={styles['flag-badges__badge']}>file</span>
      )}
      {flagNames
        .filter((name) => flags[name])
        .map((name) => (
          <span key={name} className={styles['flag-badges__badge']}>
            {name}
          </span>
        ))}
    </span>
  );
};
