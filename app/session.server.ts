import { createContext, createCookieSessionStorage, redirect, type MiddlewareFunction } from 'react-router';

const sessionStorage = createCookieSessionStorage({
  cookie: {
    name: '__session',
    httpOnly: true,
    path: '/',
    sameSite: 'lax',
    secrets: ['replace-with-a-strong-secret-key'],
    secure: process.env.NODE_ENV === 'production',
  },
});

export type UserRole = 'system_admin' | 'manager' | 'editor' | 'viewer';

export interface SessionUser {
  userId: number;
  role: UserRole;
  schoolId: number | null;
}

const USER_ROLES: UserRole[] = ['system_admin', 'manager', 'editor', 'viewer'];

function isUserRole(value: unknown): value is UserRole {
  return typeof value === 'string' && USER_ROLES.includes(value as UserRole);
}

export async function getUserSession(request: Request) {
  return sessionStorage.getSession(request.headers.get('Cookie'));
}

function readSessionUser(session: Awaited<ReturnType<typeof getUserSession>>): SessionUser | null {
  const userId = session.get('userId');
  const role = session.get('role');
  const schoolId = session.get('schoolId');
  if (
    typeof userId !== 'number' ||
    !Number.isSafeInteger(userId) ||
    userId <= 0 ||
    !isUserRole(role) ||
    (schoolId !== null && (typeof schoolId !== 'number' || !Number.isSafeInteger(schoolId) || schoolId <= 0))
  ) {
    return null;
  }
  return { userId, role, schoolId };
}

export async function hasUserSession(request: Request): Promise<boolean> {
  return readSessionUser(await getUserSession(request)) !== null;
}

export async function requireUser(request: Request): Promise<SessionUser> {
  const user = readSessionUser(await getUserSession(request));
  if (!user) {
    throw redirect('/login');
  }
  return user;
}

export async function requireRole(
  request: Request,
  allowedRoles: readonly UserRole[],
): Promise<boolean | Response> {
  const session = await sessionStorage.getSession(request.headers.get('Cookie'));
  const role = session.get('role');
  if (!allowedRoles.includes(role)) {
    throw new Response('Forbidden', { status: 403 });
  }
  return true;
}

export async function createUserSession(
  user: { id: number; role: string; school_id: number | null },
  redirectTo: string,
) {
  if (!isUserRole(user.role)) {
    throw new Error(`Cannot create a session for unsupported role: ${user.role}`);
  }
  const session = await sessionStorage.getSession();
  session.set('userId', user.id);
  session.set('role', user.role);
  session.set('schoolId', user.school_id);
  return redirect(redirectTo, {
    headers: {
      'Set-Cookie': await sessionStorage.commitSession(session),
    },
  });
}

export async function logout(request: Request) {
  const session = await sessionStorage.getSession(request.headers.get('Cookie'));
  return redirect('/login', {
    headers: {
      'Set-Cookie': await sessionStorage.destroySession(session),
    },
  });
}

export const userContext = createContext<SessionUser | null>(null);
export const requireAuthMiddleware: MiddlewareFunction = async (
  { request, context },
  next,
) => {
  const user = readSessionUser(await getUserSession(request));
  if (!user) {
    throw redirect('/login');
  }
  context.set(userContext, user);
  return next();
};
