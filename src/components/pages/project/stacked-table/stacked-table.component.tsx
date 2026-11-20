import { Table, type TableProps } from '@mantine/core';
import clsx from 'clsx';

import styles from './stacked-table.module.scss';

/**
 * A variable table that, on phones, drops its header and stacks each row onto two lines.
 * Rows must have five cells in this order: key, scope, flags, value, actions.
 */
export const StackedTable = (props: TableProps) => {
  const { className, ...rest } = props;
  return (
    <Table {...rest} className={clsx(styles['stacked-table'], className)} />
  );
};
