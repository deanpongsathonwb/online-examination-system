import uiJson from '../constants/ui.json';
import usersSeed from '../seed/users.json';
import categoriesSeed from '../seed/categories.json';
import coursesSeed from '../seed/courses.json';
import questionsSeed from '../seed/questions.json';
import examsSeed from '../seed/exams.json';
import submissionsSeed from '../seed/submissions.json';
import notificationsSeed from '../seed/notifications.json';
import activityLogsSeed from '../seed/activityLogs.json';
import settingsSeed from '../seed/settings.json';
import imagesSeed from '../seed/images.json';

export function getLocalFallbackConstants(): unknown {
  return uiJson;
}

export function getLocalFallbackSeed(): Record<string, unknown> {
  return {
    users: usersSeed,
    categories: categoriesSeed,
    courses: coursesSeed,
    questions: questionsSeed,
    exams: examsSeed,
    submissions: submissionsSeed,
    notifications: notificationsSeed,
    activityLogs: activityLogsSeed,
    settings: settingsSeed,
    images: imagesSeed,
  };
}
