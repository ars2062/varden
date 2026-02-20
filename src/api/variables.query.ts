import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { type Change, commands, type Variable } from './generated/bindings';

export type ProjectRoute = { connectionId: string; projectId: number };

export const variableKeys = {
  list: (route: ProjectRoute) =>
    ['variables', route.connectionId, route.projectId] as const,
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

export const useApply = (route: ProjectRoute) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (changes: Change[]) =>
      commands.applyChanges(route.connectionId, route.projectId, changes),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: variableKeys.list(route) }),
  });
};

export const validateVariable = (variable: Variable) =>
  commands.validateVariable(variable);
