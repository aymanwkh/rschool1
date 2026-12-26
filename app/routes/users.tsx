import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import i18next from 'i18next';
import {
  ActionIcon,
  Avatar,
  Badge,
  Box,
  Button,
  Group,
  Modal,
  Paper,
  ScrollArea,
  SimpleGrid,
  Select,
  Stack,
  Table,
  Text,
  TextInput,
  ThemeIcon,
  Title,
  Tooltip,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { Form, useActionData, useFetcher, useLoaderData, useNavigation, useSearchParams } from 'react-router';
import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import { db } from '~/db.server';
import { requireUserId } from '~/session.server';
import {
  IconEdit,
  IconPlus,
  IconSearch,
  IconShieldCheck,
  IconTrash,
  IconUserCheck,
  IconUserOff,
  IconUsers,
} from '@tabler/icons-react';
import { notify } from "~/utils/notify";
import { confirmAction } from '~/utils/confirm';
type UserRole = 'system_admin' | 'manager' | 'editor' | 'viewer';
type UserStatus = 'active' | 'suspended';

const ROLE_LABELS: Record<UserRole, string> = {
  system_admin: i18next.t('users.role.system_admin'),
  manager: i18next.t('users.role.manager'),
  editor: i18next.t('users.role.editor'),
  viewer: i18next.t('users.role.viewer'),
};

const STATUS_LABELS: Record<UserStatus, string> = {
  active: i18next.t('users.status.active'),
  suspended: i18next.t('users.status.suspended'),
};

interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
}

const PAGE_SIZE = 6;
const ROLES: UserRole[] = ['system_admin', 'manager', 'editor', 'viewer'];
const ROLE_OPTIONS = ROLES.map((value) => ({ value, label: ROLE_LABELS[value] }));
const STATUSES: UserStatus[] = ['active', 'suspended'];

function isRole(value: string): value is UserRole {
  return ROLES.includes(value as UserRole);
}

function isStatus(value: string): value is UserStatus {
  return STATUSES.includes(value as UserStatus);
}

function toUser(row: {
  id: number;
  name: string;
  email: string;
  role: string;
  status: string;
}): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: isRole(row.role) ? row.role : 'viewer',
    status: isStatus(row.status) ? row.status : 'active',
  };
}

async function loadUsersPage({ page: requestedPage, query: searchQuery }: { page: number; query: string }) {
  const trimmedQuery = searchQuery.trim();
  const normalizedQuery = trimmedQuery.toLocaleLowerCase();

  let filteredQuery = db.selectFrom('users');
  if (normalizedQuery) {
    const pattern = `%${normalizedQuery}%`;
    filteredQuery = filteredQuery.where((eb) => {
      const conditions = [
        eb('name', 'like', pattern),
        eb('email', 'like', pattern),
      ];

      return eb.or(conditions);
    });
  }

  const [stats, filteredCountRow] = await Promise.all([
    db
      .selectFrom('users')
      .select((eb) => [
        eb.fn.countAll<number>().as('total'),
        eb.fn.count<number>('id').filterWhere('status', '=', 'active').as('active'),
        eb.fn.count<number>('id').filterWhere('status', '=', 'suspended').as('suspended'),
        eb
          .fn.count<number>('id')
          .filterWhere((eb) =>
            eb.or([eb('role', '=', 'system_admin'), eb('role', '=', 'manager')]),
          )
          .as('administrators'),
      ])
      .executeTakeFirstOrThrow(),
    filteredQuery
      .select((eb) => eb.fn.countAll<number>().as('count'))
      .executeTakeFirstOrThrow(),
  ]);

  const totalFiltered = Number(filteredCountRow.count);
  const totalPages = Math.max(1, Math.ceil(totalFiltered / PAGE_SIZE));
  const page = Number.isInteger(requestedPage) && requestedPage > 0
    ? Math.min(requestedPage, totalPages)
    : 1;

  const rows = await filteredQuery
    .select(['id', 'name', 'email', 'role', 'status'])
    .orderBy('id', 'desc')
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE)
    .execute();

  return {
    users: rows.map(toUser),
    page,
    totalPages,
    totalFiltered,
    query: trimmedQuery,
    stats: {
      total: Number(stats.total),
      active: Number(stats.active),
      suspended: Number(stats.suspended),
      administrators: Number(stats.administrators),
    },
  };
}

type UsersPageData = Awaited<ReturnType<typeof loadUsersPage>>;

export async function loader({ request }: LoaderFunctionArgs) {
  await requireUserId(request);
  return loadUsersPage({ page: 1, query: '' });
}

export async function action({ request }: ActionFunctionArgs) {
  await requireUserId(request);

  const formData = await request.formData();
  const intent = String(formData.get('intent') || '');

  if (intent === 'load-more') {
    const page = Number(formData.get('page'));
    const query = String(formData.get('q') || '');
    return {
      kind: 'more' as const,
      ...(await loadUsersPage({ page, query })),
    };
  }

  if (intent === 'search') {
    const query = formData.get('clear') === '1' ? '' : String(formData.get('q') || '');
    return {
      kind: 'search' as const,
      ...(await loadUsersPage({ page: 1, query })),
    };
  }

  if (intent === 'create' || intent === 'update') {
    const name = String(formData.get('name') || '').trim();
    const email = String(formData.get('email') || '').trim().toLowerCase();
    const roleValue = String(formData.get('role') || '').trim();

    if (!name || !email || !isRole(roleValue)) {
      return { error: 'users.errors.invalidForm' };
    }

    if (intent === 'create') {
      await db
        .insertInto('users')
        .values({
          name,
          email,
          username: email,
          password_hash: null,
          role: roleValue,
          status: 'active',
        })
        .execute();
      return { success: true as const, intent: 'create' as const };
    }

    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return { error: 'users.errors.invalidId' };
    }

    await db
      .updateTable('users')
      .set({
        name,
        email,
        role: roleValue,
      })
      .where('id', '=', id)
      .execute();

    return { success: true as const, intent: 'update' as const };
  }

  if (intent === 'delete') {
    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return { error: 'users.errors.invalidId' };
    }

    await db.deleteFrom('users').where('id', '=', id).execute();
    return { success: true as const, intent: 'delete' as const };
  }

  return { error: 'users.errors.unknownIntent' };
}

export default function UsersPage() {
  const { t } = useTranslation();
  const loaderData = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const deleteFetcher = useFetcher();
  const loadMoreFetcher = useFetcher<typeof action>();
  const [searchParams, setSearchParams] = useSearchParams();
  const [modalOpened, { open: openModal, close: closeModal }] = useDisclosure(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('viewer');

  const isSaving = navigation.state === 'submitting';

  const searchData =
    actionData && 'kind' in actionData && actionData.kind === 'search'
      ? actionData
      : null;
  const baseData: UsersPageData = searchData ?? loaderData;

  const [paginationState, setPaginationState] = useState<{
    base: UsersPageData;
    extraUsers: User[];
    loadedPage: number;
  }>(() => ({ base: baseData, extraUsers: [], loadedPage: baseData.page }));

  const currentPagination =
    paginationState.base === baseData
      ? paginationState
      : { base: baseData, extraUsers: [], loadedPage: baseData.page };
  const { extraUsers, loadedPage } = currentPagination;

  useEffect(() => {
    setPaginationState({ base: baseData, extraUsers: [], loadedPage: baseData.page });
  }, [baseData]);

  useEffect(() => {
    const data = loadMoreFetcher.data;
    if (!data || !('kind' in data) || data.kind !== 'more') {
      return;
    }

    setPaginationState((prev) => {
      if (prev.base !== baseData || data.query !== baseData.query || data.page <= prev.loadedPage) {
        return prev;
      }

      return {
        base: baseData,
        extraUsers: [...prev.extraUsers, ...data.users],
        loadedPage: data.page,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadMoreFetcher.data]);

  useEffect(() => {
    if (actionData && 'success' in actionData && actionData.success) {
      closeModal();
      const message =
        actionData.intent === 'create'
          ? t('users.notify.create')
          : t('users.notify.update');
      notify.success(message);
    }
  }, [actionData, closeModal]);

  useEffect(() => {
    if (actionData && 'error' in actionData && typeof actionData.error === 'string') {
      notify.error(t(actionData.error));
    }
  }, [actionData]);

  useEffect(() => {
    const data = deleteFetcher.data;
    if (!data || !('success' in data) || !data.success) {
      return;
    }
    notify.success(t('users.notify.delete'));
  }, [deleteFetcher.data]);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      startCreate();
      const next = new URLSearchParams(searchParams);
      next.delete('new');
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const users = [...baseData.users, ...extraUsers];
  const { query, totalFiltered, stats } = baseData;
  const hasMore = loadedPage < baseData.totalPages;

  function handleLoadMore() {
    loadMoreFetcher.submit(
      { intent: 'load-more', page: String(loadedPage + 1), q: query },
      { method: 'post', defaultShouldRevalidate: false },
    );
  }

  function startCreate() {
    setModalMode('create');
    setSelectedUser(null);
    setName('');
    setEmail('');
    setRole('viewer');
    openModal();
  }

  function startEdit(user: User) {
    setModalMode('edit');
    setSelectedUser(user);
    setName(user.name);
    setEmail(user.email);
    setRole(user.role);
    openModal();
  }

  async function startDelete(user: User) {
    if (await confirmAction(t('users.confirm.title'), t('users.confirm.message'))) {
      deleteFetcher.submit(
        { intent: 'delete', id: String(user.id) },
        { method: 'post' },
      );
    }
  }

  function handleClose() {
    closeModal();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // Let the form submit normally via React Router Form; just keep client-side required checks.
    if (!name.trim() || !email.trim()) {
      event.preventDefault();
    }
  }

  return (
    <Stack gap="lg" py="sm">
      <Group justify="space-between" align="flex-end" wrap="wrap" gap="md">
        <Box>
          <Text size="sm" c="dimmed" mb={4}>{t('users.pageSubtitle')}</Text>
          <Title order={2} fw={700}>{t('users.pageTitle')}</Title>
          <Text c="dimmed" size="sm" mt={6}>{t('users.pageDescription')}</Text>
        </Box>
        <Button leftSection={<IconPlus size={17} />} onClick={startCreate}>
          {t('users.addUser')}
        </Button>
      </Group>

      <SimpleGrid cols={{ base: 2, sm: 2, lg: 4 }} spacing="sm">
        <SummaryItem label={t('users.total')} value={stats.total} icon={<IconUsers size={19} />} color="teal" />
        <SummaryItem label={t('users.active')} value={stats.active} icon={<IconUserCheck size={19} />} color="green" />
        <SummaryItem label={t('users.suspended')} value={stats.suspended} icon={<IconUserOff size={19} />} color="orange" />
        <SummaryItem label={t('users.administrators')} value={stats.administrators} icon={<IconShieldCheck size={19} />} color="blue" />
      </SimpleGrid>

      <Paper withBorder radius="sm" p={0}>
        <Group justify="space-between" p="md" gap="md" wrap="wrap">
          <Box>
            <Text fw={600}>{t('users.listTitle')}</Text>
            <Text size="xs" c="dimmed" mt={3}>{t('users.searchHint')}</Text>
          </Box>
          <Form method="post" role="search" defaultShouldRevalidate={false}>
            <input type="hidden" name="intent" value="search" />
            <Group gap="xs" wrap="nowrap">
              <TextInput
                key={query}
                aria-label={t('users.searchAria')}
                placeholder={t('users.searchPlaceholder')}
                name="q"
                defaultValue={query}
                leftSection={<IconSearch size={16} />}
                w={{ base: '100%', sm: 300 }}
              />
              <Button type="submit" variant="light">{t('users.search')}</Button>
              {query && (
                <Button type="submit" name="clear" value="1" variant="subtle" color="gray">
                  {t('users.clear')}
                </Button>
              )}
            </Group>
          </Form>
        </Group>

        <ScrollArea>
          <Table verticalSpacing="sm" horizontalSpacing="md" highlightOnHover miw={650}>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t('users.columnUser')}</Table.Th>
                <Table.Th>{t('users.columnRole')}</Table.Th>
                <Table.Th>{t('users.columnStatus')}</Table.Th>
                <Table.Th w={100}>{t('users.actionsColumn')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {users.map((user) => (
                <Table.Tr key={user.id}>
                  <Table.Td>
                    <Group gap="sm" wrap="nowrap">
                      <Avatar color="teal" radius="xl" size={38}>
                        {user.name.replace(/\s+/g, '').slice(0, 2)}
                      </Avatar>
                      <Box>
                        <Text size="sm" fw={600} mih={20}>{user.name}</Text>
                        <Text size="xs" c="dimmed">{user.email}</Text>
                      </Box>
                    </Group>
                  </Table.Td>
                  <Table.Td><Text size="sm">{ROLE_LABELS[user.role]}</Text></Table.Td>
                  <Table.Td>
                    <Badge color={user.status === 'active' ? 'green' : 'gray'} variant="light" radius="sm">
                      {STATUS_LABELS[user.status]}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    <Group gap={4} wrap="nowrap">
                      <Tooltip label={t('users.edit')}>
                        <ActionIcon variant="subtle" color="blue" aria-label={t('users.editAria', { name: user.name })} onClick={() => startEdit(user)}>
                          <IconEdit size={17} />
                        </ActionIcon>
                      </Tooltip>
                      <Tooltip label={t('users.delete')}>
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label={t('users.deleteAria', { name: user.name })}
                          onClick={() => startDelete(user)}
                          loading={deleteFetcher.state !== 'idle' && deleteFetcher.formData?.get('id') === String(user.id)}
                        >
                          <IconTrash size={17} />
                        </ActionIcon>
                      </Tooltip>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
              {users.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={4}>
                    <Text ta="center" c="dimmed" py="xl">{t('users.empty')}</Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </ScrollArea>

        <Group justify="space-between" px="md" py="sm" style={{ borderTop: '1px solid var(--mantine-color-default-border)' }}>
          <Text size="xs" c="dimmed">
            {t('users.viewingCount', { count: users.length, total: totalFiltered })}
          </Text>
          {hasMore && (
            <Button
              variant="subtle"
              size="xs"
              onClick={handleLoadMore}
              loading={loadMoreFetcher.state !== 'idle'}
            >
              {t('users.loadMore')}
            </Button>
          )}
        </Group>
      </Paper>

      <Modal
        opened={modalOpened}
        onClose={handleClose}
        title={modalMode === 'edit' ? t('users.modal.editTitle') : t('users.modal.createTitle')}
        centered
        size="md"
      >
        <Form method="post" onSubmit={handleSubmit}>
          <Stack gap="md">
            <input type="hidden" name="intent" value={modalMode === 'edit' ? 'update' : 'create'} />
            {modalMode === 'edit' && selectedUser && <input type="hidden" name="id" value={selectedUser.id} />}
            <TextInput label={t('users.nameLabel')} name="name" placeholder={t('users.namePlaceholder')} value={name} onChange={(event) => setName(event.currentTarget.value)} required autoFocus />
            <TextInput label={t('users.emailLabel')} name="email" placeholder="name@example.com" type="email" value={email} onChange={(event) => setEmail(event.currentTarget.value)} required />
            <Select
              label={t('users.roleLabel')}
              name="role"
              data={ROLE_OPTIONS}
              value={role}
              onChange={(value) => {
                if (value && ROLES.some((option) => option === value)) {
                  setRole(value);
                }
              }}
              searchable
              nothingFoundMessage={t('users.roleNothingFound')}
            />
            <Group justify="flex-start" mt="sm">
              <Button type="submit" loading={isSaving}>{modalMode === 'edit' ? t('users.saveEdit') : t('users.add')}</Button>
              <Button variant="default" onClick={handleClose} type="button">{t('users.cancel')}</Button>
            </Group>
          </Stack>
        </Form>
      </Modal>
    </Stack>
  );
}

function SummaryItem({ label, value, icon, color }: { label: string; value: number; icon: React.ReactNode; color: string }) {
  return (
    <Paper withBorder radius="sm" p="md">
      <Group justify="space-between" wrap="nowrap" gap="xs">
        <Box>
          <Text size="xs" c="dimmed">{label}</Text>
          <Text size="xl" fw={700} mt={4}>{value}</Text>
        </Box>
        <ThemeIcon variant="light" color={color} size={38} radius="sm">{icon}</ThemeIcon>
      </Group>
    </Paper>
  );
}
