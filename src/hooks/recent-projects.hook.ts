import { useLocalStorage } from '@mantine/hooks';
import { useCallback } from 'react';

export type RecentProject = {
  connectionId: string;
  projectId: number;
  path: string;
};

const MAX_RECENT = 8;

/** Projects opened lately, newest first. Stored per viewer in localStorage (ids and paths only). */
export const useRecentProjects = () => {
  const [recent, setRecent] = useLocalStorage<RecentProject[]>({
    key: 'varden:recent-projects',
    defaultValue: [],
  });

  const remember = useCallback(
    (project: RecentProject) =>
      setRecent((current) =>
        [
          project,
          ...current.filter(
            (p) =>
              !(
                p.connectionId === project.connectionId &&
                p.projectId === project.projectId
              ),
          ),
        ].slice(0, MAX_RECENT),
      ),
    [setRecent],
  );

  const forgetConnection = useCallback(
    (connectionId: string) =>
      setRecent((current) =>
        current.filter((p) => p.connectionId !== connectionId),
      ),
    [setRecent],
  );

  return { recent, remember, forgetConnection };
};
