/**
 * 06. Code.gs
 * Web App entry point, template includes, dual-database auto-detection,
 * System Database operational APIs, and Reporting Database batch synchronization.
 */

function doGet(e) {
  if (e && e.parameter && e.parameter.preview === 'notification') {
    var previewOutput = renderAuthNotificationPreviewPage_(e);
    if (previewOutput) {
      return previewOutput;
    }
  }
  if (e && e.parameter && e.parameter.preview === 'exam_notification') {
    var examPreviewOutput = renderExamNotificationPreviewPage_(e);
    if (examPreviewOutput) {
      return examPreviewOutput;
    }
  }

  try {
    var svcUrl = ScriptApp.getService().getUrl() || '';
    if (svcUrl) {
      PropertiesService.getScriptProperties().setProperty('WEB_APP_URL', svcUrl);
    }
  } catch (urlErr) {}

  var template = HtmlService.createTemplateFromFile('17. Index');
  template.setupStatusJson = JSON.stringify(getSetupStatus_());
  return template
    .evaluate()
    .setTitle('ระบบข้อสอบออนไลน์')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function renderExamNotificationPreviewPage_(e) {
  try {
    var serviceUrl = ScriptApp.getService().getUrl() || '';
    var isDevMode = /\/dev$/i.test(serviceUrl);
    var activeEmail = (Session.getActiveUser().getEmail() || '').trim().toLowerCase();
    var effectiveEmail = (Session.getEffectiveUser().getEmail() || '').trim().toLowerCase();
    if (!isDevMode || !activeEmail || activeEmail !== effectiveEmail) {
      return null;
    }

    var typeParam = (e && e.parameter && e.parameter.type) ? String(e.parameter.type) : 'exam_opened';
    var validTypes = {
      new_exam: true,
      exam_opened: true,
      exam_submitted: true,
      result_published: true,
      exam_updated: true,
    };
    var allowedType = validTypes[typeParam] ? typeParam : 'exam_opened';

    var sampleMessages = {
      new_exam: 'รายวิชา CS101 โครงสร้างข้อมูลและอัลกอริทึม ได้เพิ่มข้อสอบกลางภาคชุดใหม่สำหรับคุณแล้ว',
      exam_opened: 'แบบทดสอบกลางภาค CS101 เปิดให้เข้าทำแล้ว กรุณาเข้าสอบภายในเวลาที่กำหนด',
      exam_submitted: 'นายสมชาย ใจดี ได้ส่งคำตอบแบบทดสอบกลางภาค CS101 เรียบร้อยแล้ว',
      result_published: 'ผลคะแนนแบบทดสอบกลางภาค CS101 ของคุณประกาศแล้ว (85/100 คะแนน - ผ่าน)',
      exam_updated: 'มีการปรับปรุงกำหนดเวลาปิดรับคำตอบของแบบทดสอบกลางภาค CS101',
    };

    var rendered = buildExamNotificationTemplate_({
      type: allowedType,
      recipientName: activeEmail,
      message: sampleMessages[allowedType],
      actionUrl: serviceUrl,
      isPreviewMode: true,
      previewBaseUrl: serviceUrl,
    });

    return HtmlService.createHtmlOutput(rendered.htmlBody)
      .setTitle(rendered.subject)
      .addMetaTag('viewport', 'width=device-width, initial-scale=1.0')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  } catch (err) {
    Logger.log('[renderExamNotificationPreviewPage_] Warning: ' + err);
    return null;
  }
}

function renderAuthNotificationPreviewPage_(e) {
  try {
    var serviceUrl = ScriptApp.getService().getUrl() || '';
    var isDevMode = /\/dev$/i.test(serviceUrl);
    var activeEmail = (Session.getActiveUser().getEmail() || '').trim().toLowerCase();
    var effectiveEmail = (Session.getEffectiveUser().getEmail() || '').trim().toLowerCase();
    if (!isDevMode || !activeEmail || activeEmail !== effectiveEmail) {
      return null;
    }

    var typeParam = (e && e.parameter && e.parameter.type) ? String(e.parameter.type) : 'password_reset';
    var allowedType =
      typeParam === 'auth_activation' || typeParam === 'diagnostic_test'
        ? typeParam
        : 'password_reset';

    var rendered = buildAuthNotificationTemplate_({
      type: allowedType,
      recipientName: activeEmail,
      actionUrl: serviceUrl + '#/forgot-password?token=preview-sample-token',
      expiresText: allowedType === 'auth_activation' ? '24 ชั่วโมง' : '1 ชั่วโมง',
      isPreviewMode: true,
    });

    return HtmlService.createHtmlOutput(rendered.htmlBody)
      .setTitle(rendered.subject)
      .addMetaTag('viewport', 'width=device-width, initial-scale=1.0')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  } catch (err) {
    Logger.log('[renderAuthNotificationPreviewPage_] Warning: ' + err);
    return null;
  }
}

function getSetupStatus_() {
  try {
    var props = PropertiesService.getScriptProperties();
    var locked = props.getProperty('PRIMARY_BOOTSTRAP_LOCKED') === 'true';
    var primaryId = props.getProperty('PRIMARY_ACCOUNT_ID') || '';
    if (locked || primaryId) {
      return { needsSetup: false, primaryBootstrapLocked: true };
    }
    var ss = resolveSystemDatabase_();
    if (!ss) {
      return { needsSetup: false, primaryBootstrapLocked: false };
    }
    var users = readUsersFromSheet_(ss);
    var hasActiveAdmin = users.some(function (u) {
      return u.role === 'admin' && u.status === 'active';
    });
    return {
      needsSetup: !hasActiveAdmin,
      primaryBootstrapLocked: false,
    };
  } catch (err) {
    Logger.log('[getSetupStatus_] Warning: ' + err);
    return { needsSetup: false, primaryBootstrapLocked: false };
  }
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function includeMinified(filename) {
  var raw = HtmlService.createHtmlOutputFromFile(filename).getContent();
  return JSON.stringify(JSON.parse(raw));
}

function getSeedData() {
  var raw = HtmlService.createHtmlOutputFromFile('03. Seeds').getContent();
  return JSON.stringify(JSON.parse(raw));
}

/**
 * Fetch operational application data exclusively from System Database.
 * Auto-detects SYSTEM_DATABASE_ID if missing and serializes all Date values.
 */
function computeLiveDatabaseFingerprint_(ss) {
  var props = PropertiesService.getScriptProperties();
  var dataRevision = props.getProperty('DATA_REVISION') || '0';
  var locked = props.getProperty('PRIMARY_BOOTSTRAP_LOCKED') || 'false';
  var primaryId = props.getProperty('PRIMARY_ACCOUNT_ID') || '';
  var sheetNames = [
    'Users',
    'Categories',
    'Courses',
    'Questions',
    'Exams',
    'Submissions',
    'Notifications',
    'ActivityLogs',
    'Settings',
    'FileMetadata',
    'Sessions',
  ];
  var parts = [dataRevision, locked, primaryId];
  for (var i = 0; i < sheetNames.length; i++) {
    var sh = ss.getSheetByName(sheetNames[i]);
    if (!sh) {
      parts.push(sheetNames[i] + ':missing');
      continue;
    }
    var lastRow = sh.getLastRow();
    var lastCol = sh.getLastColumn();
    if (lastRow <= 1 || lastCol === 0) {
      parts.push(sheetNames[i] + ':0');
    } else {
      var vals = sh.getRange(1, 1, lastRow, lastCol).getValues();
      parts.push(sheetNames[i] + ':' + lastRow + ':' + JSON.stringify(vals));
    }
  }
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, parts.join('|'));
  return bytesToHex_(digest);
}

function getSyncStatus(activeSessionId, clientFingerprint) {
  try {
    var ss = resolveSystemDatabase_();
    var setupStatus = getSetupStatus_();
    if (!ss) {
      return {
        ok: true,
        hasData: false,
        changed: false,
        fingerprint: '',
        dataRevision: '0',
        sessionValid: true,
        setupStatus: setupStatus,
      };
    }

    // Rate-limited Drive trash/restore detection (at most once per 10 seconds)
    try {
      var cache = CacheService.getScriptCache();
      if (!cache.get('drive_reconcile_ts')) {
        cache.put('drive_reconcile_ts', String(Date.now()), 10);
        reconcileDriveFileTombstones_(ss);
      }
    } catch (driveErr) {
      Logger.log('[getSyncStatus] Drive reconcile warning: ' + driveErr);
    }

    var fingerprint = computeLiveDatabaseFingerprint_(ss);
    var dataRevision = PropertiesService.getScriptProperties().getProperty('DATA_REVISION') || '0';
    var users = readUsersFromSheet_(ss);
    var sessionValid = validateActiveSession_(ss, users, activeSessionId);
    var changed = !clientFingerprint || clientFingerprint !== fingerprint;

    return {
      ok: true,
      hasData: true,
      changed: changed,
      fingerprint: fingerprint,
      dataRevision: dataRevision,
      sessionValid: sessionValid,
      setupStatus: setupStatus,
    };
  } catch (err) {
    Logger.log('[getSyncStatus] Error: ' + err);
    return {
      ok: false,
      changed: false,
      error: err && err.message ? err.message : String(err),
    };
  }
}

function resolveAuthenticatedSessionActor_(ss, users, activeSessionId) {
  if (!activeSessionId) return null;
  var sessRows = readSheetValues_(ss, 'Sessions');
  if (!sessRows.length) return null;
  var nowIso = new Date().toISOString();
  var cleanSid = normId_(activeSessionId);
  for (var i = sessRows.length - 1; i >= 0; i--) {
    if (serializeStr_(sessRows[i][0]) === cleanSid) {
      var uid = serializeStr_(sessRows[i][1]);
      var st = serializeStr_(sessRows[i][2]);
      var exp = serializeStr_(sessRows[i][4]);
      if (st !== 'active' || (exp && exp <= nowIso)) {
        return null;
      }
      for (var u = 0; u < users.length; u++) {
        if (users[u].id === uid && users[u].status === 'active') {
          return { userId: uid, role: users[u].role || 'student', user: users[u] };
        }
      }
      return null;
    }
  }
  return null;
}

function purgeExpiredSecurityRecords_(ss, nowIso) {
  try {
    var cache = CacheService.getScriptCache();
    if (cache.get('retention_purge_ts')) return;
    cache.put('retention_purge_ts', String(Date.now()), 3600);

    var sessCutoffIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    var sessRows = readSheetValues_(ss, 'Sessions');
    if (sessRows.length > 0) {
      var keptSess = [];
      for (var i = 0; i < sessRows.length; i++) {
        var st = serializeStr_(sessRows[i][2]);
        var exp = serializeStr_(sessRows[i][4]);
        var revAt = serializeStr_(sessRows[i][5]);
        var isOldInactive =
          st !== 'active' &&
          ((revAt && revAt < sessCutoffIso) || (exp && exp < sessCutoffIso));
        if (!isOldInactive) keptSess.push(sessRows[i]);
      }
      if (keptSess.length !== sessRows.length) {
        replaceSheetData_(ss, 'Sessions', keptSess);
      }
    }

    var tokCutoffIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    var tCols = readAuthTokensHeadersMap_(ss);
    var tRows = readSheetValues_(ss, 'AuthTokens');
    if (tRows.length > 0 && tCols.expiresAt !== -1) {
      var keptTok = [];
      for (var t = 0; t < tRows.length; t++) {
        var tUsed = tCols.usedAt !== -1 ? serializeStr_(tRows[t][tCols.usedAt]) : '';
        var tExp = serializeStr_(tRows[t][tCols.expiresAt]);
        var isExpiredOrOldUsed = (tExp && tExp < tokCutoffIso) || (tUsed && tUsed < tokCutoffIso);
        if (!isExpiredOrOldUsed) keptTok.push(tRows[t]);
      }
      if (keptTok.length !== tRows.length) {
        replaceSheetData_(ss, 'AuthTokens', keptTok);
      }
    }
  } catch (purgeErr) {
    Logger.log('[purgeExpiredSecurityRecords_] Warning: ' + purgeErr);
  }
}

function getInitialData(activeSessionId) {
  try {
    var ss = resolveSystemDatabase_();
    if (!ss) {
      return {
        ok: true,
        hasData: false,
        sessionValid: true,
        fingerprint: '',
        dataRevision: '0',
        syncedAt: new Date().toISOString(),
        data: null,
      };
    }

    // Self-healing integrity verification before reading data (zero write overhead when clean)
    verifyAndHealIntegrityRegistries_(ss);
    verifyAndHealTransactionalInvariants_(ss);
    purgeExpiredSecurityRecords_(ss, new Date().toISOString());

    var mediaSync = reconcileDriveFileTombstones_(ss);
    var users = readUsersFromSheet_(ss);
    var sessionValid = validateActiveSession_(ss, users, activeSessionId);
    var actor = activeSessionId ? resolveAuthenticatedSessionActor_(ss, users, activeSessionId) : null;
    // Read directly from sheets so direct Google Sheets edits are never masked by CacheService
    var categories = readCategoriesFromSheet_(ss);
    var courses = readCoursesFromSheet_(ss);
    var courseCategoryMap = {};
    for (var c = 0; c < courses.length; c++) {
      courseCategoryMap[courses[c].id] = courses[c].categoryId;
    }
    var questions = readQuestionsFromSheet_(ss, courseCategoryMap);
    var exams = readExamsFromSheet_(ss);
    var submissions = readSubmissionsFromSheet_(ss);
    var notifications = readNotificationsFromSheet_(ss);
    var activityLogs = readActivityLogsFromSheet_(ss);
    var settings = readSettingsFromSheet_(ss);
    var fingerprint = computeLiveDatabaseFingerprint_(ss);
    var dataRevision = PropertiesService.getScriptProperties().getProperty('DATA_REVISION') || '0';

    var hasData =
      users.length > 0 ||
      categories.length > 0 ||
      courses.length > 0 ||
      questions.length > 0 ||
      exams.length > 0 ||
      submissions.length > 0 ||
      notifications.length > 0 ||
      activityLogs.length > 0 ||
      settings !== null;

    // PDPA Role-Scoped Data Minimization
    var scopedUsers = users;
    var scopedQuestions = questions;
    var scopedExams = exams;
    var scopedSubmissions = submissions;
    var scopedNotifications = notifications;
    var scopedLogs = activityLogs;

    if (!actor) {
      // Unauthenticated visitor: zero PII, zero questions/submissions/logs
      scopedUsers = [];
      scopedQuestions = [];
      scopedExams = [];
      scopedSubmissions = [];
      scopedNotifications = [];
      scopedLogs = [];
    } else if (actor.role === 'student') {
      scopedUsers = users
        .filter(function (u) {
          return u.id === actor.userId || u.role === 'teacher' || u.role === 'admin';
        })
        .map(function (u) {
          if (u.id === actor.userId) return u;
          return {
            id: u.id,
            username: '',
            email: '',
            phone: '',
            password: '',
            fullName: u.fullName,
            role: u.role,
            status: u.status,
            avatarId: u.avatarId,
            avatarDataUrl: u.avatarDataUrl,
            mustChangePassword: false,
            createdAt: u.createdAt,
            updatedAt: u.updatedAt,
          };
        });
      scopedSubmissions = submissions.filter(function (s) {
        return s.studentId === actor.userId;
      });
      scopedNotifications = notifications.filter(function (n) {
        return n.userId === actor.userId;
      });
      scopedLogs = [];

      var gradedShowAnswersExamMap = {};
      for (var si = 0; si < scopedSubmissions.length; si++) {
        var sub = scopedSubmissions[si];
        if (sub.status === 'graded') {
          gradedShowAnswersExamMap[sub.examId] = true;
        }
      }
      var showAnswerExamIds = {};
      for (var ei = 0; ei < exams.length; ei++) {
        if (gradedShowAnswersExamMap[exams[ei].id] && exams[ei].showAnswersAfterSubmit) {
          showAnswerExamIds[exams[ei].id] = true;
        }
      }
      scopedQuestions = questions.map(function (q) {
        var canSeeAnswers = exams.some(function (ex) {
          return showAnswerExamIds[ex.id] && Array.isArray(ex.questionIds) && ex.questionIds.indexOf(q.id) !== -1;
        });
        if (canSeeAnswers) return q;
        return {
          id: q.id,
          courseId: q.courseId,
          categoryId: q.categoryId,
          teacherId: q.teacherId,
          type: q.type,
          difficulty: q.difficulty,
          prompt: q.prompt,
          options: q.options,
          correctAnswers: [],
          explanation: '',
          points: q.points,
          imageId: q.imageId,
          createdAt: q.createdAt,
          updatedAt: q.updatedAt,
        };
      });
    } else if (actor.role === 'teacher') {
      scopedUsers = users.map(function (u) {
        if (u.id === actor.userId) return u;
        return {
          id: u.id,
          username: u.username,
          email: '',
          phone: '',
          password: '',
          fullName: u.fullName,
          role: u.role,
          status: u.status,
          avatarId: u.avatarId,
          avatarDataUrl: u.avatarDataUrl,
          mustChangePassword: false,
          createdAt: u.createdAt,
          updatedAt: u.updatedAt,
        };
      });
      scopedNotifications = notifications.filter(function (n) {
        return n.userId === actor.userId;
      });
      scopedLogs = activityLogs.filter(function (l) {
        return l.actorId === actor.userId;
      });
    }

    return {
      ok: true,
      hasData: hasData,
      sessionValid: sessionValid,
      fingerprint: fingerprint,
      dataRevision: dataRevision,
      syncedAt: new Date().toISOString(),
      mediaSync: mediaSync,
      data: {
        users: scopedUsers,
        categories: categories,
        courses: courses,
        questions: scopedQuestions,
        exams: scopedExams,
        submissions: scopedSubmissions,
        notifications: scopedNotifications,
        activityLogs: scopedLogs,
        settings: settings,
      },
    };
  } catch (err) {
    Logger.log('[getInitialData] Error: ' + (err && err.stack ? err.stack : err));
    return {
      ok: false,
      hasData: false,
      error: err && err.message ? err.message : String(err),
      syncedAt: new Date().toISOString(),
    };
  }
}

/**
 * Persist frontend mutations to System Database (Primary Single Source of Truth).
 */
function saveAppStatePatch(patch) {
  if (!patch || typeof patch !== 'object') {
    return { ok: false, error: 'Invalid patch payload' };
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { ok: false, error: 'Server busy, please retry' };
  }

  try {
    var ss = resolveSystemDatabase_();
    if (!ss) {
      return { ok: false, error: 'System Database not initialized' };
    }

    var nowIso = new Date().toISOString();
    var props = PropertiesService.getScriptProperties();
    var currentRevision = props.getProperty('DATA_REVISION') || '0';

    // Server-side RBAC enforcement when activeSessionId is supplied
    if (patch.activeSessionId) {
      var authUsers = readUsersFromSheet_(ss);
      var actor = resolveAuthenticatedSessionActor_(ss, authUsers, patch.activeSessionId);
      if (!actor) {
        return { ok: false, errorCode: 'UNAUTHORIZED' };
      }
      if ((patch.settings || Array.isArray(patch.categories) || Array.isArray(patch.courses)) && actor.role !== 'admin') {
        return { ok: false, errorCode: 'FORBIDDEN' };
      }
      if ((Array.isArray(patch.questions) || Array.isArray(patch.exams)) && actor.role !== 'admin' && actor.role !== 'teacher') {
        return { ok: false, errorCode: 'FORBIDDEN' };
      }
      if (Array.isArray(patch.users) && actor.role !== 'admin') {
        // Non-admin users may only update their own profile fields (never role/status)
        patch.users = authUsers.map(function (existingU) {
          if (existingU.id !== actor.userId) return existingU;
          var incomingSelf = null;
          for (var iu = 0; iu < patch.users.length; iu++) {
            if (patch.users[iu] && patch.users[iu].id === actor.userId) {
              incomingSelf = patch.users[iu];
              break;
            }
          }
          if (!incomingSelf) return existingU;
          return {
            id: existingU.id,
            username: existingU.username,
            email: incomingSelf.email !== undefined ? incomingSelf.email : existingU.email,
            phone: incomingSelf.phone !== undefined ? incomingSelf.phone : existingU.phone,
            password: '',
            fullName: incomingSelf.fullName !== undefined ? incomingSelf.fullName : existingU.fullName,
            role: existingU.role,
            status: existingU.status,
            avatarId: incomingSelf.avatarId !== undefined ? incomingSelf.avatarId : existingU.avatarId,
            avatarDataUrl: incomingSelf.avatarDataUrl !== undefined ? incomingSelf.avatarDataUrl : existingU.avatarDataUrl,
            mustChangePassword: existingU.mustChangePassword,
            createdAt: existingU.createdAt,
            updatedAt: nowIso,
          };
        });
      }
      if (Array.isArray(patch.submissions) && actor.role === 'student') {
        var existingSubs = readSubmissionsFromSheet_(ss);
        var ownSubMap = {};
        for (var ps = 0; ps < patch.submissions.length; ps++) {
          var subItem = patch.submissions[ps];
          if (subItem && subItem.studentId === actor.userId) {
            ownSubMap[subItem.id] = subItem;
          }
        }
        var mergedSubs = [];
        for (var es = 0; es < existingSubs.length; es++) {
          var exSub = existingSubs[es];
          if (exSub.studentId === actor.userId && ownSubMap[exSub.id]) {
            mergedSubs.push(ownSubMap[exSub.id]);
            delete ownSubMap[exSub.id];
          } else {
            mergedSubs.push(exSub);
          }
        }
        var remainingOwnIds = Object.keys(ownSubMap);
        for (var rs = 0; rs < remainingOwnIds.length; rs++) {
          mergedSubs.push(ownSubMap[remainingOwnIds[rs]]);
        }
        patch.submissions = mergedSubs;
      }
    }

    // Optimistic locking check when client provides expectedRevision on shared-entity mutations
    if (patch.expectedRevision && String(patch.expectedRevision) !== String(currentRevision)) {
      var hasSharedMutation =
        Array.isArray(patch.exams) ||
        Array.isArray(patch.courses) ||
        Array.isArray(patch.questions) ||
        Boolean(patch.settings);
      if (hasSharedMutation && patch.expectedUpdatedAtMap && typeof patch.expectedUpdatedAtMap === 'object') {
        var conflictFound = false;
        var checkUpdatedMap = patch.expectedUpdatedAtMap;
        var checkList = function (serverItems) {
          for (var si = 0; si < serverItems.length; si++) {
            var sItem = serverItems[si];
            var expTs = checkUpdatedMap[sItem.id];
            if (expTs && sItem.updatedAt && sItem.updatedAt > expTs) {
              conflictFound = true;
              break;
            }
          }
        };
        if (Array.isArray(patch.exams)) checkList(readExamsFromSheet_(ss));
        if (!conflictFound && Array.isArray(patch.courses)) checkList(readCoursesFromSheet_(ss));
        if (!conflictFound && Array.isArray(patch.questions)) checkList(readQuestionsFromSheet_(ss, {}));
        if (conflictFound) {
          return {
            ok: false,
            errorCode: 'CONFLICT',
            latestDataRevision: currentRevision,
          };
        }
      }
    }

    if (Array.isArray(patch.users)) {
      var props = PropertiesService.getScriptProperties();
      var primaryAccountId = props.getProperty('PRIMARY_ACCOUNT_ID') || '';
      var prevHashMap = readUserPasswordHashesMap_(ss);
      var prevUsers = readUsersFromSheet_(ss);
      var prevUserById = {};
      var prevPwdById = {};
      for (var p = 0; p < prevUsers.length; p++) {
        prevUserById[prevUsers[p].id] = prevUsers[p];
        prevPwdById[prevUsers[p].id] = prevHashMap[prevUsers[p].id] || '';
      }

      var usersToWrite = patch.users.map(function (u) {
        var prevUser = prevUserById[u.id];
        var existingHash = prevHashMap[u.id] || '';
        // Protect Primary Account from suspension, demotion, or external password overwrite
        var isPrimary = Boolean(primaryAccountId && u.id === primaryAccountId);
        var safeRole = isPrimary ? 'admin' : u.role;
        var safeStatus = isPrimary ? 'active' : u.status;
        var nextPwd = (!isPrimary && u.password)
          ? (isCodePbkdf2Hash_(u.password) ? u.password : hashCodePasswordPbkdf2_(u.password))
          : existingHash;
        return {
          id: normId_(u.id),
          username: normLower_(u.username),
          email: normLower_(u.email),
          phone: normPhone_(u.phone),
          password: nextPwd,
          fullName: normText_(u.fullName),
          role: safeRole,
          status: safeStatus,
          avatarId: u.avatarId,
          avatarDataUrl: u.avatarDataUrl,
          mustChangePassword: u.mustChangePassword,
          createdAt: u.createdAt,
          updatedAt: u.updatedAt,
        };
      });

      replaceSheetData_(ss, 'Users', mapUsersToRows_(usersToWrite));
      syncUserFileMetadata_(ss, usersToWrite, nowIso);
      updateForcePasswordResetIdsFromUsers_(usersToWrite, prevPwdById);
      saveUserRoleStatusRegistry_(usersToWrite);
      // Immediate session revocation on suspension, inactive status, role change, or admin password reset
      var pwdChangedById = {};
      for (var pi = 0; pi < patch.users.length; pi++) {
        var pu = patch.users[pi];
        if (pu && pu.id && pu.password) {
          pwdChangedById[normId_(pu.id)] = true;
        }
      }
      for (var su = 0; su < usersToWrite.length; su++) {
        var curU = usersToWrite[su];
        var prevU = prevUserById[curU.id];
        if (
          curU &&
          (curU.status === 'suspended' ||
            curU.status === 'inactive' ||
            (prevU && prevU.role !== curU.role) ||
            pwdChangedById[curU.id])
        ) {
          revokeSessionsForUser_(ss, curU.id, nowIso);
        }
      }
    }
    if (Array.isArray(patch.categories)) {
      var normCategories = patch.categories.map(function (c) {
        return {
          id: normId_(c.id),
          name: normText_(c.name),
          description: normText_(c.description),
          createdAt: c.createdAt,
        };
      });
      replaceSheetData_(ss, 'Categories', mapCategoriesToRows_(normCategories));
      invalidateReferenceCache_('ref_categories');
    }
    if (Array.isArray(patch.courses)) {
      var normCourses = patch.courses.map(function (c) {
        return {
          id: normId_(c.id),
          code: normUpper_(c.code),
          name: normText_(c.name),
          description: normText_(c.description),
          categoryId: normId_(c.categoryId),
          teacherId: normId_(c.teacherId),
          createdAt: c.createdAt,
          updatedAt: c.updatedAt,
        };
      });
      replaceSheetData_(ss, 'Courses', mapCoursesToRows_(normCourses));
      invalidateReferenceCache_('ref_courses');
    }
    if (Array.isArray(patch.questions)) {
      replaceSheetData_(ss, 'Questions', mapQuestionsToRows_(patch.questions));
    }
    if (Array.isArray(patch.exams)) {
      replaceSheetData_(ss, 'Exams', mapExamsToRows_(patch.exams));
    }
    if (Array.isArray(patch.submissions)) {
      replaceSheetData_(ss, 'Submissions', mapSubmissionsToRows_(patch.submissions));
    }
    if (Array.isArray(patch.notifications)) {
      var prevNotifications = readNotificationsFromSheet_(ss);
      replaceSheetData_(ss, 'Notifications', mapNotificationsToRows_(patch.notifications));
      PropertiesService.getScriptProperties().setProperty('DATA_REVISION', String(Date.now()));
      try {
        if (typeof dispatchNewExamNotifications_ === 'function') {
          dispatchNewExamNotifications_(ss, prevNotifications, patch.notifications);
        }
      } catch (mailErr) {
        Logger.log('[saveAppStatePatch] Non-fatal exam notification email warning: ' + mailErr);
      }
    }
    if (Array.isArray(patch.activityLogs)) {
      replaceSheetData_(ss, 'ActivityLogs', mapActivityLogsToRows_(patch.activityLogs));
    }
    if (patch.settings && typeof patch.settings === 'object') {
      replaceSheetData_(ss, 'Settings', mapSettingsToRows_(patch.settings, nowIso));
      saveSettingsIntegrityRegistry_(patch.settings);
      invalidateReferenceCache_('ref_settings');
    }

    // Non-fatal OLTP -> OLAP sync for lifecycle-impacting mutations (skip high-frequency draft-only saves)
    var hasLifecycleMutation =
      Array.isArray(patch.exams) ||
      Array.isArray(patch.courses) ||
      Array.isArray(patch.questions) ||
      Array.isArray(patch.users) ||
      (Array.isArray(patch.submissions) &&
        patch.submissions.some(function (s) { return s && s.status !== 'in_progress'; }));

    if (hasLifecycleMutation) {
      try {
        syncReportingDatabaseInternal_();
      } catch (syncErr) {
        Logger.log('[saveAppStatePatch] Non-fatal reporting sync warning: ' + syncErr);
      }
    }

    var nextRev = String(Date.now());
    PropertiesService.getScriptProperties().setProperty('DATA_REVISION', nextRev);

    return { ok: true, syncedAt: nowIso, dataRevision: nextRev };
  } catch (err) {
    Logger.log('[saveAppStatePatch] Error: ' + (err && err.stack ? err.stack : err));
    return { ok: false, error: err && err.message ? err.message : String(err) };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Atomic batch notification endpoint (Mark Read / Mark Unread / Mark All Read / Dismiss / Clear All).
 */
function batchUpdateNotifications(userId, action, targetIds) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { ok: false, error: 'Server busy, please retry' };
  }

  try {
    var ss = resolveSystemDatabase_();
    if (!ss) return { ok: false, error: 'System Database not initialized' };

    var existing = readNotificationsFromSheet_(ss);
    var targetSet = {};
    var ids = Array.isArray(targetIds) ? targetIds : [];
    for (var i = 0; i < ids.length; i++) {
      targetSet[String(ids[i])] = true;
    }

    var updated = [];
    for (var n = 0; n < existing.length; n++) {
      var item = existing[n];
      if (action === 'mark_read' && targetSet[item.id]) {
        item.isRead = true;
        updated.push(item);
      } else if (action === 'mark_unread' && targetSet[item.id]) {
        item.isRead = false;
        updated.push(item);
      } else if (action === 'mark_all_read' && item.userId === userId) {
        item.isRead = true;
        updated.push(item);
      } else if (action === 'dismiss' && targetSet[item.id]) {
        continue;
      } else if (action === 'clear_all' && item.userId === userId) {
        continue;
      } else {
        updated.push(item);
      }
    }

    replaceSheetData_(ss, 'Notifications', mapNotificationsToRows_(updated));
    return { ok: true, count: updated.length };
  } catch (err) {
    Logger.log('[batchUpdateNotifications] Error: ' + (err && err.stack ? err.stack : err));
    return { ok: false, error: err && err.message ? err.message : String(err) };
  } finally {
    lock.releaseLock();
  }
}

function createAuthSession(userId, sessionId, expiresAt) {
  if (!userId || !sessionId) return { ok: false };
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return { ok: false };
  try {
    var ss = resolveSystemDatabase_();
    if (!ss) return { ok: false };
    var nowIso = new Date().toISOString();
    var rows = readSheetValues_(ss, 'Sessions');
    // Prune expired sessions and append the new session in one batch write
    var kept = [];
    for (var i = 0; i < rows.length; i++) {
      var st = serializeStr_(rows[i][2]);
      var exp = serializeStr_(rows[i][4]);
      if (st === 'active' && exp && exp <= nowIso) {
        rows[i][2] = 'expired';
      }
      kept.push(rows[i]);
    }
    kept.push([sessionId, userId, 'active', nowIso, expiresAt || '', '']);
    replaceSheetData_(ss, 'Sessions', kept);
    return { ok: true, sessionId: sessionId };
  } catch (err) {
    Logger.log('[createAuthSession] Error: ' + err);
    return { ok: false };
  } finally {
    lock.releaseLock();
  }
}

function revokeAuthSession(sessionId, userId) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return { ok: false };
  try {
    var ss = resolveSystemDatabase_();
    if (!ss) return { ok: false };
    var nowIso = new Date().toISOString();
    var rows = readSheetValues_(ss, 'Sessions');
    var changed = false;
    for (var i = 0; i < rows.length; i++) {
      var rowSid = serializeStr_(rows[i][0]);
      var rowUid = serializeStr_(rows[i][1]);
      var rowSt = serializeStr_(rows[i][2]);
      if (rowSt === 'active' && ((sessionId && rowSid === sessionId) || (!sessionId && userId && rowUid === userId))) {
        rows[i][2] = 'revoked';
        rows[i][5] = nowIso;
        changed = true;
      }
    }
    if (changed) {
      replaceSheetData_(ss, 'Sessions', rows);
    }
    return { ok: true };
  } catch (err) {
    Logger.log('[revokeAuthSession] Error: ' + err);
    return { ok: false };
  } finally {
    lock.releaseLock();
  }
}

function revokeSessionsForUser_(ss, userId, nowIso, exceptSessionId) {
  var rows = readSheetValues_(ss, 'Sessions');
  var changed = false;
  var cleanUserId = normId_(userId);
  var cleanExcept = normId_(exceptSessionId);
  for (var i = 0; i < rows.length; i++) {
    var sid = serializeStr_(rows[i][0]);
    if (
      serializeStr_(rows[i][1]) === cleanUserId &&
      serializeStr_(rows[i][2]) === 'active' &&
      (!cleanExcept || sid !== cleanExcept)
    ) {
      rows[i][2] = 'revoked';
      rows[i][5] = nowIso;
      changed = true;
    }
  }
  if (changed) {
    replaceSheetData_(ss, 'Sessions', rows);
  }
}

/**
 * Fetch reporting and analytics exclusively from Reporting Database.
 */
function getReportingData() {
  try {
    var repSs = resolveReportingDatabase_();
    if (!repSs) {
      return { ok: false, error: 'Reporting Database not initialized' };
    }

    var props = PropertiesService.getScriptProperties();
    return {
      ok: true,
      syncedAt: new Date().toISOString(),
      lastSyncAt: props.getProperty('DATABASE_LAST_SYNC_AT') || '',
      executiveSummary: readRawSheetObjects_(repSs, 'ExecutiveSummary'),
      examAnalytics: readRawSheetObjects_(repSs, 'ExamAnalytics'),
      coursePerformance: readRawSheetObjects_(repSs, 'CoursePerformance'),
      studentPerformance: readRawSheetObjects_(repSs, 'StudentPerformance'),
      dailyActivitySummary: readRawSheetObjects_(repSs, 'DailyActivitySummary'),
      pendingGradingQueue: readRawSheetObjects_(repSs, 'PendingGradingQueue'),
      syncMetadata: readRawSheetObjects_(repSs, 'SyncMetadata'),
    };
  } catch (err) {
    Logger.log('[getReportingData] Error: ' + (err && err.stack ? err.stack : err));
    return { ok: false, error: err && err.message ? err.message : String(err) };
  }
}

/**
 * Automated batch synchronization from System Database to Reporting Database.
 * Reporting Database failures never compromise primary operational data.
 */
function syncReportingDatabase() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    return { ok: false, error: 'Could not acquire lock for syncReportingDatabase' };
  }

  try {
    return syncReportingDatabaseInternal_();
  } finally {
    lock.releaseLock();
  }
}

function syncReportingDatabaseInternal_() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('DATABASE_SYNC_ENABLED') === 'false') {
    return { ok: true, skipped: true, reason: 'Sync disabled' };
  }

  try {
    props.setProperty('DATABASE_SYNC_STATUS', 'syncing');

    var sysSs = resolveSystemDatabase_();
    var repSs = resolveReportingDatabase_();
    if (!sysSs || !repSs) {
      props.setProperty('DATABASE_SYNC_STATUS', 'skipped');
      return { ok: false, error: 'Databases not initialized' };
    }

    var nowIso = new Date().toISOString();
    var users = readUsersFromSheet_(sysSs);
    var courses = readCoursesFromSheet_(sysSs);
    var questions = readQuestionsFromSheet_(sysSs);
    var exams = readExamsFromSheet_(sysSs);
    var submissions = readSubmissionsFromSheet_(sysSs);
    var activityLogs = readActivityLogsFromSheet_(sysSs);

    // 1. ExamAnalytics
    var examRows = exams.map(function (exam) {
      var subs = submissions.filter(function (s) { return s.examId === exam.id; });
      var graded = subs.filter(function (s) { return s.status === 'graded' && s.totalScore !== null; });
      var pending = subs.filter(function (s) { return s.status === 'submitted'; });
      var totalScoreSum = 0;
      var pctSum = 0;
      var passedCount = 0;
      var highest = null;
      var lowest = null;

      for (var i = 0; i < graded.length; i++) {
        var g = graded[i];
        var sc = Number(g.totalScore || 0);
        var pct = Number(g.percentage || 0);
        totalScoreSum += sc;
        pctSum += pct;
        if (g.passed) passedCount++;
        if (highest === null || sc > highest) highest = sc;
        if (lowest === null || sc < lowest) lowest = sc;
      }

      var avgScore = graded.length ? Math.round((totalScoreSum / graded.length) * 100) / 100 : 0;
      var avgPct = graded.length ? Math.round((pctSum / graded.length) * 100) / 100 : 0;
      var passRate = graded.length ? Math.round((passedCount / graded.length) * 10000) / 100 : 0;

      return [
        exam.id,
        exam.title,
        exam.courseId,
        exam.teacherId,
        exam.status,
        (exam.assignedStudentIds || []).length,
        subs.length,
        graded.length,
        pending.length,
        avgScore,
        avgPct,
        passRate,
        highest === null ? 0 : highest,
        lowest === null ? 0 : lowest,
        nowIso,
      ];
    });
    replaceSheetData_(repSs, 'ExamAnalytics', examRows);

    // 2. CoursePerformance
    var courseRows = courses.map(function (course) {
      var cQuestions = questions.filter(function (q) { return q.courseId === course.id; });
      var cExams = exams.filter(function (e) { return e.courseId === course.id; });
      var examIdMap = {};
      for (var e = 0; e < cExams.length; e++) examIdMap[cExams[e].id] = true;
      var cSubs = submissions.filter(function (s) { return Boolean(examIdMap[s.examId]); });
      var graded = cSubs.filter(function (s) { return s.status === 'graded' && s.percentage !== null; });

      var pctSum = 0;
      var passedCount = 0;
      for (var i = 0; i < graded.length; i++) {
        pctSum += Number(graded[i].percentage || 0);
        if (graded[i].passed) passedCount++;
      }

      return [
        course.id,
        course.code,
        course.name,
        course.categoryId,
        course.teacherId,
        cQuestions.length,
        cExams.length,
        cSubs.length,
        graded.length ? Math.round((pctSum / graded.length) * 100) / 100 : 0,
        graded.length ? Math.round((passedCount / graded.length) * 10000) / 100 : 0,
        nowIso,
      ];
    });
    replaceSheetData_(repSs, 'CoursePerformance', courseRows);

    // 3. StudentPerformance
    var students = users.filter(function (u) { return u.role === 'student'; });
    var studentRows = students.map(function (stu) {
      var sSubs = submissions.filter(function (s) { return s.studentId === stu.id; });
      var graded = sSubs.filter(function (s) { return s.status === 'graded' && s.percentage !== null; });
      var passed = graded.filter(function (s) { return s.passed === true; });
      var failed = graded.filter(function (s) { return s.passed === false; });
      var pctSum = 0;
      var lastSub = '';
      for (var i = 0; i < sSubs.length; i++) {
        var dt = sSubs[i].submittedAt || sSubs[i].startedAt || '';
        if (dt && dt > lastSub) lastSub = dt;
      }
      for (var j = 0; j < graded.length; j++) {
        pctSum += Number(graded[j].percentage || 0);
      }

      return [
        stu.id,
        stu.username,
        stu.fullName,
        sSubs.length,
        graded.length,
        passed.length,
        failed.length,
        graded.length ? Math.round((pctSum / graded.length) * 100) / 100 : 0,
        lastSub,
        nowIso,
      ];
    });
    replaceSheetData_(repSs, 'StudentPerformance', studentRows);

    // 4. DailyActivitySummary
    var dailyMap = {};
    var ensureDay = function (dayKey) {
      if (!dailyMap[dayKey]) {
        dailyMap[dayKey] = { subs: 0, graded: 0, passed: 0, logs: 0 };
      }
      return dailyMap[dayKey];
    };
    for (var s = 0; s < submissions.length; s++) {
      var sub = submissions[s];
      var sDate = (sub.submittedAt || sub.startedAt || '').slice(0, 10);
      if (sDate) {
        var dEntry = ensureDay(sDate);
        dEntry.subs++;
        if (sub.status === 'graded') dEntry.graded++;
        if (sub.passed === true) dEntry.passed++;
      }
    }
    for (var l = 0; l < activityLogs.length; l++) {
      var lDate = (activityLogs[l].createdAt || '').slice(0, 10);
      if (lDate) {
        ensureDay(lDate).logs++;
      }
    }
    var dayKeys = Object.keys(dailyMap).sort();
    var dailyRows = dayKeys.map(function (dk) {
      var d = dailyMap[dk];
      return [dk, d.subs, d.graded, d.passed, d.logs, nowIso];
    });
    replaceSheetData_(repSs, 'DailyActivitySummary', dailyRows);

    // 5. PendingGradingQueue (Exception / SLA Queue)
    var examMap = {};
    for (var em = 0; em < exams.length; em++) examMap[exams[em].id] = exams[em];
    var userMap = {};
    for (var um = 0; um < users.length; um++) userMap[users[um].id] = users[um];

    var pendingQueueRows = submissions
      .filter(function (s) { return s.status === 'submitted'; })
      .map(function (s) {
        var ex = examMap[s.examId] || {};
        var st = userMap[s.studentId] || {};
        return [
          s.id,
          s.examId,
          ex.title || '',
          s.studentId,
          st.fullName || '',
          ex.teacherId || '',
          s.submittedAt || s.startedAt || '',
          nowIso,
        ];
      });
    replaceSheetData_(repSs, 'PendingGradingQueue', pendingQueueRows);

    // 6. ExecutiveSummary (Top-level KPIs)
    var allGraded = submissions.filter(function (s) { return s.status === 'graded' && s.percentage !== null; });
    var totalGradedPct = 0;
    var totalPassed = 0;
    for (var ag = 0; ag < allGraded.length; ag++) {
      totalGradedPct += Number(allGraded[ag].percentage || 0);
      if (allGraded[ag].passed === true) totalPassed++;
    }
    var execRows = [
      ['total_exams', 'จำนวนข้อสอบทั้งหมด', exams.length, 'รายการ', nowIso],
      ['published_exams', 'ข้อสอบที่เปิดสอบอยู่', exams.filter(function (e) { return e.status === 'published'; }).length, 'รายการ', nowIso],
      ['total_courses', 'จำนวนรายวิชาทั้งหมด', courses.length, 'รายวิชา', nowIso],
      ['total_questions', 'คลังข้อสอบทั้งหมด', questions.length, 'ข้อ', nowIso],
      ['total_students', 'จำนวนผู้เรียนทั้งหมด', students.length, 'คน', nowIso],
      ['total_submissions', 'จำนวนการส่งข้อสอบทั้งหมด', submissions.length, 'ครั้ง', nowIso],
      ['graded_submissions', 'ตรวจให้คะแนนแล้ว', allGraded.length, 'ครั้ง', nowIso],
      ['pending_grading', 'รอตรวจให้คะแนน', pendingQueueRows.length, 'ครั้ง', nowIso],
      ['overall_avg_percentage', 'คะแนนเฉลี่ยรวม', allGraded.length ? Math.round((totalGradedPct / allGraded.length) * 100) / 100 : 0, '%', nowIso],
      ['overall_pass_rate', 'อัตราการสอบผ่านรวม', allGraded.length ? Math.round((totalPassed / allGraded.length) * 10000) / 100 : 0, '%', nowIso],
    ];
    replaceSheetData_(repSs, 'ExecutiveSummary', execRows);

    // 7. SyncMetadata via batch setValues
    var totalProcessed =
      execRows.length + examRows.length + courseRows.length +
      studentRows.length + dailyRows.length + pendingQueueRows.length;
    var syncSheet = repSs.getSheetByName('SyncMetadata');
    if (syncSheet) {
      var nextSyncRow = syncSheet.getLastRow() + 1;
      syncSheet.getRange(nextSyncRow, 1, 1, 6).setValues([[
        'sync-' + Date.now(),
        props.getProperty('DATABASE_SYNC_MODE') || 'batch',
        'success',
        totalProcessed,
        'Synced ExamAnalytics, CoursePerformance, StudentPerformance, DailyActivitySummary',
        nowIso,
      ]]);
    }

    props.setProperty('DATABASE_SYNC_STATUS', 'synced');
    props.setProperty('DATABASE_LAST_SYNC_AT', nowIso);

    return { ok: true, recordsProcessed: totalProcessed, syncedAt: nowIso };
  } catch (err) {
    props.setProperty('DATABASE_SYNC_STATUS', 'error');
    Logger.log('[syncReportingDatabase] Error: ' + (err && err.stack ? err.stack : err));
    return { ok: false, error: err && err.message ? err.message : String(err) };
  }
}

/* ============================================================================
 * Dual Database Auto-Detection & Serialization Helpers
 * ========================================================================== */

function resolveSystemDatabase_() {
  var props = PropertiesService.getScriptProperties();
  var dbId = props.getProperty('SYSTEM_DATABASE_ID');
  var systemName = props.getProperty('SYSTEM_NAME') || 'ระบบข้อสอบออนไลน์';
  var expectedName = props.getProperty('SYSTEM_DATABASE_NAME') || (systemName + ' - System Database');

  var ss = openValidatedSpreadsheet_(dbId, expectedName, ['Users', 'Exams', 'Questions']);
  if (ss) {
    if (ss.getId() !== dbId) {
      props.setProperty('SYSTEM_DATABASE_ID', ss.getId());
    }
    return ss;
  }
  return null;
}

function resolveReportingDatabase_() {
  var props = PropertiesService.getScriptProperties();
  var dbId = props.getProperty('REPORTING_DATABASE_ID');
  var systemName = props.getProperty('SYSTEM_NAME') || 'ระบบข้อสอบออนไลน์';
  var expectedName = props.getProperty('REPORTING_DATABASE_NAME') || (systemName + ' - Reporting Database');

  var ss = openValidatedSpreadsheet_(dbId, expectedName, ['ExamAnalytics', 'CoursePerformance']);
  if (ss) {
    if (ss.getId() !== dbId) {
      props.setProperty('REPORTING_DATABASE_ID', ss.getId());
    }
    return ss;
  }
  return null;
}

function openValidatedSpreadsheet_(savedId, expectedName, requiredSheets) {
  if (savedId) {
    try {
      var cache = CacheService.getScriptCache();
      var cacheKey = 'schema_ok_' + savedId;
      if (cache.get(cacheKey) === '1') {
        return SpreadsheetApp.openById(savedId);
      }
      var f = DriveApp.getFileById(savedId);
      if (!f.isTrashed()) {
        var ss = SpreadsheetApp.openById(savedId);
        if (hasRequiredSheets_(ss, requiredSheets)) {
          cache.put(cacheKey, '1', 300);
          return ss;
        }
      }
    } catch (e) {
      // Auto-detect below
    }
  }

  // Auto-detect by exact spreadsheet name in Drive
  var files = DriveApp.getFilesByName(expectedName);
  while (files.hasNext()) {
    var candidate = files.next();
    if (!candidate.isTrashed() && candidate.getMimeType() === MimeType.GOOGLE_SHEETS) {
      try {
        var candidateSs = SpreadsheetApp.openById(candidate.getId());
        if (hasRequiredSheets_(candidateSs, requiredSheets)) {
          return candidateSs;
        }
      } catch (e) {
        // Continue searching
      }
    }
  }
  return null;
}

function hasRequiredSheets_(ss, requiredSheets) {
  if (!ss) return false;
  for (var i = 0; i < requiredSheets.length; i++) {
    if (!ss.getSheetByName(requiredSheets[i])) {
      return false;
    }
  }
  return true;
}

function serializeCell_(val) {
  if (val instanceof Date) {
    return val.toISOString();
  }
  return val;
}

function serializeStr_(val) {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

function serializeBool_(val) {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') return val.toLowerCase() === 'true';
  return Boolean(val);
}

function parseJsonSafe_(val, fallback) {
  if (val === null || val === undefined || val === '') return fallback;
  if (typeof val !== 'string') return val;
  try {
    return JSON.parse(val);
  } catch (e) {
    return fallback;
  }
}

function readSheetValues_(ss, sheetName) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  return sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
}

function normLower_(val) {
  return String(val === null || val === undefined ? '' : val).trim().toLowerCase();
}

function normUpper_(val) {
  return String(val === null || val === undefined ? '' : val).trim().toUpperCase();
}

function normPhone_(val) {
  return String(val === null || val === undefined ? '' : val).replace(/[\s-]/g, '');
}

function normText_(val) {
  return String(val === null || val === undefined ? '' : val).trim();
}

function normId_(val) {
  return String(val === null || val === undefined ? '' : val).trim();
}

function replaceSheetData_(ss, sheetName, rows) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) return;
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow > 1 && lastCol > 0) {
    sheet.getRange(2, 1, lastRow - 1, lastCol).clearContent();
  }
  if (rows && rows.length > 0) {
    var numCols = rows[0].length;
    if (lastCol >= numCols) {
      var headers = sheet.getRange(1, 1, 1, numCols).getValues()[0];
      for (var c = 0; c < headers.length; c++) {
        var h = String(headers[c] || '').trim();
        if (
          h === 'id' ||
          /Id$/.test(h) ||
          h === 'code' ||
          h === 'username' ||
          h === 'email' ||
          h === 'phone' ||
          h === 'passwordHash' ||
          h === 'password' ||
          h === 'tokenHash'
        ) {
          sheet.getRange(2, c + 1, rows.length, 1).setNumberFormat('@');
        }
      }
    }
    var batchSize = 500;
    for (var offset = 0; offset < rows.length; offset += batchSize) {
      var chunk = rows.slice(offset, offset + batchSize);
      sheet.getRange(2 + offset, 1, chunk.length, numCols).setValues(chunk);
    }
  }
}

function readUserHeadersMap_(ss) {
  var sheet = ss.getSheetByName('Users');
  if (!sheet || sheet.getLastColumn() === 0) {
    return {
      id: 0, username: 1, email: 2, phone: 3, passwordHash: 4,
      fullName: 5, role: 6, status: 7, createdAt: 8, updatedAt: 9,
    };
  }
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });
  var hashIdx = headers.indexOf('passwordHash');
  if (hashIdx === -1) hashIdx = headers.indexOf('password');
  return {
    id: headers.indexOf('id'),
    username: headers.indexOf('username'),
    email: headers.indexOf('email'),
    phone: headers.indexOf('phone'),
    passwordHash: hashIdx,
    fullName: headers.indexOf('fullName'),
    role: headers.indexOf('role'),
    status: headers.indexOf('status'),
    createdAt: headers.indexOf('createdAt'),
    updatedAt: headers.indexOf('updatedAt'),
  };
}

function readUserPasswordHashesMap_(ss) {
  var cols = readUserHeadersMap_(ss);
  var map = {};
  var rows = readSheetValues_(ss, 'Users');
  for (var i = 0; i < rows.length; i++) {
    var id = cols.id !== -1 ? serializeStr_(rows[i][cols.id]) : '';
    var hash = cols.passwordHash !== -1 ? serializeStr_(rows[i][cols.passwordHash]) : '';
    if (id) map[id] = hash;
  }
  return map;
}

function readUsersFromSheet_(ss) {
  var cols = readUserHeadersMap_(ss);
  var resetMap = getForcePasswordResetMap_();
  var avatarMap = readUserAvatarMetadataMap_(ss);
  var primaryAccountId = PropertiesService.getScriptProperties().getProperty('PRIMARY_ACCOUNT_ID') || '';

  return readSheetValues_(ss, 'Users').map(function (r) {
    var id = cols.id !== -1 ? serializeStr_(r[cols.id]) : '';
    var avatarMeta = avatarMap[id] || { avatarId: '', avatarDataUrl: null };
    return {
      id: id,
      username: cols.username !== -1 ? serializeStr_(r[cols.username]) : '',
      email: cols.email !== -1 ? serializeStr_(r[cols.email]) : '',
      phone: cols.phone !== -1 ? serializeStr_(r[cols.phone]) : '',
      password: '', // Never expose passwordHash or credentials to client
      fullName: cols.fullName !== -1 ? serializeStr_(r[cols.fullName]) : '',
      role: (cols.role !== -1 ? serializeStr_(r[cols.role]) : '') || 'student',
      status: (cols.status !== -1 ? serializeStr_(r[cols.status]) : '') || 'active',
      avatarId: avatarMeta.avatarId || '',
      avatarDataUrl: avatarMeta.avatarDataUrl || null,
      mustChangePassword: Boolean(resetMap[id]),
      isPrimaryAccount: Boolean(primaryAccountId && id === primaryAccountId),
      createdAt: cols.createdAt !== -1 ? serializeStr_(r[cols.createdAt]) : '',
      updatedAt: cols.updatedAt !== -1 ? serializeStr_(r[cols.updatedAt]) : '',
    };
  });
}

function getForcePasswordResetMap_() {
  var props = PropertiesService.getScriptProperties();
  var ids = [];
  try {
    var chunkCountStr = props.getProperty('FORCE_PASSWORD_RESET_IDS_CHUNKS');
    if (chunkCountStr) {
      var count = Number(chunkCountStr);
      var raw = '';
      for (var c = 0; c < count; c++) {
        raw += props.getProperty('FORCE_PASSWORD_RESET_IDS_' + c) || '';
      }
      ids = raw ? JSON.parse(raw) : [];
    } else {
      var single = props.getProperty('FORCE_PASSWORD_RESET_IDS');
      ids = single ? JSON.parse(single) : [];
    }
  } catch (e) {
    ids = [];
  }
  var map = {};
  for (var i = 0; i < ids.length; i++) {
    map[String(ids[i])] = true;
  }
  return map;
}

function saveForcePasswordResetMap_(map) {
  var props = PropertiesService.getScriptProperties();
  var ids = Object.keys(map).filter(function (k) { return Boolean(map[k]); });
  var serialized = JSON.stringify(ids);

  props.deleteProperty('FORCE_PASSWORD_RESET_IDS');
  var oldChunks = Number(props.getProperty('FORCE_PASSWORD_RESET_IDS_CHUNKS') || 0);
  for (var k = 0; k < oldChunks; k++) {
    props.deleteProperty('FORCE_PASSWORD_RESET_IDS_' + k);
  }
  props.deleteProperty('FORCE_PASSWORD_RESET_IDS_CHUNKS');

  if (serialized.length <= 8000) {
    props.setProperty('FORCE_PASSWORD_RESET_IDS', serialized);
  } else {
    var chunkSize = 8000;
    var chunks = Math.ceil(serialized.length / chunkSize);
    props.setProperty('FORCE_PASSWORD_RESET_IDS_CHUNKS', String(chunks));
    for (var ch = 0; ch < chunks; ch++) {
      props.setProperty('FORCE_PASSWORD_RESET_IDS_' + ch, serialized.slice(ch * chunkSize, (ch + 1) * chunkSize));
    }
  }
}

function updateForcePasswordResetIdsFromUsers_(users, prevPwdById) {
  var resetMap = getForcePasswordResetMap_();
  for (var i = 0; i < users.length; i++) {
    var u = users[i];
    if (!u || !u.id) continue;
    var passwordChanged = prevPwdById[u.id] !== undefined && prevPwdById[u.id] !== u.password;
    if (passwordChanged || u.mustChangePassword === false) {
      delete resetMap[u.id];
    } else if (u.mustChangePassword === true) {
      resetMap[u.id] = true;
    }
  }
  saveForcePasswordResetMap_(resetMap);
}

function readUserAvatarMetadataMap_(ss) {
  var rows = readSheetValues_(ss, 'FileMetadata');
  var map = {};
  for (var i = 0; i < rows.length; i++) {
    var fileId = serializeStr_(rows[i][0]);
    var userId = serializeStr_(rows[i][1]);
    var imageId = serializeStr_(rows[i][2]);
    var driveFileId = serializeStr_(rows[i][10]);
    var legacyUrl = serializeStr_(rows[i][12]);
    var deletedAt = serializeStr_(rows[i][16]);
    if (userId && !deletedAt) {
      map[userId] = {
        avatarId: driveFileId ? fileId : imageId,
        avatarDataUrl: legacyUrl && legacyUrl.indexOf('data:') === 0 ? legacyUrl : null,
      };
    }
  }
  return map;
}

function syncUserFileMetadata_(ss, users, nowIso) {
  var existingRows = readSheetValues_(ss, 'FileMetadata');
  var preservedRows = [];
  var activeByUser = {};
  for (var i = 0; i < existingRows.length; i++) {
    var userId = serializeStr_(existingRows[i][1]);
    var deletedAt = serializeStr_(existingRows[i][16]);
    if (!userId) {
      preservedRows.push(existingRows[i]);
    } else if (deletedAt) {
      // Preserve existing tombstones intact
      preservedRows.push(existingRows[i]);
    } else {
      activeByUser[userId] = existingRows[i];
    }
  }

  var userRows = [];
  for (var u = 0; u < users.length; u++) {
    var usr = users[u];
    if (!usr || !usr.id) continue;
    var prev = activeByUser[usr.id];
    var prevHasDriveFile = Boolean(prev && serializeStr_(prev[10]));
    var matchesActiveDriveAvatar = prevHasDriveFile && serializeStr_(prev[0]) === usr.avatarId;

    if (matchesActiveDriveAvatar) {
      prev[15] = nowIso;
      userRows.push(prev);
      continue;
    }

    // Soft-delete previous Drive-backed avatar row if user switched away or removed it
    if (prevHasDriveFile && prev) {
      prev[15] = nowIso;
      prev[16] = nowIso;
      userRows.push(prev);
    }

    if (usr.avatarId || usr.avatarDataUrl) {
      var ts = usr.updatedAt || usr.createdAt || nowIso;
      userRows.push([
        'user-avatar-' + usr.id,
        usr.id,
        usr.avatarId || '',
        'avatar',
        usr.id + '-avatar.jpg',
        '',
        'image/jpeg',
        0,
        '',
        'Storage/identity/users/avatars',
        '',
        '',
        usr.avatarDataUrl || '',
        'uploaded',
        ts,
        ts,
        '',
      ]);
    }
  }

  replaceSheetData_(ss, 'FileMetadata', preservedRows.concat(userRows));
}

function readCategoriesFromSheet_(ss) {
  return readSheetValues_(ss, 'Categories').map(function (r) {
    return {
      id: serializeStr_(r[0]),
      name: serializeStr_(r[1]),
      description: serializeStr_(r[2]),
      createdAt: serializeStr_(r[3]),
    };
  });
}

function readCoursesFromSheet_(ss) {
  return readSheetValues_(ss, 'Courses').map(function (r) {
    return {
      id: serializeStr_(r[0]),
      code: serializeStr_(r[1]),
      name: serializeStr_(r[2]),
      description: serializeStr_(r[3]),
      categoryId: serializeStr_(r[4]),
      teacherId: serializeStr_(r[5]),
      createdAt: serializeStr_(r[6]),
      updatedAt: serializeStr_(r[7]),
    };
  });
}

function readQuestionsFromSheet_(ss, courseCategoryMap) {
  var catMap = courseCategoryMap || {};
  return readSheetValues_(ss, 'Questions').map(function (r) {
    var courseId = serializeStr_(r[1]);
    return {
      id: serializeStr_(r[0]),
      courseId: courseId,
      categoryId: catMap[courseId] || '',
      teacherId: serializeStr_(r[2]),
      type: serializeStr_(r[3]) || 'multiple_choice',
      difficulty: serializeStr_(r[4]) || 'medium',
      prompt: serializeStr_(r[5]),
      options: parseJsonSafe_(r[6], []),
      correctAnswers: parseJsonSafe_(r[7], []),
      explanation: serializeStr_(r[8]),
      points: Number(r[9] || 0),
      imageId: serializeStr_(r[10]) || null,
      createdAt: serializeStr_(r[11]),
      updatedAt: serializeStr_(r[12]),
    };
  });
}

function invalidateReferenceCache_(key) {
  try {
    CacheService.getScriptCache().remove(key);
  } catch (e) {}
}

function readCategoriesFromSheetCached_(ss) {
  try {
    var cached = CacheService.getScriptCache().get('ref_categories');
    if (cached) return JSON.parse(cached);
  } catch (e) {}
  var data = readCategoriesFromSheet_(ss);
  try {
    var json = JSON.stringify(data);
    if (json.length <= 90000) CacheService.getScriptCache().put('ref_categories', json, 300);
  } catch (e) {}
  return data;
}

function readCoursesFromSheetCached_(ss) {
  try {
    var cached = CacheService.getScriptCache().get('ref_courses');
    if (cached) return JSON.parse(cached);
  } catch (e) {}
  var data = readCoursesFromSheet_(ss);
  try {
    var json = JSON.stringify(data);
    if (json.length <= 90000) CacheService.getScriptCache().put('ref_courses', json, 300);
  } catch (e) {}
  return data;
}

function readSettingsFromSheetCached_(ss) {
  try {
    var cached = CacheService.getScriptCache().get('ref_settings');
    if (cached) return JSON.parse(cached);
  } catch (e) {}
  var data = readSettingsFromSheet_(ss);
  if (data) {
    try {
      var json = JSON.stringify(data);
      if (json.length <= 90000) CacheService.getScriptCache().put('ref_settings', json, 300);
    } catch (e) {}
  }
  return data;
}

function readExamsFromSheet_(ss) {
  return readSheetValues_(ss, 'Exams').map(function (r) {
    return {
      id: serializeStr_(r[0]),
      title: serializeStr_(r[1]),
      description: serializeStr_(r[2]),
      instructions: serializeStr_(r[3]),
      courseId: serializeStr_(r[4]),
      teacherId: serializeStr_(r[5]),
      status: serializeStr_(r[6]) || 'draft',
      durationMinutes: Number(r[7] || 0),
      totalPoints: Number(r[8] || 0),
      passingPercentage: Number(r[9] || 0),
      maxAttempts: Number(r[10] || 1),
      startAt: serializeStr_(r[11]),
      endAt: serializeStr_(r[12]),
      showAnswerKey: serializeBool_(r[13]),
      shuffleQuestions: serializeBool_(r[14]),
      questionIds: parseJsonSafe_(r[15], []),
      assignedStudentIds: parseJsonSafe_(r[16], []),
      createdAt: serializeStr_(r[17]),
      updatedAt: serializeStr_(r[18]),
    };
  });
}

function readSubmissionsFromSheet_(ss) {
  return readSheetValues_(ss, 'Submissions').map(function (r) {
    return {
      id: serializeStr_(r[0]),
      examId: serializeStr_(r[1]),
      studentId: serializeStr_(r[2]),
      attemptNumber: Number(r[3] || 1),
      status: serializeStr_(r[4]) || 'in_progress',
      answers: parseJsonSafe_(r[5], []),
      totalScore: r[6] === '' || r[6] === null || r[6] === undefined ? null : Number(r[6]),
      maxScore: Number(r[7] || 0),
      percentage: r[8] === '' || r[8] === null || r[8] === undefined ? null : Number(r[8]),
      passed: r[9] === '' || r[9] === null || r[9] === undefined ? null : serializeBool_(r[9]),
      startedAt: serializeStr_(r[10]),
      submittedAt: serializeStr_(r[11]) || null,
      gradedAt: serializeStr_(r[12]) || null,
      gradedBy: serializeStr_(r[13]) || null,
      durationSeconds: Number(r[14] || 0),
      tabSwitchCount: Number(r[15] || 0),
      resultPublished: serializeBool_(r[16]),
    };
  });
}

function readNotificationsFromSheet_(ss) {
  return readSheetValues_(ss, 'Notifications').map(function (r) {
    return {
      id: serializeStr_(r[0]),
      userId: serializeStr_(r[1]),
      type: serializeStr_(r[2]) || 'info',
      title: serializeStr_(r[3]),
      message: serializeStr_(r[4]),
      relatedExamId: serializeStr_(r[5]) || null,
      relatedSubmissionId: serializeStr_(r[6]) || null,
      isRead: serializeBool_(r[7]),
      createdAt: serializeStr_(r[8]),
    };
  });
}

function readActivityLogsFromSheet_(ss) {
  return readSheetValues_(ss, 'ActivityLogs').map(function (r) {
    return {
      id: serializeStr_(r[0]),
      userId: serializeStr_(r[1]),
      action: serializeStr_(r[2]),
      targetType: serializeStr_(r[3]) || 'settings',
      targetId: serializeStr_(r[4]),
      details: serializeStr_(r[5]),
      createdAt: serializeStr_(r[6]),
    };
  });
}

function readSettingsFromSheet_(ss) {
  var rows = readSheetValues_(ss, 'Settings');
  if (!rows.length) return null;
  var settings = {};
  for (var i = 0; i < rows.length; i++) {
    var k = serializeStr_(rows[i][0]);
    if (k) {
      settings[k] = parseJsonSafe_(rows[i][2], serializeStr_(rows[i][2]));
    }
  }
  return settings;
}

function readRawSheetObjects_(ss, sheetName) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var rows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();

  return rows.map(function (r) {
    var obj = {};
    for (var c = 0; c < headers.length; c++) {
      obj[String(headers[c])] = serializeCell_(r[c]);
    }
    return obj;
  });
}


/* ============================================================================
 * Object Storage (Google Drive + FileMetadata), Tombstone Sync,
 * Automated Batch Seed/Legacy Migration & Multi-Tier Search Fallback
 * ========================================================================== */

function uploadMediaChunk(uploadId, chunkIndex, totalChunks, base64Chunk) {
  if (!uploadId || base64Chunk === undefined || base64Chunk === null) {
    return { ok: false, error: 'Invalid chunk payload' };
  }
  var cache = CacheService.getScriptCache();
  cache.put('chunk_' + uploadId + '_' + chunkIndex, String(base64Chunk), 600);
  return { ok: true, chunkIndex: Number(chunkIndex), totalChunks: Number(totalChunks) };
}

function commitMediaUpload(payload) {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'Invalid upload payload' };
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) {
    return { ok: false, error: 'Storage busy, please retry' };
  }

  var createdDriveFileId = null;
  var createdThumbDriveId = null;

  try {
    var ss = resolveSystemDatabase_();
    if (!ss) {
      return { ok: false, error: 'System database unavailable' };
    }

    var base64Data = payload.base64 || '';
    if (!base64Data && payload.uploadId && payload.totalChunks) {
      var cache = CacheService.getScriptCache();
      var parts = [];
      for (var c = 0; c < Number(payload.totalChunks); c++) {
        var part = cache.get('chunk_' + payload.uploadId + '_' + c);
        if (part === null) {
          return { ok: false, error: 'Upload session expired, please retry' };
        }
        parts.push(part);
      }
      base64Data = parts.join('');
    }

    if (!base64Data) {
      return { ok: false, error: 'Empty file payload' };
    }

    var mimeType = payload.mimeType || 'image/webp';
    var ext = mimeType.indexOf('png') !== -1 ? 'png' : (mimeType.indexOf('jpeg') !== -1 || mimeType.indexOf('jpg') !== -1 ? 'jpg' : 'webp');
    var bytes = Utilities.base64Decode(base64Data);
    var checksum = computeSha256Hex_(bytes);
    var nowIso = new Date().toISOString();
    var category = payload.category === 'question' ? 'question' : 'avatar';
    var folderPath = category === 'question'
      ? 'Storage/assessment/questions/catalog'
      : 'Storage/identity/users/avatars';

    var existingRows = readSheetValues_(ss, 'FileMetadata');
    var reusableDriveId = '';
    var reusableThumbId = '';

    for (var i = 0; i < existingRows.length; i++) {
      if (serializeStr_(existingRows[i][8]) === checksum && !serializeStr_(existingRows[i][16]) && serializeStr_(existingRows[i][10])) {
        reusableDriveId = serializeStr_(existingRows[i][10]);
        reusableThumbId = serializeStr_(existingRows[i][11]);
        break;
      }
    }

    var fileUuid = Utilities.getUuid();
    var physicalFileName = fileUuid + '.' + ext;

    if (!reusableDriveId) {
      var targetFolder = resolveStoragePartitionFolder_(folderPath);
      var blob = Utilities.newBlob(bytes, mimeType, physicalFileName);
      var createdFile = targetFolder.createFile(blob);
      createdDriveFileId = createdFile.getId();
      reusableDriveId = createdDriveFileId;

      if (payload.thumbnailBase64) {
        var thumbBytes = Utilities.base64Decode(payload.thumbnailBase64);
        var thumbFolder = resolveStoragePartitionFolder_('Storage/media/thumbnails');
        var thumbBlob = Utilities.newBlob(thumbBytes, mimeType, fileUuid + '_thumb.' + ext);
        var createdThumb = thumbFolder.createFile(thumbBlob);
        createdThumbDriveId = createdThumb.getId();
        reusableThumbId = createdThumbDriveId;
      }
    }

    // Soft-delete previous avatar row for the same userId if uploading a new user avatar
    if (payload.userId && category === 'avatar') {
      for (var r = 0; r < existingRows.length; r++) {
        if (serializeStr_(existingRows[r][1]) === payload.userId && !serializeStr_(existingRows[r][16])) {
          existingRows[r][15] = nowIso;
          existingRows[r][16] = nowIso;
        }
      }
    }

    var newFileId = 'file-' + fileUuid;
    existingRows.push([
      newFileId,
      payload.userId || '',
      payload.imageId || newFileId,
      category,
      payload.originalFileName || physicalFileName,
      physicalFileName,
      mimeType,
      bytes.length,
      checksum,
      folderPath,
      reusableDriveId,
      reusableThumbId,
      '',
      'uploaded',
      nowIso,
      nowIso,
      '',
    ]);

    replaceSheetData_(ss, 'FileMetadata', existingRows);

    // Cache small/medium media immediately
    if (base64Data.length <= 85000) {
      try {
        CacheService.getScriptCache().put('media_' + newFileId, JSON.stringify({
          mimeType: mimeType,
          base64: base64Data,
          updatedAt: nowIso,
        }), 300);
      } catch (e) {
        // Non-fatal cache skip
      }
    }

    return {
      ok: true,
      fileId: newFileId,
      checksum: checksum,
      updatedAt: nowIso,
    };
  } catch (err) {
    // Transactional rollback on failure
    if (createdDriveFileId) {
      try { DriveApp.getFileById(createdDriveFileId).setTrashed(true); } catch (e) {}
    }
    if (createdThumbDriveId) {
      try { DriveApp.getFileById(createdThumbDriveId).setTrashed(true); } catch (e) {}
    }
    Logger.log('[commitMediaUpload] Error: ' + (err && err.stack ? err.stack : err));
    return { ok: false, error: 'ไม่สามารถบันทึกไฟล์ได้ กรุณาลองใหม่อีกครั้ง' };
  } finally {
    lock.releaseLock();
  }
}

function getMediaContent(fileIdOrImageId, activeSessionId) {
  if (!fileIdOrImageId) {
    return { ok: false, error: 'Missing file identifier' };
  }

  try {
    var cache = CacheService.getScriptCache();
    var cachedStr = cache.get('media_' + fileIdOrImageId);
    if (cachedStr) {
      var cachedObj = JSON.parse(cachedStr);
      if (!cachedObj.isProtected) {
        return {
          ok: true,
          fileId: fileIdOrImageId,
          mimeType: cachedObj.mimeType,
          base64: cachedObj.base64,
          updatedAt: cachedObj.updatedAt,
        };
      }
    }

    var ss = resolveSystemDatabase_();
    if (!ss) return { ok: false, error: 'System unavailable' };

    var rows = readSheetValues_(ss, 'FileMetadata');
    var matchedRow = null;
    for (var i = rows.length - 1; i >= 0; i--) {
      var rowFileId = serializeStr_(rows[i][0]);
      var rowImgId = serializeStr_(rows[i][2]);
      if (rowFileId === fileIdOrImageId || rowImgId === fileIdOrImageId) {
        matchedRow = rows[i];
        break;
      }
    }

    if (!matchedRow) {
      return { ok: false, deleted: true, error: 'File not found' };
    }

    // Verify active session for private/user-owned files
    var ownerUserId = serializeStr_(matchedRow[1]);
    var isProtected = Boolean(ownerUserId);
    if (isProtected) {
      var users = readUsersFromSheet_(ss);
      if (!activeSessionId || !validateActiveSession_(ss, users, activeSessionId)) {
        return { ok: false, unauthorized: true, error: 'Unauthorized' };
      }
      if (cachedStr) {
        var protCached = JSON.parse(cachedStr);
        return {
          ok: true,
          fileId: fileIdOrImageId,
          mimeType: protCached.mimeType,
          base64: protCached.base64,
          updatedAt: protCached.updatedAt,
        };
      }
    }

    var deletedAt = serializeStr_(matchedRow[16]);
    var driveFileId = serializeStr_(matchedRow[10]);
    var legacyUrl = serializeStr_(matchedRow[12]);
    var mimeType = serializeStr_(matchedRow[6]) || 'image/jpeg';
    var updatedAt = serializeStr_(matchedRow[15]);

    if (driveFileId) {
      try {
        var dFile = DriveApp.getFileById(driveFileId);
        if (dFile.isTrashed()) {
          if (!deletedAt) {
            matchedRow[16] = new Date().toISOString();
            matchedRow[15] = matchedRow[16];
            replaceSheetData_(ss, 'FileMetadata', rows);
          }
          return { ok: false, deleted: true, fileId: serializeStr_(matchedRow[0]) };
        }
        if (deletedAt) {
          matchedRow[16] = '';
          matchedRow[15] = new Date().toISOString();
          replaceSheetData_(ss, 'FileMetadata', rows);
        }
        var blob = dFile.getBlob();
        var b64 = Utilities.base64Encode(blob.getBytes());
        if (b64.length <= 85000) {
          try {
            cache.put('media_' + fileIdOrImageId, JSON.stringify({
              mimeType: blob.getContentType() || mimeType,
              base64: b64,
              updatedAt: matchedRow[15],
              isProtected: isProtected,
            }), 300);
          } catch (e) {}
        }
        return {
          ok: true,
          fileId: serializeStr_(matchedRow[0]),
          mimeType: blob.getContentType() || mimeType,
          base64: b64,
          updatedAt: matchedRow[15],
        };
      } catch (driveErr) {
        if (legacyUrl) {
          return { ok: true, fileId: serializeStr_(matchedRow[0]), legacyUrl: legacyUrl, updatedAt: updatedAt };
        }
        return { ok: false, deleted: true, fileId: serializeStr_(matchedRow[0]) };
      }
    }

    if (deletedAt) {
      return { ok: false, deleted: true, fileId: serializeStr_(matchedRow[0]) };
    }
    if (legacyUrl) {
      return { ok: true, fileId: serializeStr_(matchedRow[0]), legacyUrl: legacyUrl, updatedAt: updatedAt };
    }

    return { ok: false, error: 'File content unavailable' };
  } catch (err) {
    Logger.log('[getMediaContent] Error: ' + err);
    return { ok: false, error: 'ไม่สามารถโหลดไฟล์ภาพได้' };
  }
}

function softDeleteMedia(fileId, activeSessionId) {
  if (!fileId) return { ok: false };
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return { ok: false };
  try {
    var ss = resolveSystemDatabase_();
    if (!ss) return { ok: false };
    var actor = activeSessionId
      ? resolveAuthenticatedSessionActor_(ss, readUsersFromSheet_(ss), activeSessionId)
      : null;
    var rows = readSheetValues_(ss, 'FileMetadata');
    var nowIso = new Date().toISOString();
    var changed = false;
    for (var i = 0; i < rows.length; i++) {
      if (serializeStr_(rows[i][0]) === fileId) {
        var rowOwnerId = serializeStr_(rows[i][1]);
        if (activeSessionId && (!actor || (actor.role !== 'admin' && rowOwnerId !== actor.userId))) {
          return { ok: false, errorCode: 'FORBIDDEN' };
        }
        rows[i][15] = nowIso;
        rows[i][16] = nowIso;
        var driveId = serializeStr_(rows[i][10]);
        var thumbId = serializeStr_(rows[i][11]);
        if (driveId) {
          try {
            var df = DriveApp.getFileById(driveId);
            var parents = df.getParents();
            df.setTrashed(true);
            while (parents.hasNext()) {
              pruneEmptyStorageParents_(parents.next());
            }
          } catch (e) {}
        }
        if (thumbId) {
          try {
            var tf = DriveApp.getFileById(thumbId);
            var tParents = tf.getParents();
            tf.setTrashed(true);
            while (tParents.hasNext()) {
              pruneEmptyStorageParents_(tParents.next());
            }
          } catch (e) {}
        }
        changed = true;
      }
    }
    if (changed) {
      replaceSheetData_(ss, 'FileMetadata', rows);
      try { CacheService.getScriptCache().remove('media_' + fileId); } catch (e) {}
    }
    return { ok: true, deletedAt: nowIso };
  } finally {
    lock.releaseLock();
  }
}

function pruneEmptyStorageParents_(folder) {
  try {
    var props = PropertiesService.getScriptProperties();
    var storageId = props.getProperty('STORAGE_FOLDER_ID');
    var rootId = props.getProperty('ROOT_FOLDER_ID');
    var current = folder;
    while (current) {
      var cid = current.getId();
      if (cid === storageId || cid === rootId || current.getName() === 'Storage') {
        break;
      }
      if (!current.getFiles().hasNext() && !current.getFolders().hasNext() && !current.isTrashed()) {
        var parents = current.getParents();
        current.setTrashed(true);
        current = parents.hasNext() ? parents.next() : null;
      } else {
        break;
      }
    }
  } catch (e) {
    // Non-fatal pruning error
  }
}

function reconcileDriveFileTombstones_(ss) {
  var rows = readSheetValues_(ss, 'FileMetadata');
  var nowIso = new Date().toISOString();
  var changed = false;
  var deletedFileIds = [];
  var restoredFileIds = [];
  var activeFiles = [];

  for (var i = 0; i < rows.length; i++) {
    var fileId = serializeStr_(rows[i][0]);
    var imageId = serializeStr_(rows[i][2]);
    var driveId = serializeStr_(rows[i][10]);
    var deletedAt = serializeStr_(rows[i][16]);

    if (driveId) {
      try {
        var df = DriveApp.getFileById(driveId);
        var trashed = df.isTrashed();
        if (trashed && !deletedAt) {
          rows[i][16] = nowIso;
          rows[i][15] = nowIso;
          deletedAt = nowIso;
          changed = true;
          deletedFileIds.push(fileId);
          if (imageId) deletedFileIds.push(imageId);
        } else if (!trashed && deletedAt) {
          rows[i][16] = '';
          rows[i][15] = nowIso;
          deletedAt = '';
          changed = true;
          restoredFileIds.push(fileId);
          if (imageId) restoredFileIds.push(imageId);
        }
      } catch (e) {
        // Ignore transient lookup errors
      }
    }

    if (deletedAt) {
      deletedFileIds.push(fileId);
      if (imageId) deletedFileIds.push(imageId);
    } else {
      activeFiles.push({
        fileId: fileId,
        imageId: imageId,
        userId: serializeStr_(rows[i][1]),
        hasDriveFile: Boolean(driveId),
        updatedAt: serializeStr_(rows[i][15]),
      });
    }
  }

  if (changed) {
    replaceSheetData_(ss, 'FileMetadata', rows);
    PropertiesService.getScriptProperties().setProperty('DATA_REVISION', String(Date.now()));
  }

  return {
    deletedFileIds: deletedFileIds,
    restoredFileIds: restoredFileIds,
    activeFiles: activeFiles,
  };
}

/**
 * Multi-tier backend search fallback (case-insensitive, whitespace-trimmed).
 */
function searchRecordsFallback(query) {
  var q = String(query || '').trim().toLowerCase();
  if (!q) return { ok: true, exams: [], courses: [], questions: [], users: [] };

  try {
    var ss = resolveSystemDatabase_();
    if (!ss) return { ok: false, exams: [], courses: [], questions: [], users: [] };

    var exams = readExamsFromSheet_(ss).filter(function (e) {
      return (e.id && e.id.toLowerCase() === q) ||
        (e.title && e.title.toLowerCase().indexOf(q) !== -1) ||
        (e.description && e.description.toLowerCase().indexOf(q) !== -1);
    });

    var courses = readCoursesFromSheet_(ss).filter(function (c) {
      return (c.id && c.id.toLowerCase() === q) ||
        (c.code && c.code.toLowerCase().indexOf(q) !== -1) ||
        (c.name && c.name.toLowerCase().indexOf(q) !== -1);
    });

    var questions = readQuestionsFromSheet_(ss).filter(function (qu) {
      return (qu.id && qu.id.toLowerCase() === q) ||
        (qu.prompt && qu.prompt.toLowerCase().indexOf(q) !== -1);
    });

    var users = readUsersFromSheet_(ss).filter(function (u) {
      return (u.id && u.id.toLowerCase() === q) ||
        (u.username && u.username.toLowerCase().indexOf(q) !== -1) ||
        (u.email && u.email.toLowerCase().indexOf(q) !== -1) ||
        (u.fullName && u.fullName.toLowerCase().indexOf(q) !== -1);
    });

    return {
      ok: true,
      exams: exams,
      courses: courses,
      questions: questions,
      users: users,
    };
  } catch (err) {
    Logger.log('[searchRecordsFallback] Error: ' + err);
    return { ok: false, exams: [], courses: [], questions: [], users: [] };
  }
}

function computeSha256Hex_(bytes) {
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes);
  var hex = [];
  for (var i = 0; i < digest.length; i++) {
    var v = (digest[i] < 0 ? digest[i] + 256 : digest[i]).toString(16);
    hex.push(v.length === 1 ? '0' + v : v);
  }
  return hex.join('');
}

function resolveStoragePartitionFolder_(folderPath) {
  var props = PropertiesService.getScriptProperties();
  var storageId = props.getProperty('STORAGE_FOLDER_ID');
  var current = null;
  if (storageId) {
    try {
      current = DriveApp.getFolderById(storageId);
    } catch (e) {
      current = null;
    }
  }
  if (!current) {
    var rootId = props.getProperty('ROOT_FOLDER_ID');
    var rootFolder = rootId ? DriveApp.getFolderById(rootId) : DriveApp.getRootFolder();
    var it = rootFolder.getFoldersByName('Storage');
    current = it.hasNext() ? it.next() : rootFolder.createFolder('Storage');
    props.setProperty('STORAGE_FOLDER_ID', current.getId());
  }

  var segments = String(folderPath || '').split('/').filter(function (s) {
    return s && s !== 'Storage';
  });
  for (var i = 0; i < segments.length; i++) {
    var seg = segments[i];
    var subIt = current.getFoldersByName(seg);
    current = subIt.hasNext() ? subIt.next() : current.createFolder(seg);
  }
  return current;
}


/* ============================================================================
 * Server-Side Custom Authentication (Username/Password + PBKDF2-HMAC-SHA-256)
 * ========================================================================== */

function authenticateUser(identifier, password, rememberMe) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { ok: false, errorCode: 'LOCK_BUSY' };
  }

  try {
    var ss = resolveSystemDatabase_();
    if (!ss) return { ok: false, errorCode: 'DB_UNAVAILABLE' };

    // Verify and heal protected roles/statuses/settings before login
    verifyAndHealIntegrityRegistries_(ss);

    var normalized = normLower_(identifier);
    var rawPwd = String(password || '');

    // Server-side failed-login rate limiting via CacheService (5 attempts / 15 min)
    var cache = CacheService.getScriptCache();
    var rateKey = 'login_fail_' + Utilities.base64Encode(Utilities.newBlob(normalized).getBytes()).slice(0, 40);
    var failCount = Number(cache.get(rateKey) || 0);
    if (failCount >= 5) {
      appendAuthMailAuditLog_(ss, normalized || 'anonymous', 'LOGIN_RATE_LIMITED', normalized || 'anonymous', '15m_window');
      return { ok: false, errorCode: 'RATE_LIMITED' };
    }

    var cols = readUserHeadersMap_(ss);
    var rows = readSheetValues_(ss, 'Users');

    var matchedRow = null;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var uname = cols.username !== -1 ? normLower_(r[cols.username]) : '';
      var uemail = cols.email !== -1 ? normLower_(r[cols.email]) : '';
      if ((uname && uname === normalized) || (uemail && uemail === normalized)) {
        matchedRow = r;
        break;
      }
    }

    if (!matchedRow) {
      cache.put(rateKey, String(failCount + 1), 900);
      return { ok: false, errorCode: 'INVALID_CREDENTIALS' };
    }

    var userId = cols.id !== -1 ? serializeStr_(matchedRow[cols.id]) : '';
    var resetMapCheck = getForcePasswordResetMap_();
    var storedHash = cols.passwordHash !== -1 ? serializeStr_(matchedRow[cols.passwordHash]) : '';
    if ((userId && resetMapCheck[userId]) || !storedHash) {
      cache.put(rateKey, String(failCount + 1), 900);
      return { ok: false, errorCode: 'PASSWORD_RESET_REQUIRED' };
    }

    if (!verifyCodePasswordPbkdf2_(rawPwd, storedHash)) {
      cache.put(rateKey, String(failCount + 1), 900);
      return { ok: false, errorCode: 'INVALID_CREDENTIALS' };
    }

    cache.remove(rateKey);

    var userId = cols.id !== -1 ? serializeStr_(matchedRow[cols.id]) : '';
    var userId = cols.id !== -1 ? serializeStr_(matchedRow[cols.id]) : '';
    var status = cols.status !== -1 ? serializeStr_(matchedRow[cols.status]) : 'active';
    if (status === 'suspended') {
      return { ok: false, errorCode: 'ACCOUNT_SUSPENDED' };
    }

    var nowMs = Date.now();
    var nowIso = new Date(nowMs).toISOString();
    var ttlMs = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
    var expiresAt = new Date(nowMs + ttlMs).toISOString();
    var sessionId = 'ses-' + Utilities.getUuid();

    var sessRows = readSheetValues_(ss, 'Sessions');
    var keptSess = [];
    for (var s = 0; s < sessRows.length; s++) {
      var st = serializeStr_(sessRows[s][2]);
      var exp = serializeStr_(sessRows[s][4]);
      if (st === 'active' && exp && exp <= nowIso) {
        sessRows[s][2] = 'expired';
      }
      keptSess.push(sessRows[s]);
    }
    keptSess.push([sessionId, userId, 'active', nowIso, expiresAt, '']);
    replaceSheetData_(ss, 'Sessions', keptSess);

    var avatarMap = readUserAvatarMetadataMap_(ss);
    var avatarMeta = avatarMap[userId] || { avatarId: '', avatarDataUrl: null };
    var resetMap = getForcePasswordResetMap_();
    var primaryAccountId = PropertiesService.getScriptProperties().getProperty('PRIMARY_ACCOUNT_ID') || '';

    return {
      ok: true,
      sessionId: sessionId,
      expiresAt: expiresAt,
      user: {
        id: userId,
        username: cols.username !== -1 ? serializeStr_(matchedRow[cols.username]) : '',
        email: cols.email !== -1 ? serializeStr_(matchedRow[cols.email]) : '',
        phone: cols.phone !== -1 ? serializeStr_(matchedRow[cols.phone]) : '',
        password: '',
        fullName: cols.fullName !== -1 ? serializeStr_(matchedRow[cols.fullName]) : '',
        role: (cols.role !== -1 ? serializeStr_(matchedRow[cols.role]) : '') || 'student',
        status: status,
        avatarId: avatarMeta.avatarId || '',
        avatarDataUrl: avatarMeta.avatarDataUrl || null,
        mustChangePassword: Boolean(resetMap[userId]),
        isPrimaryAccount: Boolean(primaryAccountId && userId === primaryAccountId),
        createdAt: cols.createdAt !== -1 ? serializeStr_(matchedRow[cols.createdAt]) : '',
        updatedAt: cols.updatedAt !== -1 ? serializeStr_(matchedRow[cols.updatedAt]) : '',
      },
    };
  } finally {
    lock.releaseLock();
  }
}

function registerUser(payload) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { ok: false, errorCode: 'LOCK_BUSY' };
  }

  try {
    var ss = resolveSystemDatabase_();
    if (!ss) return { ok: false, errorCode: 'DB_UNAVAILABLE' };

    // Verify and heal protected roles/statuses/settings before login
    verifyAndHealIntegrityRegistries_(ss);

    var settings = readSettingsFromSheetCached_(ss);
    if (settings && settings.allowRegistration === false) {
      return { ok: false, errorCode: 'REGISTRATION_DISABLED' };
    }

    var username = normLower_(payload && payload.username);
    var email = normLower_(payload && payload.email);
    var phone = normPhone_(payload && payload.phone);
    var fullName = normText_(payload && payload.fullName);
    var password = String((payload && payload.password) || '');

    if (!isStrongPasswordServer_(password)) {
      return { ok: false, errorCode: 'WEAK_PASSWORD' };
    }

    var cols = readUserHeadersMap_(ss);
    var rows = readSheetValues_(ss, 'Users');
    for (var i = 0; i < rows.length; i++) {
      var uName = cols.username !== -1 ? normLower_(rows[i][cols.username]) : '';
      var uMail = cols.email !== -1 ? normLower_(rows[i][cols.email]) : '';
      if (uName === username) {
        return { ok: false, errorCode: 'DUPLICATE_USERNAME' };
      }
      if (uMail === email) {
        return { ok: false, errorCode: 'DUPLICATE_EMAIL' };
      }
    }

    var nowIso = new Date().toISOString();
    var userId = 'u-' + Utilities.getUuid();
    var passwordHash = hashCodePasswordPbkdf2_(password);

    rows.push([
      userId,
      username,
      email,
      phone,
      passwordHash,
      fullName,
      'student',
      'active',
      nowIso,
      nowIso,
    ]);
    replaceSheetData_(ss, 'Users', rows);
    updateSingleUserRegistryEntry_(userId, 'student', 'active');

    return {
      ok: true,
      user: {
        id: userId,
        username: username,
        email: email,
        phone: phone,
        password: '',
        fullName: fullName,
        role: 'student',
        status: 'active',
        avatarId: 'avatar-01',
        avatarDataUrl: null,
        mustChangePassword: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    };
  } finally {
    lock.releaseLock();
  }
}

function changeUserPassword(userId, currentPassword, newPassword, currentSessionId) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { ok: false, errorCode: 'LOCK_BUSY' };
  }

  try {
    if (!isStrongPasswordServer_(newPassword)) {
      return { ok: false, errorCode: 'WEAK_PASSWORD' };
    }

    var ss = resolveSystemDatabase_();
    if (!ss) return { ok: false, errorCode: 'DB_UNAVAILABLE' };

    // Verify and heal protected roles/statuses/settings before login
    verifyAndHealIntegrityRegistries_(ss);

    var cols = readUserHeadersMap_(ss);
    var rows = readSheetValues_(ss, 'Users');
    var nowIso = new Date().toISOString();
    var found = false;
    var userRole = 'student';
    var userStatus = 'active';
    var cleanUserId = normId_(userId);

    for (var i = 0; i < rows.length; i++) {
      if (cols.id !== -1 && normId_(rows[i][cols.id]) === cleanUserId) {
        var storedHash = cols.passwordHash !== -1 ? serializeStr_(rows[i][cols.passwordHash]) : '';
        if (!verifyCodePasswordPbkdf2_(String(currentPassword || ''), storedHash)) {
          return { ok: false, errorCode: 'WRONG_CURRENT_PASSWORD' };
        }
        rows[i][cols.passwordHash] = hashCodePasswordPbkdf2_(String(newPassword || ''));
        if (cols.updatedAt !== -1) rows[i][cols.updatedAt] = nowIso;
        userRole = cols.role !== -1 ? serializeStr_(rows[i][cols.role]) || 'student' : 'student';
        userStatus = cols.status !== -1 ? serializeStr_(rows[i][cols.status]) || 'active' : 'active';
        found = true;
        break;
      }
    }

    if (!found) return { ok: false, errorCode: 'USER_NOT_FOUND' };

    replaceSheetData_(ss, 'Users', rows);
    updateSingleUserRegistryEntry_(cleanUserId, userRole, userStatus);
    revokeSessionsForUser_(ss, cleanUserId, nowIso, currentSessionId || '');
    var resetMap = getForcePasswordResetMap_();
    if (resetMap[cleanUserId]) {
      delete resetMap[cleanUserId];
      saveForcePasswordResetMap_(resetMap);
    }

    return { ok: true, updatedAt: nowIso };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
 * Self-Contained PBKDF2-HMAC-SHA-256 Helpers (Java Byte[] Safe)
 * ========================================================================== */

function hexToBase64_(hex) {
  var clean = String(hex || '').replace(/[^0-9a-fA-F]/g, '');
  if (clean.length % 2 === 1) clean = '0' + clean;
  var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  var bytes = [];
  for (var i = 0; i < clean.length; i += 2) {
    bytes.push(parseInt(clean.substr(i, 2), 16));
  }
  var out = '';
  for (var j = 0; j < bytes.length; j += 3) {
    var b1 = bytes[j];
    var b2 = j + 1 < bytes.length ? bytes[j + 1] : 0;
    var b3 = j + 2 < bytes.length ? bytes[j + 2] : 0;
    var triplet = (b1 << 16) | (b2 << 8) | b3;
    out += chars.charAt((triplet >> 18) & 63);
    out += chars.charAt((triplet >> 12) & 63);
    out += j + 1 < bytes.length ? chars.charAt((triplet >> 6) & 63) : '=';
    out += j + 2 < bytes.length ? chars.charAt(triplet & 63) : '=';
  }
  return out;
}

function bytesToHex_(bytes) {
  var hex = [];
  for (var i = 0; i < bytes.length; i++) {
    var v = (bytes[i] < 0 ? bytes[i] + 256 : bytes[i]).toString(16);
    hex.push(v.length === 1 ? '0' + v : v);
  }
  return hex.join('');
}

function generateSecureRandomHex_(numBytes) {
  var seedStr = Utilities.getUuid() + ':' + Utilities.getUuid() + ':' + Date.now();
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, seedStr);
  return bytesToHex_(digest).slice(0, numBytes * 2);
}

function computePbkdf2HmacSha256_(passwordStr, saltHex, iterations) {
  var pwdBytes = Utilities.newBlob(String(passwordStr || '')).getBytes();
  var saltCounterBytes = Utilities.base64Decode(hexToBase64_(saltHex + '00000001'));
  var uBytes = Utilities.computeHmacSha256Signature(saltCounterBytes, pwdBytes);
  var tArr = new Array(uBytes.length);
  for (var k = 0; k < uBytes.length; k++) {
    tArr[k] = uBytes[k];
  }
  for (var iter = 2; iter <= iterations; iter++) {
    uBytes = Utilities.computeHmacSha256Signature(uBytes, pwdBytes);
    for (var j = 0; j < uBytes.length; j++) {
      tArr[j] = tArr[j] ^ uBytes[j];
    }
  }
  return bytesToHex_(tArr);
}

function hashCodePasswordPbkdf2_(passwordStr) {
  var saltHex = generateSecureRandomHex_(16);
  var iterations = 600;
  var hashHex = computePbkdf2HmacSha256_(passwordStr, saltHex, iterations);
  return saltHex + '$' + iterations + '$' + hashHex;
}

function isCodePbkdf2Hash_(val) {
  var parts = String(val || '').split('$');
  if (parts.length !== 3) return false;
  return /^[0-9a-fA-F]{16,}$/.test(parts[0]) && /^\d+$/.test(parts[1]) && /^[0-9a-fA-F]{64}$/.test(parts[2]);
}

function constantTimeEquals_(a, b) {
  var sa = String(a || '');
  var sb = String(b || '');
  var diff = sa.length ^ sb.length;
  var maxLen = Math.max(sa.length, sb.length);
  for (var i = 0; i < maxLen; i++) {
    var ca = i < sa.length ? sa.charCodeAt(i) : 0;
    var cb = i < sb.length ? sb.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

function verifyCodePasswordPbkdf2_(passwordStr, storedHash) {
  if (!storedHash) return false;
  if (!isCodePbkdf2Hash_(storedHash)) {
    return constantTimeEquals_(passwordStr, storedHash);
  }
  var parts = storedHash.split('$');
  var saltHex = parts[0];
  var iterations = Number(parts[1]);
  var expectedHex = parts[2];
  var computedHex = computePbkdf2HmacSha256_(passwordStr, saltHex, iterations);
  return constantTimeEquals_(computedHex, expectedHex);
}


function validateActiveSession_(ss, users, activeSessionId) {
  if (!activeSessionId) return true;
  var sessRows = readSheetValues_(ss, 'Sessions');
  if (!sessRows.length) return true;
  var nowIso = new Date().toISOString();
  for (var i = sessRows.length - 1; i >= 0; i--) {
    if (serializeStr_(sessRows[i][0]) === activeSessionId) {
      var uid = serializeStr_(sessRows[i][1]);
      var st = serializeStr_(sessRows[i][2]);
      var exp = serializeStr_(sessRows[i][4]);
      if (st !== 'active' || (exp && exp <= nowIso)) {
        return false;
      }
      for (var u = 0; u < users.length; u++) {
        if (users[u].id === uid) {
          return users[u].status !== 'suspended' && users[u].status !== 'inactive';
        }
      }
      return false;
    }
  }
  return false;
}

function isStrongPasswordServer_(password) {
  var p = String(password || '');
  return p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p);
}

/**
 * First-run Primary Admin Account Bootstrap (`u-primary`).
 * Locks PRIMARY_BOOTSTRAP_LOCKED = 'true' and PRIMARY_ACCOUNT_ID = 'u-primary',
 * and does NOT auto-login.
 */
function completePrimaryBootstrap(payload) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { ok: false, errorCode: 'LOCK_BUSY' };
  }

  try {
    var props = PropertiesService.getScriptProperties();
    if (props.getProperty('PRIMARY_BOOTSTRAP_LOCKED') === 'true' ||
        props.getProperty('PRIMARY_ACCOUNT_ID')) {
      return { ok: false, errorCode: 'ALREADY_BOOTSTRAPPED' };
    }

    var ss = resolveSystemDatabase_();
    if (!ss) return { ok: false, errorCode: 'DB_UNAVAILABLE' };

    // Verify and heal protected roles/statuses/settings before login
    verifyAndHealIntegrityRegistries_(ss);

    var username = normLower_(payload && payload.username);
    var email = normLower_(payload && payload.email);
    var fullName = normText_(payload && payload.fullName);
    var phone = normPhone_(payload && payload.phone);
    var password = String((payload && payload.password) || '');

    if (!username || !email || !fullName || !isStrongPasswordServer_(password)) {
      return { ok: false, errorCode: 'WEAK_OR_INVALID_INPUT' };
    }

    var cols = readUserHeadersMap_(ss);
    var rows = readSheetValues_(ss, 'Users');
    var keptRows = [];

    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var rid = cols.id !== -1 ? normId_(r[cols.id]) : '';
      // Clean up blank rows or orphaned u-primary row
      if (!rid || rid === 'u-primary') continue;
      var uname = cols.username !== -1 ? normLower_(r[cols.username]) : '';
      var uemail = cols.email !== -1 ? normLower_(r[cols.email]) : '';
      if (uname === username) return { ok: false, errorCode: 'DUPLICATE_USERNAME' };
      if (uemail === email) return { ok: false, errorCode: 'DUPLICATE_EMAIL' };
      keptRows.push(r);
    }

    var nowIso = new Date().toISOString();
    var passwordHash = hashCodePasswordPbkdf2_(password);
    keptRows.unshift([
      'u-primary',
      username,
      email,
      phone,
      passwordHash,
      fullName,
      'admin',
      'active',
      nowIso,
      nowIso,
    ]);
    replaceSheetData_(ss, 'Users', keptRows);

    props.setProperty('PRIMARY_ACCOUNT_ID', 'u-primary');
    props.setProperty('PRIMARY_BOOTSTRAP_LOCKED', 'true');
    updateSingleUserRegistryEntry_('u-primary', 'admin', 'active');

    // Record in ActivityLogs via batch setValues
    var logsSheet = ss.getSheetByName('ActivityLogs');
    if (logsSheet) {
      var nextLogRow = logsSheet.getLastRow() + 1;
      logsSheet.getRange(nextLogRow, 1, 1, 7).setValues([[
        'log-' + Date.now(),
        'u-primary',
        'primary_bootstrap_complete',
        'auth',
        'u-primary',
        username,
        nowIso,
      ]]);
    }

    try {
      CacheService.getScriptCache().removeAll(['setup_status', 'auth_bootstrap_state']);
    } catch (e) {}

    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Transfer Primary Ownership from current Primary Account to another active admin
 * after current-password verification.
 */
function transferPrimaryOwnership(fromUserId, currentPassword, toUserId) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { ok: false, errorCode: 'LOCK_BUSY' };
  }

  try {
    var props = PropertiesService.getScriptProperties();
    var activePrimaryId = props.getProperty('PRIMARY_ACCOUNT_ID') || '';
    if (!activePrimaryId || activePrimaryId !== fromUserId) {
      return { ok: false, errorCode: 'UNAUTHORIZED' };
    }
    if (!toUserId || toUserId === fromUserId) {
      return { ok: false, errorCode: 'INVALID_TARGET' };
    }

    var ss = resolveSystemDatabase_();
    if (!ss) return { ok: false, errorCode: 'DB_UNAVAILABLE' };

    // Verify and heal protected roles/statuses/settings before login
    verifyAndHealIntegrityRegistries_(ss);

    var cols = readUserHeadersMap_(ss);
    var rows = readSheetValues_(ss, 'Users');
    var fromRow = null;
    var toRow = null;

    for (var i = 0; i < rows.length; i++) {
      var rid = cols.id !== -1 ? serializeStr_(rows[i][cols.id]) : '';
      if (rid === fromUserId) fromRow = rows[i];
      if (rid === toUserId) toRow = rows[i];
    }

    if (!fromRow || !toRow) {
      return { ok: false, errorCode: 'USER_NOT_FOUND' };
    }
    if (serializeStr_(toRow[cols.role]) !== 'admin' || serializeStr_(toRow[cols.status]) !== 'active') {
      return { ok: false, errorCode: 'TARGET_NOT_ACTIVE_ADMIN' };
    }

    var storedHash = serializeStr_(fromRow[cols.passwordHash]);
    if (!verifyCodePasswordPbkdf2_(String(currentPassword || ''), storedHash)) {
      return { ok: false, errorCode: 'WRONG_CURRENT_PASSWORD' };
    }

    var nowIso = new Date().toISOString();
    props.setProperty('PRIMARY_ACCOUNT_ID', toUserId);
    props.setProperty('PRIMARY_BOOTSTRAP_LOCKED', 'true');

    revokeSessionsForUser_(ss, fromUserId, nowIso);
    revokeSessionsForUser_(ss, toUserId, nowIso);

    var logsSheet = ss.getSheetByName('ActivityLogs');
    if (logsSheet) {
      var nextLogRow = logsSheet.getLastRow() + 1;
      logsSheet.getRange(nextLogRow, 1, 1, 7).setValues([[
        'log-' + Date.now(),
        fromUserId,
        'transfer_primary_ownership',
        'settings',
        toUserId,
        fromUserId + ' -> ' + toUserId,
        nowIso,
      ]]);
    }

    return { ok: true, newPrimaryAccountId: toUserId, transferredAt: nowIso };
  } finally {
    lock.releaseLock();
  }
}


/* ============================================================================
 * ScriptProperties-Safe Integrity Registries & Self-Healing Invariants
 * ========================================================================== */

function readUserRoleStatusRegistry_() {
  var props = PropertiesService.getScriptProperties();
  try {
    var chunkCountStr = props.getProperty('USER_ROLE_STATUS_REGISTRY_CHUNKS');
    if (chunkCountStr) {
      var cnt = Number(chunkCountStr);
      var raw = '';
      for (var c = 0; c < cnt; c++) {
        raw += props.getProperty('USER_ROLE_STATUS_REGISTRY_' + c) || '';
      }
      return raw ? JSON.parse(raw) : {};
    }
    var single = props.getProperty('USER_ROLE_STATUS_REGISTRY');
    return single ? JSON.parse(single) : {};
  } catch (e) {
    return {};
  }
}

function writeUserRoleStatusRegistry_(registry) {
  var props = PropertiesService.getScriptProperties();
  var serialized = JSON.stringify(registry || {});
  props.deleteProperty('USER_ROLE_STATUS_REGISTRY');
  var oldChunks = Number(props.getProperty('USER_ROLE_STATUS_REGISTRY_CHUNKS') || 0);
  for (var k = 0; k < oldChunks; k++) {
    props.deleteProperty('USER_ROLE_STATUS_REGISTRY_' + k);
  }
  props.deleteProperty('USER_ROLE_STATUS_REGISTRY_CHUNKS');

  if (serialized.length <= 8000) {
    props.setProperty('USER_ROLE_STATUS_REGISTRY', serialized);
  } else {
    var chunkSize = 8000;
    var chunks = Math.ceil(serialized.length / chunkSize);
    props.setProperty('USER_ROLE_STATUS_REGISTRY_CHUNKS', String(chunks));
    for (var ch = 0; ch < chunks; ch++) {
      props.setProperty('USER_ROLE_STATUS_REGISTRY_' + ch, serialized.slice(ch * chunkSize, (ch + 1) * chunkSize));
    }
  }
}

function saveUserRoleStatusRegistry_(users) {
  var registry = {};
  for (var i = 0; i < users.length; i++) {
    var u = users[i];
    if (u && u.id) {
      registry[u.id] = (u.role || 'student') + '|' + (u.status || 'active');
    }
  }
  writeUserRoleStatusRegistry_(registry);
}

function updateSingleUserRegistryEntry_(userId, role, status) {
  var registry = readUserRoleStatusRegistry_();
  registry[userId] = (role || 'student') + '|' + (status || 'active');
  writeUserRoleStatusRegistry_(registry);
}

function saveSettingsIntegrityRegistry_(settings) {
  if (!settings || typeof settings !== 'object') return;
  PropertiesService.getScriptProperties().setProperty(
    'SETTINGS_INTEGRITY_REGISTRY',
    JSON.stringify(settings)
  );
}

function verifyAndHealIntegrityRegistries_(ss) {
  var props = PropertiesService.getScriptProperties();
  var primaryId = props.getProperty('PRIMARY_ACCOUNT_ID') || '';
  var userReg = readUserRoleStatusRegistry_();
  var hasUserReg = Object.keys(userReg).length > 0;

  // 1) Check Users role & status against compact registry + PRIMARY_ACCOUNT_ID
  var usersSheet = ss.getSheetByName('Users');
  if (usersSheet && usersSheet.getLastRow() >= 2 && (hasUserReg || primaryId)) {
    var cols = readUserHeadersMap_(ss);
    var uLastRow = usersSheet.getLastRow();
    var uLastCol = usersSheet.getLastColumn();
    var uValues = usersSheet.getRange(2, 1, uLastRow - 1, uLastCol).getValues();
    var uHealed = false;
    var nowIso = new Date().toISOString();

    for (var r = 0; r < uValues.length; r++) {
      var uid = cols.id !== -1 ? serializeStr_(uValues[r][cols.id]) : '';
      if (!uid) continue;

      var expectedPair = userReg[uid];
      var expectedRole = null;
      var expectedStatus = null;
      if (expectedPair) {
        var parts = String(expectedPair).split('|');
        expectedRole = parts[0] || null;
        expectedStatus = parts[1] || null;
      }
      if (primaryId && uid === primaryId) {
        expectedRole = 'admin';
        expectedStatus = 'active';
      }

      if (expectedRole && cols.role !== -1 && serializeStr_(uValues[r][cols.role]) !== expectedRole) {
        uValues[r][cols.role] = expectedRole;
        if (cols.updatedAt !== -1) uValues[r][cols.updatedAt] = nowIso;
        uHealed = true;
      }
      if (expectedStatus && cols.status !== -1 && serializeStr_(uValues[r][cols.status]) !== expectedStatus) {
        uValues[r][cols.status] = expectedStatus;
        if (cols.updatedAt !== -1) uValues[r][cols.updatedAt] = nowIso;
        uHealed = true;
      }
    }

    if (uHealed) {
      var lock = LockService.getScriptLock();
      if (lock.tryLock(10000)) {
        try {
          usersSheet.getRange(2, 1, uLastRow - 1, uLastCol).setValues(uValues);
        } finally {
          lock.releaseLock();
        }
      }
    }
  }

  // 2) Check critical Settings against SETTINGS_INTEGRITY_REGISTRY
  var settingsRegRaw = props.getProperty('SETTINGS_INTEGRITY_REGISTRY');
  if (settingsRegRaw && settingsRegRaw !== '{}') {
    try {
      var expectedSettings = JSON.parse(settingsRegRaw);
      var currentSettings = readSettingsFromSheet_(ss);
      if (currentSettings) {
        var sKeys = Object.keys(expectedSettings);
        var sMismatch = false;
        for (var k = 0; k < sKeys.length; k++) {
          var key = sKeys[k];
          if (JSON.stringify(currentSettings[key]) !== JSON.stringify(expectedSettings[key])) {
            sMismatch = true;
            break;
          }
        }
        if (sMismatch) {
          var sLock = LockService.getScriptLock();
          if (sLock.tryLock(10000)) {
            try {
              replaceSheetData_(ss, 'Settings', mapSettingsToRows_(expectedSettings, new Date().toISOString()));
              invalidateReferenceCache_('ref_settings');
            } finally {
              sLock.releaseLock();
            }
          }
        }
      }
    } catch (e) {
      // Ignore malformed JSON
    }
  }
}

/**
 * Deterministic derived-field invariant check & self-healing for Exams.totalPoints
 * and Submissions (totalScore, percentage, passed). Zero writes when clean.
 */
function verifyAndHealTransactionalInvariants_(ss) {
  var questionsSheet = ss.getSheetByName('Questions');
  var examsSheet = ss.getSheetByName('Exams');
  var subsSheet = ss.getSheetByName('Submissions');
  if (!questionsSheet || !examsSheet || !subsSheet) return;

  // Build Question points map using dynamic header lookups
  var qLastRow = questionsSheet.getLastRow();
  var qPointsMap = {};
  if (qLastRow >= 2) {
    var qHeaders = questionsSheet.getRange(1, 1, 1, questionsSheet.getLastColumn()).getValues()[0].map(function (h) { return String(h || '').trim(); });
    var qIdIdx = qHeaders.indexOf('id');
    var qPtsIdx = qHeaders.indexOf('points');
    if (qIdIdx !== -1 && qPtsIdx !== -1) {
      var qVals = questionsSheet.getRange(2, 1, qLastRow - 1, qHeaders.length).getValues();
      for (var q = 0; q < qVals.length; q++) {
        qPointsMap[serializeStr_(qVals[q][qIdIdx])] = Number(qVals[q][qPtsIdx] || 0);
      }
    }
  }

  // 1) Heal Exams.totalPoints if tampered externally
  var eLastRow = examsSheet.getLastRow();
  var examPassingMap = {};
  if (eLastRow >= 2) {
    var eHeaders = examsSheet.getRange(1, 1, 1, examsSheet.getLastColumn()).getValues()[0].map(function (h) { return String(h || '').trim(); });
    var eIdIdx = eHeaders.indexOf('id');
    var eQIdsIdx = eHeaders.indexOf('questionIdsJson');
    var eTotalIdx = eHeaders.indexOf('totalPoints');
    var ePassIdx = eHeaders.indexOf('passingPercentage');
    var eUpdIdx = eHeaders.indexOf('updatedAt');

    if (eIdIdx !== -1 && eQIdsIdx !== -1 && eTotalIdx !== -1) {
      var eVals = examsSheet.getRange(2, 1, eLastRow - 1, eHeaders.length).getValues();
      var eHealed = false;
      var nowIso = new Date().toISOString();

      for (var e = 0; e < eVals.length; e++) {
        var eid = serializeStr_(eVals[e][eIdIdx]);
        if (ePassIdx !== -1) examPassingMap[eid] = Number(eVals[e][ePassIdx] || 0);
        var qIds = parseJsonSafe_(eVals[e][eQIdsIdx], []);
        if (Array.isArray(qIds) && qIds.length > 0 && Object.keys(qPointsMap).length > 0) {
          var expectedTotal = 0;
          for (var qi = 0; qi < qIds.length; qi++) {
            expectedTotal += Number(qPointsMap[String(qIds[qi])] || 0);
          }
          if (expectedTotal > 0 && Number(eVals[e][eTotalIdx]) !== expectedTotal) {
            eVals[e][eTotalIdx] = expectedTotal;
            if (eUpdIdx !== -1) eVals[e][eUpdIdx] = nowIso;
            eHealed = true;
          }
        }
      }

      if (eHealed) {
        var eLock = LockService.getScriptLock();
        if (eLock.tryLock(10000)) {
          try {
            examsSheet.getRange(2, 1, eLastRow - 1, eHeaders.length).setValues(eVals);
          } finally {
            eLock.releaseLock();
          }
        }
      }
    }
  }

  // 2) Heal Submissions (totalScore, percentage, passed) for graded submissions if tampered
  var sLastRow = subsSheet.getLastRow();
  if (sLastRow >= 2) {
    var sHeaders = subsSheet.getRange(1, 1, 1, subsSheet.getLastColumn()).getValues()[0].map(function (h) { return String(h || '').trim(); });
    var sExamIdx = sHeaders.indexOf('examId');
    var sStatusIdx = sHeaders.indexOf('status');
    var sAnsIdx = sHeaders.indexOf('answersJson');
    var sScoreIdx = sHeaders.indexOf('totalScore');
    var sMaxIdx = sHeaders.indexOf('maxScore');
    var sPctIdx = sHeaders.indexOf('percentage');
    var sPassedIdx = sHeaders.indexOf('passed');

    if (sExamIdx !== -1 && sStatusIdx !== -1 && sAnsIdx !== -1 && sScoreIdx !== -1 && sMaxIdx !== -1 && sPctIdx !== -1 && sPassedIdx !== -1) {
      var sVals = subsSheet.getRange(2, 1, sLastRow - 1, sHeaders.length).getValues();
      var sHealed = false;

      for (var s = 0; s < sVals.length; s++) {
        if (serializeStr_(sVals[s][sStatusIdx]) !== 'graded') continue;
        var answers = parseJsonSafe_(sVals[s][sAnsIdx], []);
        if (!Array.isArray(answers) || answers.length === 0) continue;

        var hasAnyAwarded = false;
        var sumScore = 0;
        for (var a = 0; a < answers.length; a++) {
          if (answers[a] && answers[a].awardedPoints !== null && answers[a].awardedPoints !== undefined) {
            hasAnyAwarded = true;
            sumScore += Number(answers[a].awardedPoints || 0);
          }
        }
        if (!hasAnyAwarded) continue;

        var maxScore = Number(sVals[s][sMaxIdx] || 0);
        if (maxScore <= 0) continue;

        var expectedPct = Math.round((sumScore / maxScore) * 10000) / 100;
        var passThreshold = examPassingMap[serializeStr_(sVals[s][sExamIdx])];
        var expectedPassed = passThreshold !== undefined ? expectedPct >= passThreshold : serializeBool_(sVals[s][sPassedIdx]);

        if (Number(sVals[s][sScoreIdx]) !== sumScore ||
            Math.abs(Number(sVals[s][sPctIdx]) - expectedPct) > 0.05 ||
            serializeBool_(sVals[s][sPassedIdx]) !== expectedPassed) {
          sVals[s][sScoreIdx] = sumScore;
          sVals[s][sPctIdx] = expectedPct;
          sVals[s][sPassedIdx] = expectedPassed;
          sHealed = true;
        }
      }

      if (sHealed) {
        var sLock = LockService.getScriptLock();
        if (sLock.tryLock(10000)) {
          try {
            subsSheet.getRange(2, 1, sLastRow - 1, sHeaders.length).setValues(sVals);
          } finally {
            sLock.releaseLock();
          }
        }
      }
    }
  }
}


/* ============================================================================
 * Account Activation & Password Recovery (Option 1 MailApp + Option 4 One-Time Link)
 * ========================================================================== */

function readAuthTokensHeadersMap_(ss) {
  var sheet = ss.getSheetByName('AuthTokens');
  if (!sheet || sheet.getLastColumn() === 0) {
    return {
      tokenId: 0, userId: 1, purpose: 2, tokenHash: 3,
      expiresAt: 4, usedAt: 5, issuedBy: 6, createdAt: 7,
    };
  }
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });
  return {
    tokenId: headers.indexOf('tokenId'),
    userId: headers.indexOf('userId'),
    purpose: headers.indexOf('purpose'),
    tokenHash: headers.indexOf('tokenHash'),
    expiresAt: headers.indexOf('expiresAt'),
    usedAt: headers.indexOf('usedAt'),
    issuedBy: headers.indexOf('issuedBy'),
    createdAt: headers.indexOf('createdAt'),
  };
}

function createAuthTokenRecord_(ss, userId, purpose, issuedBy, ttlMs) {
  var rawToken = generateSecureRandomHex_(24);
  var tokenHash = computeSha256Hex_(Utilities.newBlob(rawToken).getBytes());
  var nowMs = Date.now();
  var nowIso = new Date(nowMs).toISOString();
  var expiresAt = new Date(nowMs + ttlMs).toISOString();
  var tokenId = 'tok-' + Utilities.getUuid();

  var cols = readAuthTokensHeadersMap_(ss);
  var rows = readSheetValues_(ss, 'AuthTokens');
  var kept = [];

  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var rUid = cols.userId !== -1 ? serializeStr_(r[cols.userId]) : '';
    var rPurpose = cols.purpose !== -1 ? serializeStr_(r[cols.purpose]) : '';
    var rUsed = cols.usedAt !== -1 ? serializeStr_(r[cols.usedAt]) : '';
    var rExp = cols.expiresAt !== -1 ? serializeStr_(r[cols.expiresAt]) : '';
    // Keep active unexpired tokens for other users/purposes; expire superseded ones for same user+purpose
    if (rUid === userId && rPurpose === purpose && !rUsed) {
      if (cols.usedAt !== -1) r[cols.usedAt] = nowIso;
    }
    if (!rExp || rExp > nowIso || rUid === userId) {
      kept.push(r);
    }
  }

  var newRow = new Array(8);
  newRow[cols.tokenId !== -1 ? cols.tokenId : 0] = tokenId;
  newRow[cols.userId !== -1 ? cols.userId : 1] = userId;
  newRow[cols.purpose !== -1 ? cols.purpose : 2] = purpose;
  newRow[cols.tokenHash !== -1 ? cols.tokenHash : 3] = tokenHash;
  newRow[cols.expiresAt !== -1 ? cols.expiresAt : 4] = expiresAt;
  newRow[cols.usedAt !== -1 ? cols.usedAt : 5] = '';
  newRow[cols.issuedBy !== -1 ? cols.issuedBy : 6] = issuedBy || 'self';
  newRow[cols.createdAt !== -1 ? cols.createdAt : 7] = nowIso;
  kept.push(newRow);

  replaceSheetData_(ss, 'AuthTokens', kept);

  var serviceUrl = '';
  try {
    serviceUrl = ScriptApp.getService().getUrl() || '';
  } catch (e) {
    serviceUrl = '';
  }
  var oneTimeUrl = serviceUrl
    ? serviceUrl + '#/forgot-password?token=' + encodeURIComponent(rawToken)
    : '#/forgot-password?token=' + encodeURIComponent(rawToken);

  return {
    tokenId: tokenId,
    oneTimeUrl: oneTimeUrl,
    expiresAt: expiresAt,
    createdAt: nowIso,
  };
}

/**
 * Self-service Forgot Password request (Option 1 MailApp + Option 4 Admin Notifications).
 * Always returns { ok: true } to prevent account enumeration.
 */
function requestPasswordReset(identifier) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { ok: true };
  }

  try {
    var ss = resolveSystemDatabase_();
    if (!ss) return { ok: true };

    var normalized = normLower_(identifier);
    if (!normalized) return { ok: true };

    // Rate limit password reset requests via CacheService (5 requests / 15 min)
    var cache = CacheService.getScriptCache();
    var resetRateKey = 'pwd_reset_' + Utilities.base64Encode(Utilities.newBlob(normalized).getBytes()).slice(0, 40);
    var resetCount = Number(cache.get(resetRateKey) || 0);
    if (resetCount >= 5) {
      appendAuthMailAuditLog_(ss, normalized, 'PASSWORD_RESET_RATE_LIMITED', normalized, '15m_window');
      return { ok: false, errorCode: 'RATE_LIMITED' };
    }
    cache.put(resetRateKey, String(resetCount + 1), 900);

    var users = readUsersFromSheet_(ss);
    var matchedUser = null;
    for (var i = 0; i < users.length; i++) {
      var u = users[i];
      if (u.status === 'active' &&
          ((u.username && normLower_(u.username) === normalized) ||
           (u.email && normLower_(u.email) === normalized))) {
        matchedUser = u;
        break;
      }
    }

    if (!matchedUser) {
      return { ok: true };
    }

    var tokenInfo = createAuthTokenRecord_(ss, matchedUser.id, 'password_reset', 'self', 60 * 60 * 1000);

    // 1) Attempt Option 1 (MailApp) delivery
    sendAuthNotificationEmail_(ss, matchedUser, 'password_reset', tokenInfo.oneTimeUrl, '1 ชั่วโมง');

    // 2) Option 4: Notify all active administrators (including u-primary) via Notifications
    var notifications = readNotificationsFromSheet_(ss);
    var nowIso = tokenInfo.createdAt;
    for (var a = 0; a < users.length; a++) {
      var adm = users[a];
      if (adm.role === 'admin' && adm.status === 'active') {
        notifications.unshift({
          id: 'ntf-' + Utilities.getUuid().slice(0, 8),
          userId: adm.id,
          type: 'auth_recovery',
          title: 'คำขอรีเซ็ตรหัสผ่าน',
          message: matchedUser.fullName + ' (' + matchedUser.username + ') ส่งคำขอรีเซ็ตรหัสผ่าน',
          relatedExamId: null,
          relatedSubmissionId: null,
          isRead: false,
          createdAt: nowIso,
        });
      }
    }
    replaceSheetData_(ss, 'Notifications', mapNotificationsToRows_(notifications));

    // 3) Audit log (without raw token)
    appendAuthMailAuditLog_(ss, matchedUser.id, 'PASSWORD_RESET_REQUESTED', matchedUser.id, matchedUser.username);
    PropertiesService.getScriptProperties().setProperty('DATA_REVISION', String(Date.now()));

    return { ok: true };
  } catch (err) {
    Logger.log('[requestPasswordReset] Warning: ' + err);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Admin-issued single-use activation/reset link (Option 4 + optional Option 1 MailApp).
 */
function issueAdminOneTimeLink(actorUserId, targetUserId, purpose) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { ok: false, errorCode: 'LOCK_BUSY' };
  }

  try {
    var ss = resolveSystemDatabase_();
    if (!ss) return { ok: false, errorCode: 'DB_UNAVAILABLE' };

    var users = readUsersFromSheet_(ss);
    var actor = null;
    var target = null;
    for (var i = 0; i < users.length; i++) {
      if (users[i].id === actorUserId) actor = users[i];
      if (users[i].id === targetUserId) target = users[i];
    }

    if (!actor || actor.role !== 'admin' || actor.status !== 'active') {
      return { ok: false, errorCode: 'UNAUTHORIZED' };
    }
    if (!target) {
      return { ok: false, errorCode: 'USER_NOT_FOUND' };
    }

    var primaryId = PropertiesService.getScriptProperties().getProperty('PRIMARY_ACCOUNT_ID') || '';
    if (primaryId && target.id === primaryId && actor.id !== primaryId) {
      return { ok: false, errorCode: 'FORBIDDEN_PRIMARY' };
    }

    var safePurpose = purpose === 'activation' ? 'activation' : 'password_reset';
    var tokenInfo = createAuthTokenRecord_(
      ss,
      target.id,
      safePurpose,
      actor.id,
      24 * 60 * 60 * 1000
    );

    var mailRes = sendAuthNotificationEmail_(ss, target, safePurpose, tokenInfo.oneTimeUrl, '24 ชั่วโมง');
    appendAuthMailAuditLog_(ss, actor.id, 'ONE_TIME_LINK_ISSUED', target.id, safePurpose);
    PropertiesService.getScriptProperties().setProperty('DATA_REVISION', String(Date.now()));

    return {
      ok: true,
      oneTimeUrl: tokenInfo.oneTimeUrl,
      expiresAt: tokenInfo.expiresAt,
      mailSent: Boolean(mailRes && mailRes.sent),
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Verify whether an AuthToken is valid, unexpired, and unused without consuming it.
 */
function verifyAuthTokenStatus(rawToken) {
  try {
    var cleanToken = String(rawToken || '').trim();
    if (!cleanToken) {
      return { ok: false, errorCode: 'TOKEN_INVALID_OR_EXPIRED' };
    }
    var cache = CacheService.getScriptCache();
    var tokenRateKey = 'token_verify_fail_' + Utilities.base64Encode(Utilities.newBlob(cleanToken.slice(0, 16)).getBytes()).slice(0, 40);
    var failCount = Number(cache.get(tokenRateKey) || 0);
    if (failCount >= 5) {
      return { ok: false, errorCode: 'RATE_LIMITED' };
    }

    var ss = resolveSystemDatabase_();
    if (!ss) return { ok: false, errorCode: 'DB_UNAVAILABLE' };

    var tokenHash = computeSha256Hex_(Utilities.newBlob(cleanToken).getBytes());
    var cols = readAuthTokensHeadersMap_(ss);
    var rows = readSheetValues_(ss, 'AuthTokens');
    var nowIso = new Date().toISOString();

    for (var i = rows.length - 1; i >= 0; i--) {
      var rHash = cols.tokenHash !== -1 ? serializeStr_(rows[i][cols.tokenHash]) : '';
      var rUsed = cols.usedAt !== -1 ? serializeStr_(rows[i][cols.usedAt]) : '';
      var rExp = cols.expiresAt !== -1 ? serializeStr_(rows[i][cols.expiresAt]) : '';
      var rPurpose = cols.purpose !== -1 ? serializeStr_(rows[i][cols.purpose]) : '';
      if (rHash === tokenHash && !rUsed && rExp > nowIso) {
        cache.remove(tokenRateKey);
        return { ok: true, purpose: rPurpose || 'password_reset' };
      }
    }

    cache.put(tokenRateKey, String(failCount + 1), 900);
    return { ok: false, errorCode: 'TOKEN_INVALID_OR_EXPIRED' };
  } catch (err) {
    Logger.log('[verifyAuthTokenStatus] Error: ' + err);
    return { ok: false, errorCode: 'TOKEN_INVALID_OR_EXPIRED' };
  }
}

/**
 * Verify SHA-256 token hash in AuthTokens, consume it, update PBKDF2 passwordHash,
 * revoke active Sessions, and bump DATA_REVISION.
 */
function verifyAndConsumeAuthToken(rawToken, newPassword) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { ok: false, errorCode: 'LOCK_BUSY' };
  }

  try {
    var cleanToken = String(rawToken || '').trim();
    if (!cleanToken || !isStrongPasswordServer_(newPassword)) {
      return { ok: false, errorCode: 'INVALID_OR_WEAK_INPUT' };
    }

    var ss = resolveSystemDatabase_();
    if (!ss) return { ok: false, errorCode: 'DB_UNAVAILABLE' };

    // Rate limit AuthTokens redemption failures via CacheService (5 failed attempts / 15 min)
    var cache = CacheService.getScriptCache();
    var tokenRateKey = 'token_redeem_fail_' + Utilities.base64Encode(Utilities.newBlob(cleanToken.slice(0, 16)).getBytes()).slice(0, 40);
    var tokenFailCount = Number(cache.get(tokenRateKey) || 0);
    if (tokenFailCount >= 5) {
      appendAuthMailAuditLog_(ss, 'anonymous', 'TOKEN_REDEEM_RATE_LIMITED', 'auth_token', '15m_window');
      return { ok: false, errorCode: 'RATE_LIMITED' };
    }

    var tokenHash = computeSha256Hex_(Utilities.newBlob(cleanToken).getBytes());
    var cols = readAuthTokensHeadersMap_(ss);
    var rows = readSheetValues_(ss, 'AuthTokens');
    var nowIso = new Date().toISOString();
    var matchedRowIdx = -1;
    var targetUserId = '';

    for (var i = rows.length - 1; i >= 0; i--) {
      var rHash = cols.tokenHash !== -1 ? serializeStr_(rows[i][cols.tokenHash]) : '';
      var rUsed = cols.usedAt !== -1 ? serializeStr_(rows[i][cols.usedAt]) : '';
      var rExp = cols.expiresAt !== -1 ? serializeStr_(rows[i][cols.expiresAt]) : '';
      if (rHash === tokenHash && !rUsed && rExp > nowIso) {
        matchedRowIdx = i;
        targetUserId = cols.userId !== -1 ? serializeStr_(rows[i][cols.userId]) : '';
        break;
      }
    }

    if (matchedRowIdx === -1 || !targetUserId) {
      cache.put(tokenRateKey, String(tokenFailCount + 1), 900);
      return { ok: false, errorCode: 'TOKEN_INVALID_OR_EXPIRED' };
    }
    cache.remove(tokenRateKey);

    // Update passwordHash in Users
    var uCols = readUserHeadersMap_(ss);
    var uRows = readSheetValues_(ss, 'Users');
    var updatedUser = false;
    for (var u = 0; u < uRows.length; u++) {
      if (uCols.id !== -1 && serializeStr_(uRows[u][uCols.id]) === targetUserId) {
        uRows[u][uCols.passwordHash] = hashCodePasswordPbkdf2_(String(newPassword));
        if (uCols.updatedAt !== -1) uRows[u][uCols.updatedAt] = nowIso;
        updatedUser = true;
        break;
      }
    }
    if (!updatedUser) {
      return { ok: false, errorCode: 'USER_NOT_FOUND' };
    }

    rows[matchedRowIdx][cols.usedAt] = nowIso;
    replaceSheetData_(ss, 'AuthTokens', rows);
    replaceSheetData_(ss, 'Users', uRows);
    revokeSessionsForUser_(ss, targetUserId, nowIso);

    var resetMap = getForcePasswordResetMap_();
    if (resetMap[targetUserId]) {
      delete resetMap[targetUserId];
      saveForcePasswordResetMap_(resetMap);
    }

    appendAuthMailAuditLog_(ss, targetUserId, 'PASSWORD_RESET_COMPLETED', targetUserId, 'token_consumed');
    PropertiesService.getScriptProperties().setProperty('DATA_REVISION', String(Date.now()));

    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
 * Full-System Snapshot Backup (Outside ROOT_FOLDER_ID, Chunked & Resumable)
 * ========================================================================== */

function resolveBackupRootFolder_(systemName) {
  var props = PropertiesService.getScriptProperties();
  var savedId = props.getProperty('BACKUP_ROOT_FOLDER_ID') || '';
  if (savedId) {
    try {
      var existing = DriveApp.getFolderById(savedId);
      if (existing && !existing.isTrashed()) {
        return existing;
      }
    } catch (e) {
      // Fall through to name lookup
    }
  }

  var targetName = String(systemName || 'ระบบข้อสอบออนไลน์').trim() + ' - Backups';
  var root = DriveApp.getRootFolder();
  var iter = root.getFoldersByName(targetName);
  while (iter.hasNext()) {
    var candidate = iter.next();
    if (!candidate.isTrashed()) {
      props.setProperty('BACKUP_ROOT_FOLDER_ID', candidate.getId());
      return candidate;
    }
  }

  var created = root.createFolder(targetName);
  props.setProperty('BACKUP_ROOT_FOLDER_ID', created.getId());
  return created;
}

function sanitizeSnapshotDatabaseCopy_(snapshotSsId) {
  var snapSs = SpreadsheetApp.openById(snapshotSsId);
  var sheets = snapSs.getSheets();
  var tabRowCounts = {};

  for (var i = 0; i < sheets.length; i++) {
    var sh = sheets[i];
    var name = sh.getName();
    var lastRow = sh.getLastRow();
    var lastCol = sh.getLastColumn();

    if ((name === 'Sessions' || name === 'AuthTokens') && lastRow > 1 && lastCol > 0) {
      sh.getRange(2, 1, lastRow - 1, lastCol).clearContent();
      tabRowCounts[name] = 0;
    } else {
      tabRowCounts[name] = lastRow > 1 ? lastRow - 1 : 0;
    }

    if (lastRow > 1 && lastCol > 0) {
      var headers = sh.getRange(1, 1, 1, lastCol).getValues()[0];
      for (var c = 0; c < headers.length; c++) {
        var h = String(headers[c] || '').trim();
        if (
          h === 'id' ||
          /Id$/.test(h) ||
          h === 'code' ||
          h === 'username' ||
          h === 'email' ||
          h === 'phone' ||
          h === 'createdAt' ||
          h === 'updatedAt' ||
          h === 'expiresAt'
        ) {
          sh.getRange(2, c + 1, lastRow - 1, 1).setNumberFormat('@');
        }
      }
    }
  }

  SpreadsheetApp.flush();
  return tabRowCounts;
}

function listActiveFileMetadataForBackup_(ss) {
  var sheet = ss.getSheetByName('FileMetadata');
  if (!sheet || sheet.getLastRow() <= 1 || sheet.getLastColumn() === 0) return [];

  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });
  var fileIdIdx = headers.indexOf('fileId');
  var driveFileIdIdx = headers.indexOf('driveFileId');
  var folderPathIdx = headers.indexOf('folderPath');
  var fileNameIdx = headers.indexOf('originalFileName');
  if (fileNameIdx === -1) fileNameIdx = headers.indexOf('fileName');
  var mimeIdx = headers.indexOf('mimeType');
  var sizeIdx = headers.indexOf('sizeBytes');
  var checksumIdx = headers.indexOf('checksum');
  var deletedIdx = headers.indexOf('deletedAt');

  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  var items = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var deletedAt = deletedIdx !== -1 ? serializeStr_(r[deletedIdx]) : '';
    var driveFileId = driveFileIdIdx !== -1 ? serializeStr_(r[driveFileIdIdx]) : '';
    if (deletedAt || !driveFileId) continue;
    items.push({
      fileId: fileIdIdx !== -1 ? serializeStr_(r[fileIdIdx]) : '',
      driveFileId: driveFileId,
      folderPath: folderPathIdx !== -1 ? serializeStr_(r[folderPathIdx]) : '',
      fileName: fileNameIdx !== -1 ? serializeStr_(r[fileNameIdx]) : '',
      mimeType: mimeIdx !== -1 ? serializeStr_(r[mimeIdx]) : '',
      sizeBytes: sizeIdx !== -1 ? Number(r[sizeIdx] || 0) : 0,
      checksum: checksumIdx !== -1 ? serializeStr_(r[checksumIdx]) : '',
    });
  }
  return items;
}

function getOrCreateNestedFolder_(rootFolder, relPath) {
  var parts = String(relPath || '')
    .split('/')
    .map(function (p) { return p.trim(); })
    .filter(function (p) { return Boolean(p) && p !== 'Storage'; });

  var cur = rootFolder;
  for (var i = 0; i < parts.length; i++) {
    var seg = parts[i];
    var iter = cur.getFoldersByName(seg);
    var nextFolder = null;
    while (iter.hasNext()) {
      var f = iter.next();
      if (!f.isTrashed()) {
        nextFolder = f;
        break;
      }
    }
    cur = nextFolder || cur.createFolder(seg);
  }
  return cur;
}

function pruneExpiredBackupSnapshots_(backupRootFolder, retentionCount) {
  var keep = Math.max(1, Number(retentionCount || 5));
  var folders = [];
  var iter = backupRootFolder.getFolders();
  while (iter.hasNext()) {
    var f = iter.next();
    if (!f.isTrashed()) {
      folders.push({ folder: f, name: f.getName() });
    }
  }
  folders.sort(function (a, b) {
    return b.name.localeCompare(a.name);
  });
  for (var i = keep; i < folders.length; i++) {
    try {
      folders[i].folder.setTrashed(true);
    } catch (e) {
      Logger.log('[pruneExpiredBackupSnapshots_] Warning: ' + e);
    }
  }
}

function finalizeSystemBackup_(ss, backupRootFolder, state) {
  var snapshotFolder = DriveApp.getFolderById(state.snapshotFolderId);
  var verified =
    Boolean(state.systemDatabaseSnapshotId) &&
    state.mirroredFiles.length === state.totalCount;
  var backupStatus = verified ? 'verified' : 'partial';

  var manifest = {
    schemaVersion: '1.0.0',
    backupId: state.backupId,
    backupStatus: backupStatus,
    createdAt: state.createdAt,
    actorUserId: state.actorUserId,
    databases: {
      systemDatabaseSnapshotId: state.systemDatabaseSnapshotId,
      systemTabRowCounts: state.systemTabRowCounts,
      reportingDatabaseSnapshotId: state.reportingDatabaseSnapshotId || null,
      reportingTabRowCounts: state.reportingTabRowCounts || null,
    },
    storage: {
      totalActiveFiles: state.totalCount,
      mirroredCount: state.mirroredFiles.length,
      files: state.mirroredFiles,
    },
  };

  snapshotFolder.createFile(
    'manifest.json',
    JSON.stringify(manifest, null, 2),
    MimeType.PLAIN_TEXT
  );

  pruneExpiredBackupSnapshots_(backupRootFolder, state.retentionCount || 5);
  appendAuthMailAuditLog_(
    ss,
    state.actorUserId || 'system',
    'SYSTEM_BACKUP_CREATED',
    state.snapshotFolderId,
    'status=' + backupStatus + ',files=' + state.mirroredFiles.length + '/' + state.totalCount
  );
  PropertiesService.getScriptProperties().setProperty('DATA_REVISION', String(Date.now()));

  return {
    ok: true,
    status: backupStatus,
    backupId: state.backupId,
    copiedCount: state.mirroredFiles.length,
    totalCount: state.totalCount,
    cursor: state.totalCount,
    snapshotFolderId: state.snapshotFolderId,
    createdAt: state.createdAt,
  };
}

function createSystemBackupInternal_(actorUserId, retentionCount, cursorOpt, backupIdOpt) {
  var startedMs = Date.now();
  var ss = resolveSystemDatabase_();
  if (!ss) return { ok: false, errorCode: 'DB_UNAVAILABLE' };

  var props = PropertiesService.getScriptProperties();
  var systemName = props.getProperty('SYSTEM_NAME') || 'ระบบข้อสอบออนไลน์';
  var backupRootFolder = resolveBackupRootFolder_(systemName);
  var cache = CacheService.getScriptCache();

  var state = null;
  var cursor = Number(cursorOpt || 0);
  if (backupIdOpt) {
    var rawCached = cache.get('backup_state_' + backupIdOpt);
    if (!rawCached) {
      return { ok: false, errorCode: 'BACKUP_SESSION_EXPIRED' };
    }
    state = JSON.parse(rawCached);
  } else {
    var nowIso = new Date().toISOString();
    var backupId = 'bkp-' + Utilities.getUuid().slice(0, 8);
    var folderName = nowIso.replace(/[:.]/g, '-');
    var snapshotFolder = backupRootFolder.createFolder(folderName);

    var sysFile = DriveApp.getFileById(ss.getId());
    var sysCopy = sysFile.makeCopy(ss.getName() + ' (Snapshot)', snapshotFolder);
    var sysTabCounts = sanitizeSnapshotDatabaseCopy_(sysCopy.getId());

    var repCopyId = null;
    var repTabCounts = null;
    var repDbId = props.getProperty('REPORTING_DATABASE_ID') || '';
    if (repDbId) {
      try {
        var repSs = SpreadsheetApp.openById(repDbId);
        var repCopy = DriveApp.getFileById(repDbId).makeCopy(
          repSs.getName() + ' (Snapshot)',
          snapshotFolder
        );
        repCopyId = repCopy.getId();
        repTabCounts = sanitizeSnapshotDatabaseCopy_(repCopyId);
      } catch (repErr) {
        Logger.log('[createSystemBackupInternal_] Reporting copy warning: ' + repErr);
      }
    }

    var activeFiles = listActiveFileMetadataForBackup_(ss);
    state = {
      backupId: backupId,
      actorUserId: actorUserId || 'system',
      createdAt: nowIso,
      retentionCount: Math.max(1, Number(retentionCount || 5)),
      snapshotFolderId: snapshotFolder.getId(),
      storageMirrorFolderId: '',
      systemDatabaseSnapshotId: sysCopy.getId(),
      systemTabRowCounts: sysTabCounts,
      reportingDatabaseSnapshotId: repCopyId,
      reportingTabRowCounts: repTabCounts,
      activeFiles: activeFiles,
      totalCount: activeFiles.length,
      mirroredFiles: [],
    };
    cursor = 0;
  }

  var batchLimit = 20;
  var processedInBatch = 0;
  var storageMirrorFolder = null;
  if (state.storageMirrorFolderId) {
    storageMirrorFolder = DriveApp.getFolderById(state.storageMirrorFolderId);
  }

  while (
    cursor < state.activeFiles.length &&
    processedInBatch < batchLimit &&
    Date.now() - startedMs < 200000
  ) {
    if (!storageMirrorFolder) {
      storageMirrorFolder = DriveApp.getFolderById(state.snapshotFolderId).createFolder('Storage');
      state.storageMirrorFolderId = storageMirrorFolder.getId();
    }

    var item = state.activeFiles[cursor];
    try {
      var srcFile = DriveApp.getFileById(item.driveFileId);
      var targetFolder = getOrCreateNestedFolder_(storageMirrorFolder, item.folderPath);
      var copyName = item.fileName || srcFile.getName();
      var copiedFile = srcFile.makeCopy(copyName, targetFolder);
      state.mirroredFiles.push({
        fileId: item.fileId,
        driveFileId: item.driveFileId,
        mirroredDriveFileId: copiedFile.getId(),
        folderPath: item.folderPath,
        checksum: item.checksum,
        mimeType: item.mimeType,
        sizeBytes: item.sizeBytes,
      });
    } catch (copyErr) {
      Logger.log('[createSystemBackupInternal_] File copy warning (' + item.fileId + '): ' + copyErr);
    }

    cursor += 1;
    processedInBatch += 1;
  }

  if (cursor < state.totalCount) {
    cache.put('backup_state_' + state.backupId, JSON.stringify(state), 1800);
    return {
      ok: true,
      status: 'in_progress',
      backupId: state.backupId,
      copiedCount: state.mirroredFiles.length,
      totalCount: state.totalCount,
      cursor: cursor,
    };
  }

  cache.remove('backup_state_' + state.backupId);
  return finalizeSystemBackup_(ss, backupRootFolder, state);
}

function isAuthorizedAdminActor_(actorUserId) {
  var ss = resolveSystemDatabase_();
  if (!ss) return false;
  var users = readUsersFromSheet_(ss);
  var cleanId = normId_(actorUserId);
  for (var i = 0; i < users.length; i++) {
    if (users[i].id === cleanId && users[i].role === 'admin' && users[i].status === 'active') {
      return true;
    }
  }
  return false;
}

function startSystemBackup(actorUserId, retentionCount) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) {
    return { ok: false, errorCode: 'LOCK_BUSY' };
  }

  try {
    if (!isAuthorizedAdminActor_(actorUserId)) {
      return { ok: false, errorCode: 'UNAUTHORIZED' };
    }
    return createSystemBackupInternal_(actorUserId, retentionCount || 5, 0, '');
  } finally {
    lock.releaseLock();
  }
}

function continueSystemBackup(actorUserId, backupId, cursor) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) {
    return { ok: false, errorCode: 'LOCK_BUSY' };
  }

  try {
    if (!isAuthorizedAdminActor_(actorUserId)) {
      return { ok: false, errorCode: 'UNAUTHORIZED' };
    }
    return createSystemBackupInternal_(actorUserId, 5, cursor, backupId);
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
 * Thailand PDPA (B.E. 2562) DSAR Endpoints: Data Portability & Anonymization
 * ========================================================================== */

function exportMyPersonalData(userId, activeSessionId) {
  try {
    var ss = resolveSystemDatabase_();
    if (!ss) return { ok: false, errorCode: 'DB_UNAVAILABLE' };

    var users = readUsersFromSheet_(ss);
    var cleanUid = normId_(userId);
    if (activeSessionId) {
      var actor = resolveAuthenticatedSessionActor_(ss, users, activeSessionId);
      if (!actor || actor.userId !== cleanUid) {
        return { ok: false, errorCode: 'UNAUTHORIZED' };
      }
    }

    var targetUser = null;
    for (var i = 0; i < users.length; i++) {
      if (users[i].id === cleanUid) {
        targetUser = users[i];
        break;
      }
    }
    if (!targetUser) return { ok: false, errorCode: 'USER_NOT_FOUND' };

    var submissions = readSubmissionsFromSheet_(ss).filter(function (s) {
      return s.studentId === cleanUid;
    });
    var notifications = readNotificationsFromSheet_(ss).filter(function (n) {
      return n.userId === cleanUid;
    });

    appendAuthMailAuditLog_(ss, cleanUid, 'DSAR_DATA_EXPORTED', cleanUid, 'pdpa_portability');
    return {
      ok: true,
      payload: {
        exportedAt: new Date().toISOString(),
        profile: {
          id: targetUser.id,
          username: targetUser.username,
          email: targetUser.email,
          phone: targetUser.phone,
          fullName: targetUser.fullName,
          role: targetUser.role,
          status: targetUser.status,
          createdAt: targetUser.createdAt,
          updatedAt: targetUser.updatedAt,
        },
        submissions: submissions,
        notifications: notifications,
      },
    };
  } catch (err) {
    Logger.log('[exportMyPersonalData] Error: ' + err);
    return { ok: false, errorCode: 'EXPORT_FAILED' };
  }
}

function requestAccountAnonymization(userId, currentPassword, activeSessionId) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { ok: false, errorCode: 'LOCK_BUSY' };
  }

  try {
    var ss = resolveSystemDatabase_();
    if (!ss) return { ok: false, errorCode: 'DB_UNAVAILABLE' };

    var props = PropertiesService.getScriptProperties();
    var primaryId = props.getProperty('PRIMARY_ACCOUNT_ID') || '';
    var cleanUid = normId_(userId);
    if (primaryId && cleanUid === primaryId) {
      return { ok: false, errorCode: 'FORBIDDEN_PRIMARY' };
    }

    var users = readUsersFromSheet_(ss);
    if (activeSessionId) {
      var actor = resolveAuthenticatedSessionActor_(ss, users, activeSessionId);
      if (!actor || actor.userId !== cleanUid) {
        return { ok: false, errorCode: 'UNAUTHORIZED' };
      }
    }

    var cols = readUserHeadersMap_(ss);
    var rows = readSheetValues_(ss, 'Users');
    var nowIso = new Date().toISOString();
    var found = false;
    var roleVal = 'student';

    for (var i = 0; i < rows.length; i++) {
      if (cols.id !== -1 && normId_(rows[i][cols.id]) === cleanUid) {
        var storedHash = cols.passwordHash !== -1 ? serializeStr_(rows[i][cols.passwordHash]) : '';
        if (!verifyCodePasswordPbkdf2_(String(currentPassword || ''), storedHash)) {
          return { ok: false, errorCode: 'WRONG_CURRENT_PASSWORD' };
        }
        roleVal = cols.role !== -1 ? serializeStr_(rows[i][cols.role]) || 'student' : 'student';
        if (cols.username !== -1) rows[i][cols.username] = 'deleted_' + cleanUid.slice(0, 8);
        if (cols.email !== -1) rows[i][cols.email] = '';
        if (cols.phone !== -1) rows[i][cols.phone] = '';
        if (cols.passwordHash !== -1) rows[i][cols.passwordHash] = '';
        if (cols.fullName !== -1) rows[i][cols.fullName] = 'ผู้ใช้ที่ลบบัญชีแล้ว';
        if (cols.status !== -1) rows[i][cols.status] = 'suspended';
        if (cols.updatedAt !== -1) rows[i][cols.updatedAt] = nowIso;
        found = true;
        break;
      }
    }

    if (!found) return { ok: false, errorCode: 'USER_NOT_FOUND' };

    replaceSheetData_(ss, 'Users', rows);
    updateSingleUserRegistryEntry_(cleanUid, roleVal, 'suspended');
    revokeSessionsForUser_(ss, cleanUid, nowIso);

    // Soft-delete user avatar files in FileMetadata & trash Drive objects
    var fileRows = readSheetValues_(ss, 'FileMetadata');
    var fChanged = false;
    for (var f = 0; f < fileRows.length; f++) {
      if (serializeStr_(fileRows[f][1]) === cleanUid && !serializeStr_(fileRows[f][16])) {
        fileRows[f][15] = nowIso;
        fileRows[f][16] = nowIso;
        var dId = serializeStr_(fileRows[f][10]);
        if (dId) {
          try { DriveApp.getFileById(dId).setTrashed(true); } catch (e) {}
        }
        fChanged = true;
      }
    }
    if (fChanged) replaceSheetData_(ss, 'FileMetadata', fileRows);

    appendAuthMailAuditLog_(ss, cleanUid, 'DSAR_ACCOUNT_ANONYMIZED', cleanUid, 'pdpa_erasure');
    props.setProperty('DATA_REVISION', String(Date.now()));
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}
