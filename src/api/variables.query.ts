import {
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import {
  type Change,
  type ChangeResult,
  type Collection,
  commands,
  type Variable,
} from './generated/bindings';
import { snapshotKeys } from './snapshots.query';

export type CollectionRoute = { connectionId: string; collection: Collection };

/** Cache-key parts that keep a project and a group with the same id apart. */
export const routeKey = (route: CollectionRoute) =>
  [route.connectionId, route.collection.kind, route.collection.id] as const;

export const variableKeys = {
  list: (route: CollectionRoute) => ['variables', ...routeKey(route)] as const,
  apply: (route: CollectionRoute) => ['apply', ...routeKey(route)] as const,
};

export const useVariables = (route: CollectionRoute) =>
  useQuery({
    queryKey: variableKeys.list(route),
    queryFn: () => commands.listVariables(route.connectionId, route.collection),
  });

/** Fetches one value on demand. Values are never cached in the query client. */
export const useReveal = (route: CollectionRoute) =>
  useMutation({
    mutationFn: (target: { key: string; scope: string }) =>
      commands.revealVariable(
        route.connectionId,
        route.collection,
        target.key,
        target.scope,
      ),
  });

/**
 * Applies changes. `onApplied` is a hook-level callback, so it still runs when the calling
 * component unmounts mid-apply.
 */
export const useApply = (
  route: CollectionRoute,
  onApplied: (sent: Change[], results: ChangeResult[]) => void,
) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: variableKeys.apply(route),
    mutationFn: (changes: Change[]) =>
      commands.applyChanges(route.connectionId, route.collection, changes),
    onSuccess: (results, sent) => onApplied(sent, results),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: variableKeys.list(route) }),
        queryClient.invalidateQueries({ queryKey: snapshotKeys.list(route) }),
      ]),
  });
};

/** Whether an apply for this project is running, across remounts. */
export const useIsApplying = (route: CollectionRoute) =>
  useIsMutating({ mutationKey: variableKeys.apply(route) }) > 0;

/** Fetches one value outside the query cache, for screens that compare several at once. */
export const revealValue = (
  route: CollectionRoute,
  key: string,
  scope: string,
) => commands.revealVariable(route.connectionId, route.collection, key, scope);

export const validateVariable = (variable: Variable) =>
  commands.validateVariable(variable);
