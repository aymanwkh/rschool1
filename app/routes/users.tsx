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
import { Calendar } from '~/components/ui/calendar';
import { Input } from '~/components/ui/input';
import { Label } from '~/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '~/components/ui/popover';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '~/components/ui/table';
import { confirm } from '~/components/confirmation';
import { db, type UserRole, type UserStatus } from '../db.server';
import { requireUserId } from '../session.server';
import { Combobox } from '@base-ui/react/combobox';
import {
  IconCheck,
  IconCalendar,
  IconChevronDown,
  IconEdit,
  IconPlus,
  IconSearch,
  IconShieldCheck,
  IconTrash,
  IconUserCheck,
  IconUserOff,
  IconUsers,
} from '@tabler/icons-react';

interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  birth_date: string | null;
}

const PAGE_SIZE = 6;
const ROLES: UserRole[] = ['super_admin', 'admin', 'editor', 'viewer'];
const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'مدير النظام',
  admin: 'مدير',
  editor: 'محرر',
  viewer: 'مشاهد',
};
const STATUS_LABELS: Record<UserStatus, string> = {
  active: 'نشط',
  suspended: 'موقوف',
};
const ROLE_SET = new Set<string>(ROLES);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function formatBirthDate(value: string | null) {
  if (!value) return 'غير محدد';
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('ar', { dateStyle: 'medium' }).format(date);
}

function isValidDate(value: string) {
  if (!DATE_PATTERN.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

function dateToIso(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isUserRole(value: unknown): value is UserRole {
  return typeof value === 'string' && ROLE_SET.has(value);
}

function isUser(user: {
  id: number;
  name: string | null;
  email: string | null;
  role: UserRole | null;
  status: UserStatus | null;
  birth_date: string | null;
}): user is User {
  return user.name !== null
    && user.email !== null
    && user.role !== null
    && user.status !== null;
}

async function retrieveUsers(search: string, page: number) {
  const allRows = await db
    .selectFrom('users')
    .select(['id', 'name', 'email', 'role', 'status', 'birth_date'])
    .where('name', 'is not', null)
    .where('email', 'is not', null)
    .where('role', 'is not', null)
    .where('status', 'is not', null)
    .orderBy('id', 'desc')
    .execute();

  const users = allRows.filter(isUser);
  const query = search.trim().toLocaleLowerCase();
  const filteredUsers = query
    ? users.filter((user) =>
        [user.name, user.email, ROLE_LABELS[user.role], STATUS_LABELS[user.status], user.birth_date]
          .some((value) => value?.toLocaleLowerCase().includes(query)),
      )
    : users;

  return {
    users: filteredUsers.slice(0, PAGE_SIZE * page),
    total: filteredUsers.length,
    userCount: users.length,
    page,
    search,
    activeCount: users.filter((user) => user.status === 'active').length,
    inactiveCount: users.filter((user) => user.status === 'suspended').length,
    administratorCount: users.filter((user) =>
      user.role === 'super_admin' || user.role === 'admin',
    ).length,
  };
}

export async function loader({ request }: LoaderFunctionArgs) {
  await requireUserId(request);

  return retrieveUsers('', 1);
}

export async function action({ request }: ActionFunctionArgs) {
  await requireUserId(request);
  const formData = await request.formData();
  const intent = formData.get('intent');

  if (intent === 'retrieve') {
    const searchValue = formData.get('search');
    const pageValue = formData.get('page');
    const search = typeof searchValue === 'string' ? searchValue.trim() : '';
    const requestedPage = typeof pageValue === 'string' ? Number(pageValue) : 1;
    const page = Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? requestedPage
      : 1;
    return retrieveUsers(search, page);
  }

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
  const birthDateValue = formData.get('birthDate');
  const name = typeof nameValue === 'string' ? nameValue.trim() : '';
  const email = typeof emailValue === 'string' ? emailValue.trim() : '';
  const birthDate = typeof birthDateValue === 'string' ? birthDateValue.trim() : '';

  if (!name || !email || !isUserRole(roleValue)) {
    return { error: 'يرجى إدخال الاسم والبريد الإلكتروني واختيار دور صالح.' };
  }
  if (!EMAIL_PATTERN.test(email)) {
    return { error: 'يرجى إدخال عنوان بريد إلكتروني صالح.' };
  }
  if (birthDate && !isValidDate(birthDate)) {
    return { error: 'يرجى إدخال تاريخ ميلاد صالح.' };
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
      .set({ name, email, role: roleValue, birth_date: birthDate || null })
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
      .values({ name, email, role: roleValue, status: 'active', birth_date: birthDate || null })
      .execute();
  }

  return { ok: true as const, intent };
}

export default function UsersPage() {
  const loaderData = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const retrieveData = actionData && 'users' in actionData ? actionData : null;
  const {
    users,
    total,
    userCount,
    page,
    search: serverSearch,
    activeCount,
    inactiveCount,
    administratorCount,
  } = retrieveData ?? loaderData;
  const navigation = useNavigation();
  const submit = useSubmit();
  const isSubmitting = navigation.state === 'submitting';
  const [search, setSearch] = useState(serverSearch);
  const [modalOpened, setModalOpened] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('viewer');
  const [birthDate, setBirthDate] = useState('');
  const [birthDatePickerOpened, setBirthDatePickerOpened] = useState(false);

  useEffect(() => {
    if (actionData && 'ok' in actionData && actionData.intent !== 'delete') {
      setModalOpened(false);
    }
  }, [actionData]);

  useEffect(() => {
    setSearch(serverSearch);
  }, [serverSearch]);

  function startCreate() {
    setModalMode('create');
    setSelectedUser(null);
    setName('');
    setEmail('');
    setRole('viewer');
    setBirthDate('');
    setModalOpened(true);
  }

  function startEdit(user: User) {
    setModalMode('edit');
    setSelectedUser(user);
    setName(user.name);
    setEmail(user.email);
    setRole(user.role);
    setBirthDate(user.birth_date ?? '');
    setModalOpened(true);
  }

  async function startDelete(user: User) {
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
        <SummaryItem label="إجمالي المستخدمين" value={userCount} icon={<IconUsers />} />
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
                const value = event.currentTarget.value;
                setSearch(value);
                submit({ intent: 'retrieve', search: value, page: '1' }, { method: 'post' });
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
                <TableHead>تاريخ الميلاد</TableHead>
                <TableHead>الإجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((user) => (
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
                  <TableCell className="text-sm">
                    {formatBirthDate(user.birth_date)}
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
              {users.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                    لا توجد نتائج مطابقة لبحثك.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-xs text-muted-foreground">
          <span>عرض {users.length} من {total} مستخدم</span>
          {users.length < total && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => submit({ intent: 'retrieve', search, page: String(page + 1) }, { method: 'post' })}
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
              <Combobox.Root
                items={ROLES}
                value={role}
                itemToStringLabel={(option) => ROLE_LABELS[option as UserRole]}
                onValueChange={(nextRole) => {
                  if (isUserRole(nextRole)) {
                    setRole(nextRole);
                  }
                }}
              >
                <input type="hidden" name="role" value={role} />
                <Combobox.InputGroup className="relative h-9 w-full rounded-lg border border-input bg-background shadow-xs outline-none focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
                  <Combobox.Input
                    id="user-role"
                    className="h-full w-full rounded-lg border-0 bg-transparent px-3 pe-9 text-sm outline-none placeholder:text-muted-foreground"
                    aria-label="الدور"
                  />
                  <Combobox.Trigger
                    className="absolute end-0 top-0 flex h-full w-9 items-center justify-center border-0 bg-transparent text-muted-foreground"
                    aria-label="فتح قائمة الأدوار"
                  >
                    <IconChevronDown />
                  </Combobox.Trigger>
                </Combobox.InputGroup>
                <Combobox.Portal>
                  <Combobox.Positioner className="z-50 outline-none" sideOffset={4}>
                    <Combobox.Popup className="w-[var(--anchor-width)] max-h-[min(22.5rem,var(--available-height))] origin-[var(--transform-origin)] overflow-hidden rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md">
                      <Combobox.Empty className="px-2 py-3 text-sm text-muted-foreground">
                        لا توجد أدوار مطابقة.
                      </Combobox.Empty>
                      <Combobox.List className="max-h-72 overflow-y-auto outline-none">
                        {(option: UserRole) => (
                          <Combobox.Item
                            key={option}
                            value={option}
                            className="relative flex cursor-default items-center rounded-md py-2 pe-8 ps-2 text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                          >
                            <Combobox.ItemIndicator className="absolute end-2 flex items-center justify-center">
                              <IconCheck className="size-4" />
                            </Combobox.ItemIndicator>
                            {ROLE_LABELS[option]}
                          </Combobox.Item>
                        )}
                      </Combobox.List>
                    </Combobox.Popup>
                  </Combobox.Positioner>
                </Combobox.Portal>
              </Combobox.Root>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="user-birth-date">تاريخ الميلاد</Label>
              <div className="relative">
                <Input
                  id="user-birth-date"
                  name="birthDate"
                  type="date"
                  value={birthDate}
                  onChange={(event) => setBirthDate(event.currentTarget.value)}
                  max={dateToIso(new Date())}
                  className="pe-10"
                />
                <Popover open={birthDatePickerOpened} onOpenChange={setBirthDatePickerOpened}>
                  <PopoverTrigger
                    className="absolute end-0 top-0 h-full px-2.5 text-muted-foreground outline-none focus-visible:text-foreground"
                    aria-label="فتح تقويم تاريخ الميلاد"
                  >
                    <IconCalendar className="size-4" />
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={birthDate ? new Date(`${birthDate}T00:00:00`) : undefined}
                      onSelect={(date) => {
                        if (date) {
                          setBirthDate(dateToIso(date));
                          setBirthDatePickerOpened(false);
                        }
                      }}
                      defaultMonth={birthDate ? new Date(`${birthDate}T00:00:00`) : new Date(2000, 0)}
                      captionLayout="dropdown"
                      startMonth={new Date(1900, 0)}
                      endMonth={new Date()}
                      disabled={{ after: new Date() }}
                    />
                  </PopoverContent>
                </Popover>
              </div>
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
