import { useState, useMemo } from 'react';
import { Link, Outlet, useLocation, Form } from 'react-router';
import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import {
  AppShell,
  Avatar,
  Badge,
  Box,
  Burger,
  Button,
  Divider,
  Group,
  Menu,
  NavLink,
  ScrollArea,
  Stack,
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
  IconKey,
  IconLogout,
  IconPlus,
  IconDownload,
  IconSearch,
  IconSettings,
} from '@tabler/icons-react';
import { logout, requireUserId } from '~/session.server';

interface NavItem {
  label: string;
  to?: string;
  icon: React.ReactNode;
  children?: { label: string; to: string }[];
}

const NAV_DATA: NavItem[] = [
  {
    label: 'لوحة التحكم',
    to: '/dashboard',
    icon: <IconFolder size={18} />,
  },
  {
    label: 'إدارة المستخدمين',
    icon: <IconFolder size={18} />,
    children: [
      { label: 'قائمة المستخدمين', to: '/dashboard/users' },
      { label: 'الأدوار والصلاحيات', to: '/dashboard/roles' },
    ],
  },
  {
    label: 'التقارير',
    icon: <IconFileText size={18} />,
    children: [
      { label: 'التقارير الشهرية', to: '/dashboard/reports/monthly' },
      { label: 'سجل النشاطات', to: '/dashboard/reports/audit' },
    ],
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
  const [navOpened, { toggle: toggleNav }] = useDisclosure();
  const [asideOpened, { toggle: toggleAside }] = useDisclosure();
  const [search, setSearch] = useState('');
  const location = useLocation();

  // Filter 2-level navigation items by search term
  const filteredNav = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return NAV_DATA;

    return NAV_DATA.map((item) => {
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
      aside={{
        width: 260,
        breakpoint: 'md',
        collapsed: { mobile: !asideOpened },
      }}
      padding="md"
    >
      {/* TOP APP BAR */}
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between">
          <Group>
            <Burger opened={navOpened} onClick={toggleNav} hiddenFrom="sm" size="sm" />
            <Title order={4}>اسم التطبيق</Title>
          </Group>

          <Group gap="sm">
            <Button
              variant="light"
              size="xs"
              hiddenFrom="md"
              onClick={toggleAside}
            >
              الإجراءات
            </Button>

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
                        متصل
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
                  الإشعارات
                </Menu.Item>
                <Menu.Item
                  component={Link}
                  to="/dashboard/change-password"
                  leftSection={<IconKey size={16} />}
                >
                  تغيير كلمة المرور
                </Menu.Item>
                <Menu.Divider />
                <Form method="post" action="/dashboard">
                  <input type="hidden" name="intent" value="logout" />
                  <Menu.Item
                    type="submit"
                    color="red"
                    leftSection={<IconLogout size={16} />}
                  >
                    تسجيل الخروج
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
            placeholder="بحث في الصفحات..."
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

      {/* RIGHT/END INSPECTOR (ACTIONS LIST) */}
      <AppShell.Aside p="md">
        <Text fw={600} size="sm" mb="xs">
          الإجراءات المتاحة
        </Text>
        <Divider mb="md" />
        <Stack gap="xs">
          <Button
            fullWidth
            justify="flex-start"
            leftSection={<IconPlus size={16} />}
            component={Link}
            to="/dashboard/users?new=1"
          >
            إضافة سجل جديد
          </Button>
          <Button
            fullWidth
            variant="light"
            justify="flex-start"
            leftSection={<IconDownload size={16} />}
            disabled
          >
            تصدير البيانات
          </Button>
          <Button
            fullWidth
            variant="subtle"
            justify="flex-start"
            leftSection={<IconSettings size={16} />}
            disabled
          >
            إعدادات الصفحة
          </Button>
        </Stack>
      </AppShell.Aside>
    </AppShell>
  );
}
