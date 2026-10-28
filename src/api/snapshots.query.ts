import { useQuery } from '@tanstack/react-query';

import { commands } from './generated/bindings';
import { type CollectionRoute, routeKey } from './variables.query';

export const snapshotKeys = {
  list: (route: CollectionRoute) => ['snapshots', ...routeKey(route)] as const,
};

/** The project's snapshots, newest first. Summaries only: they never carry values. */
export const useSnapshots = (route: CollectionRoute) =>
  useQuery({
    queryKey: snapshotKeys.list(route),
    queryFn: () => commands.listSnapshots(route.connectionId, route.collection),
  });
