import { Link, Outlet } from 'react-router';

import styles from './layout.module.scss';

export const Layout = () => (
  <div className={styles['layout']}>
    <header className={styles['layout__header']}>
      <Link to="/" className={styles['layout__brand']}>
        Varden
      </Link>
    </header>
    <main className={styles['layout__main']}>
      <Outlet />
    </main>
  </div>
);
