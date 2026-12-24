import { useState } from 'react';
import { AppIcon } from '../../components/common/AppIcon';
import { EmptyState } from '../../components/feedback/EmptyState';
import { Select } from '../../components/forms/Select';
import { Badge, type BadgeVariant } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { UI } from '../../constants';
import { useAppStore } from '../../stores/app.store';
import { useUiStore } from '../../stores/ui.store';
import type { ExamStatus } from '../../types/common.types';
import { formatThaiDate } from '../../utils/date';

const EXAM_BADGE: Record<ExamStatus, BadgeVariant> = {
  draft: 'neutral',
  published: 'success',
  closed: 'danger',
};

export default function AdminExamsPage() {
  const exams = useAppStore((s) => s.exams);
  const courses = useAppStore((s) => s.courses);
  const users = useAppStore((s) => s.users);
  const updateExam = useAppStore((s) => s.updateExam);
  const pushToast = useUiStore((s) => s.pushToast);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ExamStatus>('all');

  const filtered = exams.filter((e) => {
    const matchStatus = statusFilter === 'all' || e.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchQ = !q || e.title.toLowerCase().includes(q);
    return matchStatus && matchQ;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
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

      {filtered.length === 0 ? (
        <EmptyState icon="fileText" title={UI.common.noData} />
      ) : (
        <>
          <div className="md:hidden space-y-3">
            {filtered.map((ex) => {
              const course = courses.find((c) => c.id === ex.courseId);
              const teacher = users.find((u) => u.id === ex.teacherId);
              return (
                <Card key={ex.id} className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant={EXAM_BADGE[ex.status]}>{UI.examStatus[ex.status]}</Badge>
                    <span className="text-xs text-slate-500 whitespace-nowrap tabular-nums">
                      {formatThaiDate(ex.createdAt)}
                    </span>
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900 leading-snug">{ex.title}</p>
                    <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                      {course?.code} {course?.name} • {teacher?.fullName}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => {
                      const next: ExamStatus = ex.status === 'published' ? 'closed' : 'published';
                      updateExam(ex.id, { status: next });
                      pushToast('success', UI.common.saveChanges);
                    }}
                  >
                    {ex.status === 'published'
                      ? UI.teacher.toggleClose
                      : UI.teacher.togglePublish}
                  </Button>
                </Card>
              );
            })}
          </div>

          <Card padding="none" className="hidden md:block overflow-hidden">
            <div className="overflow-x-hidden">
              <table className="w-full table-fixed text-left text-sm">
                <colgroup>
                  <col className="w-[34%] xl:w-[27%]" />
                  <col className="w-[26%] xl:w-[21%]" />
                  <col className="hidden xl:table-column xl:w-[16%]" />
                  <col className="hidden xl:table-column xl:w-[12%]" />
                  <col className="w-[20%] xl:w-[12%]" />
                  <col className="w-[20%] xl:w-[12%]" />
                </colgroup>
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3.5 whitespace-nowrap">{UI.teacher.table.examTitle}</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">{UI.teacher.table.course}</th>
                    <th className="px-4 py-3.5 whitespace-nowrap hidden xl:table-cell">{UI.student.examDetail.teacherLabel}</th>
                    <th className="px-4 py-3.5 whitespace-nowrap hidden xl:table-cell">{UI.teacher.table.createdAt}</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">{UI.teacher.table.status}</th>
                    <th className="px-4 py-3.5 whitespace-nowrap text-right">{UI.common.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filtered.map((ex) => {
                    const course = courses.find((c) => c.id === ex.courseId);
                    const teacher = users.find((u) => u.id === ex.teacherId);
                    return (
                      <tr key={ex.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3.5 font-medium text-slate-900 leading-snug">{ex.title}</td>
                        <td className="px-4 py-3.5 text-slate-600 leading-snug">
                          {course?.code} {course?.name}
                        </td>
                        <td className="px-4 py-3.5 text-slate-600 leading-snug hidden xl:table-cell">{teacher?.fullName}</td>
                        <td className="px-4 py-3.5 text-slate-500 whitespace-nowrap tabular-nums hidden xl:table-cell">{formatThaiDate(ex.createdAt)}</td>
                        <td className="px-4 py-3.5">
                          <Badge variant={EXAM_BADGE[ex.status]}>{UI.examStatus[ex.status]}</Badge>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              const next: ExamStatus =
                                ex.status === 'published' ? 'closed' : 'published';
                              updateExam(ex.id, { status: next });
                              pushToast('success', UI.common.saveChanges);
                            }}
                          >
                            {ex.status === 'published'
                              ? UI.teacher.toggleClose
                              : UI.teacher.togglePublish}
                          </Button>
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
