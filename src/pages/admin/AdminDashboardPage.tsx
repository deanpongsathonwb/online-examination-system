import { Link } from 'react-router-dom';
import { AppIcon } from '../../components/common/AppIcon';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { StatCard } from '../../components/ui/StatCard';
import { ROUTES, UI } from '../../constants';
import { useAppStore } from '../../stores/app.store';
import { formatThaiDateTime } from '../../utils/date';
import { segmentThaiText } from '../../utils/textWrap';

export default function AdminDashboardPage() {
  const users = useAppStore((s) => s.users);
  const exams = useAppStore((s) => s.exams);
  const submissions = useAppStore((s) => s.submissions);
  const activityLogs = useAppStore((s) => s.activityLogs);

  const studentCount = users.filter((u) => u.role === 'student').length;
  const teacherCount = users.filter((u) => u.role === 'teacher').length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
        <StatCard
          label={UI.admin.overview.totalUsers}
          value={users.length}
          icon="users"
          tone="blue"
        />
        <StatCard
          label={UI.admin.overview.totalStudents}
          value={studentCount}
          icon="graduationCap"
          tone="emerald"
        />
        <StatCard
          label={UI.admin.overview.totalTeachers}
          value={teacherCount}
          icon="userCheck"
          tone="slate"
        />
        <StatCard
          label={UI.admin.overview.totalExams}
          value={exams.length}
          icon="fileText"
          tone="amber"
        />
        <StatCard
          label={UI.admin.overview.totalSubmissions}
          value={submissions.length}
          icon="clipboardCheck"
          tone="blue"
        />
      </div>

      <Card>
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="text-base font-bold text-slate-900">
            {UI.admin.overview.recentActivityTitle}
          </h2>
          <Link
            to={ROUTES.ADMIN.ACTIVITY_LOGS}
            className="text-sm font-medium text-blue-600 hover:text-blue-700"
          >
            {UI.common.viewDetails}
          </Link>
        </div>
        <div className="divide-y divide-slate-200">
          {activityLogs.slice(0, 10).map((log) => {
            const actor = users.find((u) => u.id === log.userId);
            return (
              <div
                key={log.id}
                className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                    <AppIcon name="activity" className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 leading-snug flex flex-wrap items-center gap-1.5">
                      <span>{segmentThaiText(actor?.fullName ?? log.userId)}</span>
                      <Badge variant="neutral">{log.action}</Badge>
                    </p>
                    <p className="text-xs text-slate-500 leading-snug mt-0.5">
                      {segmentThaiText(log.details)}
                    </p>
                  </div>
                </div>
                <span className="text-xs text-slate-400 shrink-0">
                  {formatThaiDateTime(log.createdAt)}
                </span>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
