import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AppIcon } from '../../components/common/AppIcon';
import { EmptyState } from '../../components/feedback/EmptyState';
import { Select } from '../../components/forms/Select';
import { Badge, type BadgeVariant } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ROUTES, UI, buildRoute } from '../../constants';
import { useAppStore } from '../../stores/app.store';
import { useAuthStore } from '../../stores/auth.store';
import type { StudentExamStatus } from '../../types/common.types';
import { formatThaiDateTime } from '../../utils/date';
import { getStudentExamStatus } from '../../utils/format';
import { segmentThaiText } from '../../utils/textWrap';

const STATUS_BADGE: Record<StudentExamStatus, BadgeVariant> = {
  upcoming: 'info',
  available: 'success',
  in_progress: 'warning',
  completed: 'neutral',
  expired: 'danger',
};

const FILTER_OPTIONS: ('all' | StudentExamStatus)[] = [
  'all',
  'available',
  'in_progress',
  'upcoming',
  'completed',
  'expired',
];

export default function StudentExamsPage() {
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const exams = useAppStore((s) => s.exams);
  const courses = useAppStore((s) => s.courses);
  const users = useAppStore((s) => s.users);
  const submissions = useAppStore((s) => s.submissions);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | StudentExamStatus>('all');

  const myExams = exams
    .filter(
      (e) =>
        e.status !== 'draft' &&
        currentUserId !== null &&
        e.assignedStudentIds.includes(currentUserId),
    )
    .map((exam) => {
      const subs = submissions.filter((s) => s.examId === exam.id && s.studentId === currentUserId);
      const course = courses.find((c) => c.id === exam.courseId);
      const teacher = users.find((u) => u.id === exam.teacherId);
      return {
        exam,
        course,
        teacher,
        status: getStudentExamStatus(exam, subs),
      };
    })
    .filter((item) => {
      const matchesStatus = statusFilter === 'all' || item.status === statusFilter;
      const q = search.trim().toLowerCase();
      const matchesQuery =
        !q ||
        item.exam.title.toLowerCase().includes(q) ||
        (item.course?.name.toLowerCase().includes(q) ?? false) ||
        (item.course?.code.toLowerCase().includes(q) ?? false);
      return matchesStatus && matchesQuery;
    });

  return (
    <div className="space-y-6">
      {/* Search & Filter */}
      <Card padding="sm">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <AppIcon
              name="search"
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
            />
            <input
                autoComplete="off"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={UI.student.searchExamPlaceholder}
              className="w-full rounded-xl border border-slate-300 pl-10 pr-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:w-auto">
            <div className="w-full sm:w-48">
              <Select
                value={statusFilter}
                placeholderIsOption
                aria-label={UI.student.filterStatusLabel}
                onChange={(val) => setStatusFilter(val as 'all' | StudentExamStatus)}
                options={FILTER_OPTIONS.map((opt) => ({
                  value: opt,
                  label: opt === 'all' ? UI.common.all : UI.studentExamStatus[opt],
                }))}
              />
            </div>
            {(search || statusFilter !== 'all') && (
              <Button
                variant="ghost"
                size="sm"
                className="w-full sm:w-auto"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('all');
                }}
              >
                {UI.common.clearFilter}
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Exam Cards */}
      {myExams.length === 0 ? (
        <EmptyState
          icon="search"
          title={UI.common.noSearchResults}
          action={
            (search || statusFilter !== 'all') && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('all');
                }}
              >
                {UI.common.clearFilter}
              </Button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {myExams.map(({ exam, course, teacher, status }) => (
            <Card key={exam.id} className="flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <Badge variant={STATUS_BADGE[status]}>{UI.studentExamStatus[status]}</Badge>
                  <span className="text-xs font-medium text-slate-500">
                    {course?.code} {course?.name}
                  </span>
                </div>
                <h3 className="mt-3 text-base font-bold text-slate-900 text-balance leading-snug">
                  {segmentThaiText(exam.title)}
                </h3>
                <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                  {segmentThaiText(exam.description)}
                </p>

                <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-slate-600 bg-slate-50 rounded-xl p-3">
                  <div>
                    <span className="text-slate-400">{UI.student.examDetail.teacherLabel}:</span>{' '}
                    <span className="font-medium text-slate-800">{teacher?.fullName}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">{UI.student.examDetail.durationLabel}:</span>{' '}
                    <span className="font-medium text-slate-800">
                      {exam.durationMinutes} {UI.common.minutesUnit}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">
                      {UI.student.examDetail.questionCountLabel}:
                    </span>{' '}
                    <span className="font-medium text-slate-800">
                      {exam.questionIds.length} {UI.common.questionsUnit}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">
                      {UI.student.examDetail.totalPointsLabel}:
                    </span>{' '}
                    <span className="font-medium text-slate-800">
                      {exam.totalPoints} {UI.common.pointsUnit}
                    </span>
                  </div>
                </div>

                <p className="mt-3 text-xs text-slate-400">
                  {formatThaiDateTime(exam.startAt)} {UI.common.dash} {formatThaiDateTime(exam.endAt)}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end">
                <Link
                  to={buildRoute(ROUTES.STUDENT.EXAM_DETAIL, { examId: exam.id })}
                  className="block w-full sm:w-auto"
                >
                  <Button variant="primary" size="sm" className="w-full sm:w-auto">
                    <span>{UI.common.viewDetails}</span>
                    <AppIcon name="arrowRight" className="w-4 h-4" />
                  </Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
