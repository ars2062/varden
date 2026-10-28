import {
  ActionIcon,
  Button,
  Code,
  CopyButton,
  Group,
  Text,
  Tooltip,
} from '@mantine/core';
import { IconCheck, IconCopy, IconEye, IconEyeOff } from '@tabler/icons-react';

import { useReveal, type VariableMeta } from '@/api';
import { ErrorMessage } from '@/components/error-message';
import { useCollectionRoute } from '@/hooks';

export type RevealValueProps = {
  meta: VariableMeta;
};

export const RevealValue = (props: RevealValueProps) => {
  const { meta } = props;
  const reveal = useReveal(useCollectionRoute());

  if (meta.flags.hidden)
    return (
      <Text size="sm" c="dimmed" fs="italic">
        hidden
      </Text>
    );
  if (reveal.isError) return <ErrorMessage error={reveal.error} />;
  if (reveal.isSuccess)
    return (
      <Group gap={4} wrap="nowrap">
        <Code
          maw={320}
          style={{
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {reveal.data}
        </Code>
        <CopyButton value={reveal.data ?? ''} timeout={1500}>
          {({ copied, copy }) => (
            <Tooltip label={copied ? 'Copied' : 'Copy'}>
              <ActionIcon
                variant="subtle"
                color={copied ? 'teal' : 'gray'}
                onClick={copy}
              >
                {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
              </ActionIcon>
            </Tooltip>
          )}
        </CopyButton>
        <Tooltip label="Hide">
          <ActionIcon
            variant="subtle"
            color="gray"
            onClick={() => reveal.reset()}
          >
            <IconEyeOff size={16} />
          </ActionIcon>
        </Tooltip>
      </Group>
    );
  return (
    <Button
      size="compact-sm"
      variant="subtle"
      color="gray"
      leftSection={<IconEye size={14} />}
      loading={reveal.isPending}
      onClick={() => reveal.mutate({ key: meta.key, scope: meta.scope })}
    >
      Reveal
    </Button>
  );
};
