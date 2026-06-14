import { Badge, Text, UnstyledButton } from '@mantine/core';

import type { Change } from '@/api';
import type { MatrixCell as Cell } from '@/utils';

import { draftColors, draftLabels } from '../draft-badge';
import styles from './scope-matrix.module.scss';

export type MatrixCellProps = {
  cell: Cell;
  draft?: Change;
  onClick: () => void;
};

export const MatrixCell = (props: MatrixCellProps) => {
  const { cell, draft, onClick } = props;
  return (
    <UnstyledButton className={styles['scope-matrix__cell']} onClick={onClick}>
      {draft ? (
        <Badge color={draftColors[draft.type]} variant="light" fullWidth>
          {draftLabels[draft.type]}
        </Badge>
      ) : cell.state === 'set' ? (
        <Badge variant="light" fullWidth>
          set
        </Badge>
      ) : cell.state === 'inherited' ? (
        <Text size="xs" c="dimmed" ta="center">
          ↳ {cell.meta?.scope}
        </Text>
      ) : (
        <Text size="xs" c="dimmed" ta="center">
          —
        </Text>
      )}
    </UnstyledButton>
  );
};
