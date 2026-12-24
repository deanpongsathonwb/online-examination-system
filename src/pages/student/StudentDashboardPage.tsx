import { Link } from 'react-router-dom';
import { AppIcon } from '../../components/common/AppIcon';
import { EmptyState } from '../../components/feedback/EmptyState';
import { Badge, type BadgeVariant } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { StatCard } from '../../components/ui/StatCard';
import { ROUTES, UI, buildRoute } from '../../constants';
import { useAppStore } from '../../stores/app.store';
import { useAuthStore } from '../../stores/auth.store';
import type { StudentExamStatus } from '../../types/common.types';
import { formatThaiDateTime } from '../../utils/date';
import { formatPercent, getStudentExamStatus } from '../../utils/format';

const STATUS_BADGE: Record<StudentExamStatus, BadgeVariant> = {
  upcoming: 'info',
  available: 'success',
  in_progress: 'warning',
  completed: 'neutral',
  expired: 'danger',
};

export default function StudentDashboardPage() {
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const currentUser = useAppStore((s) => s.users.find((u) => u.id === currentUserId));
  const exams = useAppStore((s) => s.exams);
  const courses = useAppStore((s) => s.courses);
  const submissions = useAppStore((s) => s.submissions);

  const myExams = exams.filter(
    (e) =>
      e.status !== 'draft' &&
      currentUserId !== null &&
      e.assignedStudentIds.includes(currentUserId),
  );

  const mySubmissions = submissions.filter((s) => s.studentId === currentUserId);

  const examStatuses = myExams.map((exam) => {
    const subs = mySubmissions.filter((s) => s.examId === exam.id);
    return {
      exam,
      status: getStudentExamStatus(exam, subs),
    };
  });

  const pendingCount = examStatuses.filter(
    (item) => item.status === 'available' || item.status === 'in_progress' || item.status === 'upcoming',
  ).length;
  const completedCount = examStatuses.filter((item) => item.status === 'completed').length;

  const latestGraded = mySubmissions
    .filter((s) => s.status === 'graded' && s.resultPublished && s.percentage !== null)
    .sort(
      (a, b) =>
        new Date(b.gradedAt ?? b.submittedAt ?? b.startedAt).getTime() -
        new Date(a.gradedAt ?? a.submittedAt ?? a.startedAt).getTime(),
    )[0];

  const upcomingOrActive = examStatuses
    .filter((item) => item.status === 'available' || item.status === 'in_progress' || item.status === 'upcoming')
    .slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <Card className="bg-gradient-to-r from-blue-600 to-blue-700 text-white border-transparent">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold">
              {UI.student.welcomePrefix} {currentUser?.fullName}
            </h2>
            <p className="text-sm text-blue-100 mt-1">{UI.student.welcomeSubtitle}</p>
          </div>
          <Link to={ROUTES.STUDENT.EXAMS}>
            <Button variant="secondary" size="sm">
              <AppIcon name="clipboardList" className="w-4 h-4" />
              <span>{UI.navigation.student.exams}</span>
            </Button>
          </Link>
        </div>
      </Card>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label={UI.student.stats.totalExams}
          value={myExams.length}
          icon="clipboardList"
          tone="blue"
        />
        <StatCard
          label={UI.student.stats.pendingExams}
          value={pendingCount}
          icon="clock"
          tone="amber"
        />
        <StatCard
          label={UI.student.stats.completedExams}
          value={completedCount}
          icon="checkCircle"
          tone="emerald"
        />
        <StatCard
          label={UI.student.stats.latestScore}
          value={latestGraded ? formatPercent(latestGraded.percentage) : UI.common.dash}
          icon="award"
          tone="slate"
        />
      </div>

      {/* Upcoming / Active Exams */}
      <Card>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-slate-900">
            {UI.student.upcomingSectionTitle}
          </h3>
          <Link
            to={ROUTES.STUDENT.EXAMS}
            className="text-sm font-medium text-blue-600 hover:text-blue-700"
          >
            {UI.common.viewDetails}
          </Link>
        </div>

        {upcomingOrActive.length === 0 ? (
          <EmptyState icon="calendar" title={UI.student.noUpcomingExams} />
        ) : (
          <div className="divide-y divide-slate-200">
            {upcomingOrActive.map(({ exam, status }) => {
              const course = courses.find((c) => c.id === exam.courseId);
              return (
                <div
                  key={exam.id}
                  className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900">{exam.title}</p>
                      <Badge variant={STATUS_BADGE[status]}>
                        {UI.studentExamStatus[status]}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      {course?.code} {course?.name} • {exam.questionIds.length}{' '}
                      {UI.common.questionsUnit} • {exam.durationMinutes} {UI.common.minutesUnit}
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {formatThaiDateTime(exam.startAt)} {UI.common.dash}{' '}
                      {formatThaiDateTime(exam.endAt)}
                    </p>
                  </div>
                  <Link to={buildRoute(ROUTES.STUDENT.EXAM_DETAIL, { examId: exam.id })}>
                    <Button variant="outline" size="sm">
                      <span>{UI.common.viewDetails}</span>
                      <AppIcon name="arrowRight" className="w-4 h-4" />
                    </Button>
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
