import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AppIcon } from '../../components/common/AppIcon';
import { EmptyState } from '../../components/feedback/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ROUTES, UI } from '../../constants';
import { useAppStore } from '../../stores/app.store';
import { useAuthStore } from '../../stores/auth.store';
import { useUiStore } from '../../stores/ui.store';
import type { SubmissionAnswer } from '../../types/domain.types';

export default function TeacherGradingDetailPage() {
  const { submissionId } = useParams();
  const navigate = useNavigate();
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const submission = useAppStore((s) => s.submissions.find((sub) => sub.id === submissionId));
  const exam = useAppStore((s) => s.exams.find((e) => e.id === submission?.examId));
  const student = useAppStore((s) => s.users.find((u) => u.id === submission?.studentId));
  const questions = useAppStore((s) => s.questions);
  const gradeSubmission = useAppStore((s) => s.gradeSubmission);
  const pushToast = useUiStore((s) => s.pushToast);

  const [answers, setAnswers] = useState<SubmissionAnswer[]>(submission?.answers ?? []);
  const [publishResult, setPublishResult] = useState<boolean>(submission?.resultPublished ?? true);

  if (!submission || !exam || !currentUserId) {
    return (
      <EmptyState
        icon="alertCircle"
        title={UI.common.noData}
        action={
          <Link to={ROUTES.TEACHER.GRADING}>
            <Button variant="outline">{UI.common.back}</Button>
          </Link>
        }
      />
    );
  }

  const qMap = new Map(questions.map((q) => [q.id, q]));

  const updateAnswerField = (
    qid: string,
    patch: Partial<Pick<SubmissionAnswer, 'awardedPoints' | 'teacherComment'>>,
  ) => {
    setAnswers((prev) =>
      prev.map((a) => (a.questionId === qid ? { ...a, ...patch, isGraded: true } : a)),
    );
  };

  const handleSave = () => {
    gradeSubmission(submission.id, currentUserId, answers, publishResult);
    pushToast('success', UI.teacher.grading.gradeSaved);
    navigate(ROUTES.TEACHER.GRADING);
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <Link to={ROUTES.TEACHER.GRADING}>
          <Button variant="ghost" size="sm">
            <AppIcon name="arrowLeft" className="w-4 h-4" />
            <span>{UI.common.back}</span>
          </Button>
        </Link>
        <Badge variant={submission.status === 'graded' ? 'success' : 'warning'}>
          {UI.submissionStatus[submission.status]}
        </Badge>
      </div>

      <Card>
        <h2 className="text-lg font-bold text-slate-900">{exam.title}</h2>
        <p className="text-sm text-slate-600 mt-1">
          {UI.teacher.grading.examineeName}: {student?.fullName}
        </p>
      </Card>

      <div className="space-y-4">
        {answers.map((ans, idx) => {
          const q = qMap.get(ans.questionId);
          if (!q) return null;
          const answerText =
            q.type === 'multiple_choice' || q.type === 'multiple_select'
              ? q.options
                  .filter((o) => ans.selectedOptionIds.includes(o.id))
                  .map((o) => o.text)
                  .join(', ')
              : q.type === 'true_false'
                ? ans.selectedOptionIds[0] === 'true'
                  ? UI.student.examInterface.trueLabel
                  : UI.student.examInterface.falseLabel
                : ans.textAnswer;

          return (
            <Card key={q.id} className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-semibold text-slate-900">
                  {idx + 1}. {q.prompt}
                </p>
                <Badge variant="neutral">
                  {UI.questionTypes[q.type]} ({q.points} {UI.common.pointsUnit})
                </Badge>
              </div>

              <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-800">
                <span className="font-medium text-slate-500">
                  {UI.student.resultDetail.yourAnswer}:{' '}
                </span>
                <span>{answerText || UI.student.resultDetail.noAnswerGiven}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {UI.teacher.grading.manualScore} (0 - {q.points})
                  </label>
                  <input
                autoComplete="off"
                    type="number"
                    min={0}
                    max={q.points}
                    value={ans.awardedPoints ?? 0}
                    onChange={(e) =>
                      updateAnswerField(q.id, {
                        awardedPoints: Math.min(q.points, Math.max(0, Number(e.target.value))),
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {UI.teacher.grading.commentLabel}
                  </label>
                  <input
                autoComplete="off"
                    type="text"
                    value={ans.teacherComment}
                    onChange={(e) => updateAnswerField(q.id, { teacherComment: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <label className="flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={publishResult}
            onChange={(e) => setPublishResult(e.target.checked)}
            className="rounded border-slate-300 text-blue-600"
          />
          <span>{UI.teacher.grading.publishResultLabel}</span>
        </label>

        <Button variant="primary" onClick={handleSave}>
          <AppIcon name="save" className="w-4 h-4" />
          <span>{UI.teacher.grading.saveGradeButton}</span>
        </Button>
      </Card>
    </div>
  );
}
