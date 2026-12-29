import { type RouteConfig, index, route } from '@react-router/dev/routes';

export default [
  index('routes/login.tsx'),
  route('login', 'routes/login.tsx', { id: 'login-route' }),
  route('dashboard', 'routes/dashboard.tsx', [
    index('routes/users.tsx'),
    route('users', 'routes/users.tsx', { id: 'dashboard-users-route' }),
    route('countries', 'routes/countries.tsx', { id: 'dashboard-countries-route' }),
    route('parents', 'routes/parent-list.tsx', { id: 'dashboard-parents-route' }),
    route('parents/new', 'routes/parent-new.tsx', { id: 'dashboard-parent-new-route' }),
    route('parents/:parentId/edit', 'routes/parent-edit.tsx', { id: 'dashboard-parent-edit-route' }),
    route('parents/:parentId', 'routes/parent-info.tsx', { id: 'dashboard-parent-route' }),
    route('settings', 'routes/settings.tsx', { id: 'dashboard-settings-route' }),
    route('settings/:settingId', 'routes/settings-detail.tsx', { id: 'dashboard-settings-detail-route' }),
  ]),
] satisfies RouteConfig;
