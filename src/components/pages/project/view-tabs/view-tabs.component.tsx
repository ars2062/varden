import {
  AppShell,
  Badge,
  Box,
  Drawer,
  NavLink,
  SimpleGrid,
  Stack,
  Text,
  UnstyledButton,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import {
  IconArrowsLeftRight,
  IconColumns,
  IconDots,
  IconHistory,
  IconLayoutGrid,
  IconList,
  IconListCheck,
} from '@tabler/icons-react';
import type { ReactNode } from 'react';

export type ProjectView =
  'matrix' | 'list' | 'scope' | 'compare' | 'history' | 'review';

export type ViewTabsProps = {
  view: ProjectView;
  reviewCount: number;
  onChange: (view: ProjectView) => void;
};

const moreViews: { value: ProjectView; label: string; icon: ReactNode }[] = [
  { value: 'scope', label: 'By scope', icon: <IconColumns size={18} /> },
  {
    value: 'compare',
    label: 'Compare',
    icon: <IconArrowsLeftRight size={18} />,
  },
];

type TabProps = {
  label: string;
  icon: ReactNode;
  isActive: boolean;
  badge?: number;
  onClick: () => void;
};

const Tab = (props: TabProps) => {
  const { label, icon, isActive, badge, onClick } = props;
  return (
    <UnstyledButton
      onClick={onClick}
      aria-current={isActive ? 'page' : undefined}
      py={6}
      c={isActive ? 'var(--mantine-primary-color-filled)' : 'dimmed'}
    >
      <Stack gap={2} align="center">
        <Box pos="relative">
          {icon}
          {!!badge && (
            <Badge
              size="xs"
              circle
              color="orange"
              pos="absolute"
              top={-6}
              right={-14}
              aria-label={`${badge} pending`}
            >
              {badge}
            </Badge>
          )}
        </Box>
        <Text size="xs" fw={isActive ? 600 : 400} span>
          {label}
        </Text>
      </Stack>
    </UnstyledButton>
  );
};

/** Phone navigation between a project's views, rendered as the app shell's footer. */
export const ViewTabs = (props: ViewTabsProps) => {
  const { view, reviewCount, onChange } = props;
  const [isMoreOpen, more] = useDisclosure(false);
  const tab = (value: ProjectView, label: string, icon: ReactNode) => (
    <Tab
      label={label}
      icon={icon}
      isActive={view === value}
      badge={value === 'review' ? reviewCount : undefined}
      onClick={() => onChange(value)}
    />
  );

  return (
    <>
      <AppShell.Footer
        component="nav"
        aria-label="Project views"
        pb="env(safe-area-inset-bottom)"
      >
        <SimpleGrid cols={5} spacing={0}>
          {tab('matrix', 'Matrix', <IconLayoutGrid size={20} />)}
          {tab('list', 'List', <IconList size={20} />)}
          {tab('review', 'Review', <IconListCheck size={20} />)}
          {tab('history', 'History', <IconHistory size={20} />)}
          <Tab
            label="More"
            icon={<IconDots size={20} />}
            isActive={moreViews.some((m) => m.value === view)}
            onClick={more.open}
          />
        </SimpleGrid>
      </AppShell.Footer>
      <Drawer
        opened={isMoreOpen}
        onClose={more.close}
        position="bottom"
        size="auto"
        title="More views"
        styles={{
          body: {
            paddingBottom:
              'calc(var(--mantine-spacing-md) + env(safe-area-inset-bottom))',
          },
        }}
      >
        {moreViews.map((m) => (
          <NavLink
            key={m.value}
            component="button"
            label={m.label}
            leftSection={m.icon}
            active={view === m.value}
            onClick={() => {
              more.close();
              onChange(m.value);
            }}
          />
        ))}
      </Drawer>
    </>
  );
};
