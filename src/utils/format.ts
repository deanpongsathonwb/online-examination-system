import { UI } from '../constants';
import type { StudentExamStatus } from '../types/common.types';
import type { Exam, Submission } from '../types/domain.types';

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('th-TH').format(value);
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return UI.common.dash;
  }
  return `${value.toFixed(1)}${UI.common.percentUnit}`;
}

export function getStudentExamStatus(
  exam: Exam,
  studentSubmissions: Submission[],
  nowMs: number = Date.now(),
): StudentExamStatus {
  const inProgress = studentSubmissions.find((s) => s.status === 'in_progress');
  if (inProgress) {
    return 'in_progress';
  }

  const completedCount = studentSubmissions.filter((s) => s.status !== 'in_progress').length;
  if (completedCount >= exam.maxAttempts) {
    return 'completed';
  }

  const startMs = new Date(exam.startAt).getTime();
  const endMs = new Date(exam.endAt).getTime();

  if (nowMs < startMs) {
    return 'upcoming';
  }
  if (nowMs > endMs || exam.status === 'closed') {
    return completedCount > 0 ? 'completed' : 'expired';
  }
  return 'available';
}
