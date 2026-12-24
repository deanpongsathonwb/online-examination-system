/**
 * 01. Setup.gs
 * Standalone, idempotent, retry-safe system initialization for Google Apps Script.
 * Public functions are ordered strictly:
 *   1. setupOrUpdateSystem()
 *   2. restoreSetup()
 *   3. setupPrimaryAccount()
 *   4. setupPasswordHashing()
 */

var SETUP_CONSTANTS_ = {
  SYSTEM_NAME: 'ระบบข้อสอบออนไลน์',
  SYSTEM_DB_SUFFIX: ' - System Database',
  REPORTING_DB_SUFFIX: ' - Reporting Database',
  STORAGE_FOLDER_NAME: 'Storage',
  SYNC_TRIGGER_HANDLER: 'syncReportingDatabase',
  CACHE_TTL_SECONDS: 300,
  BATCH_SIZE: 500,
  LOCK_TIMEOUT_MS: 30000,
  MAX_RETRIES: 3,
  RETRY_BASE_MS: 500,
};

var PROP_KEYS_ = {
  SYSTEM_NAME: 'SYSTEM_NAME',
  ROOT_FOLDER_ID: 'ROOT_FOLDER_ID',
  STORAGE_FOLDER_ID: 'STORAGE_FOLDER_ID',
  SYSTEM_DATABASE_ID: 'SYSTEM_DATABASE_ID',
  REPORTING_DATABASE_ID: 'REPORTING_DATABASE_ID',
  SYSTEM_DATABASE_NAME: 'SYSTEM_DATABASE_NAME',
  REPORTING_DATABASE_NAME: 'REPORTING_DATABASE_NAME',
  DATABASE_SYNC_ENABLED: 'DATABASE_SYNC_ENABLED',
  DATABASE_SYNC_MODE: 'DATABASE_SYNC_MODE',
  DATABASE_SYNC_STATUS: 'DATABASE_SYNC_STATUS',
  DATABASE_LAST_SYNC_AT: 'DATABASE_LAST_SYNC_AT',
  PRIMARY_ACCOUNT_ID: 'PRIMARY_ACCOUNT_ID',
  PRIMARY_BOOTSTRAP_LOCKED: 'PRIMARY_BOOTSTRAP_LOCKED',
  FORCE_PASSWORD_RESET_IDS: 'FORCE_PASSWORD_RESET_IDS',
  FORCE_PASSWORD_RESET_IDS_CHUNKS: 'FORCE_PASSWORD_RESET_IDS_CHUNKS',
  INTEGRITY_HMAC_SECRET: 'INTEGRITY_HMAC_SECRET',
  USER_ROLE_STATUS_REGISTRY: 'USER_ROLE_STATUS_REGISTRY',
  USER_ROLE_STATUS_REGISTRY_CHUNKS: 'USER_ROLE_STATUS_REGISTRY_CHUNKS',
  SETTINGS_INTEGRITY_REGISTRY: 'SETTINGS_INTEGRITY_REGISTRY',
  CACHE_TTL_SECONDS: 'CACHE_TTL_SECONDS',
  BATCH_SIZE: 'BATCH_SIZE',
  SETUP_COMPLETED: 'SETUP_COMPLETED',
  SETUP_TIMESTAMP: 'SETUP_TIMESTAMP',
  BACKUP_ROOT_FOLDER_ID: 'BACKUP_ROOT_FOLDER_ID',
};

// Grouped logically: Operational/Workflow -> Master/Reference -> Identity/Session -> Logs/Media/Settings
var SYSTEM_DB_SCHEMAS_ = [
  {
    name: 'Exams',
    headers: [
      'id', 'title', 'description', 'instructions', 'courseId', 'teacherId',
      'status', 'durationMinutes', 'totalPoints', 'passingPercentage', 'maxAttempts',
      'startAt', 'endAt', 'showAnswerKey', 'shuffleQuestions',
      'questionIdsJson', 'assignedStudentIdsJson', 'createdAt', 'updatedAt',
    ],
    textCols: [1, 5, 6, 12, 13, 18, 19],
    validations: [{ col: 7, values: ['draft', 'published', 'closed'] }],
  },
  {
    name: 'Questions',
    headers: [
      'id', 'courseId', 'teacherId', 'type', 'difficulty',
      'prompt', 'optionsJson', 'correctAnswersJson', 'explanation', 'points',
      'imageId', 'createdAt', 'updatedAt',
    ],
    textCols: [1, 2, 3, 11, 12, 13],
    validations: [
      { col: 4, values: ['multiple_choice', 'multiple_select', 'true_false', 'short_answer', 'essay', 'fill_in_blank'] },
      { col: 5, values: ['easy', 'medium', 'hard'] },
    ],
  },
  {
    name: 'Submissions',
    headers: [
      'id', 'examId', 'studentId', 'attemptNumber', 'status', 'answersJson',
      'totalScore', 'maxScore', 'percentage', 'passed', 'startedAt',
      'submittedAt', 'gradedAt', 'gradedBy', 'durationSeconds',
      'tabSwitchCount', 'resultPublished',
    ],
    textCols: [1, 2, 3, 11, 12, 13, 14],
    validations: [{ col: 5, values: ['in_progress', 'submitted', 'graded'] }],
  },
  {
    name: 'Courses',
    headers: ['id', 'code', 'name', 'description', 'categoryId', 'teacherId', 'createdAt', 'updatedAt'],
    textCols: [1, 2, 5, 6, 7, 8],
    validations: [],
  },
  {
    name: 'Categories',
    headers: ['id', 'name', 'description', 'createdAt'],
    textCols: [1, 4],
    validations: [],
  },
  {
    name: 'Users',
    headers: [
      'id', 'username', 'email', 'phone', 'passwordHash',
      'fullName', 'role', 'status', 'createdAt', 'updatedAt',
    ],
    textCols: [1, 2, 3, 4, 5, 9, 10],
    validations: [
      { col: 7, values: ['student', 'teacher', 'admin'] },
      { col: 8, values: ['active', 'suspended'] },
    ],
  },
  {
    name: 'Sessions',
    headers: ['sessionId', 'userId', 'status', 'createdAt', 'expiresAt', 'revokedAt'],
    textCols: [1, 2, 4, 5, 6],
    validations: [{ col: 3, values: ['active', 'revoked', 'expired'] }],
  },
  {
    name: 'AuthTokens',
    headers: ['tokenId', 'userId', 'purpose', 'tokenHash', 'expiresAt', 'usedAt', 'issuedBy', 'createdAt'],
    textCols: [1, 2, 4, 5, 6, 7, 8],
    validations: [{ col: 3, values: ['activation', 'password_reset'] }],
  },
  {
    name: 'Notifications',
    headers: [
      'id', 'userId', 'type', 'title', 'message',
      'relatedExamId', 'relatedSubmissionId', 'isRead', 'createdAt',
    ],
    textCols: [1, 2, 6, 7, 9],
    validations: [{ col: 3, values: ['new_exam', 'exam_due_soon', 'exam_opened', 'exam_submitted', 'result_published', 'exam_updated', 'auth_recovery'] }],
  },
  {
    name: 'ActivityLogs',
    headers: ['id', 'userId', 'action', 'targetType', 'targetId', 'details', 'createdAt'],
    textCols: [1, 2, 5, 7],
    validations: [
      { col: 4, values: ['auth', 'user', 'course', 'exam', 'question', 'submission', 'settings'] },
    ],
  },
  {
    name: 'FileMetadata',
    headers: [
      'fileId', 'userId', 'imageId', 'category', 'originalFileName',
      'storageFilename', 'mimeType', 'sizeBytes', 'checksum', 'folderPath',
      'driveFileId', 'thumbnailDriveFileId', 'legacyUrl', 'migrationStatus',
      'createdAt', 'updatedAt', 'deletedAt',
    ],
    textCols: [1, 2, 3, 9, 11, 12, 15, 16, 17],
    validations: [
      { col: 4, values: ['avatar', 'question'] },
      { col: 14, values: ['pending', 'migrated', 'failed', 'uploaded'] },
    ],
  },
  {
    name: 'Settings',
    headers: ['key', 'category', 'value', 'valueType', 'updatedAt'],
    textCols: [1, 2, 3, 4, 5],
    validations: [
      { col: 2, values: ['system', 'exam', 'security', 'support'] },
      { col: 4, values: ['string', 'number', 'boolean', 'json'] },
    ],
  },
];

// Grouped logically: Executive Summary -> Dimensional Breakdowns -> Time-Series -> Exception/SLA -> Sync Metadata
var REPORTING_DB_SCHEMAS_ = [
  {
    name: 'ExecutiveSummary',
    headers: [
      'metricKey', 'metricLabel', 'metricValue', 'unit', 'syncedAt',
    ],
    textCols: [1, 5],
    validations: [],
  },
  {
    name: 'ExamAnalytics',
    headers: [
      'examId', 'title', 'courseId', 'teacherId', 'status',
      'totalAssigned', 'totalSubmissions', 'gradedCount', 'pendingCount',
      'averageScore', 'averagePercentage', 'passRate', 'highestScore',
      'lowestScore', 'syncedAt',
    ],
    textCols: [1, 3, 4, 15],
    validations: [],
  },
  {
    name: 'CoursePerformance',
    headers: [
      'courseId', 'code', 'name', 'categoryId', 'teacherId',
      'totalQuestions', 'totalExams', 'totalSubmissions',
      'averagePercentage', 'passRate', 'syncedAt',
    ],
    textCols: [1, 2, 4, 5, 11],
    validations: [],
  },
  {
    name: 'StudentPerformance',
    headers: [
      'studentId', 'username', 'fullName', 'totalAttempts',
      'completedExams', 'passedExams', 'failedExams',
      'averagePercentage', 'lastSubmittedAt', 'syncedAt',
    ],
    textCols: [1, 2, 9, 10],
    validations: [],
  },
  {
    name: 'DailyActivitySummary',
    headers: [
      'date', 'submissionsCount', 'gradedCount', 'passedCount',
      'activityLogsCount', 'syncedAt',
    ],
    textCols: [1, 6],
    validations: [],
  },
  {
    name: 'PendingGradingQueue',
    headers: [
      'submissionId', 'examId', 'examTitle', 'studentId',
      'studentName', 'teacherId', 'submittedAt', 'syncedAt',
    ],
    textCols: [1, 2, 4, 6, 7, 8],
    validations: [],
  },
  {
    name: 'SyncMetadata',
    headers: ['syncId', 'mode', 'status', 'recordsProcessed', 'details', 'syncedAt'],
    textCols: [1, 6],
    validations: [],
  },
];

/**
 * 1. Fully automated, idempotent, retry-safe system initialization.
 */
function setupOrUpdateSystem() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(SETUP_CONSTANTS_.LOCK_TIMEOUT_MS)) {
    throw new Error('Could not acquire script lock for setupOrUpdateSystem.');
  }

  try {
    return setupOrUpdateSystemInternal_();
  } finally {
    lock.releaseLock();
  }
}

function setupOrUpdateSystemInternal_() {

  var createdResources = {
    rootFolderCreated: false,
    rootFolderId: null,
    storageFolderCreated: false,
    storageFolderId: null,
    systemDbCreated: false,
    systemDbId: null,
    reportingDbCreated: false,
    reportingDbId: null,
  };

  try {
    var props = PropertiesService.getScriptProperties();
    var systemName = SETUP_CONSTANTS_.SYSTEM_NAME;
    var systemDbName = systemName + SETUP_CONSTANTS_.SYSTEM_DB_SUFFIX;
    var reportingDbName = systemName + SETUP_CONSTANTS_.REPORTING_DB_SUFFIX;
    var warnings = [];

    // 1) Root Project Folder in Google Drive
    var rootRes = ensureFolder_(
      props.getProperty(PROP_KEYS_.ROOT_FOLDER_ID),
      systemName,
      null
    );
    var rootFolder = rootRes.folder;
    createdResources.rootFolderCreated = rootRes.created;
    createdResources.rootFolderId = rootFolder.getId();
    props.setProperty(PROP_KEYS_.ROOT_FOLDER_ID, rootFolder.getId());

    // 2) Rename & Move Apps Script project into Root Project Folder (non-fatal if Drive scope restricts)
    try {
      var scriptId = ScriptApp.getScriptId();
      var scriptFile = DriveApp.getFileById(scriptId);
      if (scriptFile.getName() !== systemName) {
        scriptFile.setName(systemName);
      }
      scriptFile.moveTo(rootFolder);
    } catch (moveErr) {
      warnings.push('Apps Script rename/move skipped: ' + (moveErr && moveErr.message ? moveErr.message : moveErr));
    }

    // 3) Storage subfolder (only allowed subfolder in Root; child folders created lazily on write)
    var storageRes = ensureFolder_(
      props.getProperty(PROP_KEYS_.STORAGE_FOLDER_ID),
      SETUP_CONSTANTS_.STORAGE_FOLDER_NAME,
      rootFolder
    );
    createdResources.storageFolderCreated = storageRes.created;
    createdResources.storageFolderId = storageRes.folder.getId();
    props.setProperty(PROP_KEYS_.STORAGE_FOLDER_ID, storageRes.folder.getId());

    // 4) System Database (Primary Single Source of Truth) - empty headers only
    var sysRes = ensureSpreadsheetDatabase_(
      props.getProperty(PROP_KEYS_.SYSTEM_DATABASE_ID),
      systemDbName,
      rootFolder,
      SYSTEM_DB_SCHEMAS_
    );
    createdResources.systemDbCreated = sysRes.created;
    createdResources.systemDbId = sysRes.spreadsheet.getId();
    props.setProperty(PROP_KEYS_.SYSTEM_DATABASE_ID, sysRes.spreadsheet.getId());
    props.setProperty(PROP_KEYS_.SYSTEM_DATABASE_NAME, systemDbName);

    // 5) Reporting Database (Required for Online Examination analytics/reports) - empty headers only
    var repRes = ensureSpreadsheetDatabase_(
      props.getProperty(PROP_KEYS_.REPORTING_DATABASE_ID),
      reportingDbName,
      rootFolder,
      REPORTING_DB_SCHEMAS_
    );
    createdResources.reportingDbCreated = repRes.created;
    createdResources.reportingDbId = repRes.spreadsheet.getId();
    props.setProperty(PROP_KEYS_.REPORTING_DATABASE_ID, repRes.spreadsheet.getId());
    props.setProperty(PROP_KEYS_.REPORTING_DATABASE_NAME, reportingDbName);

    // 6) Configure Script Properties & Environment Defaults
    var existingPrimaryId = props.getProperty(PROP_KEYS_.PRIMARY_ACCOUNT_ID) || '';
    var existingBootstrapLocked = props.getProperty(PROP_KEYS_.PRIMARY_BOOTSTRAP_LOCKED) || 'false';
    var nowIso = new Date().toISOString();

    var propsToSet = {
      SYSTEM_NAME: systemName,
      DATABASE_SYNC_ENABLED: 'true',
      DATABASE_SYNC_MODE: 'batch',
      DATABASE_SYNC_STATUS: 'idle',
      DATABASE_LAST_SYNC_AT: props.getProperty(PROP_KEYS_.DATABASE_LAST_SYNC_AT) || '',
      PRIMARY_ACCOUNT_ID: existingPrimaryId,
      PRIMARY_BOOTSTRAP_LOCKED: existingBootstrapLocked,
      CACHE_TTL_SECONDS: String(SETUP_CONSTANTS_.CACHE_TTL_SECONDS),
      BATCH_SIZE: String(SETUP_CONSTANTS_.BATCH_SIZE),
      SETUP_COMPLETED: 'true',
      SETUP_TIMESTAMP: nowIso,
    };
    if (!props.getProperty(PROP_KEYS_.FORCE_PASSWORD_RESET_IDS) &&
        !props.getProperty(PROP_KEYS_.FORCE_PASSWORD_RESET_IDS_CHUNKS)) {
      propsToSet[PROP_KEYS_.FORCE_PASSWORD_RESET_IDS] = '[]';
    }
    if (!props.getProperty(PROP_KEYS_.INTEGRITY_HMAC_SECRET)) {
      propsToSet[PROP_KEYS_.INTEGRITY_HMAC_SECRET] = generateSecureRandomHex_(32);
    }
    if (!props.getProperty(PROP_KEYS_.USER_ROLE_STATUS_REGISTRY) &&
        !props.getProperty(PROP_KEYS_.USER_ROLE_STATUS_REGISTRY_CHUNKS)) {
      propsToSet[PROP_KEYS_.USER_ROLE_STATUS_REGISTRY] = '{}';
    }
    if (!props.getProperty(PROP_KEYS_.SETTINGS_INTEGRITY_REGISTRY)) {
      propsToSet[PROP_KEYS_.SETTINGS_INTEGRITY_REGISTRY] = '{}';
    }
    props.setProperties(propsToSet);

    // 7) Initialize CacheService defaults
    try {
      var cache = CacheService.getScriptCache();
      cache.put('setup_status', JSON.stringify({
        ready: true,
        systemName: systemName,
        updatedAt: nowIso,
      }), SETUP_CONSTANTS_.CACHE_TTL_SECONDS);
    } catch (cacheErr) {
      warnings.push('Cache init warning: ' + (cacheErr && cacheErr.message ? cacheErr.message : cacheErr));
    }

    // 8) Initialize deduplicated time-based trigger for Reporting Database batch sync
    ensureTimeBasedTrigger_(SETUP_CONSTANTS_.SYNC_TRIGGER_HANDLER, 1);

    var result = {
      ok: true,
      systemName: systemName,
      rootFolderId: rootFolder.getId(),
      storageFolderId: storageRes.folder.getId(),
      systemDatabaseId: sysRes.spreadsheet.getId(),
      reportingDatabaseId: repRes.spreadsheet.getId(),
      warnings: warnings,
      timestamp: nowIso,
    };
    Logger.log('[setupOrUpdateSystem] Completed: ' + JSON.stringify(result));
    return result;
  } catch (err) {
    Logger.log('[setupOrUpdateSystem] Error: ' + (err && err.stack ? err.stack : err));
    rollbackCreatedResources_(createdResources);
    throw err;
  }
}

/**
 * 2. Safely remove all resources, databases, Drive folders, triggers, and Script Properties
 * created by setupOrUpdateSystem(), while preserving the Apps Script project and all source files intact.
 */
function restoreSetup() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(SETUP_CONSTANTS_.LOCK_TIMEOUT_MS)) {
    throw new Error('Could not acquire script lock for restoreSetup.');
  }

  try {
    var props = PropertiesService.getScriptProperties();
    var allProps = props.getProperties();

    // 1) Remove triggers created by setup
    removeTriggersByHandler_(SETUP_CONSTANTS_.SYNC_TRIGGER_HANDLER);

    // 2) Move Apps Script file out of Root Project Folder before trashing folder (non-fatal)
    var rootFolderId = allProps[PROP_KEYS_.ROOT_FOLDER_ID];
    try {
      var scriptFile = DriveApp.getFileById(ScriptApp.getScriptId());
      var rootDrive = DriveApp.getRootFolder();
      scriptFile.moveTo(rootDrive);
    } catch (moveOutErr) {
      Logger.log('[restoreSetup] Script move-out warning: ' + moveOutErr);
    }

    // 3) Trash Spreadsheets
    trashDriveFileById_(allProps[PROP_KEYS_.SYSTEM_DATABASE_ID]);
    trashDriveFileById_(allProps[PROP_KEYS_.REPORTING_DATABASE_ID]);

    // 4) Trash Storage folder and Root Project Folder (never touch BACKUP_ROOT_FOLDER_ID)
    trashDriveFolderById_(allProps[PROP_KEYS_.STORAGE_FOLDER_ID]);
    trashDriveFolderById_(rootFolderId);

    var preservedBackupRootId = allProps[PROP_KEYS_.BACKUP_ROOT_FOLDER_ID] || '';

    // 5) Clear Script Properties and Cache
    props.deleteAllProperties();
    if (preservedBackupRootId) {
      props.setProperty(PROP_KEYS_.BACKUP_ROOT_FOLDER_ID, preservedBackupRootId);
    }
    try {
      CacheService.getScriptCache().removeAll(['setup_status', 'initial_data_cache']);
    } catch (cacheErr) {
      Logger.log('[restoreSetup] Cache clear warning: ' + cacheErr);
    }

    var res = {
      ok: true,
      restoredAt: new Date().toISOString(),
    };
    Logger.log('[restoreSetup] Completed: ' + JSON.stringify(res));
    return res;
  } finally {
    lock.releaseLock();
  }
}

/**
 * 3. Idempotently unlock the active Primary Admin bootstrap state, revoke active sessions
 * for that account, log the event, and preserve all existing users and domain data.
 */
function setupPrimaryAccount() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(SETUP_CONSTANTS_.LOCK_TIMEOUT_MS)) {
    throw new Error('Could not acquire script lock for setupPrimaryAccount.');
  }

  try {
    var props = PropertiesService.getScriptProperties();
    var previousPrimaryId = props.getProperty(PROP_KEYS_.PRIMARY_ACCOUNT_ID) || '';
    var nowIso = new Date().toISOString();

    props.setProperty(PROP_KEYS_.PRIMARY_ACCOUNT_ID, '');
    props.setProperty(PROP_KEYS_.PRIMARY_BOOTSTRAP_LOCKED, 'false');

    var systemDbId = props.getProperty(PROP_KEYS_.SYSTEM_DATABASE_ID);
    var revokedSessions = 0;

    if (systemDbId) {
      try {
        var ss = SpreadsheetApp.openById(systemDbId);

        // Update updatedAt on the active Primary Account user row via dynamic header lookups
        if (previousPrimaryId) {
          var usersSheet = ss.getSheetByName('Users');
          if (usersSheet && usersSheet.getLastRow() > 1) {
            var uLastRow = usersSheet.getLastRow();
            var uLastCol = usersSheet.getLastColumn();
            var uHeaders = usersSheet.getRange(1, 1, 1, uLastCol).getValues()[0];
            var uIdIdx = uHeaders.indexOf('id');
            var uUpdatedAtIdx = uHeaders.indexOf('updatedAt');
            if (uIdIdx !== -1 && uUpdatedAtIdx !== -1) {
              var uValues = usersSheet.getRange(2, 1, uLastRow - 1, uLastCol).getValues();
              var uChanged = false;
              for (var u = 0; u < uValues.length; u++) {
                if (String(uValues[u][uIdIdx]) === previousPrimaryId) {
                  uValues[u][uUpdatedAtIdx] = nowIso;
                  uChanged = true;
                  break;
                }
              }
              if (uChanged) {
                usersSheet.getRange(2, 1, uLastRow - 1, uLastCol).setValues(uValues);
              }
            }
          }
        }

        // Revoke active sessions for the demoted Primary Account via dynamic header lookups
        if (previousPrimaryId) {
          var sessionsSheet = ss.getSheetByName('Sessions');
          if (sessionsSheet && sessionsSheet.getLastRow() > 1) {
            var sLastRow = sessionsSheet.getLastRow();
            var sLastCol = sessionsSheet.getLastColumn();
            var sHeaders = sessionsSheet.getRange(1, 1, 1, sLastCol).getValues()[0];
            var sUserIdx = sHeaders.indexOf('userId');
            var sStatusIdx = sHeaders.indexOf('status');
            var sRevokedAtIdx = sHeaders.indexOf('revokedAt');
            if (sUserIdx !== -1 && sStatusIdx !== -1) {
              var sValues = sessionsSheet.getRange(2, 1, sLastRow - 1, sLastCol).getValues();
              var sChanged = false;
              for (var i = 0; i < sValues.length; i++) {
                if (String(sValues[i][sUserIdx]) === previousPrimaryId && String(sValues[i][sStatusIdx]) === 'active') {
                  sValues[i][sStatusIdx] = 'revoked';
                  if (sRevokedAtIdx !== -1) {
                    sValues[i][sRevokedAtIdx] = nowIso;
                  }
                  revokedSessions++;
                  sChanged = true;
                }
              }
              if (sChanged) {
                sessionsSheet.getRange(2, 1, sLastRow - 1, sLastCol).setValues(sValues);
              }
            }
          }
        }

        // Log event in ActivityLogs via batch setValues
        var logsSheet = ss.getSheetByName('ActivityLogs');
        if (logsSheet) {
          var logId = 'log-' + Date.now();
          var detail = previousPrimaryId
            ? 'Unlocked Primary Admin bootstrap (previous ID: ' + previousPrimaryId + ', revoked sessions: ' + revokedSessions + ')'
            : 'Verified Primary Admin bootstrap unlocked';
          var nextRow = logsSheet.getLastRow() + 1;
          logsSheet.getRange(nextRow, 1, 1, 7).setValues([[
            logId,
            previousPrimaryId || 'system',
            'unlock_primary_bootstrap',
            'settings',
            'primary_bootstrap',
            detail,
            nowIso,
          ]]);
        }
      } catch (dbErr) {
        Logger.log('[setupPrimaryAccount] DB warning: ' + dbErr);
      }
    }

    // Bump DATA_REVISION and invalidate cached auth/setup state in CacheService
    props.setProperty('DATA_REVISION', String(Date.now()));
    try {
      CacheService.getScriptCache().removeAll([
        'setup_status',
        'initial_data_cache',
        'auth_bootstrap_state',
      ]);
    } catch (cacheErr) {
      Logger.log('[setupPrimaryAccount] Cache clear warning: ' + cacheErr);
    }

    var res = {
      ok: true,
      previousPrimaryAccountId: previousPrimaryId || null,
      primaryBootstrapLocked: false,
      revokedSessions: revokedSessions,
      timestamp: nowIso,
    };
    Logger.log('[setupPrimaryAccount] Completed: ' + JSON.stringify(res));
    return res;
  } finally {
    lock.releaseLock();
  }
}

/**
 * 4. Migrate all plaintext passwords in Users in-place to PBKDF2-HMAC-SHA-256
 * formatted as <saltHex>$<iterations>$<hashHex> without altering other columns.
 */
function setupPasswordHashing() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(SETUP_CONSTANTS_.LOCK_TIMEOUT_MS)) {
    throw new Error('Could not acquire script lock for setupPasswordHashing.');
  }

  try {
    var props = PropertiesService.getScriptProperties();
    var systemDbId = props.getProperty(PROP_KEYS_.SYSTEM_DATABASE_ID);
    if (!systemDbId) {
      throw new Error('System Database is not initialized. Run setupOrUpdateSystem() first.');
    }

    var ss = SpreadsheetApp.openById(systemDbId);
    var sheet = ss.getSheetByName('Users');
    if (!sheet) {
      return { ok: true, migrated: 0, message: 'Users sheet not found.' };
    }

    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    if (lastCol === 0) {
      return { ok: true, migrated: 0 };
    }

    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
      return String(h || '').trim();
    });
    var hashColIdx = headers.indexOf('passwordHash');
    if (hashColIdx === -1) {
      var legacyPwdIdx = headers.indexOf('password');
      if (legacyPwdIdx !== -1) {
        sheet.getRange(1, legacyPwdIdx + 1).setValue('passwordHash');
        headers[legacyPwdIdx] = 'passwordHash';
        hashColIdx = legacyPwdIdx;
      }
    }
    if (hashColIdx === -1) {
      throw new Error('Users sheet is missing passwordHash column.');
    }

    if (lastRow < 2) {
      return { ok: true, migrated: 0 };
    }

    var updatedAtIdx = headers.indexOf('updatedAt');
    var numDataRows = lastRow - 1;
    var hashRange = sheet.getRange(2, hashColIdx + 1, numDataRows, 1);
    var hashValues = hashRange.getValues();
    var updatedAtRange = updatedAtIdx !== -1 ? sheet.getRange(2, updatedAtIdx + 1, numDataRows, 1) : null;
    var updatedAtValues = updatedAtRange ? updatedAtRange.getValues() : null;

    var nowIso = new Date().toISOString();
    var migratedCount = 0;

    for (var r = 0; r < numDataRows; r++) {
      var rawVal = String(hashValues[r][0] || '');
      if (!rawVal || isPbkdf2Hash_(rawVal)) {
        continue;
      }
      hashValues[r][0] = hashPasswordPbkdf2_(rawVal);
      if (updatedAtValues) {
        updatedAtValues[r][0] = nowIso;
      }
      migratedCount++;
    }

    if (migratedCount > 0) {
      hashRange.setNumberFormat('@').setValues(hashValues);
      if (updatedAtRange && updatedAtValues) {
        updatedAtRange.setValues(updatedAtValues);
      }
    }

    var res = {
      ok: true,
      migrated: migratedCount,
      totalRows: numDataRows,
      timestamp: nowIso,
    };
    Logger.log('[setupPasswordHashing] Completed: ' + JSON.stringify(res));
    return res;
  } finally {
    lock.releaseLock();
  }
}

/**
 * 5. Idempotently remove any legacy `isMock` column in-place from all sheets
 * in the existing System Database using dynamic header lookups.
 */
function removeIsMock() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(SETUP_CONSTANTS_.LOCK_TIMEOUT_MS)) {
    throw new Error('Could not acquire script lock for removeIsMock.');
  }

  try {
    var props = PropertiesService.getScriptProperties();
    var systemDbId = props.getProperty(PROP_KEYS_.SYSTEM_DATABASE_ID);
    if (!systemDbId) {
      return { ok: true, removedFromSheets: [], message: 'No System Database configured.' };
    }

    var ss = SpreadsheetApp.openById(systemDbId);
    var sheets = ss.getSheets();
    var removedFromSheets = [];

    for (var i = 0; i < sheets.length; i++) {
      var sheet = sheets[i];
      var lastCol = sheet.getLastColumn();
      if (lastCol === 0) continue;

      var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
        return String(h || '').trim();
      });
      var idx = headers.indexOf('isMock');
      if (idx !== -1) {
        var existingFilter = sheet.getFilter();
        if (existingFilter) {
          existingFilter.remove();
        }
        sheet.deleteColumn(idx + 1);
        var nextLastCol = sheet.getLastColumn();
        if (nextLastCol > 0) {
          sheet.getRange(1, 1, 1, nextLastCol).createFilter();
        }
        removedFromSheets.push(sheet.getName());
      }
    }

    props.setProperty('DATA_REVISION', String(Date.now()));
    try {
      if (typeof syncReportingDatabaseInternal_ === 'function') {
        syncReportingDatabaseInternal_();
      } else if (typeof syncReportingDatabase === 'function') {
        syncReportingDatabase();
      }
    } catch (syncErr) {
      Logger.log('[removeIsMock] Reporting sync warning: ' + syncErr);
    }

    var res = {
      ok: true,
      removedFromSheets: removedFromSheets,
      timestamp: new Date().toISOString(),
    };
    Logger.log('[removeIsMock] Completed: ' + JSON.stringify(res));
    return res;
  } finally {
    lock.releaseLock();
  }
}

/**
 * 6. Recover a forgotten Primary Admin account via either:
 * (1) Direct Password Reset when `optionalNewPassword` is provided, or
 * (2) Token-Gated Recovery Link (default when empty), clearing passwordHash,
 *     adding to FORCE_PASSWORD_RESET_IDS, revoking active Sessions, and issuing
 *     a 30-minute single-use `primary_setup` token in AuthTokens.
 */
function resetUserPrimaryPassword(optionalNewPassword) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(SETUP_CONSTANTS_.LOCK_TIMEOUT_MS)) {
    throw new Error('Could not acquire script lock for resetUserPrimaryPassword.');
  }

  try {
    var props = PropertiesService.getScriptProperties();
    var systemDbId = props.getProperty(PROP_KEYS_.SYSTEM_DATABASE_ID);
    if (!systemDbId) {
      throw new Error('System Database not initialized.');
    }

    var primaryId = props.getProperty(PROP_KEYS_.PRIMARY_ACCOUNT_ID) || 'u-primary';
    var ss = SpreadsheetApp.openById(systemDbId);
    var usersSheet = ss.getSheetByName('Users');
    if (!usersSheet || usersSheet.getLastRow() <= 1) {
      throw new Error('Users sheet is empty.');
    }

    var uLastRow = usersSheet.getLastRow();
    var uLastCol = usersSheet.getLastColumn();
    var uHeaders = usersSheet.getRange(1, 1, 1, uLastCol).getValues()[0].map(function (h) {
      return String(h || '').trim();
    });
    var idIdx = uHeaders.indexOf('id');
    var emailIdx = uHeaders.indexOf('email');
    var hashIdx = uHeaders.indexOf('passwordHash');
    if (hashIdx === -1) hashIdx = uHeaders.indexOf('password');
    var updatedAtIdx = uHeaders.indexOf('updatedAt');

    if (idIdx === -1 || hashIdx === -1) {
      throw new Error('Required columns (id, passwordHash) not found in Users.');
    }

    var uValues = usersSheet.getRange(2, 1, uLastRow - 1, uLastCol).getValues();
    var targetRowIdx = -1;
    var primaryEmail = '';
    for (var i = 0; i < uValues.length; i++) {
      if (String(uValues[i][idIdx]).trim() === primaryId) {
        targetRowIdx = i;
        primaryEmail = emailIdx !== -1 ? String(uValues[i][emailIdx] || '').trim() : '';
        break;
      }
    }
    if (targetRowIdx === -1) {
      throw new Error('Primary account not found: ' + primaryId);
    }

    var nowMs = Date.now();
    var nowIso = new Date(nowMs).toISOString();
    var directPwd = optionalNewPassword !== undefined && optionalNewPassword !== null ? String(optionalNewPassword) : '';

    // Helper: load/save chunked FORCE_PASSWORD_RESET_IDS
    var readForceResetMap = function () {
      var map = {};
      var chunkCount = Number(props.getProperty(PROP_KEYS_.FORCE_PASSWORD_RESET_IDS_CHUNKS) || 0);
      var raw = '';
      if (chunkCount > 0) {
        for (var c = 0; c < chunkCount; c++) {
          raw += props.getProperty(PROP_KEYS_.FORCE_PASSWORD_RESET_IDS + '_' + c) || '';
        }
      } else {
        raw = props.getProperty(PROP_KEYS_.FORCE_PASSWORD_RESET_IDS) || '';
      }
      if (raw) {
        try {
          var arr = JSON.parse(raw);
          if (Array.isArray(arr)) {
            for (var k = 0; k < arr.length; k++) map[String(arr[k])] = true;
          }
        } catch (e) {}
      }
      return map;
    };

    var writeForceResetMap = function (map) {
      var ids = Object.keys(map).filter(function (k) { return Boolean(map[k]); });
      var json = JSON.stringify(ids);
      var oldChunks = Number(props.getProperty(PROP_KEYS_.FORCE_PASSWORD_RESET_IDS_CHUNKS) || 0);
      for (var d = 0; d < oldChunks; d++) {
        props.deleteProperty(PROP_KEYS_.FORCE_PASSWORD_RESET_IDS + '_' + d);
      }
      props.deleteProperty(PROP_KEYS_.FORCE_PASSWORD_RESET_IDS_CHUNKS);
      if (json.length <= 7500) {
        props.setProperty(PROP_KEYS_.FORCE_PASSWORD_RESET_IDS, json);
      } else {
        props.deleteProperty(PROP_KEYS_.FORCE_PASSWORD_RESET_IDS);
        var chunkSize = 7500;
        var count = Math.ceil(json.length / chunkSize);
        for (var ci = 0; ci < count; ci++) {
          props.setProperty(
            PROP_KEYS_.FORCE_PASSWORD_RESET_IDS + '_' + ci,
            json.slice(ci * chunkSize, (ci + 1) * chunkSize)
          );
        }
        props.setProperty(PROP_KEYS_.FORCE_PASSWORD_RESET_IDS_CHUNKS, String(count));
      }
    };

    // Helper: revoke all active Sessions for primaryId
    var sessSheet = ss.getSheetByName('Sessions');
    if (sessSheet && sessSheet.getLastRow() > 1) {
      var sLastRow = sessSheet.getLastRow();
      var sLastCol = sessSheet.getLastColumn();
      var sHeaders = sessSheet.getRange(1, 1, 1, sLastCol).getValues()[0].map(function (h) {
        return String(h || '').trim();
      });
      var sUserIdx = sHeaders.indexOf('userId');
      var sStatusIdx = sHeaders.indexOf('status');
      var sRevIdx = sHeaders.indexOf('revokedAt');
      if (sUserIdx !== -1 && sStatusIdx !== -1) {
        var sVals = sessSheet.getRange(2, 1, sLastRow - 1, sLastCol).getValues();
        var sChanged = false;
        for (var sr = 0; sr < sVals.length; sr++) {
          if (String(sVals[sr][sUserIdx]).trim() === primaryId && String(sVals[sr][sStatusIdx]).trim() === 'active') {
            sVals[sr][sStatusIdx] = 'revoked';
            if (sRevIdx !== -1) sVals[sr][sRevIdx] = nowIso;
            sChanged = true;
          }
        }
        if (sChanged) {
          sessSheet.getRange(2, 1, sLastRow - 1, sLastCol).setValues(sVals);
        }
      }
    }

    // Helper: mark unused primary_setup tokens for primaryId as used
    var tokSheet = ss.getSheetByName('AuthTokens');
    var tokHeaders = [];
    if (tokSheet && tokSheet.getLastColumn() > 0) {
      tokHeaders = tokSheet.getRange(1, 1, 1, tokSheet.getLastColumn()).getValues()[0].map(function (h) {
        return String(h || '').trim();
      });
      if (tokSheet.getLastRow() > 1) {
        var tLastRow = tokSheet.getLastRow();
        var tLastCol = tokSheet.getLastColumn();
        var tUidIdx = tokHeaders.indexOf('userId');
        var tPurpIdx = tokHeaders.indexOf('purpose');
        var tUsedIdx = tokHeaders.indexOf('usedAt');
        if (tUidIdx !== -1 && tUsedIdx !== -1) {
          var tVals = tokSheet.getRange(2, 1, tLastRow - 1, tLastCol).getValues();
          var tChanged = false;
          for (var tr = 0; tr < tVals.length; tr++) {
            var rUid = String(tVals[tr][tUidIdx]).trim();
            var rPurp = tPurpIdx !== -1 ? String(tVals[tr][tPurpIdx]).trim() : '';
            var rUsed = String(tVals[tr][tUsedIdx] || '').trim();
            if (rUid === primaryId && (!rPurp || rPurp === 'primary_setup') && !rUsed) {
              tVals[tr][tUsedIdx] = nowIso;
              tChanged = true;
            }
          }
          if (tChanged) {
            tokSheet.getRange(2, 1, tLastRow - 1, tLastCol).setValues(tVals);
          }
        }
      }
    }

    var logsSheet = ss.getSheetByName('ActivityLogs');
    var appendLog = function (action, detail) {
      if (!logsSheet) return;
      var nextLogRow = logsSheet.getLastRow() + 1;
      logsSheet.getRange(nextLogRow, 1, 1, 7).setValues([[
        'log-' + Date.now(),
        primaryId,
        action,
        'auth',
        primaryId,
        detail,
        nowIso,
      ]]);
    };

    var resetMap = readForceResetMap();

    if (directPwd) {
      // Mode 1: Direct Password Reset
      if (directPwd.length < 8 || !/[A-Za-z]/.test(directPwd) || !/\d/.test(directPwd)) {
        throw new Error('Password must be at least 8 characters and contain both letters and numbers.');
      }
      var newHash = hashPasswordPbkdf2_(directPwd);
      usersSheet.getRange(targetRowIdx + 2, hashIdx + 1).setNumberFormat('@').setValue(newHash);
      if (updatedAtIdx !== -1) {
        usersSheet.getRange(targetRowIdx + 2, updatedAtIdx + 1).setValue(nowIso);
      }
      delete resetMap[primaryId];
      writeForceResetMap(resetMap);
      appendLog('PRIMARY_PASSWORD_DIRECT_RESET', 'Direct primary admin password reset via Apps Script Editor');
      props.setProperty('DATA_REVISION', String(Date.now()));
      try {
        CacheService.getScriptCache().removeAll(['setup_status', 'auth_bootstrap_state']);
      } catch (e) {}

      var directRes = { ok: true, mode: 'direct', primaryAccountId: primaryId, timestamp: nowIso };
      Logger.log('[resetUserPrimaryPassword] Direct reset completed for ' + primaryId);
      return directRes;
    }

    // Mode 2: Token-Gated Recovery Link
    usersSheet.getRange(targetRowIdx + 2, hashIdx + 1).setNumberFormat('@').setValue('');
    if (updatedAtIdx !== -1) {
      usersSheet.getRange(targetRowIdx + 2, updatedAtIdx + 1).setValue(nowIso);
    }
    resetMap[primaryId] = true;
    writeForceResetMap(resetMap);

    var rawToken = generateSecureRandomHex_(24);
    var tokenDigest = Utilities.computeDigest(
      Utilities.DigestAlgorithm.SHA_256,
      Utilities.newBlob(rawToken).getBytes()
    );
    var tokenHash = bytesToHex_(tokenDigest);
    var expiresAt = new Date(nowMs + 30 * 60 * 1000).toISOString();
    var tokenId = 'tok-' + Utilities.getUuid();

    if (tokSheet && tokHeaders.length > 0) {
      var newTokRow = [];
      for (var h = 0; h < tokHeaders.length; h++) newTokRow.push('');
      var setCol = function (name, val) {
        var idx = tokHeaders.indexOf(name);
        if (idx !== -1) newTokRow[idx] = val;
      };
      setCol('tokenId', tokenId);
      setCol('userId', primaryId);
      setCol('purpose', 'primary_setup');
      setCol('tokenHash', tokenHash);
      setCol('expiresAt', expiresAt);
      setCol('usedAt', '');
      setCol('issuedBy', 'apps_script_editor');
      setCol('createdAt', nowIso);
      var tokNextRow = tokSheet.getLastRow() + 1;
      tokSheet.getRange(tokNextRow, 1, 1, tokHeaders.length).setNumberFormat('@').setValues([newTokRow]);
    }

    var webAppUrl = props.getProperty('WEB_APP_URL') || '';
    if (!webAppUrl) {
      try {
        webAppUrl = ScriptApp.getService().getUrl() || '';
      } catch (e) {}
    }
    var hashRoute = '#/admin/auth-token?token=' + rawToken;
    var recoveryUrl = webAppUrl ? webAppUrl + hashRoute : hashRoute;

    appendLog('PRIMARY_PASSWORD_RECOVERY_LINK_ISSUED', 'Token-gated primary recovery link issued (expires: ' + expiresAt + ')');
    props.setProperty('DATA_REVISION', String(Date.now()));
    try {
      CacheService.getScriptCache().removeAll(['setup_status', 'auth_bootstrap_state']);
    } catch (e) {}

    Logger.log('=== PRIMARY ACCOUNT RECOVERY LINK (Expires: ' + expiresAt + ') ===');
    Logger.log('Recovery URL: ' + recoveryUrl);
    if (!webAppUrl) {
      Logger.log('Note: WEB_APP_URL is not cached yet. Append the following hash to your deployed Web App URL: ' + hashRoute);
    }

    // Optional non-sensitive security alert email via MailApp
    if (primaryEmail) {
      try {
        var systemName = props.getProperty(PROP_KEYS_.SYSTEM_NAME) || 'ระบบข้อสอบออนไลน์';
        MailApp.sendEmail({
          to: primaryEmail,
          subject: '[' + systemName + '] แจ้งเตือนการเริ่มกู้คืนบัญชีผู้ดูแลหลัก',
          body: 'มีการสร้างคำขอกู้คืนรหัสผ่านบัญชีผู้ดูแลหลักผ่านระบบจัดการเซิร์ฟเวอร์เมื่อ ' + nowIso + '\nหากคุณไม่ได้เป็นผู้ดำเนินการ กรุณาตรวจสอบระบบทันที',
        });
      } catch (mailErr) {
        Logger.log('[resetUserPrimaryPassword] Security alert mail warning: ' + mailErr);
      }
    }

    return {
      ok: true,
      mode: 'token',
      primaryAccountId: primaryId,
      expiresAt: expiresAt,
      recoveryUrl: recoveryUrl,
    };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
 * Private Helpers (suffix _ keeps them hidden from GAS Run menu)
 * ========================================================================== */

function withRetry_(fn, label) {
  var lastErr = null;
  for (var attempt = 1; attempt <= SETUP_CONSTANTS_.MAX_RETRIES; attempt++) {
    try {
      return fn();
    } catch (err) {
      lastErr = err;
      Logger.log('[withRetry_] ' + label + ' attempt ' + attempt + ' failed: ' + err);
      if (attempt < SETUP_CONSTANTS_.MAX_RETRIES) {
        Utilities.sleep(SETUP_CONSTANTS_.RETRY_BASE_MS * attempt);
      }
    }
  }
  throw lastErr;
}

function ensureFolder_(savedId, folderName, parentFolder) {
  if (savedId) {
    try {
      var existingById = DriveApp.getFolderById(savedId);
      if (!existingById.isTrashed()) {
        if (existingById.getName() !== folderName) {
          existingById.setName(folderName);
        }
        return { folder: existingById, created: false };
      }
    } catch (e) {
      // Fall through to search by name
    }
  }

  var iterator = parentFolder
    ? parentFolder.getFoldersByName(folderName)
    : DriveApp.getRootFolder().getFoldersByName(folderName);

  while (iterator.hasNext()) {
    var candidate = iterator.next();
    if (!candidate.isTrashed()) {
      return { folder: candidate, created: false };
    }
  }

  var createdFolder = withRetry_(function () {
    return parentFolder
      ? parentFolder.createFolder(folderName)
      : DriveApp.createFolder(folderName);
  }, 'createFolder:' + folderName);

  return { folder: createdFolder, created: true };
}

function ensureSpreadsheetDatabase_(savedId, dbName, rootFolder, schemas) {
  var ss = null;
  var created = false;

  if (savedId) {
    try {
      var file = DriveApp.getFileById(savedId);
      if (!file.isTrashed()) {
        ss = SpreadsheetApp.openById(savedId);
      }
    } catch (e) {
      ss = null;
    }
  }

  if (!ss) {
    var files = rootFolder.getFilesByName(dbName);
    while (files.hasNext()) {
      var f = files.next();
      if (!f.isTrashed() && f.getMimeType() === MimeType.GOOGLE_SHEETS) {
        ss = SpreadsheetApp.openById(f.getId());
        break;
      }
    }
  }

  if (!ss) {
    ss = withRetry_(function () {
      var createdSs = SpreadsheetApp.create(dbName);
      var createdFile = DriveApp.getFileById(createdSs.getId());
      createdFile.moveTo(rootFolder);
      return createdSs;
    }, 'createSpreadsheet:' + dbName);
    created = true;
  } else if (ss.getName() !== dbName) {
    ss.rename(dbName);
  }

  ensureSheetsStructure_(ss, schemas);
  return { spreadsheet: ss, created: created };
}

function ensureSheetsStructure_(ss, schemas) {
  for (var i = 0; i < schemas.length; i++) {
    var schema = schemas[i];
    var sheet = ss.getSheetByName(schema.name);
    var isNewSheet = false;

    if (!sheet) {
      sheet = ss.insertSheet(schema.name);
      isNewSheet = true;
    }

    var numCols = schema.headers.length;
    var existingMaxCols = sheet.getMaxColumns();
    var existingLastRow = sheet.getLastRow();
    var existingLastCol = sheet.getLastColumn();

    var needsHeaderUpgrade = isNewSheet || existingLastRow === 0;
    if (!needsHeaderUpgrade && existingLastCol > 0) {
      var currentHeaders = sheet.getRange(1, 1, 1, existingLastCol).getValues()[0].map(function (h) {
        return String(h || '').trim();
      });
      if (currentHeaders.length !== numCols) {
        needsHeaderUpgrade = true;
      } else {
        for (var h = 0; h < numCols; h++) {
          if (currentHeaders[h] !== String(schema.headers[h])) {
            needsHeaderUpgrade = true;
            break;
          }
        }
      }

      // If upgrading headers on a populated sheet, remap rows by matching column names + aliases atomically
      if (needsHeaderUpgrade && existingLastRow >= 2) {
        var oldData = sheet.getRange(2, 1, existingLastRow - 1, existingLastCol).getValues();
        var remapped = remapRowsToNewHeaders_(currentHeaders, oldData, schema.headers);
        if (existingMaxCols < numCols) {
          sheet.insertColumnsAfter(existingMaxCols, numCols - existingMaxCols);
        }
        sheet.getRange(2, 1, existingLastRow - 1, existingLastCol).clearContent();
        sheet.getRange(1, 1, 1, numCols).setValues([schema.headers]);
        if (remapped.length > 0) {
          sheet.getRange(2, 1, remapped.length, numCols).setValues(remapped);
        }
        formatHeaderRow_(sheet, numCols);
        sheet.setFrozenRows(1);
        needsHeaderUpgrade = false;
      }
    }

    if (existingMaxCols < numCols) {
      sheet.insertColumnsAfter(existingMaxCols, numCols - existingMaxCols);
    }

    if (needsHeaderUpgrade) {
      sheet.getRange(1, 1, 1, numCols).setValues([schema.headers]);
      formatHeaderRow_(sheet, numCols);
      sheet.setFrozenRows(1);
    }

    // Delete unused trailing columns beyond schema headers
    var maxCols = sheet.getMaxColumns();
    if (maxCols > numCols) {
      sheet.deleteColumns(numCols + 1, maxCols - numCols);
    }

    // Trim excessive default blank rows (keep clean 50-row buffer on empty sheets)
    var maxRows = sheet.getMaxRows();
    if (sheet.getLastRow() <= 1 && maxRows > 50) {
      sheet.deleteRows(51, maxRows - 50);
    }

    // Enforce plain-text format on ID/code/username/email/phone columns
    if (schema.textCols && schema.textCols.length > 0) {
      var fmtRows = Math.max(sheet.getMaxRows(), 50);
      for (var t = 0; t < schema.textCols.length; t++) {
        var colIdx = schema.textCols[t];
        if (colIdx <= numCols) {
          sheet.getRange(2, colIdx, fmtRows - 1, 1).setNumberFormat('@');
        }
      }
    }

    // Apply data validations on data rows
    if (schema.validations && schema.validations.length > 0) {
      var vRows = Math.max(sheet.getMaxRows() - 1, 49);
      for (var v = 0; v < schema.validations.length; v++) {
        var valCfg = schema.validations[v];
        var rule = SpreadsheetApp.newDataValidation()
          .requireValueInList(valCfg.values, true)
          .setAllowInvalid(true)
          .build();
        sheet.getRange(2, valCfg.col, vRows, 1).setDataValidation(rule);
      }
    }

    // Ensure filter exists on header row
    if (!sheet.getFilter()) {
      sheet.getRange(1, 1, Math.max(sheet.getLastRow(), 1), numCols).createFilter();
    }

    // Apply owner-only Sheet Protection on integrity-critical security, operational, and audit sheets
    var protectedSheets = {
      Users: true,
      Sessions: true,
      AuthTokens: true,
      ActivityLogs: true,
      Settings: true,
      Exams: true,
      Submissions: true,
      FileMetadata: true,
    };
    if (protectedSheets[schema.name]) {
      try {
        var existingProtections = sheet.getProtections(SpreadsheetApp.ProtectionType.SHEET);
        if (!existingProtections || existingProtections.length === 0) {
          var protection = sheet.protect().setDescription('Protected ' + schema.name + ' registry');
          var me = Session.getEffectiveUser();
          protection.addEditor(me);
          protection.removeEditors(protection.getEditors());
          if (protection.canDomainEdit()) {
            protection.setDomainEdit(false);
          }
        }
      } catch (protErr) {
        Logger.log('[ensureSheetsStructure_] Sheet protection warning (' + schema.name + '): ' + protErr);
      }
    }
  }

  // Remove default Sheet1 if other sheets exist
  var defaultSheet = ss.getSheetByName('Sheet1') || ss.getSheetByName('แผ่น1');
  if (defaultSheet && ss.getSheets().length > 1) {
    ss.deleteSheet(defaultSheet);
  }

  // Enforce logical tab ordering matching schema grouping
  for (var ord = 0; ord < schemas.length; ord++) {
    var targetSheet = ss.getSheetByName(schemas[ord].name);
    if (targetSheet) {
      ss.setActiveSheet(targetSheet);
      ss.moveActiveSheet(ord + 1);
    }
  }
}

function formatHeaderRow_(sheet, numCols) {
  var headerRange = sheet.getRange(1, 1, 1, numCols);
  headerRange
    .setFontWeight('bold')
    .setBackground('#1e293b')
    .setFontColor('#ffffff')
    .setHorizontalAlignment('left')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(1, 32);
  for (var c = 1; c <= numCols; c++) {
    sheet.setColumnWidth(c, 150);
  }
}

function ensureTimeBasedTrigger_(handlerName, everyHours) {
  removeTriggersByHandler_(handlerName);
  ScriptApp.newTrigger(handlerName)
    .timeBased()
    .everyHours(everyHours)
    .create();
}

function removeTriggersByHandler_(handlerName) {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === handlerName) {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
}

function trashDriveFileById_(fileId) {
  if (!fileId) return;
  try {
    var f = DriveApp.getFileById(fileId);
    if (!f.isTrashed()) f.setTrashed(true);
  } catch (e) {
    Logger.log('[trashDriveFileById_] Skip ' + fileId + ': ' + e);
  }
}

function trashDriveFolderById_(folderId) {
  if (!folderId) return;
  try {
    var folder = DriveApp.getFolderById(folderId);
    if (!folder.isTrashed()) {
      var subFolders = folder.getFolders();
      while (subFolders.hasNext()) {
        trashDriveFolderById_(subFolders.next().getId());
      }
      var files = folder.getFiles();
      while (files.hasNext()) {
        var f = files.next();
        if (!f.isTrashed()) f.setTrashed(true);
      }
      folder.setTrashed(true);
    }
  } catch (e) {
    Logger.log('[trashDriveFolderById_] Skip ' + folderId + ': ' + e);
  }
}

function rollbackCreatedResources_(res) {
  if (!res) return;
  if (res.reportingDbCreated) trashDriveFileById_(res.reportingDbId);
  if (res.systemDbCreated) trashDriveFileById_(res.systemDbId);
  if (res.storageFolderCreated) trashDriveFolderById_(res.storageFolderId);
  if (res.rootFolderCreated) trashDriveFolderById_(res.rootFolderId);
}

function remapRowsToNewHeaders_(oldHeaders, oldRows, newHeaders) {
  var aliases = {
    passwordHash: ['passwordHash', 'password'],
    role: ['role', 'roleKey', 'roleId'],
    imageId: ['imageId', 'imageFileId', 'avatarFileId', 'avatarId'],
    storageFilename: ['storageFilename', 'physicalFileName', 'fileName'],
    legacyUrl: ['legacyUrl', 'legacySourceUrl', 'driveUrl'],
  };

  var sourceIndices = newHeaders.map(function (targetHeader) {
    var direct = oldHeaders.indexOf(targetHeader);
    if (direct !== -1) return direct;
    var al = aliases[targetHeader] || [];
    for (var a = 0; a < al.length; a++) {
      var idx = oldHeaders.indexOf(al[a]);
      if (idx !== -1) return idx;
    }
    return -1;
  });

  return oldRows.map(function (row) {
    return sourceIndices.map(function (srcIdx, colPos) {
      if (srcIdx === -1) return '';
      var val = row[srcIdx];
      if (newHeaders[colPos] === 'role' && typeof val === 'string' && val.indexOf('role-') === 0) {
        return val.slice(5);
      }
      return val;
    });
  });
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

function hashPasswordPbkdf2_(passwordStr) {
  var saltHex = generateSecureRandomHex_(16);
  var iterations = 600;
  var hashHex = computePbkdf2HmacSha256_(passwordStr, saltHex, iterations);
  return saltHex + '$' + iterations + '$' + hashHex;
}

function isPbkdf2Hash_(val) {
  var parts = String(val || '').split('$');
  if (parts.length !== 3) return false;
  return /^[0-9a-fA-F]{16,}$/.test(parts[0]) && /^\d+$/.test(parts[1]) && /^[0-9a-fA-F]{64}$/.test(parts[2]);
}


/**
 * Standalone diagnostic function for Option 1 (MailApp) Auth Email delivery.
 * Kept at the end of Setup.gs to preserve primary function order (1..4).
 */
function testAuthEmailNotification(recipientEmail) {
  var targetEmail = String(recipientEmail || '').trim();
  if (!targetEmail) {
    try {
      targetEmail = Session.getActiveUser().getEmail() || '';
    } catch (e) {
      targetEmail = '';
    }
  }
  if (!targetEmail) {
    var noRecipient = {
      ok: false,
      reason: 'MISSING_RECIPIENT_EMAIL',
      remainingQuota: MailApp.getRemainingDailyQuota(),
    };
    Logger.log(JSON.stringify(noRecipient));
    return noRecipient;
  }

  var remainingQuota = MailApp.getRemainingDailyQuota();
  if (remainingQuota <= 0) {
    var quotaExceeded = {
      ok: false,
      recipient: targetEmail,
      remainingQuota: remainingQuota,
      reason: 'QUOTA_EXCEEDED',
    };
    Logger.log(JSON.stringify(quotaExceeded));
    return quotaExceeded;
  }

  try {
    var props = PropertiesService.getScriptProperties();
    var systemName = props.getProperty(PROP_KEYS_.SYSTEM_NAME) || SETUP_CONSTANTS_.SYSTEM_NAME;
    var rendered = buildAuthNotificationTemplate_({
      type: 'diagnostic_test',
      recipientName: targetEmail,
      actionUrl: ScriptApp.getService().getUrl() || '',
      expiresText: '24 ชั่วโมง',
      systemName: systemName,
      systemOwner: systemName,
    });

    MailApp.sendEmail({
      to: targetEmail,
      subject: rendered.subject,
      body: rendered.plainBody,
      htmlBody: rendered.htmlBody,
      name: rendered.senderName,
    });

    var res = {
      ok: true,
      recipient: targetEmail,
      remainingQuota: MailApp.getRemainingDailyQuota(),
    };
    Logger.log(JSON.stringify(res));
    return res;
  } catch (err) {
    var errRes = {
      ok: false,
      recipient: targetEmail,
      remainingQuota: MailApp.getRemainingDailyQuota(),
      reason: err && err.message ? err.message : String(err),
    };
    Logger.log(JSON.stringify(errRes));
    return errRes;
  }
}


/**
 * Standalone diagnostic function for Option 1 (MailApp) Exam Business Notification delivery.
 * Kept strictly separate from testAuthEmailNotification at the end of Setup.gs.
 */
function testExamEmailNotification(recipientEmail) {
  var targetEmail = String(recipientEmail || '').trim();
  if (!targetEmail) {
    try {
      targetEmail = Session.getActiveUser().getEmail() || '';
    } catch (e) {
      targetEmail = '';
    }
  }
  if (!targetEmail) {
    var noRecipient = {
      ok: false,
      reason: 'MISSING_RECIPIENT_EMAIL',
      remainingQuota: MailApp.getRemainingDailyQuota(),
    };
    Logger.log(JSON.stringify(noRecipient));
    return noRecipient;
  }

  var remainingQuota = MailApp.getRemainingDailyQuota();
  if (remainingQuota <= 0) {
    var quotaExceeded = {
      ok: false,
      recipient: targetEmail,
      remainingQuota: remainingQuota,
      reason: 'QUOTA_EXCEEDED',
    };
    Logger.log(JSON.stringify(quotaExceeded));
    return quotaExceeded;
  }

  try {
    var props = PropertiesService.getScriptProperties();
    var systemName = props.getProperty(PROP_KEYS_.SYSTEM_NAME) || SETUP_CONSTANTS_.SYSTEM_NAME;
    var rendered = buildExamNotificationTemplate_({
      type: 'diagnostic_test',
      recipientName: targetEmail,
      actionUrl: ScriptApp.getService().getUrl() || '',
      systemName: systemName,
      systemOwner: systemName,
    });

    MailApp.sendEmail({
      to: targetEmail,
      subject: rendered.subject,
      body: rendered.plainBody,
      htmlBody: rendered.htmlBody,
      name: rendered.senderName,
    });

    var res = {
      ok: true,
      recipient: targetEmail,
      remainingQuota: MailApp.getRemainingDailyQuota(),
    };
    Logger.log(JSON.stringify(res));
    return res;
  } catch (err) {
    var errRes = {
      ok: false,
      recipient: targetEmail,
      remainingQuota: MailApp.getRemainingDailyQuota(),
      reason: err && err.message ? err.message : String(err),
    };
    Logger.log(JSON.stringify(errRes));
    return errRes;
  }
}
