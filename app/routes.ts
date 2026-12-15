import { type RouteConfig, index, route } from '@react-router/dev/routes';

export default [
  index('routes/login.tsx'),
  route('login', 'routes/login.tsx', { id: 'login-route' }),
  route('dashboard', 'routes/dashboard.tsx'),
] satisfies RouteConfig;
