import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AppIcon } from '../../components/common/AppIcon';
import { Badge, type BadgeVariant } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { StatCard } from '../../components/ui/StatCard';
import { ROUTES, UI, buildRoute } from '../../constants';
import { useAppStore } from '../../stores/app.store';
import { useAuthStore } from '../../stores/auth.store';
import type { ExamStatus } from '../../types/common.types';
import { formatThaiDate } from '../../utils/date';
import { formatPercent } from '../../utils/format';

const EXAM_STATUS_BADGE: Record<ExamStatus, BadgeVariant> = {
  draft: 'neutral',
  published: 'success',
  closed: 'danger',
};

export default function TeacherDashboardPage() {
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const allExams = useAppStore((s) => s.exams);
  const exams = useMemo(
    () => allExams.filter((e) => e.teacherId === currentUserId),
    [allExams, currentUserId],
  );
  const courses = useAppStore((s) => s.courses);
  const submissions = useAppStore((s) => s.submissions);

  const myExamIds = new Set(exams.map((e) => e.id));
  const mySubs = submissions.filter((s) => myExamIds.has(s.examId));
  const publishedCount = exams.filter((e) => e.status === 'published').length;
  const pendingGradingCount = mySubs.filter((s) => s.status === 'submitted').length;
  const gradedSubs = mySubs.filter((s) => s.status === 'graded' && s.percentage !== null);
  const avgScore =
    gradedSubs.length > 0
      ? gradedSubs.reduce((sum, s) => sum + (s.percentage ?? 0), 0) / gradedSubs.length
      : null;

  const uniqueExaminees = new Set(mySubs.map((s) => s.studentId)).size;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
        <StatCard
          label={UI.teacher.stats.totalExams}
          value={exams.length}
          icon="fileText"
          tone="blue"
        />
        <StatCard
          label={UI.teacher.stats.publishedExams}
          value={publishedCount}
          icon="play"
          tone="emerald"
        />
        <StatCard
          label={UI.teacher.stats.totalExaminees}
          value={uniqueExaminees}
          icon="users"
          tone="slate"
        />
        <StatCard
          label={UI.teacher.stats.pendingGrading}
          value={pendingGradingCount}
          icon="clipboardCheck"
          tone="amber"
        />
        <StatCard
          label={UI.teacher.stats.averageScore}
          value={formatPercent(avgScore)}
          icon="trendingUp"
          tone="blue"
        />
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-base font-bold text-slate-900">{UI.teacher.recentStatsTitle}</h2>
          <div className="flex flex-wrap items-center gap-2">
            {pendingGradingCount > 0 && (
              <Link to={ROUTES.TEACHER.GRADING}>
                <Button variant="outline" size="sm">
                  <AppIcon name="clipboardCheck" className="w-4 h-4" />
                  <span>{UI.navigation.teacher.grading}</span>
                  <Badge variant="warning">{pendingGradingCount}</Badge>
                </Button>
              </Link>
            )}
            <Link to={ROUTES.TEACHER.EXAM_CREATE}>
              <Button variant="primary" size="sm">
                <AppIcon name="plus" className="w-4 h-4" />
                <span>{UI.teacher.createExamButton}</span>
              </Button>
            </Link>
          </div>
        </div>

        <div className="md:hidden space-y-3">
          {exams.slice(0, 8).map((exam) => {
            const course = courses.find((c) => c.id === exam.courseId);
            const subCount = mySubs.filter((s) => s.examId === exam.id).length;
            return (
              <Card key={exam.id} className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant={EXAM_STATUS_BADGE[exam.status]}>{UI.examStatus[exam.status]}</Badge>
                  <span className="text-xs text-slate-500 whitespace-nowrap tabular-nums">
                    {formatThaiDate(exam.createdAt)}
                  </span>
                </div>
                <p className="text-sm font-bold text-slate-900 leading-snug">{exam.title}</p>
                <p className="text-xs text-slate-600 leading-snug">
                  {course?.code} {course?.name} • {exam.questionIds.length} {UI.common.questionsUnit} • {subCount} {UI.common.peopleUnit}
                </p>
                <Link to={buildRoute(ROUTES.TEACHER.EXAM_PREVIEW, { examId: exam.id })} className="block w-full">
                  <Button variant="outline" size="sm" className="w-full">
                    <AppIcon name="eye" className="w-4 h-4" />
                    <span>{UI.common.preview}</span>
                  </Button>
                </Link>
              </Card>
            );
          })}
        </div>

        <div className="hidden md:block overflow-x-hidden">
          <table className="w-full table-fixed text-left text-sm">
            <colgroup>
              <col className="w-[34%] xl:w-[27%]" />
              <col className="w-[26%] xl:w-[22%]" />
              <col className="hidden xl:table-column xl:w-[9%]" />
              <col className="hidden xl:table-column xl:w-[9%]" />
              <col className="hidden xl:table-column xl:w-[13%]" />
              <col className="w-[22%] xl:w-[12%]" />
              <col className="w-[18%] xl:w-[8%]" />
            </colgroup>
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3 whitespace-nowrap">{UI.teacher.table.examTitle}</th>
                <th className="px-4 py-3 whitespace-nowrap">{UI.teacher.table.course}</th>
                <th className="px-4 py-3 whitespace-nowrap hidden xl:table-cell">{UI.teacher.table.questionCount}</th>
                <th className="px-4 py-3 whitespace-nowrap hidden xl:table-cell">{UI.teacher.table.examineeCount}</th>
                <th className="px-4 py-3 whitespace-nowrap hidden xl:table-cell">{UI.teacher.table.createdAt}</th>
                <th className="px-4 py-3 whitespace-nowrap">{UI.teacher.table.status}</th>
                <th className="px-4 py-3 whitespace-nowrap text-right">{UI.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {exams.slice(0, 8).map((exam) => {
                const course = courses.find((c) => c.id === exam.courseId);
                const subCount = mySubs.filter((s) => s.examId === exam.id).length;
                return (
                  <tr key={exam.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-medium text-slate-900 leading-snug">{exam.title}</td>
                    <td className="px-4 py-3 text-slate-600 leading-snug">
                      {course?.code} {course?.name}
                    </td>
                    <td className="px-4 py-3 text-slate-600 tabular-nums hidden xl:table-cell">
                      {exam.questionIds.length}
                    </td>
                    <td className="px-4 py-3 text-slate-600 tabular-nums hidden xl:table-cell">{subCount}</td>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap tabular-nums hidden xl:table-cell">{formatThaiDate(exam.createdAt)}</td>
                    <td className="px-4 py-3">
                      <Badge variant={EXAM_STATUS_BADGE[exam.status]}>
                        {UI.examStatus[exam.status]}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link to={buildRoute(ROUTES.TEACHER.EXAM_PREVIEW, { examId: exam.id })}>
                        <Button variant="ghost" size="sm" aria-label={UI.common.preview}>
                          <AppIcon name="eye" className="w-4 h-4" />
                        </Button>
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
