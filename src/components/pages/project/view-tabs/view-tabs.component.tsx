import clsx from 'clsx';
import { NavLink, useLocation } from 'react-router';

import { useDrafts } from '@/hooks';

import styles from './view-tabs.module.scss';

export const views = ['matrix', 'list', 'scope', 'review'] as const;
export type View = (typeof views)[number];

const labels: Record<View, string> = {
  matrix: 'Matrix',
  list: 'List',
  scope: 'By scope',
  review: 'Review',
};

export const ViewTabs = () => {
  const { search } = useLocation();
  const drafts = useDrafts();
  return (
    <nav className={styles['view-tabs']}>
      {views.map((view) => (
        <NavLink
          key={view}
          to={`../${view}${search}`}
          relative="path"
          className={({ isActive }) =>
            clsx(
              styles['view-tabs__tab'],
              isActive && styles['view-tabs__tab--active'],
            )
          }
        >
          {labels[view]}
          {view === 'review' &&
            drafts.changes.length > 0 &&
            ` (${drafts.changes.length})`}
        </NavLink>
      ))}
    </nav>
  );
};
