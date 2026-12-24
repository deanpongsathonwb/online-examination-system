import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AppIcon } from '../../components/common/AppIcon';
import { EmptyState } from '../../components/feedback/EmptyState';
import { Badge, type BadgeVariant } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ROUTES, UI, buildRoute } from '../../constants';
import { useAppStore } from '../../stores/app.store';
import { useAuthStore } from '../../stores/auth.store';
import type { SubmissionStatus } from '../../types/common.types';
import { formatDurationSeconds, formatThaiDateTime } from '../../utils/date';
import { formatPercent } from '../../utils/format';

const SUB_BADGE: Record<SubmissionStatus, BadgeVariant> = {
  in_progress: 'warning',
  submitted: 'info',
  graded: 'success',
};

export default function StudentHistoryPage() {
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const allSubmissions = useAppStore((s) => s.submissions);
  const submissions = useMemo(
    () =>
      allSubmissions
        .filter((sub) => sub.studentId === currentUserId)
        .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()),
    [allSubmissions, currentUserId],
  );
  const exams = useAppStore((s) => s.exams);
  const courses = useAppStore((s) => s.courses);

  if (submissions.length === 0) {
    return <EmptyState icon="history" title={UI.common.noData} />;
  }

  return (
    <>
      {/* Mobile Stacked Cards */}
      <div className="md:hidden space-y-3">
        {submissions.map((sub) => {
          const exam = exams.find((e) => e.id === sub.examId);
          const course = courses.find((c) => c.id === exam?.courseId);
          return (
            <Card key={sub.id} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge variant={SUB_BADGE[sub.status]}>{UI.submissionStatus[sub.status]}</Badge>
                <span className="text-xs text-slate-500 whitespace-nowrap tabular-nums">
                  {formatThaiDateTime(sub.submittedAt ?? sub.startedAt)}
                </span>
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 leading-snug">
                  {exam?.title ?? UI.common.dash}
                </p>
                <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                  {course ? `${course.code} ${course.name}` : UI.common.dash}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                <span className="font-semibold text-slate-800 tabular-nums">
                  {sub.resultPublished && sub.totalScore !== null
                    ? `${sub.totalScore}/${sub.maxScore} (${formatPercent(sub.percentage)})`
                    : UI.common.dash}
                </span>
                <span className="text-slate-500 tabular-nums">
                  {formatDurationSeconds(sub.durationSeconds)}
                </span>
              </div>
              {sub.status !== 'in_progress' && exam && (
                <Link
                  to={buildRoute(ROUTES.STUDENT.RESULT_DETAIL, { submissionId: sub.id })}
                  className="block w-full"
                >
                  <Button variant="outline" size="sm" className="w-full">
                    <AppIcon name="eye" className="w-4 h-4" />
                    <span>{UI.common.viewDetails}</span>
                  </Button>
                </Link>
              )}
            </Card>
          );
        })}
      </div>

      {/* Desktop Fixed Table */}
      <Card padding="none" className="hidden md:block overflow-hidden">
        <div className="overflow-x-hidden">
          <table className="w-full table-fixed text-left text-sm">
            <colgroup>
              <col className="w-[28%] xl:w-[25%]" />
              <col className="w-[20%] xl:w-[18%]" />
              <col className="w-[18%] xl:w-[16%]" />
              <col className="hidden xl:table-column xl:w-[12%]" />
              <col className="w-[14%] xl:w-[13%]" />
              <col className="w-[12%] xl:w-[10%]" />
              <col className="w-[8%] xl:w-[6%]" />
            </colgroup>
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3.5 whitespace-nowrap">{UI.teacher.table.examTitle}</th>
                <th className="px-4 py-3.5 whitespace-nowrap">{UI.teacher.table.course}</th>
                <th className="px-4 py-3.5 whitespace-nowrap">{UI.student.resultDetail.examDateLabel}</th>
                <th className="px-4 py-3.5 whitespace-nowrap hidden xl:table-cell">{UI.student.resultDetail.timeUsedLabel}</th>
                <th className="px-4 py-3.5 whitespace-nowrap">{UI.student.resultDetail.scoreLabel}</th>
                <th className="px-4 py-3.5 whitespace-nowrap">{UI.common.status}</th>
                <th className="px-4 py-3.5 whitespace-nowrap text-right">{UI.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {submissions.map((sub) => {
                const exam = exams.find((e) => e.id === sub.examId);
                const course = courses.find((c) => c.id === exam?.courseId);
                return (
                  <tr key={sub.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 font-medium text-slate-900 leading-snug">
                      {exam?.title ?? UI.common.dash}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600 leading-snug">
                      {course ? `${course.code} ${course.name}` : UI.common.dash}
                    </td>
                    <td className="px-4 py-3.5 text-slate-500 whitespace-nowrap tabular-nums">
                      {formatThaiDateTime(sub.submittedAt ?? sub.startedAt)}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap tabular-nums hidden xl:table-cell">
                      {formatDurationSeconds(sub.durationSeconds)}
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                      {sub.resultPublished && sub.totalScore !== null
                        ? `${sub.totalScore}/${sub.maxScore} (${formatPercent(sub.percentage)})`
                        : UI.common.dash}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge variant={SUB_BADGE[sub.status]}>{UI.submissionStatus[sub.status]}</Badge>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {sub.status !== 'in_progress' && exam && (
                        <Link to={buildRoute(ROUTES.STUDENT.RESULT_DETAIL, { submissionId: sub.id })}>
                          <Button variant="ghost" size="sm" aria-label={UI.common.viewDetails}>
                            <AppIcon name="eye" className="w-4 h-4" />
                          </Button>
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
