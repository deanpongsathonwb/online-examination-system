import { useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ROUTES, UI } from '../../constants';
import { getLogoDataUri } from '../../utils/logo';
import { segmentThaiText } from '../../utils/textWrap';
import { useAppStore } from '../../stores/app.store';
import { useAuthStore } from '../../stores/auth.store';
import { useUiStore } from '../../stores/ui.store';
import { AppIcon } from '../common/AppIcon';
import { Avatar } from '../common/Avatar';
import { Badge } from '../ui/Badge';
import { NotificationBell } from '../navigation/NotificationBell';
import { getMenuForRole } from '../navigation/roleMenus';

export function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const users = useAppStore((s) => s.users);
  const currentUser = currentUserId ? users.find((u) => u.id === currentUserId) ?? null : null;
  const logout = useAuthStore((s) => s.logout);
  const systemOwner = useAppStore((s) => s.settings.systemOwner);
  const unreadCount = useAppStore((s) =>
    currentUser
      ? s.notifications.filter((n) => n.userId === currentUser.id && !n.isRead).length
      : 0,
  );
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname, setSidebarOpen]);

  useEffect(() => {
    if (!sidebarOpen) return undefined;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sidebarOpen, setSidebarOpen]);

  if (!currentUser) return null;

  const menuItems = getMenuForRole(currentUser.role);

  const resolvePageTitle = (): string => {
    const sorted = [...menuItems].sort((a, b) => b.path.length - a.path.length);
    const matched = sorted.find((item) =>
      item.path === location.pathname ||
      (item.path !== ROUTES.STUDENT.DASHBOARD &&
        item.path !== ROUTES.TEACHER.DASHBOARD &&
        item.path !== ROUTES.ADMIN.DASHBOARD &&
        location.pathname.startsWith(item.path)),
    );
    if (matched) return matched.label;
    if (location.pathname.includes('/grading/')) return UI.teacher.grading.title;
    if (location.pathname.includes('/results/')) return UI.student.resultDetail.title;
    if (location.pathname.includes('/exams/') && location.pathname.endsWith('/edit')) {
      return UI.teacher.builder.titleEdit;
    }
    return menuItems[0]?.label ?? UI.system.name;
  };

  const handleLogout = () => {
    logout();
    setSidebarOpen(false);
    navigate(ROUTES.PUBLIC.LOGIN, { replace: true });
  };

  const roleLabel = UI.roles[currentUser.role];

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      {/* Brand Header */}
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 shrink-0">
        <Link to={menuItems[0].path} className="flex items-center gap-3 min-w-0 select-none">
          <img src={getLogoDataUri()} alt={UI.system.name} className="w-9 h-9 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 text-balance leading-snug">
              {segmentThaiText(UI.system.name)}
            </p>
            <p className="text-xs text-slate-500 leading-snug mt-0.5">
              {segmentThaiText(systemOwner)}
            </p>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label={UI.navigation.closeMenu}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
        >
          <AppIcon name="x" className="w-5 h-5" />
        </button>
      </div>

      {/* Role-Specific Navigation */}
      <nav
        aria-label={UI.system.name}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 space-y-1"
      >
        {menuItems.map((item) => {
          const isDashboardRoot =
            item.path === ROUTES.STUDENT.DASHBOARD ||
            item.path === ROUTES.TEACHER.DASHBOARD ||
            item.path === ROUTES.ADMIN.DASHBOARD;
          return (
            <NavLink
              key={item.id}
              to={item.path}
              end={isDashboardRoot}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <span className="flex items-center gap-3 min-w-0">
                <AppIcon name={item.icon} className="w-4 h-4 shrink-0" />
                <span className="leading-snug">{segmentThaiText(item.label)}</span>
              </span>
              {item.icon === 'bell' && unreadCount > 0 && (
                <Badge variant="danger">{unreadCount}</Badge>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Bottom-Left Sidebar Footer: Single Source of Profile & Logout */}
      <div className="border-t border-slate-200 p-4 space-y-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <Avatar
            avatarId={currentUser.avatarId}
            avatarDataUrl={currentUser.avatarDataUrl}
            fullName={currentUser.fullName}
            size="md"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-900 leading-snug">
              {segmentThaiText(currentUser.fullName)}
            </p>
            <p className="text-xs text-slate-500 leading-snug">{segmentThaiText(roleLabel)}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition-colors"
        >
          <AppIcon name="logOut" className="w-4 h-4 shrink-0" />
          <span>{UI.navigation.logout}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-blue-600 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg"
      >
        {UI.navigation.skipToMainContent}
      </a>
      {/* Fixed Full-Height Desktop Sidebar */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 z-30 w-68">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      <div
        className={`fixed inset-0 z-40 lg:hidden flex ${
          sidebarOpen ? 'visible pointer-events-auto' : 'invisible pointer-events-none'
        }`}
        role="dialog"
        aria-modal={sidebarOpen}
        aria-hidden={!sidebarOpen}
        aria-label={UI.navigation.openMenu}
      >
        <div
          className={`fixed inset-0 bg-slate-950/75 ${
            sidebarOpen ? 'opacity-100 transition-opacity duration-200' : 'opacity-0'
          }`}
          onClick={() => setSidebarOpen(false)}
        />
        <aside
          className={`relative z-50 w-72 max-w-[85vw] h-full shadow-xl ${
            sidebarOpen
              ? 'translate-x-0 transition-transform duration-200 ease-out'
              : '-translate-x-full invisible pointer-events-none'
          }`}
        >
          {sidebarContent}
        </aside>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-68">
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-14 sm:h-16 [@media(max-height:540px)]:h-12 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label={UI.navigation.openMenu}
              aria-expanded={sidebarOpen}
              className="lg:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100 shrink-0"
            >
              <AppIcon name="menu" className="w-5 h-5" />
            </button>
            <h1 className="text-[15px] sm:text-lg font-bold text-slate-900 truncate">
              {resolvePageTitle()}
            </h1>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="text-xs text-slate-500 hidden sm:flex max-w-xs text-right leading-snug">
              {segmentThaiText(systemOwner)}
            </div>
            <NotificationBell role={currentUser.role} />
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto focus:outline-none">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
