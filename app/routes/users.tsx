import { useState, type FormEvent } from 'react';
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
  Stack,
  Table,
  Text,
  TextInput,
  ThemeIcon,
  Title,
  Tooltip,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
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
}

const INITIAL_USERS: DirectoryUser[] = [
  { id: 1, name: 'أحمد محمد', email: 'ahmed.mohamed@example.com', role: 'مدير النظام', status: 'نشط', lastActive: 'الآن' },
  { id: 2, name: 'سارة علي', email: 'sara.ali@example.com', role: 'مدير', status: 'نشط', lastActive: 'منذ 12 دقيقة' },
  { id: 3, name: 'خالد حسن', email: 'khaled.hassan@example.com', role: 'محرر', status: 'نشط', lastActive: 'منذ ساعة' },
  { id: 4, name: 'مريم إبراهيم', email: 'maryam.ibrahim@example.com', role: 'مشاهد', status: 'موقوف', lastActive: 'منذ يومين' },
  { id: 5, name: 'يوسف عبدالله', email: 'yousef.abdullah@example.com', role: 'محرر', status: 'نشط', lastActive: 'منذ 3 ساعات' },
  { id: 6, name: 'نور الدين سامي', email: 'nour.sami@example.com', role: 'مشاهد', status: 'نشط', lastActive: 'أمس' },
  { id: 7, name: 'ليلى محمود', email: 'layla.mahmoud@example.com', role: 'مدير', status: 'نشط', lastActive: 'منذ 5 ساعات' },
  { id: 8, name: 'عمر فؤاد', email: 'omar.fouad@example.com', role: 'محرر', status: 'موقوف', lastActive: 'منذ أسبوع' },
  { id: 9, name: 'هدى مصطفى', email: 'huda.mostafa@example.com', role: 'مشاهد', status: 'نشط', lastActive: 'منذ 20 دقيقة' },
];

const PAGE_SIZE = 6;
const ROLES: UserRole[] = ['مدير النظام', 'مدير', 'محرر', 'مشاهد'];

export default function UsersPage() {
  const [users, setUsers] = useState(INITIAL_USERS);
  const [search, setSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [modalOpened, { open: openModal, close: closeModal }] = useDisclosure(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'delete'>('create');
  const [selectedUser, setSelectedUser] = useState<DirectoryUser | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('مشاهد');

  const query = search.trim().toLocaleLowerCase();
  const filteredUsers = users.filter((user) =>
    [user.name, user.email, user.role, user.status]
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
    openModal();
  }

  function startEdit(user: DirectoryUser) {
    setModalMode('edit');
    setSelectedUser(user);
    setName(user.name);
    setEmail(user.email);
    setRole(user.role);
    openModal();
  }

  function startDelete(user: DirectoryUser) {
    setModalMode('delete');
    setSelectedUser(user);
    openModal();
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const updatedUser: DirectoryUser = {
      id: selectedUser?.id ?? Date.now(),
      name: name.trim(),
      email: email.trim(),
      role,
      status: selectedUser?.status ?? 'نشط',
      lastActive: selectedUser?.lastActive ?? 'الآن',
    };

    if (modalMode === 'edit') {
      setUsers((current) => current.map((user) => user.id === updatedUser.id ? updatedUser : user));
    } else {
      setUsers((current) => [updatedUser, ...current]);
      setVisibleCount((current) => Math.max(current, PAGE_SIZE));
    }
    closeModal();
  }

  function handleDelete() {
    if (!selectedUser) return;
    setUsers((current) => current.filter((user) => user.id !== selectedUser.id));
    closeModal();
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
                  <Table.Td><Text size="sm" c="dimmed">{user.lastActive}</Text></Table.Td>
                  <Table.Td>
                    <Group gap={4} wrap="nowrap">
                      <Tooltip label="تعديل المستخدم">
                        <ActionIcon variant="subtle" color="blue" aria-label={`تعديل ${user.name}`} onClick={() => startEdit(user)}>
                          <IconEdit size={17} />
                        </ActionIcon>
                      </Tooltip>
                      <Tooltip label="حذف المستخدم">
                        <ActionIcon variant="subtle" color="red" aria-label={`حذف ${user.name}`} onClick={() => startDelete(user)}>
                          <IconTrash size={17} />
                        </ActionIcon>
                      </Tooltip>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
              {visibleUsers.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={5}>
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
        onClose={closeModal}
        title={modalMode === 'delete' ? 'حذف المستخدم' : modalMode === 'edit' ? 'تعديل بيانات المستخدم' : 'إضافة مستخدم جديد'}
        centered
        size="md"
      >
        {modalMode === 'delete' ? (
          <Stack gap="md">
            <Text size="sm">هل تريد حذف حساب <Text component="span" fw={600}>{selectedUser?.name}</Text>؟ لا يمكن التراجع عن هذا الإجراء.</Text>
            <Group justify="flex-start">
              <Button color="red" leftSection={<IconTrash size={16} />} onClick={handleDelete}>حذف المستخدم</Button>
              <Button variant="default" onClick={closeModal}>إلغاء</Button>
            </Group>
          </Stack>
        ) : (
          <form onSubmit={handleSave}>
            <Stack gap="md">
              <TextInput label="الاسم الكامل" placeholder="مثال: أحمد محمد" value={name} onChange={(event) => setName(event.currentTarget.value)} required autoFocus />
              <TextInput label="البريد الإلكتروني" placeholder="name@example.com" type="email" value={email} onChange={(event) => setEmail(event.currentTarget.value)} required />
              <Text size="sm" fw={500} mb={-10}>الدور</Text>
              <select
                aria-label="دور المستخدم"
                value={role}
                onChange={(event) => setRole(event.currentTarget.value as UserRole)}
                style={{ height: 38, padding: '0 12px', border: '1px solid var(--mantine-color-default-border)', borderRadius: 4, background: 'var(--mantine-color-body)', color: 'var(--mantine-color-text)', font: 'inherit' }}
              >
                {ROLES.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
              <Group justify="flex-start" mt="sm">
                <Button type="submit">{modalMode === 'edit' ? 'حفظ التعديلات' : 'إضافة المستخدم'}</Button>
                <Button variant="default" onClick={closeModal}>إلغاء</Button>
              </Group>
            </Stack>
          </form>
        )}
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