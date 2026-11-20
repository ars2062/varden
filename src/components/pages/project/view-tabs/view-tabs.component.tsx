import {
  Badge,
  Drawer,
  NavLink,
  Paper,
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
        {icon}
        <Text size="xs" fw={isActive ? 600 : 400} span>
          {label}
          {!!badge && (
            <Badge size="xs" circle color="orange" ml={4}>
              {badge}
            </Badge>
          )}
        </Text>
      </Stack>
    </UnstyledButton>
  );
};

/** Phone navigation between a project's views, pinned to the bottom of the screen. */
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
      <Paper
        pos="fixed"
        bottom={0}
        left={0}
        right={0}
        withBorder
        radius={0}
        style={{ zIndex: 150, paddingBottom: 'env(safe-area-inset-bottom)' }}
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
      </Paper>
      <Drawer
        opened={isMoreOpen}
        onClose={more.close}
        position="bottom"
        size="auto"
        title="More views"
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
