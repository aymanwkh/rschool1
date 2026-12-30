import { type RouteConfig, index, route } from '@react-router/dev/routes';

export default [
  index('routes/login.tsx'),
  route('login', 'routes/login.tsx', { id: 'login-route' }),
  route('signup', 'routes/signup.tsx', { id: 'signup-route' }),
  route('dashboard', 'routes/dashboard.tsx', [
    index('routes/users.tsx'),
    route('users', 'routes/users.tsx', { id: 'dashboard-users-route' }),
    route('countries', 'routes/countries.tsx', { id: 'dashboard-countries-route' }),
    route('parents', 'routes/parent-list.tsx', { id: 'dashboard-parents-route' }),
    route('parents/new', 'routes/parent-new.tsx', { id: 'dashboard-parent-new-route' }),
    route('parents/:parentId/edit', 'routes/parent-edit.tsx', { id: 'dashboard-parent-edit-route' }),
    route('parents/:parentId', 'routes/parent-info.tsx', { id: 'dashboard-parent-route' }),
    route('schools', 'routes/schools.tsx', { id: 'dashboard-schools-route' }),
    route('schools/form/:schoolId?', 'routes/school-form.tsx', { id: 'dashboard-school-form-route' }),
    route('schools/:schoolId', 'routes/school-detail.tsx', { id: 'dashboard-school-detail-route' }),
  ]),
] satisfies RouteConfig;
