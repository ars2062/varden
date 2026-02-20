import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { commands } from './generated/bindings';

export type AddConnectionInput = {
  name: string;
  baseUrl: string;
  token: string;
  caPem: string;
};

export const connectionKeys = {
  all: ['connections'] as const,
  projects: (connectionId: string, query: string) =>
    ['projects', connectionId, query] as const,
};

export const useConnections = () =>
  useQuery({
    queryKey: connectionKeys.all,
    queryFn: () => commands.listConnections(),
  });

export const useAddConnection = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: AddConnectionInput) =>
      commands.addConnection(
        input.name,
        input.baseUrl,
        input.token,
        input.caPem.trim() || null,
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: connectionKeys.all }),
  });
};

export const useRemoveConnection = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => commands.removeConnection(id),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: connectionKeys.all }),
  });
};

export const useProjects = (connectionId: string, query: string) =>
  useQuery({
    queryKey: connectionKeys.projects(connectionId, query),
    queryFn: () => commands.searchProjects(connectionId, query),
  });
