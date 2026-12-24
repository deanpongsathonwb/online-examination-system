import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppIcon } from '../../components/common/AppIcon';
import { ConfirmDialog } from '../../components/dialogs/ConfirmDialog';
import { EmptyState } from '../../components/feedback/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ROUTES, UI, buildRoute } from '../../constants';
import { useAppStore } from '../../stores/app.store';
import { useAuthStore } from '../../stores/auth.store';
import { formatThaiDateTime } from '../../utils/date';
import { segmentThaiText } from '../../utils/textWrap';

type NotifFilter = 'all' | 'unread' | 'read';

export default function NotificationsPage() {
  const navigate = useNavigate();
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const currentUser = useAppStore((s) => s.users.find((u) => u.id === currentUserId));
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

  const [filter, setFilter] = useState<NotifFilter>('all');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const filtered = notifications.filter((n) => {
    if (filter === 'unread') return !n.isRead;
    if (filter === 'read') return n.isRead;
    return true;
  });

  const resolveLink = (examId: string | null, submissionId: string | null): string | null => {
    if (!currentUser) return null;
    if (currentUser.role === 'student') {
      if (submissionId) return buildRoute(ROUTES.STUDENT.RESULT_DETAIL, { submissionId });
      if (examId) return buildRoute(ROUTES.STUDENT.EXAM_DETAIL, { examId });
    } else if (currentUser.role === 'teacher') {
      if (submissionId) return buildRoute(ROUTES.TEACHER.GRADING_DETAIL, { submissionId });
      if (examId) return buildRoute(ROUTES.TEACHER.EXAM_PREVIEW, { examId });
    }
    return null;
  };

  const tabs: { key: NotifFilter; label: string }[] = [
    { key: 'all', label: UI.notifications.filterAll },
    { key: 'unread', label: UI.notifications.filterUnread },
    { key: 'read', label: UI.notifications.filterRead },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={UI.notifications.title}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
              e.preventDefault();
              const idx = tabs.findIndex((t) => t.key === filter);
              const nextIdx =
                e.key === 'ArrowRight'
                  ? (idx + 1) % tabs.length
                  : (idx - 1 + tabs.length) % tabs.length;
              setFilter(tabs[nextIdx].key);
            }
          }}
          className="flex flex-wrap items-center gap-2"
        >
          {tabs.map((t) => (
            <Button
              key={t.key}
              role="tab"
              aria-selected={filter === t.key}
              tabIndex={filter === t.key ? 0 : -1}
              variant={filter === t.key ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setFilter(t.key)}
            >
              <span>{t.label}</span>
              {t.key === 'unread' && unreadCount > 0 && <Badge variant="danger">{unreadCount}</Badge>}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {unreadCount > 0 && currentUserId && (
            <Button variant="outline" size="sm" onClick={() => markAllRead(currentUserId)}>
              <AppIcon name="checkCircle" className="w-4 h-4" />
              <span>{UI.notifications.markAllRead}</span>
            </Button>
          )}
          {notifications.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => setConfirmClearOpen(true)}>
              <AppIcon name="trash" className="w-4 h-4 text-rose-600" />
              <span>{UI.notifications.clearAll}</span>
            </Button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon="bell" title={UI.notifications.emptyMessage} />
      ) : (
        <div className="space-y-3">
          {filtered.map((notif) => {
            const targetPath = resolveLink(notif.relatedExamId, notif.relatedSubmissionId);
            return (
              <Card
                key={notif.id}
                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  !notif.isRead ? 'border-blue-200 bg-blue-50/30' : ''
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      notif.isRead ? 'bg-slate-100 text-slate-500' : 'bg-blue-100 text-blue-600'
                    }`}
                  >
                    <AppIcon name="bell" className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={notif.isRead ? 'neutral' : 'info'}>
                        {UI.notifications.typeLabels[notif.type]}
                      </Badge>
                      {!notif.isRead && (
                        <Badge variant="danger">{UI.notifications.unreadBadge}</Badge>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-slate-900 mt-1 leading-snug">
                      {segmentThaiText(notif.title)}
                    </p>
                    <p className="text-sm text-slate-600 mt-0.5 leading-snug">
                      {segmentThaiText(notif.message)}
                    </p>
                    <p className="text-xs text-slate-400 mt-1 tabular-nums">
                      {formatThaiDateTime(notif.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-center shrink-0">
                  {targetPath && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        markRead(notif.id);
                        navigate(targetPath);
                      }}
                    >
                      <AppIcon name="arrowRight" className="w-4 h-4" />
                      <span>{UI.common.viewDetails}</span>
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => (notif.isRead ? markUnread(notif.id) : markRead(notif.id))}
                  >
                    <AppIcon name={notif.isRead ? 'rotateCcw' : 'check'} className="w-4 h-4" />
                    <span>
                      {notif.isRead ? UI.notifications.markUnread : UI.notifications.markRead}
                    </span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={UI.notifications.dismiss}
                    onClick={() => dismissNotification(notif.id)}
                  >
                    <AppIcon name="x" className="w-4 h-4 text-rose-600" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={confirmClearOpen}
        title={UI.notifications.confirmClearAllTitle}
        message={UI.notifications.confirmClearAllMessage}
        variant="danger"
        onConfirm={() => {
          if (currentUserId) clearAllNotifications(currentUserId);
          setConfirmClearOpen(false);
        }}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
}
