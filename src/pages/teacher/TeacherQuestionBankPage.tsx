import { useState } from 'react';
import { AppIcon } from '../../components/common/AppIcon';
import { ConfirmDialog } from '../../components/dialogs/ConfirmDialog';
import { EmptyState } from '../../components/feedback/EmptyState';
import { Select } from '../../components/forms/Select';
import { Textarea } from '../../components/forms/Textarea';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { UI } from '../../constants';
import { useAppStore } from '../../stores/app.store';
import { useAuthStore } from '../../stores/auth.store';
import { useUiStore } from '../../stores/ui.store';
import type { DifficultyLevel, QuestionType } from '../../types/common.types';
import type { Question, QuestionOption } from '../../types/domain.types';
import { getQuestionImageCatalog } from '../../utils/images';

const QUESTION_TYPES: QuestionType[] = [
  'multiple_choice',
  'multiple_select',
  'true_false',
  'short_answer',
  'essay',
  'fill_in_blank',
];

const DIFFICULTIES: DifficultyLevel[] = ['easy', 'medium', 'hard'];

export default function TeacherQuestionBankPage() {
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const questions = useAppStore((s) => s.questions);
  const courses = useAppStore((s) => s.courses);
  const categories = useAppStore((s) => s.categories);
  const addQuestion = useAppStore((s) => s.addQuestion);
  const updateQuestion = useAppStore((s) => s.updateQuestion);
  const deleteQuestion = useAppStore((s) => s.deleteQuestion);
  const pushToast = useUiStore((s) => s.pushToast);

  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | QuestionType>('all');
  const [diffFilter, setDiffFilter] = useState<'all' | DifficultyLevel>('all');
  const hasActiveFilter =
    Boolean(search.trim()) ||
    courseFilter !== 'all' ||
    typeFilter !== 'all' ||
    diffFilter !== 'all';

  const clearAllFilters = () => {
    setSearch('');
    setCourseFilter('all');
    setTypeFilter('all');
    setDiffFilter('all');
  };

  const [modalOpen, setModalOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const [prompt, setPrompt] = useState('');
  const [courseId, setCourseId] = useState(courses[0]?.id ?? '');
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '');
  const [qType, setQType] = useState<QuestionType>('multiple_choice');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('medium');
  const [points, setPoints] = useState(2);
  const [options, setOptions] = useState<QuestionOption[]>([
    { id: 'opt-1', text: '' },
    { id: 'opt-2', text: '' },
  ]);
  const [correctText, setCorrectText] = useState('');
  const [explanation, setExplanation] = useState('');
  const [imageId, setImageId] = useState<string | null>(null);

  const questionImages = getQuestionImageCatalog();

  const openCreateModal = () => {
    setEditingQuestion(null);
    setPrompt('');
    setCourseId(courses[0]?.id ?? '');
    setCategoryId(categories[0]?.id ?? '');
    setQType('multiple_choice');
    setDifficulty('medium');
    setPoints(2);
    setOptions([
      { id: 'opt-1', text: '' },
      { id: 'opt-2', text: '' },
    ]);
    setCorrectText('opt-1');
    setExplanation('');
    setImageId(null);
    setModalOpen(true);
  };

  const openEditModal = (q: Question) => {
    setEditingQuestion(q);
    setPrompt(q.prompt);
    setCourseId(q.courseId);
    setCategoryId(q.categoryId);
    setQType(q.type);
    setDifficulty(q.difficulty);
    setPoints(q.points);
    setOptions(
      q.options.length > 0
        ? q.options
        : [
            { id: 'opt-1', text: '' },
            { id: 'opt-2', text: '' },
          ],
    );
    setCorrectText(q.correctAnswers.join(', '));
    setExplanation(q.explanation);
    setImageId(q.imageId);
    setModalOpen(true);
  };

  const handleSave = () => {
    if (!prompt.trim() || !currentUserId) return;
    const needsOptions = qType === 'multiple_choice' || qType === 'multiple_select';
    const parsedCorrect = correctText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      courseId,
      categoryId,
      teacherId: currentUserId,
      type: qType,
      difficulty,
      prompt: prompt.trim(),
      options: needsOptions ? options.filter((o) => o.text.trim().length > 0) : [],
      correctAnswers: parsedCorrect,
      explanation: explanation.trim(),
      points: Math.max(1, points),
      imageId,
    };

    if (editingQuestion) {
      updateQuestion(editingQuestion.id, payload);
    } else {
      addQuestion(payload);
    }
    setModalOpen(false);
    pushToast('success', UI.teacher.builder.saveSuccess);
  };

  const filtered = questions.filter((q) => {
    const matchCourse = courseFilter === 'all' || q.courseId === courseFilter;
    const matchType = typeFilter === 'all' || q.type === typeFilter;
    const matchDiff = diffFilter === 'all' || q.difficulty === diffFilter;
    const query = search.trim().toLowerCase();
    const matchQuery = !query || q.prompt.toLowerCase().includes(query);
    return matchCourse && matchType && matchDiff && matchQuery;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-center gap-2.5 flex-1">
          <div className="relative w-full lg:w-64">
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

          <div className="w-full lg:w-48">
            <Select
              searchable
              placeholderIsOption
              value={courseFilter}
              onChange={setCourseFilter}
              options={[
                { value: 'all', label: UI.common.all },
                ...courses.map((c) => ({ value: c.id, label: `${c.code} ${c.name}` })),
              ]}
            />
          </div>

          <div className="w-full lg:w-44">
            <Select
              placeholderIsOption
              value={typeFilter}
              onChange={(val) => setTypeFilter(val as 'all' | QuestionType)}
              options={[
                { value: 'all', label: UI.common.all },
                ...QUESTION_TYPES.map((t) => ({ value: t, label: UI.questionTypes[t] })),
              ]}
            />
          </div>

          <div className="w-full lg:w-36">
            <Select
              placeholderIsOption
              value={diffFilter}
              onChange={(val) => setDiffFilter(val as 'all' | DifficultyLevel)}
              options={[
                { value: 'all', label: UI.common.all },
                ...DIFFICULTIES.map((d) => ({ value: d, label: UI.difficulty[d] })),
              ]}
            />
          </div>

          {hasActiveFilter && (
            <Button variant="ghost" size="sm" className="w-full sm:w-auto" onClick={clearAllFilters}>
              {UI.common.clearFilter}
            </Button>
          )}
        </div>

        <Button variant="primary" className="w-full lg:w-auto" onClick={openCreateModal}>
          <AppIcon name="plus" className="w-4 h-4" />
          <span>{UI.teacher.questionBank.addQuestion}</span>
        </Button>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon="database"
          title={hasActiveFilter ? UI.common.noSearchResults : UI.common.noData}
          action={
            hasActiveFilter && (
              <Button variant="outline" size="sm" onClick={clearAllFilters}>
                {UI.common.clearFilter}
              </Button>
            )
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((q) => {
            const course = courses.find((c) => c.id === q.courseId);
            return (
              <Card key={q.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="info">{UI.questionTypes[q.type]}</Badge>
                    <Badge variant="neutral">{UI.difficulty[q.difficulty]}</Badge>
                    <Badge variant="success">
                      {q.points} {UI.common.pointsUnit}
                    </Badge>
                    <span className="text-xs text-slate-500">
                      {course?.code} {course?.name}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-slate-900">{q.prompt}</p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={UI.common.edit}
                    onClick={() => openEditModal(q)}
                  >
                    <AppIcon name="edit" className="w-4 h-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={UI.common.delete}
                    onClick={() => setDeleteTargetId(q.id)}
                  >
                    <AppIcon name="trash" className="w-4 h-4 text-rose-600" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingQuestion
            ? UI.teacher.questionBank.editQuestion
            : UI.teacher.questionBank.addQuestion
        }
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4">
          <div>
            <label className="inline-block text-sm font-medium text-slate-700 mb-1">
              {UI.teacher.questionBank.promptLabel}
            </label>
            <Textarea
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="inline-block text-sm font-medium text-slate-700 mb-1">
                {UI.teacher.questionBank.courseLabel}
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
                {UI.teacher.questionBank.categoryLabel}
              </label>
              <Select
                value={categoryId}
                onChange={setCategoryId}
                options={categories.map((cat) => ({ value: cat.id, label: cat.name }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="inline-block text-sm font-medium text-slate-700 mb-1">
                {UI.teacher.questionBank.typeLabel}
              </label>
              <Select
                value={qType}
                onChange={(val) => setQType(val as QuestionType)}
                options={QUESTION_TYPES.map((t) => ({ value: t, label: UI.questionTypes[t] }))}
              />
            </div>
            <div>
              <label className="inline-block text-sm font-medium text-slate-700 mb-1">
                {UI.teacher.questionBank.difficultyLabel}
              </label>
              <Select
                value={difficulty}
                onChange={(val) => setDifficulty(val as DifficultyLevel)}
                options={DIFFICULTIES.map((d) => ({ value: d, label: UI.difficulty[d] }))}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {UI.teacher.questionBank.pointsLabel}
              </label>
              <input
                autoComplete="off"
                type="number"
                min={1}
                value={points}
                onChange={(e) => setPoints(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {(qType === 'multiple_choice' || qType === 'multiple_select') && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-slate-700">
                  {UI.teacher.questionBank.optionsLabel}
                </label>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setOptions((prev) => [
                      ...prev,
                      { id: `opt-${prev.length + 1}`, text: '' },
                    ])
                  }
                >
                  {UI.teacher.questionBank.addOption}
                </Button>
              </div>
              {options.map((opt, idx) => (
                <div key={opt.id} className="flex items-center gap-2">
                  <span className="text-xs font-mono text-slate-500 w-12">{opt.id}</span>
                  <input
                autoComplete="off"
                    type="text"
                    value={opt.text}
                    onChange={(e) =>
                      setOptions((prev) =>
                        prev.map((o, i) => (i === idx ? { ...o, text: e.target.value } : o)),
                      )
                    }
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              ))}
            </div>
          )}

          {qType !== 'essay' && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {UI.teacher.questionBank.correctAnswerLabel}
              </label>
              <input
                autoComplete="off"
                type="text"
                value={correctText}
                onChange={(e) => setCorrectText(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              {UI.teacher.questionBank.explanationLabel}
            </label>
            <input
                autoComplete="off"
              type="text"
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="inline-block text-sm font-medium text-slate-700 mb-1">
              {UI.teacher.questionBank.imageLabel}
            </label>
            <Select
              placeholderIsOption
              value={imageId ?? ''}
              onChange={(val) => setImageId(val || null)}
              options={[
                { value: '', label: UI.teacher.questionBank.noImageOption },
                ...questionImages.map((img) => ({ value: img.id, label: img.alt })),
              ]}
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              {UI.common.cancel}
            </Button>
            <Button variant="primary" onClick={handleSave}>
              {UI.common.save}
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={deleteTargetId !== null}
        title={UI.common.confirmDeleteTitle}
        message={UI.common.confirmDeleteMessage}
        variant="danger"
        onConfirm={() => {
          if (deleteTargetId) deleteQuestion(deleteTargetId);
          setDeleteTargetId(null);
        }}
        onCancel={() => setDeleteTargetId(null)}
      />
    </div>
  );
}
