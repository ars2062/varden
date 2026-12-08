import { commands, type VariableMeta } from './generated/bindings';
import type { CollectionRoute } from './variables.query';

export const copyVariables = (
  route: CollectionRoute,
  targets: VariableMeta[],
) => commands.copyVariables(route.connectionId, route.collection, targets);

export const variableClipboard = () => commands.variableClipboard();

export const copyVariableValue = (
  route: CollectionRoute,
  target: VariableMeta,
) => commands.copyVariableValue(route.connectionId, route.collection, target);

export const exportVariables = (
  route: CollectionRoute,
  targets: VariableMeta[],
  password: string,
) =>
  commands.exportVariables(
    route.connectionId,
    route.collection,
    targets,
    password,
  );

export const importVariables = (password: string) =>
  commands.importVariables(password);
