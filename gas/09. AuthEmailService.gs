/**
 * 09. AuthEmailService.gs
 * Dedicated Option 1 (MailApp) Auth email delivery adapter with Settings check,
 * daily quota guard, ActivityLogs recording (without raw tokens), and graceful fallback.
 */

function sendAuthNotificationEmail_(ss, user, purpose, actionUrl, expiresText) {
  var props = PropertiesService.getScriptProperties();
  var systemName = props.getProperty('SYSTEM_NAME') || 'ระบบข้อสอบออนไลน์';

  var settings = null;
  try {
    settings = typeof readSettingsFromSheetCached_ === 'function' ? readSettingsFromSheetCached_(ss) : null;
  } catch (e) {
    settings = null;
  }

  // Default safely to enabled when enableEmailNotification key is not yet present in Settings
  var emailEnabled = settings && settings.enableEmailNotification !== undefined
    ? Boolean(settings.enableEmailNotification)
    : true;

  if (!emailEnabled) {
    return { sent: false, status: 'EMAIL_DISABLED' };
  }

  if (!user || !user.email) {
    return { sent: false, status: 'MISSING_EMAIL' };
  }

  var remaining = MailApp.getRemainingDailyQuota();
  if (remaining <= 0) {
    appendAuthMailAuditLog_(ss, user.id, 'QUOTA_EXCEEDED', purpose, 'Daily MailApp quota exceeded');
    return { sent: false, status: 'QUOTA_EXCEEDED' };
  }

  try {
    var rendered = buildAuthNotificationTemplate_({
      type: purpose === 'activation' ? 'auth_activation' : 'password_reset',
      recipientName: user.fullName || user.username,
      actionUrl: actionUrl,
      expiresText: expiresText || '1 ชั่วโมง',
      systemName: systemName,
      systemOwner: settings && settings.systemOwner ? settings.systemOwner : systemName,
      supportEmail: settings && settings.supportEmail ? settings.supportEmail : '',
    });

    MailApp.sendEmail({
      to: user.email,
      subject: rendered.subject,
      body: rendered.plainBody,
      htmlBody: rendered.htmlBody,
      name: rendered.senderName,
    });

    appendAuthMailAuditLog_(ss, user.id, 'MAIL_SENT', purpose, user.email);
    return { sent: true, status: 'MAIL_SENT' };
  } catch (err) {
    appendAuthMailAuditLog_(
      ss,
      user.id,
      'MAIL_ERROR',
      purpose,
      err && err.message ? err.message : String(err)
    );
    return { sent: false, status: 'MAIL_ERROR' };
  }
}

function appendAuthMailAuditLog_(ss, userId, actionCode, targetId, details) {
  try {
    var logsSheet = ss.getSheetByName('ActivityLogs');
    if (!logsSheet) return;
    var nextRow = logsSheet.getLastRow() + 1;
    logsSheet.getRange(nextRow, 1, 1, 7).setValues([[
      'log-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      userId || 'system',
      actionCode,
      'auth',
      targetId || 'auth',
      String(details || ''),
      new Date().toISOString(),
    ]]);
  } catch (e) {
    Logger.log('[appendAuthMailAuditLog_] Warning: ' + e);
  }
}
