import type {
  DifficultyLevel,
  ExamStatus,
  NotificationType,
  QuestionType,
  SubmissionStatus,
  UserRole,
  UserStatus,
} from './common.types';

export interface User {
  id: string;
  username: string;
  email: string;
  password: string;
  fullName: string;
  phone: string;
  role: UserRole;
  status: UserStatus;
  avatarId: string;
  avatarDataUrl?: string | null;
  mustChangePassword: boolean;
  isPrimaryAccount?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  description: string;
  createdAt: string;
}

export interface Course {
  id: string;
  code: string;
  name: string;
  description: string;
  categoryId: string;
  teacherId: string;
  createdAt: string;
  updatedAt: string;
}

export interface QuestionOption {
  id: string;
  text: string;
}

export interface Question {
  id: string;
  courseId: string;
  categoryId: string;
  teacherId: string;
  type: QuestionType;
  difficulty: DifficultyLevel;
  prompt: string;
  options: QuestionOption[];
  correctAnswers: string[];
  explanation: string;
  points: number;
  imageId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Exam {
  id: string;
  title: string;
  description: string;
  instructions: string;
  courseId: string;
  teacherId: string;
  status: ExamStatus;
  durationMinutes: number;
  totalPoints: number;
  passingPercentage: number;
  maxAttempts: number;
  startAt: string;
  endAt: string;
  showAnswerKey: boolean;
  shuffleQuestions: boolean;
  questionIds: string[];
  assignedStudentIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface SubmissionAnswer {
  questionId: string;
  selectedOptionIds: string[];
  textAnswer: string;
  flagged: boolean;
  awardedPoints: number | null;
  teacherComment: string;
  isGraded: boolean;
}

export interface Submission {
  id: string;
  examId: string;
  studentId: string;
  attemptNumber: number;
  status: SubmissionStatus;
  answers: SubmissionAnswer[];
  totalScore: number | null;
  maxScore: number;
  percentage: number | null;
  passed: boolean | null;
  startedAt: string;
  submittedAt: string | null;
  gradedAt: string | null;
  gradedBy: string | null;
  durationSeconds: number;
  tabSwitchCount: number;
  resultPublished: boolean;
}

export interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedExamId: string | null;
  relatedSubmissionId: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  userId: string;
  action: string;
  targetType: 'auth' | 'user' | 'course' | 'exam' | 'question' | 'submission' | 'settings';
  targetId: string;
  details: string;
  createdAt: string;
}

export interface SystemSettings {
  systemOwner: string;
  allowRegistration: boolean;
  defaultPassingPercentage: number;
  defaultExamDurationMinutes: number;
  defaultMaxAttempts: number;
  autoSaveIntervalSeconds: number;
  examTabSwitchWarningLimit: number;
  maintenanceMode: boolean;
  enableEmailNotification?: boolean;
  supportEmail: string;
  supportPhone: string;
}

export interface ImageRecord {
  id: string;
  category: 'avatar' | 'question';
  url: string;
  alt: string;
}

export interface ImagesSeed {
  avatars: ImageRecord[];
  questions: ImageRecord[];
}
