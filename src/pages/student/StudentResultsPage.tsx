import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AppIcon } from '../../components/common/AppIcon';
import { EmptyState } from '../../components/feedback/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ROUTES, UI, buildRoute } from '../../constants';
import { useAppStore } from '../../stores/app.store';
import { useAuthStore } from '../../stores/auth.store';
import { formatThaiDateTime } from '../../utils/date';
import { formatPercent } from '../../utils/format';

export default function StudentResultsPage() {
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const allSubmissions = useAppStore((s) => s.submissions);
  const submissions = useMemo(
    () =>
      allSubmissions
        .filter((s) => s.studentId === currentUserId && s.status !== 'in_progress')
        .sort(
          (a, b) =>
            new Date(b.submittedAt ?? b.startedAt).getTime() -
            new Date(a.submittedAt ?? a.startedAt).getTime(),
        ),
    [allSubmissions, currentUserId],
  );
  const exams = useAppStore((s) => s.exams);
  const courses = useAppStore((s) => s.courses);

  if (submissions.length === 0) {
    return <EmptyState icon="award" title={UI.common.noData} />;
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {submissions.map((sub) => {
        const exam = exams.find((e) => e.id === sub.examId);
        const course = courses.find((c) => c.id === exam?.courseId);
        const pct = sub.percentage ?? 0;

        return (
          <Card key={sub.id} className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-blue-600">
                  {course?.code} {course?.name}
                </p>
                <h3 className="text-base font-bold text-slate-900 mt-0.5">{exam?.title}</h3>
              </div>
              {sub.resultPublished && sub.passed !== null ? (
                <Badge variant={sub.passed ? 'success' : 'danger'}>
                  {sub.passed
                    ? UI.student.resultDetail.passLabel
                    : UI.student.resultDetail.failLabel}
                </Badge>
              ) : (
                <Badge variant="warning">{UI.student.resultDetail.pendingGradeLabel}</Badge>
              )}
            </div>

            {sub.resultPublished && sub.totalScore !== null ? (
              <div className="space-y-1.5">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-600">{UI.student.resultDetail.scoreLabel}</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {sub.totalScore} {UI.common.slash} {sub.maxScore} ({formatPercent(pct)})
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${sub.passed ? 'bg-emerald-500' : 'bg-rose-500'}`}
                    style={{ width: `${Math.min(100, pct)}%` }}
                  />
                </div>
              </div>
            ) : (
              <p className="text-sm text-amber-700 bg-amber-50 rounded-xl px-3 py-2">
                {UI.student.resultDetail.pendingGradeLabel}
              </p>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-500">
              <span>{formatThaiDateTime(sub.submittedAt ?? sub.startedAt)}</span>
              <Link to={buildRoute(ROUTES.STUDENT.RESULT_DETAIL, { submissionId: sub.id })}>
                <Button variant="outline" size="sm">
                  <span>{UI.common.viewDetails}</span>
                  <AppIcon name="arrowRight" className="w-4 h-4" />
                </Button>
              </Link>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
