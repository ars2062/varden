import { Badge, Group } from '@mantine/core';

import type { Flags, VariableKind } from '@/api';

export type FlagBadgesProps = {
  kind: VariableKind;
  flags: Flags;
};

const flagNames = ['protected', 'masked', 'hidden', 'raw'] as const;

export const FlagBadges = (props: FlagBadgesProps) => {
  const { kind, flags } = props;
  return (
    <Group gap={4} wrap="nowrap">
      {kind === 'File' && (
        <Badge size="sm" variant="light" color="grape">
          file
        </Badge>
      )}
      {flagNames
        .filter((name) => flags[name])
        .map((name) => (
          <Badge key={name} size="sm" variant="default">
            {name}
          </Badge>
        ))}
    </Group>
  );
};
