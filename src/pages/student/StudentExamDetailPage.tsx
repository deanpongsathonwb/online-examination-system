import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AppIcon } from '../../components/common/AppIcon';
import { ConfirmDialog } from '../../components/dialogs/ConfirmDialog';
import { Alert } from '../../components/feedback/Alert';
import { EmptyState } from '../../components/feedback/EmptyState';
import { Badge, type BadgeVariant } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ROUTES, UI, buildRoute } from '../../constants';
import { useAppStore } from '../../stores/app.store';
import { useAuthStore } from '../../stores/auth.store';
import type { StudentExamStatus } from '../../types/common.types';
import { formatThaiDateTime } from '../../utils/date';
import { getStudentExamStatus } from '../../utils/format';

const STATUS_BADGE: Record<StudentExamStatus, BadgeVariant> = {
  upcoming: 'info',
  available: 'success',
  in_progress: 'warning',
  completed: 'neutral',
  expired: 'danger',
};

export default function StudentExamDetailPage() {
  const { examId } = useParams();
  const navigate = useNavigate();
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const exam = useAppStore((s) => s.exams.find((e) => e.id === examId));
  const courses = useAppStore((s) => s.courses);
  const users = useAppStore((s) => s.users);
  const allSubmissions = useAppStore((s) => s.submissions);
  const submissions = useMemo(
    () => allSubmissions.filter((sub) => sub.examId === examId && sub.studentId === currentUserId),
    [allSubmissions, examId, currentUserId],
  );
  const startExamAttempt = useAppStore((s) => s.startExamAttempt);

  const [confirmOpen, setConfirmOpen] = useState(false);

  if (!exam || !currentUserId || !exam.assignedStudentIds.includes(currentUserId)) {
    return (
      <EmptyState
        icon="alertCircle"
        title={UI.common.noData}
        action={
          <Link to={ROUTES.STUDENT.EXAMS}>
            <Button variant="outline">{UI.common.back}</Button>
          </Link>
        }
      />
    );
  }

  const course = courses.find((c) => c.id === exam.courseId);
  const teacher = users.find((u) => u.id === exam.teacherId);
  const status = getStudentExamStatus(exam, submissions);
  const usedAttempts = submissions.filter((s) => s.status !== 'in_progress').length;
  const canStart = status === 'available' || status === 'in_progress';

  const handleStartConfirm = () => {
    setConfirmOpen(false);
    startExamAttempt(exam.id, currentUserId);
    navigate(buildRoute(ROUTES.STUDENT.EXAM_TAKE, { examId: exam.id }));
  };

  const getBlockedMessage = (): string | null => {
    if (status === 'upcoming') return UI.student.examDetail.cannotStartUpcoming;
    if (status === 'expired') return UI.student.examDetail.cannotStartExpired;
    if (status === 'completed') return UI.student.examDetail.cannotStartMaxAttempts;
    return null;
  };

  const blockedMessage = getBlockedMessage();
  const latestCompletedSub = [...submissions]
    .filter((s) => s.status !== 'in_progress')
    .sort(
      (a, b) =>
        new Date(b.submittedAt ?? b.startedAt).getTime() -
        new Date(a.submittedAt ?? a.startedAt).getTime(),
    )[0];

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <Link to={ROUTES.STUDENT.EXAMS}>
          <Button variant="ghost" size="sm">
            <AppIcon name="arrowLeft" className="w-4 h-4" />
            <span>{UI.common.back}</span>
          </Button>
        </Link>
        <Badge variant={STATUS_BADGE[status]}>{UI.studentExamStatus[status]}</Badge>
      </div>

      <Card padding="lg" className="space-y-6">
        <div>
          <p className="text-xs font-semibold text-blue-600">
            {course?.code} {course?.name}
          </p>
          <h2 className="mt-1 text-2xl font-bold text-slate-900">{exam.title}</h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">{exam.description}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 bg-slate-50 rounded-2xl p-4 text-sm">
          <div>
            <p className="text-xs text-slate-500">{UI.student.examDetail.teacherLabel}</p>
            <p className="font-semibold text-slate-900 mt-0.5">{teacher?.fullName}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{UI.student.examDetail.questionCountLabel}</p>
            <p className="font-semibold text-slate-900 mt-0.5">
              {exam.questionIds.length} {UI.common.questionsUnit}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{UI.student.examDetail.totalPointsLabel}</p>
            <p className="font-semibold text-slate-900 mt-0.5">
              {exam.totalPoints} {UI.common.pointsUnit} ({UI.student.examDetail.passingLabel}{' '}
              {exam.passingPercentage}
              {UI.common.percentUnit})
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{UI.student.examDetail.durationLabel}</p>
            <p className="font-semibold text-slate-900 mt-0.5">
              {exam.durationMinutes} {UI.common.minutesUnit}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{UI.student.examDetail.attemptsLabel}</p>
            <p className="font-semibold text-slate-900 mt-0.5">
              {usedAttempts} {UI.common.slash} {exam.maxAttempts} {UI.common.attemptsUnit}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{UI.student.examDetail.scheduleLabel}</p>
            <p className="font-semibold text-slate-900 mt-0.5 text-xs">
              {formatThaiDateTime(exam.startAt)} {UI.common.dash} {formatThaiDateTime(exam.endAt)}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-bold text-slate-900">
            {UI.student.examDetail.instructionsTitle}
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">{exam.instructions}</p>
        </div>

        <div className="space-y-2 rounded-xl border border-slate-200 p-4 bg-slate-50/50">
          <h3 className="text-sm font-bold text-slate-900">{UI.student.examDetail.termsTitle}</h3>
          <ul className="list-disc list-inside space-y-1 text-sm text-slate-600">
            {UI.student.examDetail.termsItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>

        {blockedMessage && <Alert variant="warning" message={blockedMessage} />}

        <div className="flex flex-wrap justify-end gap-3 pt-2">
          {latestCompletedSub && (
            <Link
              to={buildRoute(ROUTES.STUDENT.RESULT_DETAIL, {
                submissionId: latestCompletedSub.id,
              })}
            >
              <Button variant="outline" size="lg">
                <AppIcon name="award" className="w-5 h-5" />
                <span>{UI.student.resultDetail.title}</span>
              </Button>
            </Link>
          )}
          {canStart && (
            <Button
              variant="primary"
              size="lg"
              onClick={() => {
                if (status === 'in_progress') {
                  navigate(buildRoute(ROUTES.STUDENT.EXAM_TAKE, { examId: exam.id }));
                } else {
                  setConfirmOpen(true);
                }
              }}
            >
              <AppIcon name="play" className="w-5 h-5" />
              <span>
                {status === 'in_progress'
                  ? UI.student.examDetail.continueButton
                  : UI.student.examDetail.startButton}
              </span>
            </Button>
          )}
        </div>
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        title={UI.student.examDetail.confirmStartTitle}
        message={UI.student.examDetail.confirmStartMessage}
        confirmLabel={UI.student.examDetail.startButton}
        onConfirm={handleStartConfirm}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
