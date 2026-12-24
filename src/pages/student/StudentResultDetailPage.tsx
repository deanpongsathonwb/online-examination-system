import { Link, useParams } from 'react-router-dom';
import { AppIcon } from '../../components/common/AppIcon';
import { Alert } from '../../components/feedback/Alert';
import { EmptyState } from '../../components/feedback/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ROUTES, UI } from '../../constants';
import { useAppStore } from '../../stores/app.store';
import { useAuthStore } from '../../stores/auth.store';
import { formatDurationSeconds, formatThaiDateTime } from '../../utils/date';
import { formatPercent } from '../../utils/format';

export default function StudentResultDetailPage() {
  const { submissionId } = useParams();
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const submission = useAppStore((s) => s.submissions.find((sub) => sub.id === submissionId));
  const exam = useAppStore((s) => s.exams.find((e) => e.id === submission?.examId));
  const questions = useAppStore((s) => s.questions);
  const student = useAppStore((s) => s.users.find((u) => u.id === submission?.studentId));

  if (!submission || !exam || submission.studentId !== currentUserId) {
    return (
      <EmptyState
        icon="alertCircle"
        title={UI.common.noData}
        action={
          <Link to={ROUTES.STUDENT.RESULTS}>
            <Button variant="outline">{UI.common.back}</Button>
          </Link>
        }
      />
    );
  }

  const questionMap = new Map(questions.map((q) => [q.id, q]));
  const pct = submission.percentage ?? 0;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <Link to={ROUTES.STUDENT.RESULTS}>
          <Button variant="ghost" size="sm">
            <AppIcon name="arrowLeft" className="w-4 h-4" />
            <span>{UI.common.back}</span>
          </Button>
        </Link>
        {submission.resultPublished && submission.passed !== null ? (
          <Badge variant={submission.passed ? 'success' : 'danger'}>
            {submission.passed
              ? UI.student.resultDetail.passLabel
              : UI.student.resultDetail.failLabel}
          </Badge>
        ) : (
          <Badge variant="warning">{UI.student.resultDetail.pendingGradeLabel}</Badge>
        )}
      </div>

      <Card padding="lg" className="space-y-5">
        <div>
          <h2 className="text-xl font-bold text-slate-900">{exam.title}</h2>
          <p className="text-sm text-slate-500 mt-1">
            {UI.student.resultDetail.examineeLabel}: {student?.fullName}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-slate-50 rounded-2xl p-4 text-sm">
          <div>
            <p className="text-xs text-slate-500">{UI.student.resultDetail.examDateLabel}</p>
            <p className="font-semibold text-slate-900 mt-0.5 text-xs">
              {formatThaiDateTime(submission.submittedAt ?? submission.startedAt)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{UI.student.resultDetail.timeUsedLabel}</p>
            <p className="font-semibold text-slate-900 mt-0.5">
              {formatDurationSeconds(submission.durationSeconds)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{UI.student.resultDetail.scoreLabel}</p>
            <p className="font-bold text-slate-900 mt-0.5 tabular-nums">
              {submission.resultPublished && submission.totalScore !== null
                ? `${submission.totalScore} / ${submission.maxScore}`
                : UI.common.dash}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{UI.student.resultDetail.percentageLabel}</p>
            <p className="font-bold text-blue-600 mt-0.5 tabular-nums">
              {submission.resultPublished ? formatPercent(pct) : UI.common.dash}
            </p>
          </div>
        </div>

        {submission.resultPublished && (
          <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full rounded-full ${submission.passed ? 'bg-emerald-500' : 'bg-rose-500'}`}
              style={{ width: `${Math.min(100, pct)}%` }}
            />
          </div>
        )}
      </Card>

      {!exam.showAnswerKey && (
        <Alert variant="info" message={UI.student.resultDetail.hiddenAnswerKeyNotice} />
      )}

      {exam.showAnswerKey && submission.resultPublished && (
        <div className="space-y-4">
          <h3 className="text-base font-bold text-slate-900">
            {UI.student.resultDetail.answerBreakdownTitle}
          </h3>
          {submission.answers.map((ans, idx) => {
            const q = questionMap.get(ans.questionId);
            if (!q) return null;

            const userAnswerDisplay =
              q.type === 'multiple_choice' || q.type === 'multiple_select'
                ? q.options
                    .filter((o) => ans.selectedOptionIds.includes(o.id))
                    .map((o) => o.text)
                    .join(', ')
                : q.type === 'true_false'
                  ? ans.selectedOptionIds[0] === 'true'
                    ? UI.student.examInterface.trueLabel
                    : ans.selectedOptionIds[0] === 'false'
                      ? UI.student.examInterface.falseLabel
                      : ''
                  : ans.textAnswer;

            const correctDisplay =
              q.type === 'multiple_choice' || q.type === 'multiple_select'
                ? q.options
                    .filter((o) => q.correctAnswers.includes(o.id))
                    .map((o) => o.text)
                    .join(', ')
                : q.type === 'true_false'
                  ? q.correctAnswers[0] === 'true'
                    ? UI.student.examInterface.trueLabel
                    : UI.student.examInterface.falseLabel
                  : q.correctAnswers.join(', ');

            return (
              <Card key={q.id} className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold text-slate-900">
                    {idx + 1}. {q.prompt}
                  </p>
                  <Badge variant={ans.awardedPoints === q.points ? 'success' : 'neutral'}>
                    {ans.awardedPoints ?? 0} {UI.common.slash} {q.points} {UI.common.pointsUnit}
                  </Badge>
                </div>

                <div className="text-sm space-y-1">
                  <p className="text-slate-700">
                    <span className="font-medium text-slate-500">
                      {UI.student.resultDetail.yourAnswer}:{' '}
                    </span>
                    <span>{userAnswerDisplay || UI.student.resultDetail.noAnswerGiven}</span>
                  </p>
                  {correctDisplay && (
                    <p className="text-emerald-700">
                      <span className="font-medium">{UI.student.resultDetail.correctAnswer}: </span>
                      <span>{correctDisplay}</span>
                    </p>
                  )}
                  {q.explanation && (
                    <p className="text-xs text-slate-500 bg-slate-50 rounded-lg p-2.5 mt-2">
                      {UI.student.resultDetail.explanation}: {q.explanation}
                    </p>
                  )}
                  {ans.teacherComment && (
                    <p className="text-xs text-blue-700 bg-blue-50 rounded-lg p-2.5 mt-2">
                      {UI.student.resultDetail.teacherComment}: {ans.teacherComment}
                    </p>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
