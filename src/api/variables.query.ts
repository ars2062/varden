import {
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import {
  type Change,
  type ChangeResult,
  commands,
  type Variable,
} from './generated/bindings';
import { snapshotKeys } from './snapshots.query';

export type ProjectRoute = { connectionId: string; projectId: number };

export const variableKeys = {
  list: (route: ProjectRoute) =>
    ['variables', route.connectionId, route.projectId] as const,
  apply: (route: ProjectRoute) =>
    ['apply', route.connectionId, route.projectId] as const,
};

export const useVariables = (route: ProjectRoute) =>
  useQuery({
    queryKey: variableKeys.list(route),
    queryFn: () => commands.listVariables(route.connectionId, route.projectId),
  });

/** Fetches one value on demand. Values are never cached in the query client. */
export const useReveal = (route: ProjectRoute) =>
  useMutation({
    mutationFn: (target: { key: string; scope: string }) =>
      commands.revealVariable(
        route.connectionId,
        route.projectId,
        target.key,
        target.scope,
      ),
  });

/**
 * Applies changes. `onApplied` is a hook-level callback, so it still runs when the calling
 * component unmounts mid-apply.
 */
export const useApply = (
  route: ProjectRoute,
  onApplied: (sent: Change[], results: ChangeResult[]) => void,
) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: variableKeys.apply(route),
    mutationFn: (changes: Change[]) =>
      commands.applyChanges(route.connectionId, route.projectId, changes),
    onSuccess: (results, sent) => onApplied(sent, results),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: variableKeys.list(route) }),
        queryClient.invalidateQueries({ queryKey: snapshotKeys.list(route) }),
      ]),
  });
};

/** Whether an apply for this project is running, across remounts. */
export const useIsApplying = (route: ProjectRoute) =>
  useIsMutating({ mutationKey: variableKeys.apply(route) }) > 0;

/** Fetches one value outside the query cache, for screens that compare several at once. */
export const revealValue = (route: ProjectRoute, key: string, scope: string) =>
  commands.revealVariable(route.connectionId, route.projectId, key, scope);

export const validateVariable = (variable: Variable) =>
  commands.validateVariable(variable);
