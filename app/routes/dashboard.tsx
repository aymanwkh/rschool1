import { useMemo, useState } from 'react';
import { Form, Link, Outlet, useLocation } from 'react-router';
import type { ActionFunctionArgs } from 'react-router';
import { logout } from '../session.server';
import { Avatar, AvatarFallback } from '~/components/ui/avatar';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu';
import { Input } from '~/components/ui/input';
import {
  IconBell,
  IconChevronDown,
  IconFileText,
  IconFolder,
  IconKey,
  IconLogout,
  IconMenu2,
  IconSearch,
  IconX,
} from '@tabler/icons-react';

export async function action({ request }: ActionFunctionArgs) {
  return logout(request);
}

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

export default function DashboardLayout() {
  const [navOpened, setNavOpened] = useState(false);
  const [search, setSearch] = useState('');
  const [expandedSections, setExpandedSections] = useState<string[]>([]);
  const location = useLocation();

  const filteredNav = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return NAV_DATA;

    return NAV_DATA.map((item) => {
      const parentMatches = item.label.toLowerCase().includes(query);
      const matchingChildren = item.children?.filter((child) =>
        child.label.toLowerCase().includes(query),
      );

      if (parentMatches) return item;
      if (matchingChildren?.length) return { ...item, children: matchingChildren };
      return null;
    }).filter((item): item is NavItem => item !== null);
  }, [search]);

  function toggleSection(label: string) {
    setExpandedSections((current) =>
      current.includes(label)
        ? current.filter((section) => section !== label)
        : [...current, label],
    );
  }

  function renderNavItem(item: NavItem) {
    const childIsActive = item.children?.some((child) => child.to === location.pathname);
    const expanded = Boolean(search) || Boolean(childIsActive) || expandedSections.includes(item.label);
    const itemClassName = 'w-full justify-start gap-2';

    if (item.to) {
      return (
        <Button
          key={item.label}
          variant={location.pathname === item.to ? 'secondary' : 'ghost'}
          className={itemClassName}
          nativeButton={false}
          render={<Link to={item.to} />}
          aria-current={location.pathname === item.to ? 'page' : undefined}
        >
          {item.icon}
          {item.label}
        </Button>
      );
    }

    return (
      <div className="grid gap-1" key={item.label}>
        <Button
          type="button"
          variant="ghost"
          className={itemClassName}
          aria-expanded={expanded}
          onClick={() => toggleSection(item.label)}
        >
          {item.icon}
          <span className="flex-1 text-start">{item.label}</span>
          <IconChevronDown size={14} className={expanded ? 'rotate-180 transition-transform' : 'transition-transform'} />
        </Button>
        {expanded && (
          <div className="grid gap-1 pe-5">
            {item.children?.map((child) => (
              <Button
                key={child.to}
                variant={location.pathname === child.to ? 'secondary' : 'ghost'}
                className="w-full justify-start"
                nativeButton={false}
                render={<Link to={child.to} />}
                aria-current={location.pathname === child.to ? 'page' : undefined}
              >
                {child.label}
              </Button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="grid min-h-svh grid-rows-[60px_1fr] md:grid-cols-[17.5rem_minmax(0,1fr)]">
      <header className="z-20 col-span-full row-start-1 flex items-center justify-between border-b bg-background px-4">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label={navOpened ? 'إغلاق القائمة' : 'فتح القائمة'}
            onClick={() => setNavOpened((opened) => !opened)}
          >
            {navOpened ? <IconX /> : <IconMenu2 />}
          </Button>
          <h1 className="text-lg font-semibold">اسم التطبيق</h1>
        </div>

        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="ghost" className="gap-2 px-2" aria-label="قائمة الحساب" />
              }
            >
              <Avatar className="bg-primary/10 text-primary">
                <AvatarFallback>أح</AvatarFallback>
              </Avatar>
              <span className="hidden text-start sm:block">
                <span className="block text-sm font-medium">أحمد محمد</span>
                <span className="block text-xs text-muted-foreground">متصل</span>
              </span>
              <IconChevronDown size={14} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-52">
              <DropdownMenuItem render={<Link to="/dashboard/notifications" />}>
                <IconBell />
                <span>الإشعارات</span>
                <Badge variant="secondary" className="ms-auto">3</Badge>
              </DropdownMenuItem>
              <DropdownMenuItem render={<Link to="/dashboard/change-password" />}>
                <IconKey />
                تغيير كلمة المرور
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <Form method="post">
                <DropdownMenuItem
                  className="w-full"
                  variant="destructive"
                  render={<button type="submit" />}
                  nativeButton
                >
                  <IconLogout />
                  تسجيل الخروج
                </DropdownMenuItem>
              </Form>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <aside
        className={`fixed inset-y-[60px] start-0 z-30 w-72 overflow-y-auto border-e bg-background p-4 md:relative md:inset-auto md:col-start-1 md:row-start-2 md:z-auto md:w-auto${navOpened ? ' block' : ' hidden md:block'}`}
      >
        <label className="mb-4 flex items-center gap-2 rounded-lg border px-3 focus-within:ring-2 focus-within:ring-ring/50">
          <IconSearch size={16} className="shrink-0 text-muted-foreground" />
          <Input
            aria-label="بحث في الصفحات"
            placeholder="بحث في الصفحات..."
            value={search}
            className="border-0 shadow-none focus-visible:ring-0"
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
        </label>
        <nav aria-label="القائمة الرئيسية" className="grid gap-1">
          {filteredNav.map(renderNavItem)}
        </nav>
      </aside>

      <main className="min-w-0 p-4 md:col-start-2 md:row-start-2 md:p-6">
        <Outlet />
      </main>
    </div>
  );
}
