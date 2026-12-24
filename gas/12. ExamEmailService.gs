/**
 * 12. ExamEmailService.gs
 * Dedicated Option 1 (MailApp) business notification delivery adapter for Exam events.
 * Strictly separate from AuthEmailService.gs.
 */

function sendExamNotificationEmail_(ss, recipientUser, notification) {
  var props = PropertiesService.getScriptProperties();
  var systemName = props.getProperty('SYSTEM_NAME') || 'ระบบข้อสอบออนไลน์';

  var settings = null;
  try {
    settings = typeof readSettingsFromSheetCached_ === 'function' ? readSettingsFromSheetCached_(ss) : null;
  } catch (e) {
    settings = null;
  }

  // Default safely to enabled when enableEmailNotification key is not yet set in Settings
  var emailEnabled = settings && settings.enableEmailNotification !== undefined
    ? Boolean(settings.enableEmailNotification)
    : true;

  if (!emailEnabled) {
    return { sent: false, status: 'EMAIL_DISABLED' };
  }

  if (!recipientUser || !recipientUser.email) {
    return { sent: false, status: 'MISSING_EMAIL' };
  }

  var remaining = MailApp.getRemainingDailyQuota();
  if (remaining <= 0) {
    appendExamMailAuditLog_(ss, recipientUser.id, 'NOTIFY_QUOTA_EXCEEDED', notification.id, 'Daily MailApp quota exceeded');
    return { sent: false, status: 'NOTIFY_QUOTA_EXCEEDED' };
  }

  var serviceUrl = '';
  try {
    serviceUrl = ScriptApp.getService().getUrl() || '';
  } catch (e) {
    serviceUrl = '';
  }

  try {
    var rendered = buildExamNotificationTemplate_({
      type: notification.type || 'exam_opened',
      recipientName: recipientUser.fullName || recipientUser.username,
      title: notification.title || '',
      message: notification.message || '',
      actionUrl: serviceUrl,
      systemName: systemName,
      systemOwner: settings && settings.systemOwner ? settings.systemOwner : systemName,
      supportEmail: settings && settings.supportEmail ? settings.supportEmail : '',
    });

    MailApp.sendEmail({
      to: recipientUser.email,
      subject: rendered.subject,
      body: rendered.plainBody,
      htmlBody: rendered.htmlBody,
      name: rendered.senderName,
    });

    appendExamMailAuditLog_(ss, recipientUser.id, 'NOTIFY_MAIL_SENT', notification.id, recipientUser.email);
    return { sent: true, status: 'NOTIFY_MAIL_SENT' };
  } catch (err) {
    appendExamMailAuditLog_(
      ss,
      recipientUser.id,
      'NOTIFY_MAIL_ERROR',
      notification.id,
      err && err.message ? err.message : String(err)
    );
    return { sent: false, status: 'NOTIFY_MAIL_ERROR' };
  }
}

function dispatchNewExamNotifications_(ss, previousNotifications, nextNotifications) {
  var prevMap = {};
  for (var i = 0; i < previousNotifications.length; i++) {
    prevMap[previousNotifications[i].id] = true;
  }

  var newItems = [];
  for (var j = 0; j < nextNotifications.length; j++) {
    var item = nextNotifications[j];
    if (item && item.id && !prevMap[item.id] && item.type !== 'auth_recovery') {
      newItems.push(item);
    }
  }
  if (newItems.length === 0) return;

  var users = readUsersFromSheet_(ss);
  var userMap = {};
  for (var u = 0; u < users.length; u++) {
    userMap[users[u].id] = users[u];
  }

  // Cap synchronous email dispatch per save call to stay safely within GAS execution time
  var maxSyncEmails = 15;
  var sentAttemptCount = 0;
  for (var k = 0; k < newItems.length && sentAttemptCount < maxSyncEmails; k++) {
    var targetUser = userMap[newItems[k].userId];
    if (targetUser && targetUser.status === 'active') {
      sendExamNotificationEmail_(ss, targetUser, newItems[k]);
      sentAttemptCount++;
    }
  }
}

function appendExamMailAuditLog_(ss, userId, actionCode, targetId, details) {
  try {
    var logsSheet = ss.getSheetByName('ActivityLogs');
    if (!logsSheet) return;
    var nextRow = logsSheet.getLastRow() + 1;
    logsSheet.getRange(nextRow, 1, 1, 7).setValues([[
      'log-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      userId || 'system',
      actionCode,
      'exam',
      targetId || 'notification',
      String(details || ''),
      new Date().toISOString(),
    ]]);
  } catch (e) {
    Logger.log('[appendExamMailAuditLog_] Warning: ' + e);
  }
}
