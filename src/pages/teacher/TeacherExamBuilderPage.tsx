import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AppIcon } from '../../components/common/AppIcon';
import { ConfirmDialog } from '../../components/dialogs/ConfirmDialog';
import { Alert } from '../../components/feedback/Alert';
import { EmptyState } from '../../components/feedback/EmptyState';
import { DateTimePicker } from '../../components/forms/DateTimePicker';
import { Select } from '../../components/forms/Select';
import { Textarea } from '../../components/forms/Textarea';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ROUTES, UI } from '../../constants';
import { useAppStore } from '../../stores/app.store';
import { useAuthStore } from '../../stores/auth.store';
import { useUiStore } from '../../stores/ui.store';
import type { ExamStatus } from '../../types/common.types';
import { fromLocalDateTimeInput, toLocalDateTimeInput } from '../../utils/date';
import { segmentThaiText } from '../../utils/textWrap';

export default function TeacherExamBuilderPage() {
  const { examId } = useParams();
  const navigate = useNavigate();
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const existingExam = useAppStore((s) => (examId ? s.exams.find((e) => e.id === examId) : undefined));
  const courses = useAppStore((s) => s.courses);
  const questions = useAppStore((s) => s.questions);
  const allUsers = useAppStore((s) => s.users);
  const students = useMemo(
    () => allUsers.filter((u) => u.role === 'student' && u.status === 'active'),
    [allUsers],
  );
  const settings = useAppStore((s) => s.settings);
  const addExam = useAppStore((s) => s.addExam);
  const updateExam = useAppStore((s) => s.updateExam);
  const pushToast = useUiStore((s) => s.pushToast);

  const [step, setStep] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmPublishOpen, setConfirmPublishOpen] = useState(false);

  const now = new Date();
  const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const [title, setTitle] = useState(existingExam?.title ?? '');
  const [description, setDescription] = useState(existingExam?.description ?? '');
  const [courseId, setCourseId] = useState(existingExam?.courseId ?? courses[0]?.id ?? '');
  const [instructions, setInstructions] = useState(existingExam?.instructions ?? '');

  const [durationMinutes, setDurationMinutes] = useState(
    existingExam?.durationMinutes ?? settings.defaultExamDurationMinutes,
  );
  const [passingPercentage, setPassingPercentage] = useState(
    existingExam?.passingPercentage ?? settings.defaultPassingPercentage,
  );
  const [maxAttempts, setMaxAttempts] = useState(
    existingExam?.maxAttempts ?? settings.defaultMaxAttempts,
  );
  const [startAtLocal, setStartAtLocal] = useState(
    existingExam ? toLocalDateTimeInput(existingExam.startAt) : toLocalDateTimeInput(now.toISOString()),
  );
  const [endAtLocal, setEndAtLocal] = useState(
    existingExam
      ? toLocalDateTimeInput(existingExam.endAt)
      : toLocalDateTimeInput(nextWeek.toISOString()),
  );
  const [showAnswerKey, setShowAnswerKey] = useState(existingExam?.showAnswerKey ?? false);
  const [shuffleQuestions, setShuffleQuestions] = useState(existingExam?.shuffleQuestions ?? false);

  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>(
    existingExam?.questionIds ?? [],
  );
  const [assignedStudentIds, setAssignedStudentIds] = useState<string[]>(
    existingExam?.assignedStudentIds ?? [],
  );

  const courseQuestions = questions.filter((q) => !courseId || q.courseId === courseId);
  const totalPoints = questions
    .filter((q) => selectedQuestionIds.includes(q.id))
    .reduce((sum, q) => sum + q.points, 0);

  const validateCurrentStep = (): boolean => {
    setErrorMsg(null);
    if (step === 0) {
      if (!title.trim() || !description.trim() || !courseId || !instructions.trim()) {
        setErrorMsg(UI.validation.required);
        return false;
      }
    } else if (step === 1) {
      if (durationMinutes < 1 || passingPercentage < 1 || maxAttempts < 1) {
        setErrorMsg(UI.validation.minNumber);
        return false;
      }
      if (new Date(endAtLocal).getTime() <= new Date(startAtLocal).getTime()) {
        setErrorMsg(UI.validation.invalidDateRange);
        return false;
      }
    } else if (step === 2) {
      if (selectedQuestionIds.length === 0) {
        setErrorMsg(UI.teacher.builder.validationMissingQuestions);
        return false;
      }
    } else if (step === 3) {
      if (assignedStudentIds.length === 0) {
        setErrorMsg(UI.teacher.builder.validationMissingStudents);
        return false;
      }
    }
    return true;
  };

  const handleSave = (targetStatus: ExamStatus) => {
    if (!currentUserId) return;
    const payload = {
      title: title.trim(),
      description: description.trim(),
      instructions: instructions.trim(),
      courseId,
      teacherId: currentUserId,
      status: targetStatus,
      durationMinutes,
      totalPoints,
      passingPercentage,
      maxAttempts,
      startAt: fromLocalDateTimeInput(startAtLocal),
      endAt: fromLocalDateTimeInput(endAtLocal),
      showAnswerKey,
      shuffleQuestions,
      questionIds: selectedQuestionIds,
      assignedStudentIds,
    };

    if (existingExam) {
      updateExam(existingExam.id, payload);
    } else {
      addExam(payload);
    }
    pushToast('success', UI.teacher.builder.saveSuccess);
    navigate(ROUTES.TEACHER.EXAMS);
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Stepper */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {UI.teacher.builder.steps.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => idx < step && setStep(idx)}
            className={`rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
              idx === step
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : idx < step
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 bg-white text-slate-400'
            }`}
          >
            <span className="block">{idx + 1}. {label}</span>
          </button>
        ))}
      </div>

      {errorMsg && <Alert variant="danger" message={errorMsg} />}

      <Card padding="lg" className="space-y-5">
        {step === 0 && (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {UI.teacher.builder.examTitleLabel}
              </label>
              <input
                autoComplete="off"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={UI.teacher.builder.examTitlePlaceholder}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="inline-block text-sm font-medium text-slate-700 mb-1">
                {UI.teacher.builder.courseLabel}
              </label>
              <Select
                searchable
                value={courseId}
                onChange={setCourseId}
                options={courses.map((c) => ({ value: c.id, label: `${c.code} ${c.name}` }))}
              />
            </div>

            <div>
              <label className="inline-block text-sm font-medium text-slate-700 mb-1">
                {UI.teacher.builder.descriptionLabel}
              </label>
              <Textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div>
              <label className="inline-block text-sm font-medium text-slate-700 mb-1">
                {UI.teacher.builder.instructionsLabel}
              </label>
              <Textarea
                rows={3}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
              />
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  {UI.teacher.builder.durationLabel}
                </label>
                <input
                autoComplete="off"
                  type="number"
                  min={1}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  {UI.teacher.builder.passingLabel}
                </label>
                <input
                autoComplete="off"
                  type="number"
                  min={1}
                  max={100}
                  value={passingPercentage}
                  onChange={(e) => setPassingPercentage(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  {UI.teacher.builder.maxAttemptsLabel}
                </label>
                <input
                autoComplete="off"
                  type="number"
                  min={1}
                  value={maxAttempts}
                  onChange={(e) => setMaxAttempts(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4">
              <div>
                <label className="inline-block text-sm font-medium text-slate-700 mb-1">
                  {UI.teacher.builder.startAtLabel}
                </label>
                <DateTimePicker value={startAtLocal} onChange={setStartAtLocal} />
              </div>
              <div>
                <label className="inline-block text-sm font-medium text-slate-700 mb-1">
                  {UI.teacher.builder.endAtLabel}
                </label>
                <DateTimePicker value={endAtLocal} onChange={setEndAtLocal} />
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showAnswerKey}
                  onChange={(e) => setShowAnswerKey(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                <span>{UI.teacher.builder.showAnswerKeyLabel}</span>
              </label>
              <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={shuffleQuestions}
                  onChange={(e) => setShuffleQuestions(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                <span>{UI.teacher.builder.shuffleQuestionsLabel}</span>
              </label>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                {UI.teacher.builder.selectedQuestionsTitle} ({selectedQuestionIds.length}{' '}
                {UI.common.questionsUnit})
              </h3>
              <Badge variant="info">
                {UI.teacher.builder.totalPointsComputed}: {totalPoints} {UI.common.pointsUnit}
              </Badge>
            </div>

            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {courseQuestions.length === 0 ? (
                <EmptyState
                  icon="database"
                  title={UI.common.noData}
                  action={
                    <Link to={ROUTES.TEACHER.QUESTION_BANK}>
                      <Button variant="outline" size="sm">
                        {UI.navigation.teacher.questionBank}
                      </Button>
                    </Link>
                  }
                />
              ) : (
                courseQuestions.map((q) => {
                const checked = selectedQuestionIds.includes(q.id);
                return (
                  <label
                    key={q.id}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 cursor-pointer transition-colors ${
                      checked ? 'border-blue-500 bg-blue-50/40' : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedQuestionIds((prev) =>
                          checked ? prev.filter((id) => id !== q.id) : [...prev, q.id],
                        )
                      }
                      className="mt-1 rounded border-slate-300 text-blue-600"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900">{q.prompt}</p>
                      <div className="flex flex-wrap gap-2 mt-1.5">
                        <Badge variant="neutral">{UI.questionTypes[q.type]}</Badge>
                        <Badge variant="neutral">{UI.difficulty[q.difficulty]}</Badge>
                        <Badge variant="info">
                          {q.points} {UI.common.pointsUnit}
                        </Badge>
                      </div>
                    </div>
                  </label>
                );
              })
              )}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                {UI.teacher.builder.assignExamineesTitle} ({assignedStudentIds.length}{' '}
                {UI.common.peopleUnit})
              </h3>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setAssignedStudentIds(students.map((s) => s.id))}
                >
                  {UI.teacher.builder.selectAllStudents}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setAssignedStudentIds([])}>
                  {UI.teacher.builder.clearSelectedStudents}
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-96 overflow-y-auto pr-1">
              {students.map((st) => {
                const checked = assignedStudentIds.includes(st.id);
                return (
                  <label
                    key={st.id}
                    className={`flex items-center gap-3 rounded-xl border p-3 cursor-pointer ${
                      checked ? 'border-blue-500 bg-blue-50/40' : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setAssignedStudentIds((prev) =>
                          checked ? prev.filter((id) => id !== st.id) : [...prev, st.id],
                        )
                      }
                      className="rounded border-slate-300 text-blue-600"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 leading-snug">
                        {segmentThaiText(st.fullName)}
                      </p>
                      <p className="text-xs text-slate-500 break-all">{st.email}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4 text-sm">
            <h3 className="text-base font-bold text-slate-900">{title}</h3>
            <p className="text-slate-600">{description}</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-slate-50 rounded-xl p-4">
              <div>
                <p className="text-xs text-slate-500">{UI.student.examDetail.questionCountLabel}</p>
                <p className="font-bold text-slate-900">
                  {selectedQuestionIds.length} {UI.common.questionsUnit}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">{UI.student.examDetail.totalPointsLabel}</p>
                <p className="font-bold text-slate-900">
                  {totalPoints} {UI.common.pointsUnit}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">{UI.student.examDetail.durationLabel}</p>
                <p className="font-bold text-slate-900">
                  {durationMinutes} {UI.common.minutesUnit}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">{UI.teacher.table.examineeCount}</p>
                <p className="font-bold text-slate-900">
                  {assignedStudentIds.length} {UI.common.peopleUnit}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Navigation Footer */}
        <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <Button
            variant="outline"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
          >
            <AppIcon name="chevronLeft" className="w-4 h-4" />
            <span>{UI.common.previous}</span>
          </Button>

          {step < 4 ? (
            <Button
              variant="primary"
              onClick={() => {
                if (validateCurrentStep()) setStep((s) => s + 1);
              }}
            >
              <span>{UI.common.next}</span>
              <AppIcon name="chevronRight" className="w-4 h-4" />
            </Button>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => handleSave('draft')}>
                <AppIcon name="save" className="w-4 h-4" />
                <span>{UI.teacher.builder.saveDraftButton}</span>
              </Button>
              <Button variant="primary" onClick={() => setConfirmPublishOpen(true)}>
                <AppIcon name="send" className="w-4 h-4" />
                <span>{UI.teacher.builder.publishButton}</span>
              </Button>
            </div>
          )}
        </div>
      </Card>

      <ConfirmDialog
        open={confirmPublishOpen}
        title={UI.teacher.builder.confirmPublishTitle}
        message={UI.teacher.builder.confirmPublishMessage}
        confirmLabel={UI.teacher.builder.publishButton}
        onConfirm={() => {
          setConfirmPublishOpen(false);
          handleSave('published');
        }}
        onCancel={() => setConfirmPublishOpen(false)}
      />
    </div>
  );
}
