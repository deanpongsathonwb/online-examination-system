import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ROUTES, UI, buildRoute } from '../../constants';
import { useAppStore } from '../../stores/app.store';
import { useAuthStore } from '../../stores/auth.store';
import type { UserRole } from '../../types/common.types';
import type { Notification } from '../../types/domain.types';
import { formatThaiDateTime } from '../../utils/date';
import { segmentThaiText } from '../../utils/textWrap';
import { AppIcon } from '../common/AppIcon';
import { Badge } from '../ui/Badge';

function getNotificationTargetPath(notif: Notification, role: UserRole): string | null {
  if (role === 'student') {
    if (notif.relatedSubmissionId) {
      return buildRoute(ROUTES.STUDENT.RESULT_DETAIL, { submissionId: notif.relatedSubmissionId });
    }
    if (notif.relatedExamId) {
      return buildRoute(ROUTES.STUDENT.EXAM_DETAIL, { examId: notif.relatedExamId });
    }
  } else if (role === 'teacher') {
    if (notif.relatedSubmissionId) {
      return buildRoute(ROUTES.TEACHER.GRADING_DETAIL, { submissionId: notif.relatedSubmissionId });
    }
    if (notif.relatedExamId) {
      return buildRoute(ROUTES.TEACHER.EXAM_PREVIEW, { examId: notif.relatedExamId });
    }
  }
  return null;
}

export function NotificationBell({ role }: { role: UserRole }) {
  const navigate = useNavigate();
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const allNotifications = useAppStore((s) => s.notifications);
  const notifications = useMemo(
    () =>
      allNotifications
        .filter((n) => n.userId === currentUserId)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [allNotifications, currentUserId],
  );
  const markRead = useAppStore((s) => s.markNotificationRead);
  const markUnread = useAppStore((s) => s.markNotificationUnread);
  const markAllRead = useAppStore((s) => s.markAllNotificationsRead);
  const dismissNotification = useAppStore((s) => s.dismissNotification);
  const clearAllNotifications = useAppStore((s) => s.clearAllNotifications);

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const inboxRoute =
    role === 'teacher' ? ROUTES.TEACHER.NOTIFICATIONS : ROUTES.STUDENT.NOTIFICATIONS;
  const bellLabel =
    unreadCount > 0 ? `${UI.notifications.openBell} (${unreadCount})` : UI.notifications.openBell;

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  if (role === 'admin') return null;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={bellLabel}
        title={bellLabel}
        aria-expanded={open}
        aria-haspopup="true"
        className={`relative h-10 w-10 sm:h-9 sm:w-9 rounded-full flex items-center justify-center transition-colors ${
          open
            ? 'bg-sky-50 text-sky-700'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        <AppIcon name="bell" className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute top-0 right-0 h-4 min-w-[16px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white tabular-nums">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          {/* Mobile flush backdrop */}
          <div
            className="fixed inset-x-0 top-14 [@media(max-height:540px)]:top-12 bottom-0 z-30 bg-slate-900/25 sm:hidden"
            onClick={() => setOpen(false)}
          />

          <div className="fixed inset-x-0 top-14 [@media(max-height:540px)]:top-12 z-40 flex max-h-[calc(100dvh-4rem)] [@media(max-height:540px)]:max-h-[calc(100dvh-3.25rem)] flex-col overflow-hidden rounded-b-xl border border-t-0 border-slate-200 bg-white shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[380px] md:w-[400px] sm:max-h-[min(32rem,calc(100vh-6rem))] sm:rounded-xl sm:border-t">
            {/* Pinned 2-Tier Header */}
            <div className="shrink-0 border-b border-slate-200 bg-white px-4 py-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900 whitespace-nowrap">
                    {UI.notifications.title}
                  </span>
                  {unreadCount > 0 && <Badge variant="danger">{unreadCount}</Badge>}
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={UI.common.close}
                  className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 sm:hidden"
                >
                  <AppIcon name="x" className="w-4 h-4" />
                </button>
              </div>

              {(unreadCount > 0 || notifications.length > 0) && currentUserId && (
                <div className="flex items-center justify-between gap-3 text-xs">
                  {unreadCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => markAllRead(currentUserId)}
                      className="font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap"
                    >
                      {UI.notifications.markAllRead}
                    </button>
                  ) : (
                    <span />
                  )}
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      onClick={() => clearAllNotifications(currentUserId)}
                      className="font-medium text-slate-500 hover:text-rose-600 whitespace-nowrap"
                    >
                      {UI.notifications.clearAll}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain divide-y divide-slate-100">
              {notifications.length === 0 ? (
                <p className="py-8 px-4 text-center text-sm text-slate-500">
                  {UI.notifications.emptyMessage}
                </p>
              ) : (
                notifications.slice(0, 8).map((notif) => {
                  const targetPath = getNotificationTargetPath(notif, role);
                  return (
                    <div
                      key={notif.id}
                      className={`px-4 py-3.5 text-sm transition-colors ${
                        !notif.isRead ? 'bg-blue-50/40' : 'bg-white'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 mb-1.5">
                        <div className="flex items-center gap-2">
                          {!notif.isRead && (
                            <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" />
                          )}
                          <Badge variant={notif.isRead ? 'neutral' : 'info'}>
                            {UI.notifications.typeLabels[notif.type]}
                          </Badge>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-xs text-slate-400 whitespace-nowrap tabular-nums">
                            {formatThaiDateTime(notif.createdAt)}
                          </span>
                          <button
                            type="button"
                            title={
                              notif.isRead ? UI.notifications.markUnread : UI.notifications.markRead
                            }
                            aria-label={
                              notif.isRead ? UI.notifications.markUnread : UI.notifications.markRead
                            }
                            onClick={() =>
                              notif.isRead ? markUnread(notif.id) : markRead(notif.id)
                            }
                            className="h-7 w-7 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-blue-600"
                          >
                            <AppIcon
                              name={notif.isRead ? 'rotateCcw' : 'check'}
                              className="w-3.5 h-3.5"
                            />
                          </button>
                          <button
                            type="button"
                            title={UI.notifications.dismiss}
                            aria-label={UI.notifications.dismiss}
                            onClick={() => dismissNotification(notif.id)}
                            className="h-7 w-7 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                          >
                            <AppIcon name="x" className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          markRead(notif.id);
                          if (targetPath) {
                            setOpen(false);
                            navigate(targetPath);
                          }
                        }}
                        className="text-left w-full block"
                      >
                        <p className="text-sm font-semibold text-slate-900 leading-snug">
                          {segmentThaiText(notif.title)}
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                          {segmentThaiText(notif.message)}
                        </p>
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div className="shrink-0 border-t border-slate-200 px-4 py-2.5 bg-slate-50 text-center">
              <Link
                to={inboxRoute}
                onClick={() => setOpen(false)}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 whitespace-nowrap"
              >
                {UI.notifications.viewAll}
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
