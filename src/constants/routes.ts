export const ROUTES = {
  PUBLIC: {
    LANDING: '/',
    LOGIN: '/login',
    REGISTER: '/register',
    FORGOT_PASSWORD: '/forgot-password',
    SETUP: '/setup',
    ADMIN_AUTH_TOKEN: '/admin/auth-token',
  },
  STUDENT: {
    DASHBOARD: '/student',
    EXAMS: '/student/exams',
    EXAM_DETAIL: '/student/exams/:examId',
    EXAM_TAKE: '/student/exams/:examId/take',
    HISTORY: '/student/history',
    RESULTS: '/student/results',
    RESULT_DETAIL: '/student/results/:submissionId',
    NOTIFICATIONS: '/student/notifications',
    PROFILE: '/student/profile',
  },
  TEACHER: {
    DASHBOARD: '/teacher',
    EXAMS: '/teacher/exams',
    EXAM_CREATE: '/teacher/exams/create',
    EXAM_EDIT: '/teacher/exams/:examId/edit',
    EXAM_PREVIEW: '/teacher/exams/:examId/preview',
    QUESTION_BANK: '/teacher/question-bank',
    GRADING: '/teacher/grading',
    GRADING_DETAIL: '/teacher/grading/:submissionId',
    REPORTS: '/teacher/reports',
    NOTIFICATIONS: '/teacher/notifications',
    PROFILE: '/teacher/profile',
  },
  ADMIN: {
    DASHBOARD: '/admin',
    USERS: '/admin/users',
    COURSES: '/admin/courses',
    EXAMS: '/admin/exams',
    REPORTS: '/admin/reports',
    ACTIVITY_LOGS: '/admin/activity-logs',
    SETTINGS: '/admin/settings',
  },
} as const;

export function buildRoute(pattern: string, params: Record<string, string>): string {
  let path = pattern;
  for (const [key, value] of Object.entries(params)) {
    path = path.replace(`:${key}`, encodeURIComponent(value));
  }
  return path;
}
