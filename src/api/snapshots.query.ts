import { useQuery } from '@tanstack/react-query';

import { commands } from './generated/bindings';
import type { ProjectRoute } from './variables.query';

export const snapshotKeys = {
  list: (route: ProjectRoute) =>
    ['snapshots', route.connectionId, route.projectId] as const,
};

/** The project's snapshots, newest first. Summaries only: they never carry values. */
export const useSnapshots = (route: ProjectRoute) =>
  useQuery({
    queryKey: snapshotKeys.list(route),
    queryFn: () => commands.listSnapshots(route.connectionId, route.projectId),
  });
