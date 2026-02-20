import { useDeferredValue, useState } from 'react';
import { Link } from 'react-router';

import { useProjects } from '@/api';
import { ErrorMessage } from '@/components/error-message';

import styles from './project-search.module.scss';

export type ProjectSearchProps = {
  connectionId: string;
};

export const ProjectSearch = (props: ProjectSearchProps) => {
  const { connectionId } = props;
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const projects = useProjects(connectionId, deferredQuery);

  return (
    <div className={styles['project-search']}>
      <input
        autoFocus
        placeholder="Search projects"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {projects.isError && <ErrorMessage error={projects.error} />}
      {projects.isLoading && (
        <p className={styles['project-search__hint']}>Loading…</p>
      )}
      <ul className={styles['project-search__list']}>
        {projects.data?.map((project) => (
          <li key={project.id}>
            <Link
              to={`/c/${connectionId}/p/${project.id}/matrix?path=${encodeURIComponent(project.pathWithNamespace)}`}
            >
              {project.pathWithNamespace}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
};
