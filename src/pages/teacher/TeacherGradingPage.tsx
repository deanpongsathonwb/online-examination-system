import { useMemo, useState } from 'react';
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

export default function TeacherGradingPage() {
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const allExams = useAppStore((s) => s.exams);
  const exams = useMemo(
    () => allExams.filter((e) => e.teacherId === currentUserId),
    [allExams, currentUserId],
  );
  const users = useAppStore((s) => s.users);
  const submissions = useAppStore((s) => s.submissions);
  const [tab, setTab] = useState<'pending' | 'graded'>('pending');

  const myExamIds = new Set(exams.map((e) => e.id));
  const filtered = submissions
    .filter((s) => myExamIds.has(s.examId) && s.status !== 'in_progress')
    .filter((s) => (tab === 'pending' ? s.status === 'submitted' : s.status === 'graded'))
    .sort(
      (a, b) =>
        new Date(b.submittedAt ?? b.startedAt).getTime() -
        new Date(a.submittedAt ?? a.startedAt).getTime(),
    );

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label={UI.teacher.grading.title}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault();
            setTab((prev) => (prev === 'pending' ? 'graded' : 'pending'));
          }
        }}
        className="flex gap-2"
      >
        <Button
          role="tab"
          aria-selected={tab === 'pending'}
          tabIndex={tab === 'pending' ? 0 : -1}
          variant={tab === 'pending' ? 'primary' : 'outline'}
          onClick={() => setTab('pending')}
        >
          {UI.teacher.grading.pendingTab}
        </Button>
        <Button
          role="tab"
          aria-selected={tab === 'graded'}
          tabIndex={tab === 'graded' ? 0 : -1}
          variant={tab === 'graded' ? 'primary' : 'outline'}
          onClick={() => setTab('graded')}
        >
          {UI.teacher.grading.gradedTab}
        </Button>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon="clipboardCheck" title={UI.common.noData} />
      ) : (
        <>
          <div className="md:hidden space-y-3">
            {filtered.map((sub) => {
              const exam = exams.find((e) => e.id === sub.examId);
              const student = users.find((u) => u.id === sub.studentId);
              return (
                <Card key={sub.id} className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant={sub.status === 'graded' ? 'success' : 'warning'}>
                      {UI.submissionStatus[sub.status]}
                    </Badge>
                    <span className="text-xs text-slate-500 whitespace-nowrap tabular-nums">
                      {formatThaiDateTime(sub.submittedAt)}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-slate-900 leading-snug">{student?.fullName}</p>
                  <p className="text-xs text-slate-600 leading-snug">{exam?.title}</p>
                  <Link
                    to={buildRoute(ROUTES.TEACHER.GRADING_DETAIL, { submissionId: sub.id })}
                    className="block w-full"
                  >
                    <Button variant="outline" size="sm" className="w-full">
                      <AppIcon name="edit" className="w-4 h-4" />
                      <span>{UI.common.edit}</span>
                    </Button>
                  </Link>
                </Card>
              );
            })}
          </div>

          <Card padding="none" className="hidden md:block overflow-hidden">
            <div className="overflow-x-hidden">
              <table className="w-full table-fixed text-left text-sm">
                <colgroup>
                  <col className="w-[26%]" />
                  <col className="w-[32%]" />
                  <col className="w-[18%]" />
                  <col className="w-[14%]" />
                  <col className="w-[10%]" />
                </colgroup>
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3.5 whitespace-nowrap">{UI.teacher.grading.examineeName}</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">{UI.teacher.table.examTitle}</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">{UI.teacher.grading.submittedAt}</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">{UI.common.status}</th>
                    <th className="px-4 py-3.5 whitespace-nowrap text-right">{UI.common.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filtered.map((sub) => {
                    const exam = exams.find((e) => e.id === sub.examId);
                    const student = users.find((u) => u.id === sub.studentId);
                    return (
                      <tr key={sub.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3.5 font-medium text-slate-900 leading-snug">
                          {student?.fullName}
                        </td>
                        <td className="px-4 py-3.5 text-slate-600 leading-snug">{exam?.title}</td>
                        <td className="px-4 py-3.5 text-slate-500 whitespace-nowrap tabular-nums">
                          {formatThaiDateTime(sub.submittedAt)}
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge variant={sub.status === 'graded' ? 'success' : 'warning'}>
                            {UI.submissionStatus[sub.status]}
                          </Badge>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <Link to={buildRoute(ROUTES.TEACHER.GRADING_DETAIL, { submissionId: sub.id })}>
                            <Button variant="outline" size="sm" aria-label={UI.common.edit}>
                              <AppIcon name="edit" className="w-4 h-4" />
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
        </>
      )}
    </div>
  );
}
