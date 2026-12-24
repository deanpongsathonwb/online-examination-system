import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppIcon } from '../../components/common/AppIcon';
import { ConfirmDialog } from '../../components/dialogs/ConfirmDialog';
import { EmptyState } from '../../components/feedback/EmptyState';
import { Select } from '../../components/forms/Select';
import { Badge, type BadgeVariant } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ROUTES, UI, buildRoute } from '../../constants';
import { useAppStore } from '../../stores/app.store';
import { useAuthStore } from '../../stores/auth.store';
import { useUiStore } from '../../stores/ui.store';
import type { ExamStatus } from '../../types/common.types';
import { formatThaiDate } from '../../utils/date';

const EXAM_STATUS_BADGE: Record<ExamStatus, BadgeVariant> = {
  draft: 'neutral',
  published: 'success',
  closed: 'danger',
};

export default function TeacherExamsPage() {
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const allExams = useAppStore((s) => s.exams);
  const exams = useMemo(
    () => allExams.filter((e) => e.teacherId === currentUserId),
    [allExams, currentUserId],
  );
  const courses = useAppStore((s) => s.courses);
  const submissions = useAppStore((s) => s.submissions);
  const updateExam = useAppStore((s) => s.updateExam);
  const duplicateExam = useAppStore((s) => s.duplicateExam);
  const deleteExam = useAppStore((s) => s.deleteExam);
  const pushToast = useUiStore((s) => s.pushToast);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ExamStatus>('all');
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const filtered = exams.filter((e) => {
    const matchesStatus = statusFilter === 'all' || e.status === statusFilter;
    const q = search.trim().toLowerCase();
    const course = courses.find((c) => c.id === e.courseId);
    const matchesQuery =
      !q ||
      e.title.toLowerCase().includes(q) ||
      (course?.name.toLowerCase().includes(q) ?? false);
    return matchesStatus && matchesQuery;
  });

  const handleToggleStatus = (examId: string, curr: ExamStatus) => {
    const next: ExamStatus = curr === 'published' ? 'closed' : 'published';
    updateExam(examId, { status: next });
    pushToast('success', UI.teacher.builder.saveSuccess);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative w-full sm:flex-1 sm:max-w-md">
            <AppIcon
              name="search"
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
            />
            <input
                autoComplete="off"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={UI.common.searchPlaceholder}
              className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2 text-sm"
            />
          </div>
          <div className="w-full sm:w-44">
            <Select
              value={statusFilter}
              placeholderIsOption
              onChange={(val) => setStatusFilter(val as 'all' | ExamStatus)}
              options={[
                { value: 'all', label: UI.common.all },
                { value: 'draft', label: UI.examStatus.draft },
                { value: 'published', label: UI.examStatus.published },
                { value: 'closed', label: UI.examStatus.closed },
              ]}
            />
          </div>
        </div>

        <Link to={ROUTES.TEACHER.EXAM_CREATE} className="block w-full sm:w-auto">
          <Button variant="primary" className="w-full sm:w-auto">
            <AppIcon name="plus" className="w-4 h-4" />
            <span>{UI.teacher.createExamButton}</span>
          </Button>
        </Link>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon="fileText" title={UI.common.noData} />
      ) : (
        <>
          <div className="md:hidden space-y-3">
            {filtered.map((exam) => {
              const course = courses.find((c) => c.id === exam.courseId);
              const subCount = submissions.filter((s) => s.examId === exam.id).length;
              return (
                <Card key={exam.id} className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant={EXAM_STATUS_BADGE[exam.status]}>{UI.examStatus[exam.status]}</Badge>
                    <span className="text-xs text-slate-500 whitespace-nowrap tabular-nums">
                      {formatThaiDate(exam.createdAt)}
                    </span>
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900 leading-snug">{exam.title}</p>
                    <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                      {course?.code} {course?.name} • {exam.questionIds.length} {UI.common.questionsUnit} • {subCount} {UI.common.peopleUnit}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                    <Link to={buildRoute(ROUTES.TEACHER.EXAM_PREVIEW, { examId: exam.id })}>
                      <Button variant="outline" size="sm" aria-label={UI.common.preview}>
                        <AppIcon name="eye" className="w-4 h-4" />
                      </Button>
                    </Link>
                    <Link to={buildRoute(ROUTES.TEACHER.EXAM_EDIT, { examId: exam.id })}>
                      <Button variant="outline" size="sm" aria-label={UI.common.edit}>
                        <AppIcon name="edit" className="w-4 h-4" />
                      </Button>
                    </Link>
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={exam.status === 'published' ? UI.teacher.toggleClose : UI.teacher.togglePublish}
                      onClick={() => handleToggleStatus(exam.id, exam.status)}
                    >
                      <AppIcon name={exam.status === 'published' ? 'lock' : 'play'} className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={UI.common.duplicate}
                      onClick={() => {
                        duplicateExam(exam.id);
                        pushToast('success', UI.teacher.builder.saveSuccess);
                      }}
                    >
                      <AppIcon name="copy" className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={UI.common.delete}
                      onClick={() => setDeleteTargetId(exam.id)}
                    >
                      <AppIcon name="trash" className="w-4 h-4 text-rose-600" />
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>

          <Card padding="none" className="hidden md:block overflow-hidden">
            <div className="overflow-x-hidden">
              <table className="w-full table-fixed text-left text-sm">
                <colgroup>
                  <col className="w-[29%] xl:w-[23%]" />
                  <col className="w-[23%] xl:w-[18%]" />
                  <col className="hidden xl:table-column xl:w-[9%]" />
                  <col className="hidden xl:table-column xl:w-[9%]" />
                  <col className="hidden xl:table-column xl:w-[12%]" />
                  <col className="w-[18%] xl:w-[11%]" />
                  <col className="w-[30%] xl:w-[18%]" />
                </colgroup>
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3.5 whitespace-nowrap">{UI.teacher.table.examTitle}</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">{UI.teacher.table.course}</th>
                    <th className="px-4 py-3.5 whitespace-nowrap hidden xl:table-cell">{UI.teacher.table.questionCount}</th>
                    <th className="px-4 py-3.5 whitespace-nowrap hidden xl:table-cell">{UI.teacher.table.examineeCount}</th>
                    <th className="px-4 py-3.5 whitespace-nowrap hidden xl:table-cell">{UI.teacher.table.createdAt}</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">{UI.teacher.table.status}</th>
                    <th className="px-4 py-3.5 whitespace-nowrap text-right">{UI.common.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filtered.map((exam) => {
                    const course = courses.find((c) => c.id === exam.courseId);
                    const subCount = submissions.filter((s) => s.examId === exam.id).length;
                    return (
                      <tr key={exam.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3.5 font-medium text-slate-900 leading-snug">{exam.title}</td>
                        <td className="px-4 py-3.5 text-slate-600 leading-snug">
                          {course?.code} {course?.name}
                        </td>
                        <td className="px-4 py-3.5 text-slate-600 tabular-nums hidden xl:table-cell">
                          {exam.questionIds.length}
                        </td>
                        <td className="px-4 py-3.5 text-slate-600 tabular-nums hidden xl:table-cell">{subCount}</td>
                        <td className="px-4 py-3.5 text-slate-500 whitespace-nowrap tabular-nums hidden xl:table-cell">
                          {formatThaiDate(exam.createdAt)}
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge variant={EXAM_STATUS_BADGE[exam.status]}>
                            {UI.examStatus[exam.status]}
                          </Badge>
                        </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center justify-end gap-1">
                          <Link to={buildRoute(ROUTES.TEACHER.EXAM_PREVIEW, { examId: exam.id })}>
                            <Button variant="ghost" size="sm" title={UI.common.preview} aria-label={UI.common.preview}>
                              <AppIcon name="eye" className="w-4 h-4" />
                            </Button>
                          </Link>
                          <Link to={buildRoute(ROUTES.TEACHER.EXAM_EDIT, { examId: exam.id })}>
                            <Button variant="ghost" size="sm" title={UI.common.edit} aria-label={UI.common.edit}>
                              <AppIcon name="edit" className="w-4 h-4" />
                            </Button>
                          </Link>
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={
                              exam.status === 'published'
                                ? UI.teacher.toggleClose
                                : UI.teacher.togglePublish
                            }
                            title={
                              exam.status === 'published'
                                ? UI.teacher.toggleClose
                                : UI.teacher.togglePublish
                            }
                            onClick={() => handleToggleStatus(exam.id, exam.status)}
                          >
                            <AppIcon
                              name={exam.status === 'published' ? 'lock' : 'play'}
                              className="w-4 h-4"
                            />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={UI.common.duplicate}
                            title={UI.common.duplicate}
                            onClick={() => {
                              duplicateExam(exam.id);
                              pushToast('success', UI.teacher.builder.saveSuccess);
                            }}
                          >
                            <AppIcon name="copy" className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={UI.common.delete}
                            title={UI.common.delete}
                            onClick={() => setDeleteTargetId(exam.id)}
                          >
                            <AppIcon name="trash" className="w-4 h-4 text-rose-600" />
                          </Button>
                        </div>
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

      <ConfirmDialog
        open={deleteTargetId !== null}
        title={UI.common.confirmDeleteTitle}
        message={UI.common.confirmDeleteMessage}
        variant="danger"
        onConfirm={() => {
          if (deleteTargetId) {
            deleteExam(deleteTargetId);
          }
          setDeleteTargetId(null);
        }}
        onCancel={() => setDeleteTargetId(null)}
      />
    </div>
  );
}
