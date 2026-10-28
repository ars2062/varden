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
  search: (connectionId: string, query: string) =>
    ['search', connectionId, query] as const,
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

/** Groups and projects matching `query`; `failed` lists a kind whose search failed. */
export const useSearch = (connectionId: string, query: string) =>
  useQuery({
    queryKey: connectionKeys.search(connectionId, query),
    queryFn: () => commands.search(connectionId, query),
  });
