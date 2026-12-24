import { Suspense, createElement, lazy, type ComponentType } from 'react';
import { Navigate, createHashRouter } from 'react-router-dom';
import { LoadingState } from '../components/feedback/LoadingState';
import { AppLayout } from '../components/layout/AppLayout';
import { PublicLayout } from '../components/layout/PublicLayout';
import { RootShell } from '../components/layout/RootShell';
import { ROUTES } from '../constants';
import { ProtectedRoute, PublicOnlyRoute, SetupOnlyRoute } from './guards/RouteGuards';

function withSuspense(LazyComponent: ComponentType) {
  return createElement(
    Suspense,
    { fallback: createElement(LoadingState) },
    createElement(LazyComponent),
  );
}

const LandingPage = lazy(() => import('../pages/public/LandingPage'));
const LoginPage = lazy(() => import('../pages/public/LoginPage'));
const RegisterPage = lazy(() => import('../pages/public/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('../pages/public/ForgotPasswordPage'));
const SetupPage = lazy(() => import('../pages/public/SetupPage'));
const AuthTokenPage = lazy(() => import('../pages/public/AuthTokenPage'));

const StudentDashboardPage = lazy(() => import('../pages/student/StudentDashboardPage'));
const StudentExamsPage = lazy(() => import('../pages/student/StudentExamsPage'));
const StudentExamDetailPage = lazy(() => import('../pages/student/StudentExamDetailPage'));
const StudentExamTakePage = lazy(() => import('../pages/student/StudentExamTakePage'));
const StudentHistoryPage = lazy(() => import('../pages/student/StudentHistoryPage'));
const StudentResultsPage = lazy(() => import('../pages/student/StudentResultsPage'));
const StudentResultDetailPage = lazy(() => import('../pages/student/StudentResultDetailPage'));

const TeacherDashboardPage = lazy(() => import('../pages/teacher/TeacherDashboardPage'));
const TeacherExamsPage = lazy(() => import('../pages/teacher/TeacherExamsPage'));
const TeacherExamBuilderPage = lazy(() => import('../pages/teacher/TeacherExamBuilderPage'));
const TeacherExamPreviewPage = lazy(() => import('../pages/teacher/TeacherExamPreviewPage'));
const TeacherQuestionBankPage = lazy(() => import('../pages/teacher/TeacherQuestionBankPage'));
const TeacherGradingPage = lazy(() => import('../pages/teacher/TeacherGradingPage'));
const TeacherGradingDetailPage = lazy(() => import('../pages/teacher/TeacherGradingDetailPage'));
const TeacherReportsPage = lazy(() => import('../pages/teacher/TeacherReportsPage'));

const AdminDashboardPage = lazy(() => import('../pages/admin/AdminDashboardPage'));
const AdminUsersPage = lazy(() => import('../pages/admin/AdminUsersPage'));
const AdminCoursesPage = lazy(() => import('../pages/admin/AdminCoursesPage'));
const AdminExamsPage = lazy(() => import('../pages/admin/AdminExamsPage'));
const AdminReportsPage = lazy(() => import('../pages/admin/AdminReportsPage'));
const AdminActivityLogsPage = lazy(() => import('../pages/admin/AdminActivityLogsPage'));
const AdminSettingsPage = lazy(() => import('../pages/admin/AdminSettingsPage'));

const NotificationsPage = lazy(() => import('../pages/shared/NotificationsPage'));
const ProfilePage = lazy(() => import('../pages/shared/ProfilePage'));

export function createAppRouter() {
  return createHashRouter([
    {
      element: createElement(RootShell),
      children: [
        {
          path: ROUTES.PUBLIC.ADMIN_AUTH_TOKEN,
          element: createElement(PublicLayout),
          children: [{ index: true, element: withSuspense(AuthTokenPage) }],
        },
        {
          element: createElement(SetupOnlyRoute),
          children: [{ path: ROUTES.PUBLIC.SETUP, element: withSuspense(SetupPage) }],
        },
      {
        element: createElement(PublicOnlyRoute),
        children: [
          {
            element: createElement(PublicLayout),
            children: [
              { path: ROUTES.PUBLIC.LANDING, element: withSuspense(LandingPage) },
              { path: ROUTES.PUBLIC.LOGIN, element: withSuspense(LoginPage) },
              { path: ROUTES.PUBLIC.REGISTER, element: withSuspense(RegisterPage) },
              { path: ROUTES.PUBLIC.FORGOT_PASSWORD, element: withSuspense(ForgotPasswordPage) },
            ],
          },
        ],
      },
      {
        element: createElement(ProtectedRoute, { allowedRoles: ['student'] }),
        children: [
          {
            path: ROUTES.STUDENT.EXAM_TAKE,
            element: withSuspense(StudentExamTakePage),
          },
          {
            element: createElement(AppLayout),
            children: [
              { path: ROUTES.STUDENT.DASHBOARD, element: withSuspense(StudentDashboardPage) },
              { path: ROUTES.STUDENT.EXAMS, element: withSuspense(StudentExamsPage) },
              { path: ROUTES.STUDENT.EXAM_DETAIL, element: withSuspense(StudentExamDetailPage) },
              { path: ROUTES.STUDENT.HISTORY, element: withSuspense(StudentHistoryPage) },
              { path: ROUTES.STUDENT.RESULTS, element: withSuspense(StudentResultsPage) },
              { path: ROUTES.STUDENT.RESULT_DETAIL, element: withSuspense(StudentResultDetailPage) },
              { path: ROUTES.STUDENT.NOTIFICATIONS, element: withSuspense(NotificationsPage) },
              { path: ROUTES.STUDENT.PROFILE, element: withSuspense(ProfilePage) },
            ],
          },
        ],
      },
      {
        element: createElement(ProtectedRoute, { allowedRoles: ['teacher'] }),
        children: [
          {
            element: createElement(AppLayout),
            children: [
              { path: ROUTES.TEACHER.DASHBOARD, element: withSuspense(TeacherDashboardPage) },
              { path: ROUTES.TEACHER.EXAMS, element: withSuspense(TeacherExamsPage) },
              { path: ROUTES.TEACHER.EXAM_CREATE, element: withSuspense(TeacherExamBuilderPage) },
              { path: ROUTES.TEACHER.EXAM_EDIT, element: withSuspense(TeacherExamBuilderPage) },
              { path: ROUTES.TEACHER.EXAM_PREVIEW, element: withSuspense(TeacherExamPreviewPage) },
              { path: ROUTES.TEACHER.QUESTION_BANK, element: withSuspense(TeacherQuestionBankPage) },
              { path: ROUTES.TEACHER.GRADING, element: withSuspense(TeacherGradingPage) },
              { path: ROUTES.TEACHER.GRADING_DETAIL, element: withSuspense(TeacherGradingDetailPage) },
              { path: ROUTES.TEACHER.REPORTS, element: withSuspense(TeacherReportsPage) },
              { path: ROUTES.TEACHER.NOTIFICATIONS, element: withSuspense(NotificationsPage) },
              { path: ROUTES.TEACHER.PROFILE, element: withSuspense(ProfilePage) },
            ],
          },
        ],
      },
      {
        element: createElement(ProtectedRoute, { allowedRoles: ['admin'] }),
        children: [
          {
            element: createElement(AppLayout),
            children: [
              { path: ROUTES.ADMIN.DASHBOARD, element: withSuspense(AdminDashboardPage) },
              { path: ROUTES.ADMIN.USERS, element: withSuspense(AdminUsersPage) },
              { path: ROUTES.ADMIN.COURSES, element: withSuspense(AdminCoursesPage) },
              { path: ROUTES.ADMIN.EXAMS, element: withSuspense(AdminExamsPage) },
              { path: ROUTES.ADMIN.REPORTS, element: withSuspense(AdminReportsPage) },
              { path: ROUTES.ADMIN.ACTIVITY_LOGS, element: withSuspense(AdminActivityLogsPage) },
              { path: ROUTES.ADMIN.SETTINGS, element: withSuspense(AdminSettingsPage) },
            ],
          },
        ],
      },
      {
        path: '*',
        element: createElement(Navigate, { to: ROUTES.PUBLIC.LANDING, replace: true }),
      },
    ],
  },
]);
}
