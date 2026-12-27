import { useState, useMemo } from 'react';
import { Link, Outlet, useLocation, Form } from 'react-router';
import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import {
  AppShell,
  Avatar,
  Badge,
  Box,
  Burger,
  Group,
  Menu,
  NavLink,
  ScrollArea,
  Text,
  TextInput,
  Title,
  UnstyledButton,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import {
  IconBell,
  IconChevronDown,
  IconFileText,
  IconFolder,
  IconGlobe,
  IconKey,
  IconLogout,
  IconUsers,
  IconSearch,
  IconCalendar,
} from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { logout, requireUserId } from '~/session.server';

interface NavItem {
  label: string;
  to?: string;
  icon: React.ReactNode;
  children?: { label: string; to: string }[];
}

// Nav items are defined with i18next keys; labels are translated via t().
const NAV_DATA: NavItem[] = [
  {
    label: 'dashboard.home',
    to: '/dashboard',
    icon: <IconFolder size={18} />,
  },
  {
    label: 'dashboard.users',
    icon: <IconFolder size={18} />,
    children: [
      { label: 'dashboard.users.list', to: '/dashboard/users' },
      { label: 'dashboard.users.roles', to: '/dashboard/roles' },
    ],
  },
  {
    label: 'dashboard.reports',
    icon: <IconFileText size={18} />,
    children: [
      { label: 'dashboard.reports.monthly', to: '/dashboard/reports/monthly' },
      { label: 'dashboard.reports.audit', to: '/dashboard/reports/audit' },
    ],
  },
  {
    label: 'dashboard.countries',
    to: '/dashboard/countries',
    icon: <IconGlobe size={18} />,
  },
  {
    label: 'dashboard.classes',
    to: '/dashboard/classes',
    icon: <IconFolder size={18} />,
  },
  {
    label: 'dashboard.parents',
    to: '/dashboard/parents',
    icon: <IconUsers size={18} />,
  },
  {
    label: 'dashboard.studyYears',
    to: '/dashboard/study-years',
    icon: <IconCalendar size={18} />,
  },
];

export async function loader({ request }: LoaderFunctionArgs) {
  await requireUserId(request);
  return null;
}

export async function action({ request }: ActionFunctionArgs) {
  await requireUserId(request);
  const formData = await request.formData();
  const intent = String(formData.get('intent') || '');

  if (intent === 'logout') {
    return logout(request);
  }

  return null;
}

export default function DashboardLayout() {
  const { t } = useTranslation();
  const [navOpened, { toggle: toggleNav }] = useDisclosure();
  const [search, setSearch] = useState('');
  const location = useLocation();

  // Translate nav item labels for display and search
  const navDataWithLabels = NAV_DATA.map((item) => ({
    ...item,
    label: t(item.label),
    children: item.children?.map((child) => ({ ...child, label: t(child.label) })),
  }));

  // Filter 2-level navigation items by search term
  const filteredNav = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return navDataWithLabels;

    return navDataWithLabels.map((item) => {
      const parentMatches = item.label.toLowerCase().includes(query);
      const matchingChildren = item.children?.filter((child) =>
        child.label.toLowerCase().includes(query)
      );

      if (parentMatches) return item;
      if (matchingChildren && matchingChildren.length > 0) {
        return { ...item, children: matchingChildren };
      }
      return null;
    }).filter(Boolean) as NavItem[];
  }, [search]);

  return (
    <AppShell
      header={{ height: 60 }}
      navbar={{
        width: 280,
        breakpoint: 'sm',
        collapsed: { mobile: !navOpened },
      }}
      padding="md"
    >
      {/* TOP APP BAR */}
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between">
          <Group>
            <Burger opened={navOpened} onClick={toggleNav} hiddenFrom="sm" size="sm" />
            <Title order={4}>{t('dashboard.appName')}</Title>
          </Group>

          <Group gap="sm">
            {/* USER MENU */}
            <Menu width={220} position="bottom-end" shadow="md">
              <Menu.Target>
                <UnstyledButton>
                  <Group gap="xs">
                    <Avatar color="blue" radius="xl" size="sm">
                      أح
                    </Avatar>
                    <Box visibleFrom="xs">
                      <Text size="sm" fw={500} lh={1}>
                        أحمد محمد
                      </Text>
                      <Text size="xs" c="dimmed">
                        {t('dashboard.status.connected')}
                      </Text>
                    </Box>
                    <IconChevronDown size={14} />
                  </Group>
                </UnstyledButton>
              </Menu.Target>

              <Menu.Dropdown>
                <Menu.Item
                  component={Link}
                  to="/dashboard/notifications"
                  leftSection={<IconBell size={16} />}
                  rightSection={
                    <Badge size="xs" color="red" variant="filled">
                      3
                    </Badge>
                  }
                >
                  {t('dashboard.notifications')}
                </Menu.Item>
                <Menu.Item
                  component={Link}
                  to="/dashboard/change-password"
                  leftSection={<IconKey size={16} />}
                >
                  {t('dashboard.changePassword')}
                </Menu.Item>
                <Menu.Divider />
                <Form method="post" action="/dashboard">
                  <input type="hidden" name="intent" value="logout" />
                  <Menu.Item
                    type="submit"
                    color="red"
                    leftSection={<IconLogout size={16} />}
                  >
                    {t('dashboard.logout')}
                  </Menu.Item>
                </Form>
              </Menu.Dropdown>
            </Menu>
          </Group>
        </Group>
      </AppShell.Header>

      {/* SIDEBAR NAVIGATION (2-LEVEL HIERARCHY + SEARCH) */}
      <AppShell.Navbar p="md">
        <AppShell.Section>
          <TextInput
            placeholder={t('dashboard.searchPlaceholder')}
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(e) => setSearch(e.currentTarget.value)}
            mb="md"
          />
        </AppShell.Section>

        <AppShell.Section grow component={ScrollArea}>
          {filteredNav.map((item) => {
            const hasChildren = Boolean(item.children?.length);
            const isChildActive = item.children?.some(
              (c) => location.pathname === c.to
            );

            return (
              <NavLink
                key={item.label}
                label={item.label}
                leftSection={item.icon}
                component={item.to ? Link : undefined}
                to={item.to || '#'}
                active={item.to ? location.pathname === item.to : false}
                defaultOpened={isChildActive || Boolean(search)}
              >
                {hasChildren &&
                  item.children!.map((child) => (
                    <NavLink
                      key={child.to}
                      label={child.label}
                      component={Link}
                      to={child.to}
                      active={location.pathname === child.to}
                    />
                  ))}
              </NavLink>
            );
          })}
        </AppShell.Section>
      </AppShell.Navbar>

      {/* MAIN CONTENT (SUPPORTS CHILD TABS) */}
      <AppShell.Main>
        <Outlet />
      </AppShell.Main>
    </AppShell>
  );
}
