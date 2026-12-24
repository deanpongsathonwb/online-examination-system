/**
 * 08. AuthNotificationTemplates.gs
 * Centralized Auth notification template builder (auth_activation, password_reset, diagnostic_test).
 * Uses `10. AuthNotificationTemplate.html` via HtmlService scriptlets for automatic XSS escaping.
 */

function escapeAuthHtml_(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildAuthNotificationTemplate_(params) {
  var p = params || {};
  var type = p.type || 'password_reset';
  var props = PropertiesService.getScriptProperties();
  var systemName = p.systemName || props.getProperty('SYSTEM_NAME') || 'ระบบข้อสอบออนไลน์';
  var systemOwner = p.systemOwner || systemName;
  var supportEmail = p.supportEmail || '';

  if (!p.systemOwner || !p.supportEmail) {
    try {
      var ss = typeof resolveSystemDatabase_ === 'function' ? resolveSystemDatabase_() : null;
      if (ss && typeof readSettingsFromSheetCached_ === 'function') {
        var settings = readSettingsFromSheetCached_(ss);
        if (settings) {
          systemOwner = p.systemOwner || settings.systemOwner || systemName;
          supportEmail = p.supportEmail || settings.supportEmail || '';
        }
      }
    } catch (e) {
      // Non-fatal settings fallback
    }
  }

  var recipientName = String(p.recipientName || 'ผู้ใช้งาน');
  var actionUrl = String(p.actionUrl || '');
  var expiresText = String(p.expiresText || '1 ชั่วโมง');

  var subject = '';
  var heading = '';
  var intro = '';
  var buttonLabel = '';
  var footerNote = '';

  if (type === 'auth_activation') {
    subject = '[' + systemName + '] เปิดใช้งานบัญชีผู้ใช้งานของคุณ';
    heading = 'เปิดใช้งานบัญชีผู้ใช้งาน';
    intro = 'ผู้ดูแลระบบได้สร้างลิงก์สำหรับเปิดใช้งานและตั้งรหัสผ่านบัญชีของคุณในระบบ ' + systemName + ' กรุณากดปุ่มด้านล่างเพื่อดำเนินการให้เสร็จสมบูรณ์';
    buttonLabel = 'เปิดใช้งานบัญชี';
    footerNote = 'ลิงก์นี้ใช้งานได้เพียงครั้งเดียวและจะหมดอายุภายใน ' + expiresText;
  } else if (type === 'diagnostic_test') {
    subject = '[' + systemName + '] ทดสอบระบบส่งอีเมลแจ้งเตือนการยืนยันตัวตน';
    heading = 'ทดสอบระบบส่งอีเมลสำเร็จ';
    intro = 'อีเมลฉบับนี้ส่งจากระบบ ' + systemName + ' เพื่อยืนยันว่าบริการส่งอีเมลแจ้งเตือนบัญชีผู้ใช้ (`MailApp`) พร้อมใช้งาน';
    buttonLabel = 'เข้าสู่ระบบ';
    footerNote = 'ข้อความทดสอบจากระบบผู้ดูแล (ไม่มีผลต่อข้อมูลจริง)';
  } else {
    subject = '[' + systemName + '] คำขอตั้งรหัสผ่านใหม่';
    heading = 'ตั้งรหัสผ่านใหม่';
    intro = 'เราได้รับคำขอตั้งรหัสผ่านใหม่สำหรับบัญชีของคุณในระบบ ' + systemName + ' กรุณากดปุ่มด้านล่างเพื่อกำหนดรหัสผ่านใหม่';
    buttonLabel = 'ตั้งรหัสผ่านใหม่';
    footerNote = 'หากคุณไม่ได้เป็นผู้ส่งคำขอนี้ สามารถเพิกเฉยต่ออีเมลฉบับนี้ได้ ลิงก์นี้จะหมดอายุภายใน ' + expiresText;
  }

  var logoSvg = '';
  try {
    logoSvg = HtmlService.createHtmlOutputFromFile('07. Logo').getContent();
  } catch (e) {
    logoSvg = '';
  }

  var isPreviewMode = Boolean(p.isPreviewMode);
  var previewPresets = isPreviewMode
    ? [
        {
          type: 'auth_activation',
          label: 'เปิดใช้งานบัญชี',
          heading: 'เปิดใช้งานบัญชีผู้ใช้งาน',
          intro: 'ผู้ดูแลระบบได้สร้างลิงก์สำหรับเปิดใช้งานและตั้งรหัสผ่านบัญชีของคุณในระบบ ' + systemName + ' กรุณากดปุ่มด้านล่างเพื่อดำเนินการให้เสร็จสมบูรณ์',
          buttonLabel: 'เปิดใช้งานบัญชี',
          footerNote: 'ลิงก์นี้ใช้งานได้เพียงครั้งเดียวและจะหมดอายุภายใน 24 ชั่วโมง',
        },
        {
          type: 'password_reset',
          label: 'ตั้งรหัสผ่านใหม่',
          heading: 'ตั้งรหัสผ่านใหม่',
          intro: 'เราได้รับคำขอตั้งรหัสผ่านใหม่สำหรับบัญชีของคุณในระบบ ' + systemName + ' กรุณากดปุ่มด้านล่างเพื่อกำหนดรหัสผ่านใหม่',
          buttonLabel: 'ตั้งรหัสผ่านใหม่',
          footerNote: 'หากคุณไม่ได้เป็นผู้ส่งคำขอนี้ สามารถเพิกเฉยต่ออีเมลฉบับนี้ได้ ลิงก์นี้จะหมดอายุภายใน 1 ชั่วโมง',
        },
        {
          type: 'diagnostic_test',
          label: 'ทดสอบระบบส่งเมล',
          heading: 'ทดสอบระบบส่งอีเมลสำเร็จ',
          intro: 'อีเมลฉบับนี้ส่งจากระบบ ' + systemName + ' เพื่อยืนยันว่าบริการส่งอีเมลแจ้งเตือนบัญชีผู้ใช้ (MailApp) พร้อมใช้งาน',
          buttonLabel: 'เข้าสู่ระบบ',
          footerNote: 'ข้อความทดสอบจากระบบผู้ดูแล (ไม่มีผลต่อข้อมูลจริง)',
        },
      ]
    : [];

  var template = HtmlService.createTemplateFromFile('10. AuthNotificationTemplate');
  template.systemName = systemName;
  template.systemOwner = systemOwner;
  template.supportEmail = supportEmail;
  template.recipientName = recipientName;
  template.heading = heading;
  template.intro = intro;
  template.actionUrl = actionUrl;
  template.buttonLabel = buttonLabel;
  template.footerNote = footerNote;
  template.logoSvg = logoSvg;
  template.isPreviewMode = isPreviewMode;
  template.activeType = type;
  template.previewPresets = previewPresets;
  template.fontFamily =
    typeof FONT_CONFIG !== 'undefined' && FONT_CONFIG.overrideDefault
      ? FONT_CONFIG.fontFamily
      : "'Noto Sans Thai', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";

  var htmlBody = template.evaluate().getContent();
  var plainBody =
    systemName + '\n' +
    '==============================\n' +
    'เรียนคุณ ' + recipientName + '\n\n' +
    intro + '\n\n' +
    (actionUrl ? buttonLabel + ': ' + actionUrl + '\n\n' : '') +
    footerNote + '\n' +
    (supportEmail ? 'ติดต่อสนับสนุน: ' + supportEmail + '\n' : '');

  return {
    subject: subject,
    senderName: systemName,
    htmlBody: htmlBody,
    plainBody: plainBody,
  };
}
