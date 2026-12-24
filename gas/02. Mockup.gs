/**
 * 02. Mockup.gs
 * Standalone-executable mockup data manager reading exclusively from `03. Seeds.html`.
 * Public functions are ordered strictly:
 *   1. createMockupData()
 *   2. clearMockupData()
 */

var MOCKUP_PROP_KEYS_ = {
  SYSTEM_DATABASE_ID: 'SYSTEM_DATABASE_ID',
  REPORTING_DATABASE_ID: 'REPORTING_DATABASE_ID',
  STORAGE_FOLDER_ID: 'STORAGE_FOLDER_ID',
  SETUP_COMPLETED: 'SETUP_COMPLETED',
  MOCKUP_SEEDED_IDS: 'MOCKUP_SEEDED_IDS',
};

/**
 * 1. Standalone-executable idempotent mockup importer from `03. Seeds.html`.
 */
function createMockupData() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error('Could not acquire script lock for createMockupData.');
  }

  try {
    var props = PropertiesService.getScriptProperties();

    // Ensure databases exist without releasing the outer script lock
    if (!props.getProperty(MOCKUP_PROP_KEYS_.SYSTEM_DATABASE_ID) ||
        !props.getProperty(MOCKUP_PROP_KEYS_.REPORTING_DATABASE_ID)) {
      if (typeof setupOrUpdateSystemInternal_ === 'function') {
        setupOrUpdateSystemInternal_();
      } else {
        setupOrUpdateSystem();
      }
    }

    var systemDbId = props.getProperty(MOCKUP_PROP_KEYS_.SYSTEM_DATABASE_ID);
    var ss = SpreadsheetApp.openById(systemDbId);

    var seed = readSeedsHtml_();
    var mockIdSets = buildMockIdSets_(seed);

    // Only run clearMockupData() if pre-existing mock data is actually detected
    if (hasPreExistingMockData_(ss, mockIdSets)) {
      clearMockupDataInternal_(ss, props, mockIdSets);
    }

    var nowIso = new Date().toISOString();
    var counts = {};

    counts.Users = appendBatchRows_(ss, 'Users', mapUsersToRows_(seed.users || []));
    counts.Categories = appendBatchRows_(ss, 'Categories', mapCategoriesToRows_(seed.categories || []));
    counts.Courses = appendBatchRows_(ss, 'Courses', mapCoursesToRows_(seed.courses || []));
    counts.Questions = appendBatchRows_(ss, 'Questions', mapQuestionsToRows_(seed.questions || []));
    counts.Exams = appendBatchRows_(ss, 'Exams', mapExamsToRows_(seed.exams || []));
    counts.Submissions = appendBatchRows_(ss, 'Submissions', mapSubmissionsToRows_(seed.submissions || []));
    counts.Notifications = appendBatchRows_(ss, 'Notifications', mapNotificationsToRows_(seed.notifications || []));
    counts.ActivityLogs = appendBatchRows_(ss, 'ActivityLogs', mapActivityLogsToRows_(seed.activityLogs || []));
    counts.Settings = appendBatchRows_(ss, 'Settings', mapSettingsToRows_(seed.settings || {}, nowIso));
    counts.FileMetadata = appendBatchRows_(
      ss,
      'FileMetadata',
      mapImagesToFileMetadataRows_(seed.images || {}, seed.users || [], nowIso)
    );
    syncMockForcePasswordResetIds_(props, seed.users || [], false);
    syncMockIntegrityRegistries_(props, seed.users || [], seed.settings || {}, false);
    props.setProperty(MOCKUP_PROP_KEYS_.SETUP_COMPLETED, 'true');

    // Sync Reporting Database without releasing outer script lock
    try {
      if (typeof syncReportingDatabaseInternal_ === 'function') {
        syncReportingDatabaseInternal_();
      } else if (typeof syncReportingDatabase === 'function') {
        syncReportingDatabase();
      }
    } catch (syncErr) {
      Logger.log('[createMockupData] Reporting sync warning: ' + syncErr);
    }

    // Migrate 100% of seeded/mockup images into Storage/{domain}/{module}/catalog/ (guarded by ~240s budget)
    try {
      migrateLegacyImagesInternal_(1000);
    } catch (migErr) {
      Logger.log('[createMockupData] Seed image migration warning: ' + migErr);
    }

    props.setProperty('DATA_REVISION', String(Date.now()));
    var result = {
      ok: true,
      counts: counts,
      timestamp: nowIso,
    };
    Logger.log('[createMockupData] Completed: ' + JSON.stringify(result));
    return result;
  } finally {
    lock.releaseLock();
  }
}

/**
 * 2. Completely remove ALL mock/sample/test/demo data created by createMockupData()
 * while preserving database structures, schemas, system configurations, and production data.
 */
function clearMockupData() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error('Could not acquire script lock for clearMockupData.');
  }

  try {
    var props = PropertiesService.getScriptProperties();
    var systemDbId = props.getProperty(MOCKUP_PROP_KEYS_.SYSTEM_DATABASE_ID);
    if (!systemDbId) {
      return { ok: true, removed: 0, message: 'No System Database configured.' };
    }

    var ss = SpreadsheetApp.openById(systemDbId);

    // Pre-wipe safety snapshot outside Root Project Folder before clearing mock data
    try {
      if (typeof createSystemBackupInternal_ === 'function') {
        var preWipe = createSystemBackupInternal_('system_clear_mockup', 5, 0, '');
        Logger.log('[clearMockupData] Pre-wipe backup: ' + JSON.stringify(preWipe));
      }
    } catch (backupErr) {
      Logger.log('[clearMockupData] Pre-wipe backup warning: ' + backupErr);
    }

    var seed = readSeedsHtml_();
    var mockIdSets = buildMockIdSets_(seed);
    var removed = clearMockupDataInternal_(ss, props, mockIdSets);

    // Re-sync Reporting Database after clearing mock data without releasing outer script lock
    try {
      if (typeof syncReportingDatabaseInternal_ === 'function') {
        syncReportingDatabaseInternal_();
      } else if (typeof syncReportingDatabase === 'function') {
        syncReportingDatabase();
      }
    } catch (syncErr) {
      Logger.log('[clearMockupData] Reporting sync warning: ' + syncErr);
    }

    props.setProperty('DATA_REVISION', String(Date.now()));
    try {
      CacheService.getScriptCache().removeAll(['ref_categories', 'ref_courses', 'ref_settings', 'setup_status']);
    } catch (cacheErr) {}

    var res = {
      ok: true,
      removedRows: removed,
      timestamp: new Date().toISOString(),
    };
    Logger.log('[clearMockupData] Completed: ' + JSON.stringify(res));
    return res;
  } finally {
    lock.releaseLock();
  }
}

/**
 * 3. Idempotent, resumable batch legacy/seed image migration to Google Drive Storage.
 * Defaults to up to 100 records per standalone run, using 10-request UrlFetchApp.fetchAll batches
 * with transient 429/503 retry/backoff and a ~240s execution time-budget checkpoint.
 */
function migrateLegacyImages(batchSize) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) {
    return { ok: false, error: 'Migration lock busy' };
  }

  try {
    return migrateLegacyImagesInternal_(batchSize);
  } finally {
    lock.releaseLock();
  }
}

function migrateLegacyImagesInternal_(batchSize) {
  var maxItems = Number(batchSize || 100);
  var startTime = Date.now();
  var maxElapsedMs = 240000;
  var fetchBatchSize = 10;

  var props = PropertiesService.getScriptProperties();
  var systemDbId = props.getProperty(MOCKUP_PROP_KEYS_.SYSTEM_DATABASE_ID);
  if (!systemDbId) return { ok: false, error: 'System Database not found' };

  var ss = SpreadsheetApp.openById(systemDbId);
  var sheet = ss.getSheetByName('FileMetadata');
  if (!sheet || sheet.getLastRow() <= 1) {
    return { ok: true, migrated: 0, failed: 0, remaining: 0 };
  }

  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  var rows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();

  var checksumToDrive = {};
  var pendingIndices = [];

  for (var i = 0; i < rows.length; i++) {
    var cs = String(rows[i][8] || '');
    var dId = String(rows[i][10] || '');
    var del = String(rows[i][16] || '');
    if (cs && dId && !del) {
      checksumToDrive[cs] = {
        driveFileId: dId,
        storageFilename: String(rows[i][5] || ''),
      };
    }
    var status = String(rows[i][13] || '');
    var legacyUrl = String(rows[i][12] || '');
    if (!del && legacyUrl && legacyUrl.indexOf('http') === 0 && (status === 'pending' || !dId)) {
      pendingIndices.push(i);
    }
  }

  if (pendingIndices.length === 0) {
    props.setProperty('MIGRATION_CHECKPOINT', 'completed');
    return { ok: true, migrated: 0, failed: 0, remaining: 0 };
  }

  var targetIndices = pendingIndices.slice(0, maxItems);
  var migratedCount = 0;
  var failedCount = 0;
  var nowIso = new Date().toISOString();

  for (var offset = 0; offset < targetIndices.length; offset += fetchBatchSize) {
    if (Date.now() - startTime > maxElapsedMs) break;

    var chunkIndices = targetIndices.slice(offset, offset + fetchBatchSize);
    var responses = fetchBatchWithRetry_(chunkIndices.map(function (idx) {
      return String(rows[idx][12]);
    }));

    for (var b = 0; b < chunkIndices.length; b++) {
      var rowIdx = chunkIndices[b];
      var resp = responses[b];
      try {
        if (!resp || resp.getResponseCode() !== 200) {
          rows[rowIdx][13] = 'failed';
          rows[rowIdx][15] = nowIso;
          failedCount++;
          continue;
        }
        var blob = resp.getBlob();
        var cType = blob.getContentType() || 'image/jpeg';
        if (cType.indexOf('image/') !== 0) {
          rows[rowIdx][13] = 'failed';
          rows[rowIdx][15] = nowIso;
          failedCount++;
          continue;
        }

        var bytes = blob.getBytes();
        var checksum = computeMockSha256Hex_(bytes);
        var ext = cType.indexOf('png') !== -1 ? 'png' : (cType.indexOf('webp') !== -1 ? 'webp' : 'jpg');

        if (checksumToDrive[checksum]) {
          rows[rowIdx][5] = checksumToDrive[checksum].storageFilename;
          rows[rowIdx][10] = checksumToDrive[checksum].driveFileId;
        } else {
          var folderPath = String(rows[rowIdx][9] || 'Storage/identity/users/catalog');
          var folder = resolveLazyStorageFolder_(props, folderPath);
          var uuidName = Utilities.getUuid() + '.' + ext;
          var driveFile = folder.createFile(Utilities.newBlob(bytes, cType, uuidName));
          rows[rowIdx][5] = uuidName;
          rows[rowIdx][10] = driveFile.getId();
          checksumToDrive[checksum] = {
            driveFileId: driveFile.getId(),
            storageFilename: uuidName,
          };
        }

        rows[rowIdx][6] = cType;
        rows[rowIdx][7] = bytes.length;
        rows[rowIdx][8] = checksum;
        rows[rowIdx][13] = 'migrated';
        rows[rowIdx][15] = nowIso;
        migratedCount++;
      } catch (itemErr) {
        rows[rowIdx][13] = 'failed';
        rows[rowIdx][15] = nowIso;
        failedCount++;
      }
    }
  }

  sheet.getRange(2, 1, rows.length, lastCol).setValues(rows);
  var remaining = Math.max(0, pendingIndices.length - migratedCount - failedCount);
  props.setProperty('MIGRATION_CHECKPOINT', remaining === 0 ? 'completed' : 'remaining:' + remaining);

  return {
    ok: true,
    migrated: migratedCount,
    failed: failedCount,
    remaining: remaining,
  };
}

/* ============================================================================
 * Private Helpers
 * ========================================================================== */

function readSeedsHtml_() {
  var raw = HtmlService.createHtmlOutputFromFile('03. Seeds').getContent();
  return JSON.parse(raw);
}

function buildMockIdSets_(seed) {
  var toSet = function (arr, key) {
    var map = {};
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] && arr[i][key]) {
        map[String(arr[i][key])] = true;
      }
    }
    return map;
  };

  var settingsKeys = {};
  if (seed.settings && typeof seed.settings === 'object') {
    var keys = Object.keys(seed.settings);
    for (var k = 0; k < keys.length; k++) {
      settingsKeys[keys[k]] = true;
    }
  }

  var fileIds = {};
  var images = seed.images || {};
  var allImgs = [].concat(images.avatars || [], images.questions || []);
  for (var j = 0; j < allImgs.length; j++) {
    if (allImgs[j] && allImgs[j].id) {
      fileIds['mock-file-' + allImgs[j].id] = true;
    }
  }
  var userUsernames = {};
  var users = seed.users || [];
  for (var u = 0; u < users.length; u++) {
    if (users[u] && users[u].id) {
      fileIds['mock-avatar-' + users[u].id] = true;
      userUsernames[String(users[u].id)] = String(users[u].username || '').trim().toLowerCase();
    }
  }

  return {
    Users: toSet(seed.users || [], 'id'),
    UserUsernames: userUsernames,
    Categories: toSet(seed.categories || [], 'id'),
    Courses: toSet(seed.courses || [], 'id'),
    Questions: toSet(seed.questions || [], 'id'),
    Exams: toSet(seed.exams || [], 'id'),
    Submissions: toSet(seed.submissions || [], 'id'),
    Notifications: toSet(seed.notifications || [], 'id'),
    ActivityLogs: toSet(seed.activityLogs || [], 'id'),
    Settings: settingsKeys,
    FileMetadata: fileIds,
  };
}

function hasPreExistingMockData_(ss, mockIdSets) {
  var sheetNames = Object.keys(mockIdSets);
  for (var i = 0; i < sheetNames.length; i++) {
    var name = sheetNames[i];
    var sheet = ss.getSheetByName(name);
    if (!sheet || sheet.getLastRow() <= 1) continue;
    var lastCol = sheet.getLastColumn();
    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h || '').trim(); });
    var pkIdx = headers.indexOf('id');
    if (pkIdx === -1) pkIdx = headers.indexOf('fileId');
    if (pkIdx === -1) pkIdx = headers.indexOf('key');
    if (pkIdx === -1) pkIdx = 0;

    var idCol = sheet.getRange(2, pkIdx + 1, sheet.getLastRow() - 1, 1).getValues();
    var set = mockIdSets[name];
    for (var r = 0; r < idCol.length; r++) {
      if (set[String(idCol[r][0])]) {
        return true;
      }
    }
  }
  return false;
}

function clearMockupDataInternal_(ss, props, mockIdSets) {
  var totalRemoved = 0;
  var verifiedMockUserIds = {};
  var sheetNames = Object.keys(mockIdSets).filter(function (k) {
    return k !== 'UserUsernames';
  });

  // 1) Process Users first with strict (id + username) verification
  var usersSheet = ss.getSheetByName('Users');
  if (usersSheet && usersSheet.getLastRow() > 1) {
    var uLastRow = usersSheet.getLastRow();
    var uLastCol = usersSheet.getLastColumn();
    var uHeaders = usersSheet.getRange(1, 1, 1, uLastCol).getValues()[0].map(function (h) {
      return String(h || '').trim();
    });
    var uIdIdx = uHeaders.indexOf('id');
    var uNameIdx = uHeaders.indexOf('username');
    var uValues = usersSheet.getRange(2, 1, uLastRow - 1, uLastCol).getValues();
    var uKept = [];
    for (var ur = 0; ur < uValues.length; ur++) {
      var uId = uIdIdx !== -1 ? String(uValues[ur][uIdIdx]).trim() : '';
      var uName = uNameIdx !== -1 ? String(uValues[ur][uNameIdx]).trim().toLowerCase() : '';
      var expectedUName = mockIdSets.UserUsernames ? mockIdSets.UserUsernames[uId] : undefined;
      if (mockIdSets.Users[uId] && expectedUName !== undefined && uName === expectedUName) {
        verifiedMockUserIds[uId] = true;
        totalRemoved++;
      } else {
        uKept.push(uValues[ur]);
      }
    }
    if (uKept.length !== uValues.length) {
      usersSheet.getRange(2, 1, uLastRow - 1, uLastCol).clearContent();
      if (uKept.length > 0) {
        usersSheet.getRange(2, 1, uKept.length, uLastCol).setValues(uKept);
      }
    }
  }

  // 2) Process remaining seed-backed sheets + relational cascade cleanup
  for (var i = 0; i < sheetNames.length; i++) {
    var name = sheetNames[i];
    if (name === 'Users') continue;
    var sheet = ss.getSheetByName(name);
    if (!sheet || sheet.getLastRow() <= 1) continue;

    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h || '').trim(); });
    var pkIdx = headers.indexOf('id');
    if (pkIdx === -1) pkIdx = headers.indexOf('fileId');
    if (pkIdx === -1) pkIdx = headers.indexOf('key');
    if (pkIdx === -1) pkIdx = 0;
    var userIdIdx = headers.indexOf('userId');
    var actorIdIdx = headers.indexOf('actorId');
    var targetIdIdx = headers.indexOf('targetId');
    var driveIdIdx = headers.indexOf('driveFileId');
    var thumbIdIdx = headers.indexOf('thumbnailDriveFileId');

    var values = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
    var set = mockIdSets[name];
    var kept = [];
    var removedDriveIds = [];

    for (var r = 0; r < values.length; r++) {
      var idVal = String(values[r][pkIdx]);
      var rowUserId = userIdIdx !== -1 ? String(values[r][userIdIdx]).trim() : '';
      var rowActorId = actorIdIdx !== -1 ? String(values[r][actorIdIdx]).trim() : '';
      var rowTargetId = targetIdIdx !== -1 ? String(values[r][targetIdIdx]).trim() : '';
      var isCascadeMatch =
        (rowUserId && verifiedMockUserIds[rowUserId]) ||
        (rowActorId && verifiedMockUserIds[rowActorId]) ||
        (rowTargetId && verifiedMockUserIds[rowTargetId]);

      if (set[idVal] || isCascadeMatch) {
        totalRemoved++;
        if (name === 'FileMetadata') {
          if (driveIdIdx !== -1 && values[r][driveIdIdx]) removedDriveIds.push(String(values[r][driveIdIdx]));
          if (thumbIdIdx !== -1 && values[r][thumbIdIdx]) removedDriveIds.push(String(values[r][thumbIdIdx]));
        }
      } else {
        kept.push(values[r]);
      }
    }

    for (var d = 0; d < removedDriveIds.length; d++) {
      try {
        var df = DriveApp.getFileById(removedDriveIds[d]);
        if (!df.isTrashed()) df.setTrashed(true);
      } catch (e) {
        // Ignore already removed Drive files
      }
    }

    if (kept.length !== values.length) {
      sheet.getRange(2, 1, lastRow - 1, lastCol).clearContent();
      if (kept.length > 0) {
        sheet.getRange(2, 1, kept.length, lastCol).setValues(kept);
      }
    }
  }

  // 3) Cascade-clean dynamic Sessions belonging strictly to verified mock users
  var sessSheet = ss.getSheetByName('Sessions');
  if (sessSheet && sessSheet.getLastRow() > 1) {
    var sLastRow = sessSheet.getLastRow();
    var sLastCol = sessSheet.getLastColumn();
    var sHeaders = sessSheet.getRange(1, 1, 1, sLastCol).getValues()[0].map(function (h) { return String(h || '').trim(); });
    var sUserIdx = sHeaders.indexOf('userId');
    if (sUserIdx !== -1) {
      var sVals = sessSheet.getRange(2, 1, sLastRow - 1, sLastCol).getValues();
      var sKept = [];
      for (var sr = 0; sr < sVals.length; sr++) {
        var suid = String(sVals[sr][sUserIdx]).trim();
        if (verifiedMockUserIds[suid]) {
          totalRemoved++;
        } else {
          sKept.push(sVals[sr]);
        }
      }
      if (sKept.length !== sVals.length) {
        sessSheet.getRange(2, 1, sLastRow - 1, sLastCol).clearContent();
        if (sKept.length > 0) {
          sessSheet.getRange(2, 1, sKept.length, sLastCol).setValues(sKept);
        }
      }
    }
  }

  // Clean up any mock files/empty subfolders in Drive Storage folder if present
  var storageFolderId = props.getProperty(MOCKUP_PROP_KEYS_.STORAGE_FOLDER_ID);
  if (storageFolderId) {
    try {
      var storageFolder = DriveApp.getFolderById(storageFolderId);
      cleanupMockStorageFolder_(storageFolder);
    } catch (e) {
      Logger.log('[clearMockupDataInternal_] Storage cleanup warning: ' + e);
    }
  }

  // Remove verified mock user IDs from FORCE_PASSWORD_RESET_IDS & integrity registries while keeping production IDs
  syncMockForcePasswordResetIds_(props, [], true, verifiedMockUserIds);
  syncMockIntegrityRegistries_(props, [], {}, true, verifiedMockUserIds);

  return totalRemoved;
}

function appendBatchRows_(ss, sheetName, rows) {
  if (!rows || rows.length === 0) return 0;
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) return 0;

  var startRow = Math.max(sheet.getLastRow() + 1, 2);
  var numCols = rows[0].length;
  var batchSize = 500;

  for (var offset = 0; offset < rows.length; offset += batchSize) {
    var chunk = rows.slice(offset, offset + batchSize);
    sheet.getRange(startRow + offset, 1, chunk.length, numCols).setValues(chunk);
  }
  return rows.length;
}

function mapUsersToRows_(users) {
  return users.map(function (u) {
    var rawPwd = u.password || '123456';
    var passwordHash = isMockPbkdf2Hash_(rawPwd) ? rawPwd : hashMockPasswordPbkdf2_(rawPwd);
    return [
      String(u.id || '').trim(),
      String(u.username || '').trim().toLowerCase(),
      String(u.email || '').trim().toLowerCase(),
      String(u.phone || '').replace(/[\s-]/g, ''),
      passwordHash,
      String(u.fullName || '').trim(),
      u.role || 'student',
      u.status || 'active',
      u.createdAt || '',
      u.updatedAt || '',
    ];
  });
}

function mapCategoriesToRows_(categories) {
  return categories.map(function (c) {
    return [
      String(c.id || '').trim(),
      String(c.name || '').trim(),
      String(c.description || '').trim(),
      c.createdAt || '',
    ];
  });
}

function mapCoursesToRows_(courses) {
  return courses.map(function (c) {
    return [
      String(c.id || '').trim(),
      String(c.code || '').trim().toUpperCase(),
      String(c.name || '').trim(),
      String(c.description || '').trim(),
      String(c.categoryId || '').trim(),
      String(c.teacherId || '').trim(),
      c.createdAt || '',
      c.updatedAt || '',
    ];
  });
}

function mapQuestionsToRows_(questions) {
  return questions.map(function (q) {
    return [
      q.id || '',
      q.courseId || '',
      q.teacherId || '',
      q.type || 'multiple_choice',
      q.difficulty || 'medium',
      q.prompt || '',
      JSON.stringify(q.options || []),
      JSON.stringify(q.correctAnswers || []),
      q.explanation || '',
      Number(q.points || 0),
      q.imageId || '',
      q.createdAt || '',
      q.updatedAt || '',
    ];
  });
}

function mapExamsToRows_(exams) {
  return exams.map(function (e) {
    return [
      e.id || '',
      e.title || '',
      e.description || '',
      e.instructions || '',
      e.courseId || '',
      e.teacherId || '',
      e.status || 'draft',
      Number(e.durationMinutes || 0),
      Number(e.totalPoints || 0),
      Number(e.passingPercentage || 0),
      Number(e.maxAttempts || 1),
      e.startAt || '',
      e.endAt || '',
      Boolean(e.showAnswerKey),
      Boolean(e.shuffleQuestions),
      JSON.stringify(e.questionIds || []),
      JSON.stringify(e.assignedStudentIds || []),
      e.createdAt || '',
      e.updatedAt || '',
    ];
  });
}

function mapSubmissionsToRows_(submissions) {
  return submissions.map(function (s) {
    return [
      s.id || '',
      s.examId || '',
      s.studentId || '',
      Number(s.attemptNumber || 1),
      s.status || 'in_progress',
      JSON.stringify(s.answers || []),
      s.totalScore === null || s.totalScore === undefined ? '' : Number(s.totalScore),
      Number(s.maxScore || 0),
      s.percentage === null || s.percentage === undefined ? '' : Number(s.percentage),
      s.passed === null || s.passed === undefined ? '' : Boolean(s.passed),
      s.startedAt || '',
      s.submittedAt || '',
      s.gradedAt || '',
      s.gradedBy || '',
      Number(s.durationSeconds || 0),
      Number(s.tabSwitchCount || 0),
      Boolean(s.resultPublished),
    ];
  });
}

function mapNotificationsToRows_(notifications) {
  return notifications.map(function (n) {
    return [
      n.id || '',
      n.userId || '',
      n.type || 'exam_opened',
      n.title || '',
      n.message || '',
      n.relatedExamId || '',
      n.relatedSubmissionId || '',
      Boolean(n.isRead),
      n.createdAt || '',
    ];
  });
}

function mapActivityLogsToRows_(logs) {
  return logs.map(function (l) {
    return [
      l.id || '',
      l.userId || '',
      l.action || '',
      l.targetType || 'settings',
      l.targetId || '',
      l.details || '',
      l.createdAt || '',
    ];
  });
}

function resolveSettingCategory_(key) {
  if (key === 'allowRegistration' || key === 'maintenanceMode') return 'security';
  if (key === 'supportEmail' || key === 'supportPhone') return 'support';
  if (key.indexOf('default') === 0 || key.indexOf('exam') === 0 || key.indexOf('autoSave') === 0) return 'exam';
  return 'system';
}

function mapSettingsToRows_(settings, nowIso) {
  var keys = Object.keys(settings || {});
  var rows = [];
  for (var i = 0; i < keys.length; i++) {
    var key = keys[i];
    var rawVal = settings[key];
    var valType = typeof rawVal === 'boolean' ? 'boolean' : (typeof rawVal === 'number' ? 'number' : (typeof rawVal === 'string' ? 'string' : 'json'));
    rows.push([
      key,
      resolveSettingCategory_(key),
      JSON.stringify(rawVal),
      valType,
      nowIso,
    ]);
  }
  return rows;
}

function mapImagesToFileMetadataRows_(images, users, nowIso) {
  var rows = [];
  var all = [].concat(images.avatars || [], images.questions || []);
  for (var i = 0; i < all.length; i++) {
    var img = all[i];
    var cat = img.category || 'avatar';
    var folderPath = cat === 'question'
      ? 'Storage/assessment/questions/catalog'
      : 'Storage/identity/users/catalog';
    rows.push([
      'mock-file-' + (img.id || i),
      '',
      img.id || '',
      cat,
      (img.id || 'image') + '.jpg',
      '',
      'image/jpeg',
      0,
      '',
      folderPath,
      '',
      '',
      img.url || '',
      'pending',
      nowIso,
      nowIso,
      '',
    ]);
  }
  var userList = users || [];
  for (var u = 0; u < userList.length; u++) {
    var usr = userList[u];
    if (usr && usr.id && (usr.avatarId || usr.avatarDataUrl)) {
      var ts = usr.updatedAt || usr.createdAt || nowIso;
      rows.push([
        'mock-avatar-' + usr.id,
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
  return rows;
}

function fetchBatchWithRetry_(urls) {
  var requests = urls.map(function (u) {
    return { url: u, muteHttpExceptions: true, followRedirects: true };
  });
  var responses = UrlFetchApp.fetchAll(requests);
  var retryIndices = [];
  for (var i = 0; i < responses.length; i++) {
    var code = responses[i] ? responses[i].getResponseCode() : 0;
    if (code === 429 || code === 503 || code === 502) {
      retryIndices.push(i);
    }
  }
  if (retryIndices.length > 0) {
    Utilities.sleep(800);
    var retryReqs = retryIndices.map(function (idx) { return requests[idx]; });
    var retryResps = UrlFetchApp.fetchAll(retryReqs);
    for (var r = 0; r < retryIndices.length; r++) {
      responses[retryIndices[r]] = retryResps[r];
    }
  }
  return responses;
}

function computeMockSha256Hex_(bytes) {
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes);
  var hex = [];
  for (var i = 0; i < digest.length; i++) {
    var v = (digest[i] < 0 ? digest[i] + 256 : digest[i]).toString(16);
    hex.push(v.length === 1 ? '0' + v : v);
  }
  return hex.join('');
}

function resolveLazyStorageFolder_(props, folderPath) {
  var storageId = props.getProperty(MOCKUP_PROP_KEYS_.STORAGE_FOLDER_ID);
  var current = null;
  if (storageId) {
    try { current = DriveApp.getFolderById(storageId); } catch (e) { current = null; }
  }
  if (!current) {
    var rootId = props.getProperty('ROOT_FOLDER_ID');
    var rootFolder = rootId ? DriveApp.getFolderById(rootId) : DriveApp.getRootFolder();
    var it = rootFolder.getFoldersByName('Storage');
    current = it.hasNext() ? it.next() : rootFolder.createFolder('Storage');
    props.setProperty(MOCKUP_PROP_KEYS_.STORAGE_FOLDER_ID, current.getId());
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

function cleanupMockStorageFolder_(folder) {
  var files = folder.getFiles();
  while (files.hasNext()) {
    var f = files.next();
    if (f.getName().indexOf('mock-') === 0 && !f.isTrashed()) {
      f.setTrashed(true);
    }
  }
  var subs = folder.getFolders();
  while (subs.hasNext()) {
    var sub = subs.next();
    cleanupMockStorageFolder_(sub);
    if (!sub.getFiles().hasNext() && !sub.getFolders().hasNext() && !sub.isTrashed()) {
      sub.setTrashed(true);
    }
  }
}

function syncMockForcePasswordResetIds_(props, seedUsers, removeOnly, removeIdMap) {
  var currentIds = [];
  try {
    var chunkCountStr = props.getProperty('FORCE_PASSWORD_RESET_IDS_CHUNKS');
    if (chunkCountStr) {
      var count = Number(chunkCountStr);
      var raw = '';
      for (var c = 0; c < count; c++) {
        raw += props.getProperty('FORCE_PASSWORD_RESET_IDS_' + c) || '';
      }
      currentIds = raw ? JSON.parse(raw) : [];
    } else {
      var single = props.getProperty('FORCE_PASSWORD_RESET_IDS');
      currentIds = single ? JSON.parse(single) : [];
    }
  } catch (e) {
    currentIds = [];
  }

  var idMap = {};
  for (var i = 0; i < currentIds.length; i++) {
    if (!removeIdMap || !removeIdMap[currentIds[i]]) {
      idMap[currentIds[i]] = true;
    }
  }
  if (!removeOnly && seedUsers) {
    for (var s = 0; s < seedUsers.length; s++) {
      var su = seedUsers[s];
      if (su && su.id && su.mustChangePassword === true) {
        idMap[su.id] = true;
      }
    }
  }

  var nextIds = Object.keys(idMap);
  var serialized = JSON.stringify(nextIds);
  // Clear old keys first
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

function hashMockPasswordPbkdf2_(passwordStr) {
  if (typeof Utilities === 'undefined') {
    return 'local_dryrun_' + String(passwordStr || '').length;
  }
  var saltHex = generateSecureRandomHex_(16);
  var iterations = 600;
  var hashHex = computePbkdf2HmacSha256_(passwordStr, saltHex, iterations);
  return saltHex + '$' + iterations + '$' + hashHex;
}

function isMockPbkdf2Hash_(val) {
  var parts = String(val || '').split('$');
  if (parts.length !== 3) return false;
  return /^[0-9a-fA-F]{16,}$/.test(parts[0]) && /^\d+$/.test(parts[1]) && /^[0-9a-fA-F]{64}$/.test(parts[2]);
}


function syncMockIntegrityRegistries_(props, seedUsers, seedSettings, removeOnly, removeUserIdMap) {
  // 1) Compact User Role/Status Registry: { [userId]: "role|status" } safely chunked
  var registry = {};
  try {
    var chunkCountStr = props.getProperty('USER_ROLE_STATUS_REGISTRY_CHUNKS');
    if (chunkCountStr) {
      var cnt = Number(chunkCountStr);
      var raw = '';
      for (var c = 0; c < cnt; c++) {
        raw += props.getProperty('USER_ROLE_STATUS_REGISTRY_' + c) || '';
      }
      registry = raw ? JSON.parse(raw) : {};
    } else {
      var single = props.getProperty('USER_ROLE_STATUS_REGISTRY');
      registry = single ? JSON.parse(single) : {};
    }
  } catch (e) {
    registry = {};
  }

  if (removeOnly && removeUserIdMap) {
    var rKeys = Object.keys(removeUserIdMap);
    for (var r = 0; r < rKeys.length; r++) {
      delete registry[rKeys[r]];
    }
  } else if (seedUsers) {
    for (var u = 0; u < seedUsers.length; u++) {
      var usr = seedUsers[u];
      if (usr && usr.id) {
        registry[usr.id] = (usr.role || 'student') + '|' + (usr.status || 'active');
      }
    }
  }

  var serialized = JSON.stringify(registry);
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

  // 2) Compact Settings Integrity Registry
  if (removeOnly) {
    props.setProperty('SETTINGS_INTEGRITY_REGISTRY', '{}');
  } else if (seedSettings && typeof seedSettings === 'object') {
    props.setProperty('SETTINGS_INTEGRITY_REGISTRY', JSON.stringify(seedSettings));
  }
}
