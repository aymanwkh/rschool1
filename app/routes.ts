import { type RouteConfig, index, route } from '@react-router/dev/routes';

export default [
  index('routes/login.tsx'),
  route('login', 'routes/login.tsx', { id: 'login-route' }),
  route('dashboard', 'routes/dashboard.tsx', [
    index('routes/users.tsx'),
    route('users', 'routes/users.tsx', { id: 'dashboard-users-route' }),
    route('countries', 'routes/countries.tsx', { id: 'dashboard-countries-route' }),
    route('classes', 'routes/classes.tsx', { id: 'dashboard-classes-route' }),
  ]),
] satisfies RouteConfig;
