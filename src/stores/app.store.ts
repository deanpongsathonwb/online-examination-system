import { create } from 'zustand';
import { STORAGE_KEYS } from '../constants/storage';
import type {
  ActivityLog,
  Category,
  Course,
  Exam,
  Notification,
  Question,
  Submission,
  SubmissionAnswer,
  SystemSettings,
  User,
} from '../types/domain.types';
import {
  getInitialDomainSeed,
  getInitialUsersSeed,
  reconcileSeedVersion,
  type PersistedDomainState,
} from '../utils/seedReconciler';
import {
  callBatchNotificationsEndpoint,
  getLastServerSyncIso,
  queueServerStateSync,
  registerHydrateHandler,
} from '../utils/gasSync';
import { readStorageJson, writeStorageJson } from '../utils/storage';
import {
  normalizeCode,
  normalizeIdentifier,
  normalizePhone,
  normalizeText,
} from '../utils/normalizers';

function normalizeUserFields<T extends Partial<User>>(u: T): T {
  const next = { ...u };
  if (next.username !== undefined) next.username = normalizeIdentifier(next.username);
  if (next.email !== undefined) next.email = normalizeIdentifier(next.email);
  if (next.phone !== undefined) next.phone = normalizePhone(next.phone);
  if (next.fullName !== undefined) next.fullName = normalizeText(next.fullName);
  return next;
}

reconcileSeedVersion();

const PROTECTED_KEYS = [STORAGE_KEYS.AUTH_STATE, STORAGE_KEYS.SEED_VERSION] as const;

interface InitialStoreData extends PersistedDomainState {
  users: User[];
}

function loadInitialAppState(): InitialStoreData {
  const usersFallback = getInitialUsersSeed();
  const domainFallback = getInitialDomainSeed();
  const storedUsers = readStorageJson<User[]>(STORAGE_KEYS.USERS_STATE, usersFallback);
  const storedDomain = readStorageJson<Partial<PersistedDomainState>>(
    STORAGE_KEYS.APP_STATE,
    domainFallback,
  );
  return {
    users: storedUsers?.length ? storedUsers : usersFallback,
    categories: storedDomain.categories?.length ? storedDomain.categories : domainFallback.categories,
    courses: storedDomain.courses?.length ? storedDomain.courses : domainFallback.courses,
    questions: storedDomain.questions?.length ? storedDomain.questions : domainFallback.questions,
    exams: storedDomain.exams?.length ? storedDomain.exams : domainFallback.exams,
    submissions: storedDomain.submissions?.length
      ? storedDomain.submissions
      : domainFallback.submissions,
    notifications: storedDomain.notifications?.length
      ? storedDomain.notifications
      : domainFallback.notifications,
    activityLogs: storedDomain.activityLogs?.length
      ? storedDomain.activityLogs
      : domainFallback.activityLogs,
    settings: storedDomain.settings ?? domainFallback.settings,
  };
}

const localTombstones = new Map<string, number>();
const localMutationTs = new Map<string, string>();
const TOMBSTONE_TTL_MS = 60000;

function markLocalTombstone(ids: string[]): void {
  const now = Date.now();
  for (const id of ids) {
    if (id) localTombstones.set(id, now);
  }
}

function markLocalMutation(id: string): void {
  if (id) localMutationTs.set(id, new Date().toISOString());
}

function persistUsers(users: User[], syncServer = true): void {
  writeStorageJson(STORAGE_KEYS.USERS_STATE, users, PROTECTED_KEYS);
  if (syncServer) {
    queueServerStateSync({ users });
  }
}

function persistState(
  state: PersistedDomainState,
  syncServer = true,
  changedKeys?: Array<keyof PersistedDomainState>,
): void {
  writeStorageJson(STORAGE_KEYS.APP_STATE, state, PROTECTED_KEYS);
  if (syncServer) {
    if (changedKeys && changedKeys.length > 0) {
      const patch: Record<string, unknown> = {};
      for (const k of changedKeys) {
        patch[k] = state[k];
      }
      queueServerStateSync(patch);
    } else {
      queueServerStateSync(state as unknown as Record<string, unknown>);
    }
  }
}

interface AppStore extends InitialStoreData {
  addActivityLog: (
    userId: string,
    action: string,
    targetType: ActivityLog['targetType'],
    targetId: string,
    details: string,
  ) => void;
  addUser: (user: Omit<User, 'id' | 'createdAt' | 'updatedAt'>) => User;
  updateUser: (userId: string, patch: Partial<User>) => void;
  addCategory: (category: Omit<Category, 'id' | 'createdAt'>) => Category;
  updateCategory: (categoryId: string, patch: Partial<Category>) => void;
  deleteCategory: (categoryId: string) => void;
  addCourse: (course: Omit<Course, 'id' | 'createdAt' | 'updatedAt'>) => Course;
  updateCourse: (courseId: string, patch: Partial<Course>) => void;
  deleteCourse: (courseId: string) => void;
  addQuestion: (question: Omit<Question, 'id' | 'createdAt' | 'updatedAt'>) => Question;
  updateQuestion: (questionId: string, patch: Partial<Question>) => void;
  deleteQuestion: (questionId: string) => void;
  addExam: (exam: Omit<Exam, 'id' | 'createdAt' | 'updatedAt'>) => Exam;
  updateExam: (examId: string, patch: Partial<Exam>) => void;
  deleteExam: (examId: string) => void;
  duplicateExam: (examId: string) => Exam | null;
  startExamAttempt: (examId: string, studentId: string) => Submission;
  saveSubmissionAnswer: (submissionId: string, answer: SubmissionAnswer, tabSwitchCount?: number) => void;
  submitExamAttempt: (submissionId: string, durationSeconds: number) => Submission | null;
  gradeSubmission: (
    submissionId: string,
    graderId: string,
    gradedAnswers: SubmissionAnswer[],
    publishResult: boolean,
  ) => void;
  markNotificationRead: (notificationId: string) => void;
  markNotificationUnread: (notificationId: string) => void;
  markAllNotificationsRead: (userId: string) => void;
  dismissNotification: (notificationId: string) => void;
  clearAllNotifications: (userId: string) => void;
  updateSettings: (patch: Partial<SystemSettings>, actorId: string) => void;
  hydrateFromServer: (
    payload: Omit<Partial<InitialStoreData>, 'settings'> & { settings?: SystemSettings | null },
    serverSyncedAt?: string,
    isAuthoritativeSnapshot?: boolean,
  ) => void;
}

const initialState = loadInitialAppState();

export const useAppStore = create<AppStore>((set, get) => ({
  ...initialState,

  addActivityLog: (userId, action, targetType, targetId, details) => {
    const newLog: ActivityLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId,
      action,
      targetType,
      targetId,
      details,
      createdAt: new Date().toISOString(),
    };
    set((state) => {
      const nextDomain = extractDomain(state);
      const nextLogs = [newLog, ...state.activityLogs];
      persistState({ ...nextDomain, activityLogs: nextLogs });
      return { activityLogs: nextLogs };
    });
  },

  addUser: (userInput) => {
    const now = new Date().toISOString();
    const created: User = {
      ...normalizeUserFields(userInput),
      id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: now,
      updatedAt: now,
    };
    set((state) => {
      const nextUsers = [created, ...state.users];
      persistUsers(nextUsers);
      return { users: nextUsers };
    });
    return created;
  },

  updateUser: (userId, patch) => {
    const cleanPatch = normalizeUserFields(patch);
    set((state) => {
      const nextUsers = state.users.map((u) =>
        u.id === userId ? { ...u, ...cleanPatch, updatedAt: new Date().toISOString() } : u,
      );
      persistUsers(nextUsers);
      return { users: nextUsers };
    });
  },

  addCategory: (catInput) => {
    const created: Category = {
      ...catInput,
      name: normalizeText(catInput.name),
      description: normalizeText(catInput.description),
      id: `cat-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    set((state) => {
      const next: PersistedDomainState = {
        ...extractDomain(state),
        categories: [...state.categories, created],
      };
      persistState(next);
      return next;
    });
    return created;
  },

  updateCategory: (categoryId, patch) => {
    const cleanPatch = {
      ...patch,
      ...(patch.name !== undefined ? { name: normalizeText(patch.name) } : {}),
      ...(patch.description !== undefined ? { description: normalizeText(patch.description) } : {}),
    };
    set((state) => {
      const next: PersistedDomainState = {
        ...extractDomain(state),
        categories: state.categories.map((c) => (c.id === categoryId ? { ...c, ...cleanPatch } : c)),
      };
      persistState(next);
      return next;
    });
  },

  deleteCategory: (categoryId) => {
    set((state) => {
      const next: PersistedDomainState = {
        ...extractDomain(state),
        categories: state.categories.filter((c) => c.id !== categoryId),
      };
      persistState(next);
      return next;
    });
  },

  addCourse: (courseInput) => {
    const now = new Date().toISOString();
    const created: Course = {
      ...courseInput,
      code: normalizeCode(courseInput.code),
      name: normalizeText(courseInput.name),
      description: normalizeText(courseInput.description),
      id: `crs-${Date.now()}`,
      createdAt: now,
      updatedAt: now,
    };
    set((state) => {
      const next: PersistedDomainState = {
        ...extractDomain(state),
        courses: [...state.courses, created],
      };
      persistState(next);
      return next;
    });
    return created;
  },

  updateCourse: (courseId, patch) => {
    const cleanPatch = {
      ...patch,
      ...(patch.code !== undefined ? { code: normalizeCode(patch.code) } : {}),
      ...(patch.name !== undefined ? { name: normalizeText(patch.name) } : {}),
      ...(patch.description !== undefined ? { description: normalizeText(patch.description) } : {}),
    };
    set((state) => {
      const next: PersistedDomainState = {
        ...extractDomain(state),
        courses: state.courses.map((c) =>
          c.id === courseId ? { ...c, ...cleanPatch, updatedAt: new Date().toISOString() } : c,
        ),
      };
      persistState(next);
      return next;
    });
  },

  deleteCourse: (courseId) => {
    set((state) => {
      const next: PersistedDomainState = {
        ...extractDomain(state),
        courses: state.courses.filter((c) => c.id !== courseId),
      };
      persistState(next);
      return next;
    });
  },

  addQuestion: (qInput) => {
    const now = new Date().toISOString();
    const created: Question = {
      ...qInput,
      id: `qst-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      createdAt: now,
      updatedAt: now,
    };
    set((state) => {
      const next: PersistedDomainState = {
        ...extractDomain(state),
        questions: [created, ...state.questions],
      };
      persistState(next);
      return next;
    });
    return created;
  },

  updateQuestion: (questionId, patch) => {
    set((state) => {
      const next: PersistedDomainState = {
        ...extractDomain(state),
        questions: state.questions.map((q) =>
          q.id === questionId ? { ...q, ...patch, updatedAt: new Date().toISOString() } : q,
        ),
      };
      persistState(next);
      return next;
    });
  },

  deleteQuestion: (questionId) => {
    set((state) => {
      const next: PersistedDomainState = {
        ...extractDomain(state),
        questions: state.questions.filter((q) => q.id !== questionId),
      };
      persistState(next);
      return next;
    });
  },

  addExam: (examInput) => {
    const now = new Date().toISOString();
    const created: Exam = {
      ...examInput,
      id: `exm-${Date.now()}`,
      createdAt: now,
      updatedAt: now,
    };
    const newNotifications: Notification[] =
      created.status === 'published'
        ? created.assignedStudentIds.map((studentId) => ({
            id: `ntf-${Date.now()}-${studentId}`,
            userId: studentId,
            type: 'new_exam',
            title: created.title,
            message: created.description,
            relatedExamId: created.id,
            relatedSubmissionId: null,
            isRead: false,
            createdAt: now,
          }))
        : [];
    set((state) => {
      const next: PersistedDomainState = {
        ...extractDomain(state),
        exams: [created, ...state.exams],
        notifications: [...newNotifications, ...state.notifications],
      };
      persistState(next);
      return next;
    });
    return created;
  },

  updateExam: (examId, patch) => {
    set((state) => {
      const next: PersistedDomainState = {
        ...extractDomain(state),
        exams: state.exams.map((e) =>
          e.id === examId ? { ...e, ...patch, updatedAt: new Date().toISOString() } : e,
        ),
      };
      persistState(next);
      return next;
    });
  },

  deleteExam: (examId) => {
    set((state) => {
      const next: PersistedDomainState = {
        ...extractDomain(state),
        exams: state.exams.filter((e) => e.id !== examId),
      };
      persistState(next);
      return next;
    });
  },

  duplicateExam: (examId) => {
    const target = get().exams.find((e) => e.id === examId);
    if (!target) return null;
    const now = new Date().toISOString();
    const copy: Exam = {
      ...target,
      id: `exm-${Date.now()}`,
      title: `${target.title} (2)`,
      status: 'draft',
      createdAt: now,
      updatedAt: now,
    };
    set((state) => {
      const next: PersistedDomainState = {
        ...extractDomain(state),
        exams: [copy, ...state.exams],
      };
      persistState(next);
      return next;
    });
    return copy;
  },

  startExamAttempt: (examId, studentId) => {
    const state = get();
    const existingInProgress = state.submissions.find(
      (s) => s.examId === examId && s.studentId === studentId && s.status === 'in_progress',
    );
    if (existingInProgress) return existingInProgress;

    const exam = state.exams.find((e) => e.id === examId);
    const attemptCount = state.submissions.filter(
      (s) => s.examId === examId && s.studentId === studentId,
    ).length;

    const questionIds = exam?.questionIds ?? [];
    const answers: SubmissionAnswer[] = questionIds.map((qid) => ({
      questionId: qid,
      selectedOptionIds: [],
      textAnswer: '',
      flagged: false,
      awardedPoints: null,
      teacherComment: '',
      isGraded: false,
    }));

    const created: Submission = {
      id: `sub-${Date.now()}`,
      examId,
      studentId,
      attemptNumber: attemptCount + 1,
      status: 'in_progress',
      answers,
      totalScore: null,
      maxScore: exam?.totalPoints ?? 0,
      percentage: null,
      passed: null,
      startedAt: new Date().toISOString(),
      submittedAt: null,
      gradedAt: null,
      gradedBy: null,
      durationSeconds: 0,
      tabSwitchCount: 0,
      resultPublished: false,
    };

    set((curr) => {
      const next: PersistedDomainState = {
        ...extractDomain(curr),
        submissions: [created, ...curr.submissions],
      };
      persistState(next);
      return next;
    });
    return created;
  },

  saveSubmissionAnswer: (submissionId, answer, tabSwitchCount) => {
    set((state) => {
      const next: PersistedDomainState = {
        ...extractDomain(state),
        submissions: state.submissions.map((sub) => {
          if (sub.id !== submissionId) return sub;
          const updatedAnswers = sub.answers.some((a) => a.questionId === answer.questionId)
            ? sub.answers.map((a) => (a.questionId === answer.questionId ? answer : a))
            : [...sub.answers, answer];
          return {
            ...sub,
            answers: updatedAnswers,
            tabSwitchCount: tabSwitchCount ?? sub.tabSwitchCount,
          };
        }),
      };
      persistState(next);
      return next;
    });
  },

  submitExamAttempt: (submissionId, durationSeconds) => {
    const state = get();
    const submission = state.submissions.find((s) => s.id === submissionId);
    if (!submission || submission.status !== 'in_progress') return submission ?? null;

    const exam = state.exams.find((e) => e.id === submission.examId);
    const questionMap = new Map(state.questions.map((q) => [q.id, q]));

    let requiresManual = false;
    let totalScore = 0;

    const evaluatedAnswers: SubmissionAnswer[] = submission.answers.map((ans) => {
      const q = questionMap.get(ans.questionId);
      if (!q) return ans;

      if (q.type === 'essay' || q.type === 'short_answer') {
        requiresManual = true;
        return { ...ans, isGraded: false, awardedPoints: null };
      }

      let isCorrect = false;
      if (q.type === 'multiple_choice' || q.type === 'true_false') {
        isCorrect =
          ans.selectedOptionIds.length === 1 && ans.selectedOptionIds[0] === q.correctAnswers[0];
      } else if (q.type === 'multiple_select') {
        const sortedUser = [...ans.selectedOptionIds].sort();
        const sortedKey = [...q.correctAnswers].sort();
        isCorrect =
          sortedUser.length === sortedKey.length &&
          sortedUser.every((val, idx) => val === sortedKey[idx]);
      } else if (q.type === 'fill_in_blank') {
        const userTxt = ans.textAnswer.trim().toLowerCase();
        isCorrect = q.correctAnswers.some((k) => k.trim().toLowerCase() === userTxt);
      }

      const awarded = isCorrect ? q.points : 0;
      totalScore += awarded;
      return { ...ans, isGraded: true, awardedPoints: awarded };
    });

    const now = new Date().toISOString();
    const maxScore = exam?.totalPoints ?? submission.maxScore;
    const pct = maxScore > 0 ? Math.round((totalScore / maxScore) * 1000) / 10 : 0;
    const passed = pct >= (exam?.passingPercentage ?? 60);

    const updatedSub: Submission = {
      ...submission,
      status: requiresManual ? 'submitted' : 'graded',
      answers: evaluatedAnswers,
      totalScore: requiresManual ? null : totalScore,
      maxScore,
      percentage: requiresManual ? null : pct,
      passed: requiresManual ? null : passed,
      submittedAt: now,
      gradedAt: requiresManual ? null : now,
      gradedBy: requiresManual ? null : exam?.teacherId ?? null,
      durationSeconds,
      resultPublished: !requiresManual,
    };

    const notif: Notification = {
      id: `ntf-${Date.now()}`,
      userId: submission.studentId,
      type: 'exam_submitted',
      title: exam?.title ?? '',
      message: exam?.title ?? '',
      relatedExamId: submission.examId,
      relatedSubmissionId: submission.id,
      isRead: false,
      createdAt: now,
    };

    set((curr) => {
      const next: PersistedDomainState = {
        ...extractDomain(curr),
        submissions: curr.submissions.map((s) => (s.id === submissionId ? updatedSub : s)),
        notifications: [notif, ...curr.notifications],
      };
      persistState(next);
      return next;
    });

    return updatedSub;
  },

  gradeSubmission: (submissionId, graderId, gradedAnswers, publishResult) => {
    const state = get();
    const submission = state.submissions.find((s) => s.id === submissionId);
    if (!submission) return;
    const exam = state.exams.find((e) => e.id === submission.examId);
    const totalScore = gradedAnswers.reduce((acc, a) => acc + (a.awardedPoints ?? 0), 0);
    const maxScore = exam?.totalPoints ?? submission.maxScore;
    const pct = maxScore > 0 ? Math.round((totalScore / maxScore) * 1000) / 10 : 0;
    const passed = pct >= (exam?.passingPercentage ?? 60);
    const now = new Date().toISOString();

    const updatedSub: Submission = {
      ...submission,
      status: 'graded',
      answers: gradedAnswers,
      totalScore,
      percentage: pct,
      passed,
      gradedAt: now,
      gradedBy: graderId,
      resultPublished: publishResult,
    };

    const notificationsToAdd: Notification[] = publishResult
      ? [
          {
            id: `ntf-${Date.now()}`,
            userId: submission.studentId,
            type: 'result_published',
            title: exam?.title ?? '',
            message: `${totalScore}/${maxScore}`,
            relatedExamId: submission.examId,
            relatedSubmissionId: submission.id,
            isRead: false,
            createdAt: now,
          },
        ]
      : [];

    set((curr) => {
      const next: PersistedDomainState = {
        ...extractDomain(curr),
        submissions: curr.submissions.map((s) => (s.id === submissionId ? updatedSub : s)),
        notifications: [...notificationsToAdd, ...curr.notifications],
      };
      persistState(next);
      return next;
    });
  },

  markNotificationRead: (notificationId) => {
    markLocalMutation(notificationId);
    set((state) => {
      const target = state.notifications.find((n) => n.id === notificationId);
      const next: PersistedDomainState = {
        ...extractDomain(state),
        notifications: state.notifications.map((n) =>
          n.id === notificationId ? { ...n, isRead: true } : n,
        ),
      };
      persistState(next, false);
      callBatchNotificationsEndpoint(target?.userId ?? '', 'mark_read', [notificationId]);
      return next;
    });
  },

  markNotificationUnread: (notificationId) => {
    markLocalMutation(notificationId);
    set((state) => {
      const target = state.notifications.find((n) => n.id === notificationId);
      const next: PersistedDomainState = {
        ...extractDomain(state),
        notifications: state.notifications.map((n) =>
          n.id === notificationId ? { ...n, isRead: false } : n,
        ),
      };
      persistState(next, false);
      callBatchNotificationsEndpoint(target?.userId ?? '', 'mark_unread', [notificationId]);
      return next;
    });
  },

  markAllNotificationsRead: (userId) => {
    set((state) => {
      const affectedIds = state.notifications
        .filter((n) => n.userId === userId && !n.isRead)
        .map((n) => n.id);
      affectedIds.forEach(markLocalMutation);
      const next: PersistedDomainState = {
        ...extractDomain(state),
        notifications: state.notifications.map((n) =>
          n.userId === userId ? { ...n, isRead: true } : n,
        ),
      };
      persistState(next, false);
      callBatchNotificationsEndpoint(userId, 'mark_all_read', affectedIds);
      return next;
    });
  },

  dismissNotification: (notificationId) => {
    markLocalTombstone([notificationId]);
    set((state) => {
      const target = state.notifications.find((n) => n.id === notificationId);
      const next: PersistedDomainState = {
        ...extractDomain(state),
        notifications: state.notifications.filter((n) => n.id !== notificationId),
      };
      persistState(next, false);
      callBatchNotificationsEndpoint(target?.userId ?? '', 'dismiss', [notificationId]);
      return next;
    });
  },

  clearAllNotifications: (userId) => {
    set((state) => {
      const removedIds = state.notifications
        .filter((n) => n.userId === userId)
        .map((n) => n.id);
      markLocalTombstone(removedIds);
      const next: PersistedDomainState = {
        ...extractDomain(state),
        notifications: state.notifications.filter((n) => n.userId !== userId),
      };
      persistState(next, false);
      callBatchNotificationsEndpoint(userId, 'clear_all', removedIds);
      return next;
    });
  },

  updateSettings: (patch, actorId) => {
    set((state) => {
      const nextSettings = { ...state.settings, ...patch };
      const log: ActivityLog = {
        id: `log-${Date.now()}`,
        userId: actorId,
        action: 'settings',
        targetType: 'settings',
        targetId: 'system',
        details: nextSettings.systemOwner,
        createdAt: new Date().toISOString(),
      };
      const next: PersistedDomainState = {
        ...extractDomain(state),
        settings: nextSettings,
        activityLogs: [log, ...state.activityLogs],
      };
      persistState(next);
      return next;
    });
  },

  hydrateFromServer: (payload, _serverSyncedAt, isAuthoritativeSnapshot = false) => {
    set((state) => {
      const resolveList = <
        T extends { id: string; updatedAt?: string; createdAt?: string; deletedAt?: string | null },
      >(
        localList: T[],
        serverList: T[] | undefined,
        primaryTsKey: keyof T = 'updatedAt',
        fallbackTsKey: keyof T = 'createdAt',
      ): T[] => {
        if (!serverList) return localList;
        if (isAuthoritativeSnapshot && serverList.length === 0) {
          return [];
        }
        return mergeByIdAndTimestamp(localList, serverList, primaryTsKey, fallbackTsKey);
      };

      const nextUsers = resolveList(state.users, payload.users);
      const nextDomain: PersistedDomainState = {
        categories: resolveList(state.categories, payload.categories),
        courses: resolveList(state.courses, payload.courses),
        questions: resolveList(state.questions, payload.questions),
        exams: resolveList(state.exams, payload.exams),
        submissions: resolveList(state.submissions, payload.submissions, 'submittedAt', 'startedAt'),
        notifications: resolveList(state.notifications, payload.notifications),
        activityLogs: resolveList(state.activityLogs, payload.activityLogs),
        settings: payload.settings ?? state.settings,
      };
      persistUsers(nextUsers, false);
      persistState(nextDomain, false);
      return {
        users: nextUsers,
        ...nextDomain,
      };
    });
  },
}));

function mergeByIdAndTimestamp<T extends { id: string; updatedAt?: string; createdAt?: string; deletedAt?: string | null }>(
  localItems: T[],
  serverItems: T[],
  primaryTsKey: keyof T = 'updatedAt',
  fallbackTsKey: keyof T = 'createdAt',
): T[] {
  const now = Date.now();
  const lastSyncIso = getLastServerSyncIso();
  const merged = new Map<string, T>();
  const serverIds = new Set(serverItems.map((s) => s.id));

  const getTs = (item: T): string => {
    const localMut = localMutationTs.get(item.id);
    const baseTs = String(item[primaryTsKey] ?? item[fallbackTsKey] ?? item.updatedAt ?? item.createdAt ?? '');
    if (localMut && localMut > baseTs) return localMut;
    return baseTs;
  };

  for (const item of localItems) {
    const tombAt = localTombstones.get(item.id);
    if (tombAt && now - tombAt < TOMBSTONE_TTL_MS) {
      continue;
    }
    const itemTs = getTs(item);
    // If missing from authoritative server snapshot and wasn't created after last sync, remove locally
    if (!serverIds.has(item.id) && lastSyncIso && itemTs <= lastSyncIso) {
      continue;
    }
    merged.set(item.id, item);
  }

  for (const srv of serverItems) {
    const tombAt = localTombstones.get(srv.id);
    if (tombAt && now - tombAt < TOMBSTONE_TTL_MS) {
      continue;
    }
    if (srv.deletedAt) {
      merged.delete(srv.id);
      continue;
    }
    const loc = merged.get(srv.id);
    const srvTs = String(srv[primaryTsKey] ?? srv[fallbackTsKey] ?? srv.updatedAt ?? srv.createdAt ?? '');
    if (!loc || srvTs > getTs(loc)) {
      merged.set(srv.id, srv);
    }
  }

  return Array.from(merged.values()).filter((item) => !item.deletedAt);
}

registerHydrateHandler((data, serverSyncedAt, isAuthoritativeSnapshot) => {
  useAppStore.getState().hydrateFromServer(data, serverSyncedAt, isAuthoritativeSnapshot);
});

function extractDomain(state: AppStore): PersistedDomainState {
  return {
    categories: state.categories,
    courses: state.courses,
    questions: state.questions,
    exams: state.exams,
    submissions: state.submissions,
    notifications: state.notifications,
    activityLogs: state.activityLogs,
    settings: state.settings,
  };
}
