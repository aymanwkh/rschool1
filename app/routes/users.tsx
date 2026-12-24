import { useEffect, useState, type FormEvent } from 'react';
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
import { DateInput } from '@mantine/dates';
import { useDisclosure } from '@mantine/hooks';
import { Form, redirect, useFetcher, useLoaderData, useNavigation, useSearchParams } from 'react-router';
import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import { confirm } from '~/components/confirmation';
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

type UserRole = 'مدير النظام' | 'مدير' | 'محرر' | 'مشاهد';
type UserStatus = 'نشط' | 'موقوف';

interface DirectoryUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  lastActive: string;
  expireDate: string | null;
}

const PAGE_SIZE = 6;
const ROLES: UserRole[] = ['مدير النظام', 'مدير', 'محرر', 'مشاهد'];
const STATUSES: UserStatus[] = ['نشط', 'موقوف'];

function isRole(value: string): value is UserRole {
  return ROLES.includes(value as UserRole);
}

function isStatus(value: string): value is UserStatus {
  return STATUSES.includes(value as UserStatus);
}

function normalizeExpireDate(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return null;
  // Accept ISO yyyy-mm-dd or dd/mm/yyyy-like already normalized by DateInput string
  const isoMatch = trimmed.match(/^\d{4}-\d{2}-\d{2}$/);
  if (isoMatch) return trimmed;
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return null;
}

function formatExpireDate(value: string | null) {
  if (!value) return 'غير محدد';
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('ar', { dateStyle: 'medium' }).format(date);
}

function toDirectoryUser(row: {
  id: number;
  name: string;
  email: string;
  role: string;
  status: string;
  last_active: string;
  expire_date: string | null;
}): DirectoryUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: isRole(row.role) ? row.role : 'مشاهد',
    status: isStatus(row.status) ? row.status : 'نشط',
    lastActive: row.last_active,
    expireDate: row.expire_date,
  };
}

export async function loader({ request }: LoaderFunctionArgs) {
  await requireUserId(request);

  const rows = await db
    .selectFrom('directory_users')
    .select(['id', 'name', 'email', 'role', 'status', 'last_active', 'expire_date'])
    .orderBy('id', 'desc')
    .execute();

  return { users: rows.map(toDirectoryUser) };
}

export async function action({ request }: ActionFunctionArgs) {
  await requireUserId(request);

  const formData = await request.formData();
  const intent = String(formData.get('intent') || '');

  if (intent === 'create' || intent === 'update') {
    const name = String(formData.get('name') || '').trim();
    const email = String(formData.get('email') || '').trim().toLowerCase();
    const roleValue = String(formData.get('role') || '').trim();
    const expireDate = normalizeExpireDate(String(formData.get('expireDate') || ''));

    if (!name || !email || !isRole(roleValue)) {
      return { error: 'بيانات غير صالحة.' };
    }

    if (intent === 'create') {
      await db
        .insertInto('directory_users')
        .values({
          name,
          email,
          role: roleValue,
          status: 'نشط',
          last_active: 'الآن',
          expire_date: expireDate,
        })
        .execute();
      return redirect('/dashboard/users');
    }

    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return { error: 'معرّف المستخدم غير صالح.' };
    }

    await db
      .updateTable('directory_users')
      .set({
        name,
        email,
        role: roleValue,
        expire_date: expireDate,
      })
      .where('id', '=', id)
      .execute();

    return redirect('/dashboard/users');
  }

  if (intent === 'delete') {
    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return { error: 'معرّف المستخدم غير صالح.' };
    }

    await db.deleteFrom('directory_users').where('id', '=', id).execute();
    return redirect('/dashboard/users');
  }

  return { error: 'إجراء غير معروف.' };
}

export default function UsersPage() {
  const { users } = useLoaderData<typeof loader>();
  const navigation = useNavigation();
  const deleteFetcher = useFetcher();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [modalOpened, { open: openModal, close: closeModal }] = useDisclosure(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [selectedUser, setSelectedUser] = useState<DirectoryUser | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('مشاهد');
  const [expireDate, setExpireDate] = useState('');

  const isSaving = navigation.state === 'submitting';

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      startCreate();
      const next = new URLSearchParams(searchParams);
      next.delete('new');
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const query = search.trim().toLocaleLowerCase();
  const filteredUsers = users.filter((user) =>
    [user.name, user.email, user.role, user.status, user.expireDate ?? '']
      .some((value) => value.toLocaleLowerCase().includes(query)),
  );
  const visibleUsers = filteredUsers.slice(0, visibleCount);
  const activeCount = users.filter((user) => user.status === 'نشط').length;
  const inactiveCount = users.length - activeCount;
  const administratorCount = users.filter((user) => user.role === 'مدير النظام' || user.role === 'مدير').length;

  function startCreate() {
    setModalMode('create');
    setSelectedUser(null);
    setName('');
    setEmail('');
    setRole('مشاهد');
    setExpireDate('');
    openModal();
  }

  function startEdit(user: DirectoryUser) {
    setModalMode('edit');
    setSelectedUser(user);
    setName(user.name);
    setEmail(user.email);
    setRole(user.role);
    setExpireDate(user.expireDate ?? '');
    openModal();
  }

  async function startDelete(user: DirectoryUser) {
    const confirmed = await confirm({
      title: 'حذف المستخدم',
      message: <>هل تريد حذف حساب <strong>{user.name}</strong>؟ لا يمكن التراجع عن هذا الإجراء.</>,
      confirmLabel: 'حذف المستخدم',
      tone: 'danger',
    });

    if (confirmed) {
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
          <Text size="sm" c="dimmed" mb={4}>إدارة النظام / المستخدمون</Text>
          <Title order={2} fw={700}>إدارة المستخدمين</Title>
          <Text c="dimmed" size="sm" mt={6}>إدارة حسابات المستخدمين وأدوارهم وحالة الوصول.</Text>
        </Box>
        <Button leftSection={<IconPlus size={17} />} onClick={startCreate}>
          إضافة مستخدم
        </Button>
      </Group>

      <SimpleGrid cols={{ base: 2, sm: 2, lg: 4 }} spacing="sm">
        <SummaryItem label="إجمالي المستخدمين" value={users.length} icon={<IconUsers size={19} />} color="teal" />
        <SummaryItem label="حسابات نشطة" value={activeCount} icon={<IconUserCheck size={19} />} color="green" />
        <SummaryItem label="حسابات موقوفة" value={inactiveCount} icon={<IconUserOff size={19} />} color="orange" />
        <SummaryItem label="مديرون" value={administratorCount} icon={<IconShieldCheck size={19} />} color="blue" />
      </SimpleGrid>

      <Paper withBorder radius="sm" p={0}>
        <Group justify="space-between" p="md" gap="md" wrap="wrap">
          <Box>
            <Text fw={600}>قائمة المستخدمين</Text>
            <Text size="xs" c="dimmed" mt={3}>ابحث بالاسم أو البريد الإلكتروني أو الدور</Text>
          </Box>
          <TextInput
            aria-label="البحث عن مستخدم"
            placeholder="بحث عن مستخدم..."
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(event) => {
              setSearch(event.currentTarget.value);
              setVisibleCount(PAGE_SIZE);
            }}
            w={{ base: '100%', sm: 300 }}
          />
        </Group>

        <ScrollArea>
          <Table verticalSpacing="sm" horizontalSpacing="md" highlightOnHover miw={650}>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>المستخدم</Table.Th>
                <Table.Th>الدور</Table.Th>
                <Table.Th>الحالة</Table.Th>
                <Table.Th>تاريخ الانتهاء</Table.Th>
                <Table.Th>آخر نشاط</Table.Th>
                <Table.Th w={100}>الإجراءات</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {visibleUsers.map((user) => (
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
                  <Table.Td><Text size="sm">{user.role}</Text></Table.Td>
                  <Table.Td>
                    <Badge color={user.status === 'نشط' ? 'green' : 'gray'} variant="light" radius="sm">
                      {user.status}
                    </Badge>
                  </Table.Td>
                  <Table.Td><Text size="sm">{formatExpireDate(user.expireDate)}</Text></Table.Td>
                  <Table.Td><Text size="sm" c="dimmed">{user.lastActive}</Text></Table.Td>
                  <Table.Td>
                    <Group gap={4} wrap="nowrap">
                      <Tooltip label="تعديل المستخدم">
                        <ActionIcon variant="subtle" color="blue" aria-label={`تعديل ${user.name}`} onClick={() => startEdit(user)}>
                          <IconEdit size={17} />
                        </ActionIcon>
                      </Tooltip>
                      <Tooltip label="حذف المستخدم">
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label={`حذف ${user.name}`}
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
              {visibleUsers.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={6}>
                    <Text ta="center" c="dimmed" py="xl">لا توجد نتائج مطابقة لبحثك.</Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </ScrollArea>

        <Group justify="space-between" px="md" py="sm" style={{ borderTop: '1px solid var(--mantine-color-default-border)' }}>
          <Text size="xs" c="dimmed">
            عرض {visibleUsers.length} من {filteredUsers.length} مستخدم
          </Text>
          {visibleUsers.length < filteredUsers.length && (
            <Button variant="subtle" size="xs" onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}>
              تحميل المزيد
            </Button>
          )}
        </Group>
      </Paper>

      <Modal
        opened={modalOpened}
        onClose={handleClose}
        title={modalMode === 'edit' ? 'تعديل بيانات المستخدم' : 'إضافة مستخدم جديد'}
        centered
        size="md"
      >
        <Form method="post" onSubmit={handleSubmit}>
          <Stack gap="md">
            <input type="hidden" name="intent" value={modalMode === 'edit' ? 'update' : 'create'} />
            {modalMode === 'edit' && selectedUser && <input type="hidden" name="id" value={selectedUser.id} />}
            <TextInput label="الاسم الكامل" name="name" placeholder="مثال: أحمد محمد" value={name} onChange={(event) => setName(event.currentTarget.value)} required autoFocus />
            <TextInput label="البريد الإلكتروني" name="email" placeholder="name@example.com" type="email" value={email} onChange={(event) => setEmail(event.currentTarget.value)} required />
            <Select
              label="الدور"
              name="role"
              data={ROLES}
              value={role}
              onChange={(value) => {
                if (value && ROLES.some((option) => option === value)) {
                  setRole(value);
                }
              }}
              searchable
              nothingFoundMessage="لا توجد أدوار مطابقة"
            />
            <DateInput
              label="تاريخ الانتهاء"
              placeholder="اختر تاريخ الانتهاء"
              value={expireDate || null}
              onChange={(value) => setExpireDate(value ?? '')}
              valueFormat="DD/MM/YYYY"
              clearable
            />
            <input type="hidden" name="expireDate" value={expireDate} />
            <Group justify="flex-start" mt="sm">
              <Button type="submit" loading={isSaving}>{modalMode === 'edit' ? 'حفظ التعديلات' : 'إضافة المستخدم'}</Button>
              <Button variant="default" onClick={handleClose} type="button">إلغاء</Button>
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
