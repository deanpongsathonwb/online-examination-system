import { Link, useParams } from 'react-router-dom';
import { AppIcon } from '../../components/common/AppIcon';
import { ProtectedImage } from '../../components/common/ProtectedImage';
import { EmptyState } from '../../components/feedback/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ROUTES, UI } from '../../constants';
import { useAppStore } from '../../stores/app.store';
import { getImageById } from '../../utils/images';

export default function TeacherExamPreviewPage() {
  const { examId } = useParams();
  const exam = useAppStore((s) => s.exams.find((e) => e.id === examId));
  const questions = useAppStore((s) => s.questions);
  const courses = useAppStore((s) => s.courses);

  if (!exam) {
    return (
      <EmptyState
        icon="alertCircle"
        title={UI.common.noData}
        action={
          <Link to={ROUTES.TEACHER.EXAMS}>
            <Button variant="outline">{UI.common.back}</Button>
          </Link>
        }
      />
    );
  }

  const course = courses.find((c) => c.id === exam.courseId);
  const qMap = new Map(questions.map((q) => [q.id, q]));

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <Link to={ROUTES.TEACHER.EXAMS}>
          <Button variant="ghost" size="sm">
            <AppIcon name="arrowLeft" className="w-4 h-4" />
            <span>{UI.common.back}</span>
          </Button>
        </Link>
        <Badge variant="info">{UI.common.preview}</Badge>
      </div>

      <Card padding="lg" className="space-y-2">
        <p className="text-xs font-semibold text-blue-600">
          {course?.code} {course?.name}
        </p>
        <h2 className="text-xl font-bold text-slate-900">{exam.title}</h2>
        <p className="text-sm text-slate-600">{exam.instructions}</p>
      </Card>

      <div className="space-y-4">
        {exam.questionIds.map((qid, idx) => {
          const q = qMap.get(qid);
          if (!q) return null;
          const img = getImageById(q.imageId);
          return (
            <Card key={q.id} className="space-y-3">
              <div className="flex items-center justify-between">
                <Badge variant="neutral">
                  {UI.student.examInterface.questionNumberPrefix} {idx + 1}
                </Badge>
                <span className="text-xs font-semibold text-slate-500">
                  {q.points} {UI.common.pointsUnit}
                </span>
              </div>
              <p className="text-sm font-medium text-slate-900">{q.prompt}</p>
              {img && (
                <ProtectedImage
                  mediaId={img.id}
                  fallbackUrl={img.url}
                  alt={img.alt}
                  previewable
                  className="rounded-xl max-h-56 object-cover border border-slate-200"
                />
              )}
              {q.options.length > 0 && (
                <ul className="space-y-1.5 text-sm text-slate-700 pl-2">
                  {q.options.map((opt) => (
                    <li key={opt.id} className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-slate-300" />
                      <span>{opt.text}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
