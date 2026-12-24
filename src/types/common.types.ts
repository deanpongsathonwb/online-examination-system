import type { IconId } from '../constants/icons';

export type UserRole = 'student' | 'teacher' | 'admin';

export type UserStatus = 'active' | 'suspended';

export type ExamStatus = 'draft' | 'published' | 'closed';

export type StudentExamStatus =
  | 'upcoming'
  | 'available'
  | 'in_progress'
  | 'completed'
  | 'expired';

export type QuestionType =
  | 'multiple_choice'
  | 'multiple_select'
  | 'true_false'
  | 'short_answer'
  | 'essay'
  | 'fill_in_blank';

export type DifficultyLevel = 'easy' | 'medium' | 'hard';

export type SubmissionStatus = 'in_progress' | 'submitted' | 'graded';

export type NotificationType =
  | 'new_exam'
  | 'exam_due_soon'
  | 'exam_opened'
  | 'exam_submitted'
  | 'result_published'
  | 'exam_updated'
  | 'auth_recovery';

export interface NavItem {
  id: string;
  label: string;
  path: string;
  icon: IconId;
}

export type AlertVariant = 'info' | 'success' | 'warning' | 'danger';
