import { ROUTES, UI } from '../../constants';
import type { NavItem, UserRole } from '../../types/common.types';

export function getMenuForRole(role: UserRole): NavItem[] {
  if (role === 'student') {
    return [
      { id: 'std-dash', label: UI.navigation.student.dashboard, path: ROUTES.STUDENT.DASHBOARD, icon: 'layoutDashboard' },
      { id: 'std-exams', label: UI.navigation.student.exams, path: ROUTES.STUDENT.EXAMS, icon: 'clipboardList' },
      { id: 'std-history', label: UI.navigation.student.history, path: ROUTES.STUDENT.HISTORY, icon: 'history' },
      { id: 'std-results', label: UI.navigation.student.results, path: ROUTES.STUDENT.RESULTS, icon: 'award' },
      { id: 'std-notif', label: UI.navigation.student.notifications, path: ROUTES.STUDENT.NOTIFICATIONS, icon: 'bell' },
      { id: 'std-profile', label: UI.navigation.student.profile, path: ROUTES.STUDENT.PROFILE, icon: 'user' },
    ];
  }

  if (role === 'teacher') {
    return [
      { id: 'tch-dash', label: UI.navigation.teacher.dashboard, path: ROUTES.TEACHER.DASHBOARD, icon: 'layoutDashboard' },
      { id: 'tch-exams', label: UI.navigation.teacher.exams, path: ROUTES.TEACHER.EXAMS, icon: 'fileText' },
      { id: 'tch-create', label: UI.navigation.teacher.createExam, path: ROUTES.TEACHER.EXAM_CREATE, icon: 'filePlus' },
      { id: 'tch-bank', label: UI.navigation.teacher.questionBank, path: ROUTES.TEACHER.QUESTION_BANK, icon: 'database' },
      { id: 'tch-grading', label: UI.navigation.teacher.grading, path: ROUTES.TEACHER.GRADING, icon: 'clipboardCheck' },
      { id: 'tch-reports', label: UI.navigation.teacher.reports, path: ROUTES.TEACHER.REPORTS, icon: 'barChart' },
      { id: 'tch-notif', label: UI.navigation.teacher.notifications, path: ROUTES.TEACHER.NOTIFICATIONS, icon: 'bell' },
      { id: 'tch-profile', label: UI.navigation.teacher.profile, path: ROUTES.TEACHER.PROFILE, icon: 'user' },
    ];
  }

  return [
    { id: 'adm-dash', label: UI.navigation.admin.dashboard, path: ROUTES.ADMIN.DASHBOARD, icon: 'layoutDashboard' },
    { id: 'adm-users', label: UI.navigation.admin.users, path: ROUTES.ADMIN.USERS, icon: 'users' },
    { id: 'adm-courses', label: UI.navigation.admin.courses, path: ROUTES.ADMIN.COURSES, icon: 'bookOpen' },
    { id: 'adm-exams', label: UI.navigation.admin.exams, path: ROUTES.ADMIN.EXAMS, icon: 'shieldCheck' },
    { id: 'adm-reports', label: UI.navigation.admin.reports, path: ROUTES.ADMIN.REPORTS, icon: 'barChart' },
    { id: 'adm-logs', label: UI.navigation.admin.activityLogs, path: ROUTES.ADMIN.ACTIVITY_LOGS, icon: 'activity' },
    { id: 'adm-settings', label: UI.navigation.admin.settings, path: ROUTES.ADMIN.SETTINGS, icon: 'settings' },
  ];
}
