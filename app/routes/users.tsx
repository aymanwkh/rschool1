import { useEffect, useState } from 'react';
import {
  Form,
  useActionData,
  useLoaderData,
  useNavigation,
  useSubmit,
} from 'react-router';
import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import { Avatar, AvatarFallback } from '~/components/ui/avatar';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '~/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog';
import { Input } from '~/components/ui/input';
import { Label } from '~/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '~/components/ui/table';
import { confirm } from '~/components/confirmation';
import { db, type DirectoryUserRole, type DirectoryUserStatus } from '../db.server';
import { requireUserId } from '../session.server';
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

interface DirectoryUser {
  id: number;
  name: string;
  email: string;
  role: DirectoryUserRole;
  status: DirectoryUserStatus;
}

const PAGE_SIZE = 6;
const ROLES: DirectoryUserRole[] = ['super_admin', 'admin', 'editor', 'viewer'];
const ROLE_LABELS: Record<DirectoryUserRole, string> = {
  super_admin: 'مدير النظام',
  admin: 'مدير',
  editor: 'محرر',
  viewer: 'مشاهد',
};
const STATUS_LABELS: Record<DirectoryUserStatus, string> = {
  active: 'نشط',
  suspended: 'موقوف',
};
const ROLE_SET = new Set<string>(ROLES);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isDirectoryUserRole(value: unknown): value is DirectoryUserRole {
  return typeof value === 'string' && ROLE_SET.has(value);
}

function isDirectoryUser(user: {
  id: number;
  name: string | null;
  email: string | null;
  role: DirectoryUserRole | null;
  status: DirectoryUserStatus | null;
}): user is DirectoryUser {
  return user.name !== null
    && user.email !== null
    && user.role !== null
    && user.status !== null;
}

export async function loader({ request }: LoaderFunctionArgs) {
  await requireUserId(request);
  const users = await db
    .selectFrom('users')
    .select(['id', 'name', 'email', 'role', 'status'])
    .where('name', 'is not', null)
    .where('email', 'is not', null)
    .where('role', 'is not', null)
    .where('status', 'is not', null)
    .orderBy('id', 'desc')
    .execute();
  return users.filter(isDirectoryUser);
}

export async function action({ request }: ActionFunctionArgs) {
  await requireUserId(request);
  const formData = await request.formData();
  const intent = formData.get('intent');

  if (intent === 'delete') {
    const idValue = formData.get('id');
    const id = typeof idValue === 'string' ? Number(idValue) : NaN;
    if (!Number.isSafeInteger(id) || id < 1) {
      return { error: 'معرّف المستخدم غير صالح.' };
    }

    const result = await db
      .deleteFrom('users')
      .where('id', '=', id)
      .where('name', 'is not', null)
      .where('email', 'is not', null)
      .executeTakeFirst();
    if (result.numDeletedRows === 0n) {
      return { error: 'لم يتم العثور على المستخدم.' };
    }
    return { ok: true as const, intent };
  }

  if (intent !== 'create' && intent !== 'edit') {
    return { error: 'عملية غير صالحة.' };
  }

  const nameValue = formData.get('name');
  const emailValue = formData.get('email');
  const roleValue = formData.get('role');
  const name = typeof nameValue === 'string' ? nameValue.trim() : '';
  const email = typeof emailValue === 'string' ? emailValue.trim() : '';

  if (!name || !email || !isDirectoryUserRole(roleValue)) {
    return { error: 'يرجى إدخال الاسم والبريد الإلكتروني واختيار دور صالح.' };
  }
  if (!EMAIL_PATTERN.test(email)) {
    return { error: 'يرجى إدخال عنوان بريد إلكتروني صالح.' };
  }

  if (intent === 'edit') {
    const idValue = formData.get('id');
    const id = typeof idValue === 'string' ? Number(idValue) : NaN;
    if (!Number.isSafeInteger(id) || id < 1) {
      return { error: 'معرّف المستخدم غير صالح.' };
    }

    const existingEmail = await db
      .selectFrom('users')
      .select('id')
      .where('email', '=', email)
      .executeTakeFirst();
    if (existingEmail && existingEmail.id !== id) {
      return { error: 'يوجد مستخدم مسجل بهذا البريد الإلكتروني.' };
    }

    const result = await db
      .updateTable('users')
      .set({ name, email, role: roleValue })
      .where('id', '=', id)
      .where('name', 'is not', null)
      .executeTakeFirst();
    if (result.numUpdatedRows === 0n) {
      return { error: 'لم يتم العثور على المستخدم.' };
    }
  } else {
    const existingEmail = await db
      .selectFrom('users')
      .select('id')
      .where('email', '=', email)
      .executeTakeFirst();
    if (existingEmail) {
      return { error: 'يوجد مستخدم مسجل بهذا البريد الإلكتروني.' };
    }

    await db
      .insertInto('users')
      .values({ name, email, role: roleValue, status: 'active' })
      .execute();
  }

  return { ok: true as const, intent };
}

export default function UsersPage() {
  const users = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const submit = useSubmit();
  const isSubmitting = navigation.state === 'submitting';
  const [search, setSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [modalOpened, setModalOpened] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [selectedUser, setSelectedUser] = useState<DirectoryUser | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<DirectoryUserRole>('viewer');

  useEffect(() => {
    if (actionData && 'ok' in actionData && actionData.intent !== 'delete') {
      setModalOpened(false);
    }
  }, [actionData]);

  const query = search.trim().toLocaleLowerCase();
  const filteredUsers = users.filter((user) =>
    [user.name, user.email, ROLE_LABELS[user.role], STATUS_LABELS[user.status]]
      .some((value) => value.toLocaleLowerCase().includes(query)),
  );
  const visibleUsers = filteredUsers.slice(0, visibleCount);
  const activeCount = users.filter((user) => user.status === 'active').length;
  const inactiveCount = users.length - activeCount;
  const administratorCount = users.filter((user) => user.role === 'super_admin' || user.role === 'admin').length;

  function startCreate() {
    setModalMode('create');
    setSelectedUser(null);
    setName('');
    setEmail('');
    setRole('viewer');
    setModalOpened(true);
  }

  function startEdit(user: DirectoryUser) {
    setModalMode('edit');
    setSelectedUser(user);
    setName(user.name);
    setEmail(user.email);
    setRole(user.role);
    setModalOpened(true);
  }

  async function startDelete(user: DirectoryUser) {
    const confirmed = await confirm({
      title: 'حذف المستخدم',
      message: <>هل تريد حذف حساب <strong>{user.name}</strong>؟ لا يمكن التراجع عن هذا الإجراء.</>,
      confirmLabel: 'حذف المستخدم',
      tone: 'danger',
    });

    if (confirmed) {
      const formData = new FormData();
      formData.set('intent', 'delete');
      formData.set('id', String(user.id));
      submit(formData, { method: 'post' });
    }
  }

  return (
    <div className="space-y-5 py-2">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1 text-xs text-muted-foreground">إدارة النظام / المستخدمون</p>
          <h1 className="text-2xl font-bold">إدارة المستخدمين</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            إدارة حسابات المستخدمين وأدوارهم وحالة الوصول.
          </p>
        </div>
        <Button onClick={startCreate}>
          <IconPlus />
          إضافة مستخدم
        </Button>
      </header>

      {actionData && 'error' in actionData && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {actionData.error}
        </p>
      )}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="ملخص المستخدمين">
        <SummaryItem label="إجمالي المستخدمين" value={users.length} icon={<IconUsers />} />
        <SummaryItem label="حسابات نشطة" value={activeCount} icon={<IconUserCheck />} />
        <SummaryItem label="حسابات موقوفة" value={inactiveCount} icon={<IconUserOff />} />
        <SummaryItem label="مديرون" value={administratorCount} icon={<IconShieldCheck />} />
      </section>

      <Card className="gap-0 py-0">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4 border-b py-4">
          <div className="grid gap-1">
            <CardTitle>قائمة المستخدمين</CardTitle>
            <CardDescription>ابحث بالاسم أو البريد الإلكتروني أو الدور</CardDescription>
          </div>
          <div className="relative w-full sm:w-72">
            <IconSearch className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="البحث عن مستخدم"
              placeholder="بحث عن مستخدم..."
              className="ps-9"
              value={search}
              onChange={(event) => {
                setSearch(event.currentTarget.value);
                setVisibleCount(PAGE_SIZE);
              }}
            />
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>المستخدم</TableHead>
                <TableHead>الدور</TableHead>
                <TableHead>الحالة</TableHead>
                <TableHead>الإجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleUsers.map((user) => (
                <TableRow key={user.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar>
                        <AvatarFallback className="bg-primary/10 text-primary">
                          {user.name.replace(/\s+/g, '').slice(0, 2)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="grid gap-0.5">
                        <span className="text-sm font-medium">{user.name}</span>
                        <span className="text-xs text-muted-foreground">{user.email}</span>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>{ROLE_LABELS[user.role]}</TableCell>
                  <TableCell>
                    <Badge
                      variant="secondary"
                      className={user.status === 'active'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'
                        : 'bg-muted text-muted-foreground'}
                    >
                      {STATUS_LABELS[user.status]}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`تعديل ${user.name}`}
                        onClick={() => startEdit(user)}
                      >
                        <IconEdit />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`حذف ${user.name}`}
                        onClick={() => void startDelete(user)}
                      >
                        <IconTrash className="text-destructive" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {visibleUsers.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="py-10 text-center text-muted-foreground">
                    لا توجد نتائج مطابقة لبحثك.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-xs text-muted-foreground">
          <span>عرض {visibleUsers.length} من {filteredUsers.length} مستخدم</span>
          {visibleUsers.length < filteredUsers.length && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
            >
              تحميل المزيد
            </Button>
          )}
        </div>
      </Card>

      <Dialog open={modalOpened} onOpenChange={setModalOpened}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {modalMode === 'edit' ? 'تعديل بيانات المستخدم' : 'إضافة مستخدم جديد'}
            </DialogTitle>
          </DialogHeader>
          <Form id="user-form" method="post" className="grid gap-4">
            <input type="hidden" name="intent" value={modalMode} />
            {modalMode === 'edit' && selectedUser && (
              <input type="hidden" name="id" value={selectedUser.id} />
            )}
            <div className="grid gap-2">
              <Label htmlFor="user-name">الاسم الكامل</Label>
              <Input
                id="user-name"
                name="name"
                value={name}
                onChange={(event) => setName(event.currentTarget.value)}
                placeholder="مثال: أحمد محمد"
                required
                autoFocus
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="user-email">البريد الإلكتروني</Label>
              <Input
                id="user-email"
                name="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.currentTarget.value)}
                placeholder="name@example.com"
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="user-role">الدور</Label>
              <select
                id="user-role"
                name="role"
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                value={role}
                onChange={(event) => {
                  if (isDirectoryUserRole(event.currentTarget.value)) {
                    setRole(event.currentTarget.value);
                  }
                }}
              >
                {ROLES.map((option) => (
                  <option key={option} value={option}>{ROLE_LABELS[option]}</option>
                ))}
              </select>
            </div>
            <DialogFooter>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting
                  ? 'جارٍ الحفظ...'
                  : modalMode === 'edit' ? 'حفظ التعديلات' : 'إضافة المستخدم'}
              </Button>
              <Button type="button" variant="outline" onClick={() => setModalOpened(false)}>
                إلغاء
              </Button>
            </DialogFooter>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SummaryItem({
  label,
  value,
  icon,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
}) {
  return (
    <Card className="flex-row items-center justify-between gap-2 p-4">
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="mt-1 text-2xl font-bold">{value}</p>
      </div>
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
        {icon}
      </span>
    </Card>
  );
}
