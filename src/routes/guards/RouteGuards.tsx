import { Navigate, Outlet } from 'react-router-dom';
import { ROUTES } from '../../constants';
import { useAppStore } from '../../stores/app.store';
import { useAuthStore } from '../../stores/auth.store';
import type { UserRole } from '../../types/common.types';
import { getRuntimeSetupStatus } from '../../utils/gasRuntime';

function getHomeRouteForRole(role: UserRole): string {
  if (role === 'admin') return ROUTES.ADMIN.DASHBOARD;
  if (role === 'teacher') return ROUTES.TEACHER.DASHBOARD;
  return ROUTES.STUDENT.DASHBOARD;
}

export function SetupOnlyRoute() {
  const { needsSetup } = getRuntimeSetupStatus();
  if (!needsSetup) {
    return <Navigate to={ROUTES.PUBLIC.LOGIN} replace />;
  }
  return <Outlet />;
}

export function PublicOnlyRoute() {
  const { needsSetup } = getRuntimeSetupStatus();
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const expiresAt = useAuthStore((s) => s.expiresAt);
  const logout = useAuthStore((s) => s.logout);
  const currentUser = useAppStore((s) =>
    currentUserId ? s.users.find((u) => u.id === currentUserId) ?? null : null,
  );

  if (needsSetup) {
    if (currentUserId) queueMicrotask(() => logout());
    return <Navigate to={ROUTES.PUBLIC.SETUP} replace />;
  }

  const isExpired = Boolean(expiresAt && new Date(expiresAt).getTime() <= Date.now());
  if (currentUser && currentUser.status !== 'suspended' && !isExpired) {
    return <Navigate to={getHomeRouteForRole(currentUser.role)} replace />;
  }

  return <Outlet />;
}

interface ProtectedRouteProps {
  allowedRoles: UserRole[];
}

export function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
  const { needsSetup } = getRuntimeSetupStatus();
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const expiresAt = useAuthStore((s) => s.expiresAt);
  const logout = useAuthStore((s) => s.logout);
  const currentUser = useAppStore((s) =>
    currentUserId ? s.users.find((u) => u.id === currentUserId) ?? null : null,
  );

  if (needsSetup) {
    if (currentUserId) queueMicrotask(() => logout());
    return <Navigate to={ROUTES.PUBLIC.SETUP} replace />;
  }

  const isExpired = Boolean(expiresAt && new Date(expiresAt).getTime() <= Date.now());
  if (!currentUser || currentUser.status === 'suspended' || isExpired) {
    if (currentUserId && (isExpired || currentUser?.status === 'suspended')) {
      queueMicrotask(() => logout());
    }
    return <Navigate to={ROUTES.PUBLIC.LOGIN} replace />;
  }

  if (!allowedRoles.includes(currentUser.role)) {
    return <Navigate to={getHomeRouteForRole(currentUser.role)} replace />;
  }

  return <Outlet />;
}
