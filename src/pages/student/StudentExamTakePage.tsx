import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AppIcon } from '../../components/common/AppIcon';
import { ProtectedImage } from '../../components/common/ProtectedImage';
import { Alert } from '../../components/feedback/Alert';
import { EmptyState } from '../../components/feedback/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { ROUTES, UI, buildRoute } from '../../constants';
import { useAppStore } from '../../stores/app.store';
import { useAuthStore } from '../../stores/auth.store';
import { useUiStore } from '../../stores/ui.store';
import type { Question, SubmissionAnswer } from '../../types/domain.types';
import { formatCountdown } from '../../utils/date';
import { getImageById } from '../../utils/images';
import { segmentThaiText } from '../../utils/textWrap';

export default function StudentExamTakePage() {
  const { examId } = useParams();
  const navigate = useNavigate();
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const exam = useAppStore((s) => s.exams.find((e) => e.id === examId));
  const allQuestions = useAppStore((s) => s.questions);
  const submissions = useAppStore((s) => s.submissions);
  const settings = useAppStore((s) => s.settings);
  const startExamAttempt = useAppStore((s) => s.startExamAttempt);
  const saveSubmissionAnswer = useAppStore((s) => s.saveSubmissionAnswer);
  const submitExamAttempt = useAppStore((s) => s.submitExamAttempt);
  const pushToast = useUiStore((s) => s.pushToast);

  const activeSubmission = useMemo(() => {
    if (!examId || !currentUserId) return null;
    return (
      submissions.find(
        (s) => s.examId === examId && s.studentId === currentUserId && s.status === 'in_progress',
      ) ?? null
    );
  }, [submissions, examId, currentUserId]);

  useEffect(() => {
    if (exam && currentUserId && !activeSubmission) {
      const completed = submissions.filter(
        (s) => s.examId === exam.id && s.studentId === currentUserId && s.status !== 'in_progress',
      ).length;
      if (completed < exam.maxAttempts) {
        startExamAttempt(exam.id, currentUserId);
      }
    }
  }, [exam, currentUserId, activeSubmission, submissions, startExamAttempt]);

  const orderedQuestions = useMemo(() => {
    if (!exam) return [];
    const qMap = new Map(allQuestions.map((q) => [q.id, q]));
    const list = exam.questionIds
      .map((id) => qMap.get(id))
      .filter((q): q is Question => Boolean(q));
    return list;
  }, [exam, allQuestions]);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [tabWarning, setTabWarning] = useState(false);

  const computeRemaining = useCallback(() => {
    if (!exam || !activeSubmission) return 0;
    const startedMs = new Date(activeSubmission.startedAt).getTime();
    const deadlineMs = startedMs + exam.durationMinutes * 60 * 1000;
    return Math.max(0, Math.floor((deadlineMs - Date.now()) / 1000));
  }, [exam, activeSubmission]);

  const [remainingSeconds, setRemainingSeconds] = useState<number>(computeRemaining);
  const autoSubmittedRef = useRef(false);

  const handleFinalSubmit = useCallback(() => {
    if (!activeSubmission || isSubmitting || autoSubmittedRef.current) return;
    autoSubmittedRef.current = true;
    setIsSubmitting(true);
    const elapsed = Math.max(
      1,
      Math.floor((Date.now() - new Date(activeSubmission.startedAt).getTime()) / 1000),
    );
    const submitted = submitExamAttempt(activeSubmission.id, elapsed);
    if (submitted) {
      navigate(buildRoute(ROUTES.STUDENT.RESULT_DETAIL, { submissionId: submitted.id }), {
        replace: true,
      });
    }
  }, [activeSubmission, isSubmitting, submitExamAttempt, navigate]);

  useEffect(() => {
    setRemainingSeconds(computeRemaining());
    const timer = window.setInterval(() => {
      const rem = computeRemaining();
      setRemainingSeconds(rem);
      if (rem <= 0 && activeSubmission && !autoSubmittedRef.current) {
        handleFinalSubmit();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [computeRemaining, activeSubmission, handleFinalSubmit]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden && activeSubmission) {
        setTabWarning(true);
        pushToast('warning', UI.student.examInterface.tabSwitchWarning);
        const firstAnswer = activeSubmission.answers[0];
        if (firstAnswer) {
          saveSubmissionAnswer(
            activeSubmission.id,
            firstAnswer,
            activeSubmission.tabSwitchCount + 1,
          );
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [activeSubmission, pushToast, saveSubmissionAnswer]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') {
        setCurrentIndex((prev) => Math.min(orderedQuestions.length - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentIndex((prev) => Math.max(0, prev - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [orderedQuestions.length]);

  if (!exam || !activeSubmission || orderedQuestions.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <EmptyState
          icon="alertCircle"
          title={UI.common.noData}
          action={
            <Button variant="outline" onClick={() => navigate(ROUTES.STUDENT.EXAMS)}>
              {UI.common.back}
            </Button>
          }
        />
      </div>
    );
  }

  const currentQuestion = orderedQuestions[currentIndex];
  const answerMap = new Map(activeSubmission.answers.map((a) => [a.questionId, a]));

  const getAnswerFor = (qid: string): SubmissionAnswer =>
    answerMap.get(qid) ?? {
      questionId: qid,
      selectedOptionIds: [],
      textAnswer: '',
      flagged: false,
      awardedPoints: null,
      teacherComment: '',
      isGraded: false,
    };

  const currentAnswer = getAnswerFor(currentQuestion.id);

  const persistAnswerUpdate = (updated: SubmissionAnswer) => {
    setSaveState('saving');
    saveSubmissionAnswer(activeSubmission.id, updated);
    window.setTimeout(() => setSaveState('saved'), 250);
  };

  const isAnswerFilled = (ans: SubmissionAnswer): boolean =>
    ans.selectedOptionIds.length > 0 || ans.textAnswer.trim().length > 0;

  const answeredCount = orderedQuestions.filter((q) => isAnswerFilled(getAnswerFor(q.id))).length;
  const unansweredCount = orderedQuestions.length - answeredCount;
  const isLowTime = remainingSeconds > 0 && remainingSeconds <= 300;
  const questionImage = getImageById(currentQuestion.imageId);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-bold text-slate-900 text-balance leading-snug">
              {segmentThaiText(exam.title)}
            </h1>
            <p aria-live="polite" className="text-xs text-slate-500">
              {saveState === 'saving'
                ? UI.student.examInterface.savingAnswer
                : UI.student.examInterface.autoSaved}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div
              role="timer"
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-bold tabular-nums ${
                isLowTime ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-slate-100 text-slate-800'
              }`}
            >
              <AppIcon name="clock" className="w-4 h-4" />
              <span>
                {UI.student.examInterface.remainingTime}: {formatCountdown(remainingSeconds)}
              </span>
            </div>

            <Button
              variant="primary"
              size="sm"
              onClick={() => setConfirmSubmitOpen(true)}
              disabled={isSubmitting}
              aria-busy={isSubmitting}
            >
              <AppIcon name="send" className="w-4 h-4" />
              <span>{UI.student.examInterface.submitExam}</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Layout */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Question Area */}
        <div className="lg:col-span-3 space-y-4">
          {isLowTime && (
            <Alert
              variant="warning"
              title={UI.student.examInterface.timeWarningTitle}
              message={UI.student.examInterface.timeWarningMessage}
            />
          )}
          {tabWarning && (
            <Alert
              variant="danger"
              message={`${UI.student.examInterface.tabSwitchWarning} (${activeSubmission.tabSwitchCount}/${settings.examTabSwitchWarningLimit})`}
            />
          )}

          <Card padding="lg" className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Badge variant="info">
                  {UI.student.examInterface.questionNumberPrefix} {currentIndex + 1}{' '}
                  {UI.student.examInterface.ofText} {orderedQuestions.length}
                </Badge>
                <Badge variant="neutral">{UI.questionTypes[currentQuestion.type]}</Badge>
                <Badge variant="neutral">
                  {currentQuestion.points} {UI.common.pointsUnit}
                </Badge>
              </div>

              <Button
                variant={currentAnswer.flagged ? 'secondary' : 'outline'}
                size="sm"
                onClick={() =>
                  persistAnswerUpdate({ ...currentAnswer, flagged: !currentAnswer.flagged })
                }
              >
                <AppIcon name="flag" className="w-4 h-4" />
                <span>
                  {currentAnswer.flagged
                    ? UI.student.examInterface.unflagQuestion
                    : UI.student.examInterface.flagQuestion}
                </span>
              </Button>
            </div>

            <div className="space-y-4">
              <p className="text-base sm:text-lg font-medium text-slate-900 leading-relaxed">
                {currentQuestion.prompt}
              </p>

              {questionImage && (
                <div className="rounded-xl overflow-hidden border border-slate-200 max-w-xl bg-slate-100">
                  <ProtectedImage
                    mediaId={questionImage.id}
                    fallbackUrl={questionImage.url}
                    alt={questionImage.alt}
                    previewable
                    className="w-full h-auto max-h-72 object-cover"
                  />
                </div>
              )}

              {/* Answer Input by Question Type */}
              {currentQuestion.type === 'multiple_choice' && (
                <div className="space-y-2.5 pt-2">
                  {currentQuestion.options.map((opt) => {
                    const checked = currentAnswer.selectedOptionIds.includes(opt.id);
                    return (
                      <label
                        key={opt.id}
                        className={`flex items-center gap-3 rounded-xl border p-4 cursor-pointer transition-colors ${
                          checked
                            ? 'border-blue-600 bg-blue-50/50'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`q-${currentQuestion.id}`}
                          checked={checked}
                          onChange={() =>
                            persistAnswerUpdate({ ...currentAnswer, selectedOptionIds: [opt.id] })
                          }
                          className="w-4 h-4 text-blue-600 focus:ring-blue-500"
                        />
                        <span className="text-sm text-slate-800">{opt.text}</span>
                      </label>
                    );
                  })}
                </div>
              )}

              {currentQuestion.type === 'multiple_select' && (
                <div className="space-y-2.5 pt-2">
                  {currentQuestion.options.map((opt) => {
                    const checked = currentAnswer.selectedOptionIds.includes(opt.id);
                    return (
                      <label
                        key={opt.id}
                        className={`flex items-center gap-3 rounded-xl border p-4 cursor-pointer transition-colors ${
                          checked
                            ? 'border-blue-600 bg-blue-50/50'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const nextSel = checked
                              ? currentAnswer.selectedOptionIds.filter((id) => id !== opt.id)
                              : [...currentAnswer.selectedOptionIds, opt.id];
                            persistAnswerUpdate({ ...currentAnswer, selectedOptionIds: nextSel });
                          }}
                          className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                        />
                        <span className="text-sm text-slate-800">{opt.text}</span>
                      </label>
                    );
                  })}
                </div>
              )}

              {currentQuestion.type === 'true_false' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  {[
                    { id: 'true', label: UI.student.examInterface.trueLabel },
                    { id: 'false', label: UI.student.examInterface.falseLabel },
                  ].map((opt) => {
                    const checked = currentAnswer.selectedOptionIds.includes(opt.id);
                    return (
                      <label
                        key={opt.id}
                        className={`flex items-center gap-3 rounded-xl border p-4 cursor-pointer transition-colors ${
                          checked
                            ? 'border-blue-600 bg-blue-50/50'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`q-${currentQuestion.id}`}
                          checked={checked}
                          onChange={() =>
                            persistAnswerUpdate({ ...currentAnswer, selectedOptionIds: [opt.id] })
                          }
                          className="w-4 h-4 text-blue-600 focus:ring-blue-500"
                        />
                        <span className="text-sm font-medium text-slate-800">{opt.label}</span>
                      </label>
                    );
                  })}
                </div>
              )}

              {(currentQuestion.type === 'short_answer' ||
                currentQuestion.type === 'fill_in_blank') && (
                <div className="pt-2">
                  <input
                autoComplete="off"
                    type="text"
                    value={currentAnswer.textAnswer}
                    onChange={(e) =>
                      persistAnswerUpdate({ ...currentAnswer, textAnswer: e.target.value })
                    }
                    placeholder={
                      currentQuestion.type === 'short_answer'
                        ? UI.student.examInterface.shortAnswerPlaceholder
                        : UI.student.examInterface.fillBlankPlaceholder
                    }
                    className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              )}

              {currentQuestion.type === 'essay' && (
                <div className="pt-2">
                  <textarea autoComplete="off"
                    rows={6}
                    value={currentAnswer.textAnswer}
                    onChange={(e) =>
                      persistAnswerUpdate({ ...currentAnswer, textAnswer: e.target.value })
                    }
                    placeholder={UI.student.examInterface.essayPlaceholder}
                    className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              )}
            </div>

            {/* Bottom Prev / Next Controls */}
            <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
              <Button
                variant="outline"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
              >
                <AppIcon name="chevronLeft" className="w-4 h-4" />
                <span>{UI.common.previous}</span>
              </Button>

              {currentIndex < orderedQuestions.length - 1 ? (
                <Button
                  variant="primary"
                  onClick={() =>
                    setCurrentIndex((prev) => Math.min(orderedQuestions.length - 1, prev + 1))
                  }
                >
                  <span>{UI.common.next}</span>
                  <AppIcon name="chevronRight" className="w-4 h-4" />
                </Button>
              ) : (
                <Button variant="primary" onClick={() => setConfirmSubmitOpen(true)}>
                  <AppIcon name="send" className="w-4 h-4" />
                  <span>{UI.student.examInterface.submitExam}</span>
                </Button>
              )}
            </div>
          </Card>
        </div>

        {/* Question Navigation Sidebar */}
        <div className="space-y-4">
          <Card>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-bold text-slate-900">
                {UI.student.examInterface.questionNavTitle}
              </h2>
              <Badge variant="neutral" className="tabular-nums">
                {answeredCount} / {orderedQuestions.length}
              </Badge>
            </div>
            <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-4 gap-2 max-h-80 overflow-y-auto pr-1">
              {orderedQuestions.map((q, idx) => {
                const ans = getAnswerFor(q.id);
                const filled = isAnswerFilled(ans);
                const isCurr = idx === currentIndex;
                let cls = 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100';
                if (isCurr) {
                  cls = 'border-blue-600 bg-blue-600 text-white';
                } else if (ans.flagged) {
                  cls = 'border-amber-400 bg-amber-50 text-amber-800';
                } else if (filled) {
                  cls = 'border-emerald-300 bg-emerald-50 text-emerald-800';
                }
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    className={`h-10 rounded-xl border text-sm font-semibold transition-colors flex items-center justify-center relative ${cls}`}
                  >
                    <span>{idx + 1}</span>
                    {ans.flagged && !isCurr && (
                      <span className="w-2 h-2 rounded-full bg-amber-500 absolute top-1 right-1" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-5 pt-4 border-t border-slate-200 space-y-2 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-blue-600 shrink-0" />
                <span>{UI.student.examInterface.legendCurrent}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-emerald-200 border border-emerald-400 shrink-0" />
                <span>{UI.student.examInterface.legendAnswered}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-amber-200 border border-amber-400 shrink-0" />
                <span>{UI.student.examInterface.legendFlagged}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-white border border-slate-300 shrink-0" />
                <span>{UI.student.examInterface.legendUnanswered}</span>
              </div>
            </div>
          </Card>
        </div>
      </main>

      {/* Submit Confirmation Modal */}
      <Modal
        open={confirmSubmitOpen}
        onClose={() => setConfirmSubmitOpen(false)}
        title={UI.student.examInterface.confirmSubmitTitle}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 bg-slate-50 rounded-xl p-4 text-center">
            <div>
              <p className="text-xs text-slate-500">
                {UI.student.examInterface.answeredCountLabel}
              </p>
              <p className="text-2xl font-bold text-emerald-600 mt-1">{answeredCount}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">
                {UI.student.examInterface.unansweredCountLabel}
              </p>
              <p className="text-2xl font-bold text-amber-600 mt-1">{unansweredCount}</p>
            </div>
          </div>

          <Alert variant="warning" message={UI.student.examInterface.confirmSubmitWarning} />

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setConfirmSubmitOpen(false)}>
              {UI.common.cancel}
            </Button>
            <Button
              variant="primary"
              onClick={handleFinalSubmit}
              disabled={isSubmitting}
              aria-busy={isSubmitting}
            >
              <AppIcon name="send" className="w-4 h-4" />
              <span>
                {isSubmitting
                  ? UI.student.examInterface.submitting
                  : UI.student.examInterface.confirmSubmitButton}
              </span>
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
