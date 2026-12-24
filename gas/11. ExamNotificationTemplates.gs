/**
 * 11. ExamNotificationTemplates.gs
 * Dedicated business notification template builder for Online Examination events
 * (`new_exam`, `exam_opened`, `exam_submitted`, `result_published`, `exam_updated`, `diagnostic_test`).
 * Strictly separate from AuthNotificationTemplates.gs.
 */

function escapeExamHtml_(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildExamNotificationTemplate_(params) {
  var p = params || {};
  var type = p.type || 'exam_opened';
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
      // Non-fatal fallback
    }
  }

  var recipientName = String(p.recipientName || 'ผู้ใช้งาน');
  var titleText = String(p.title || '');
  var messageText = String(p.message || '');
  var actionUrl = String(p.actionUrl || '');
  var isPreviewMode = Boolean(p.isPreviewMode);
  var previewBaseUrl = String(p.previewBaseUrl || '');

  var badgeLabel = 'แจ้งเตือนระบบสอบ';
  var heading = titleText || 'อัปเดตสถานะการสอบ';
  var buttonLabel = 'เข้าสู่ระบบข้อสอบ';

  if (type === 'new_exam') {
    badgeLabel = 'ข้อสอบใหม่';
    heading = titleText || 'คุณได้รับมอบหมายข้อสอบใหม่';
    buttonLabel = 'ดูรายละเอียดข้อสอบ';
  } else if (type === 'exam_opened') {
    badgeLabel = 'เปิดสอบแล้ว';
    heading = titleText || 'ข้อสอบเปิดให้เข้าทำแล้ว';
    buttonLabel = 'เข้าทำข้อสอบ';
  } else if (type === 'exam_submitted') {
    badgeLabel = 'ส่งข้อสอบแล้ว';
    heading = titleText || 'มีผู้เข้าสอบส่งคำตอบใหม่';
    buttonLabel = 'ตรวจสอบคำตอบ';
  } else if (type === 'result_published') {
    badgeLabel = 'ประกาศผลสอบแล้ว';
    heading = titleText || 'ประกาศผลคะแนนสอบเรียบร้อยแล้ว';
    buttonLabel = 'ดูผลคะแนน';
  } else if (type === 'exam_updated') {
    badgeLabel = 'อัปเดตข้อสอบ';
    heading = titleText || 'รายละเอียดข้อสอบมีการเปลี่ยนแปลง';
    buttonLabel = 'ตรวจสอบรายละเอียด';
  } else if (type === 'diagnostic_test') {
    badgeLabel = 'ทดสอบระบบ';
    heading = 'ทดสอบการส่งอีเมลแจ้งเตือนเหตุการณ์สอบสำเร็จ';
    messageText = messageText || 'อีเมลฉบับนี้ใช้สำหรับตรวจสอบระบบส่งการแจ้งเตือนเหตุการณ์สอบ (`MailApp`) ของระบบ ' + systemName;
    buttonLabel = 'เปิดระบบข้อสอบ';
  }

  var subject = '[' + systemName + '] ' + heading;
  var logoSvg = '';
  try {
    logoSvg = HtmlService.createHtmlOutputFromFile('07. Logo').getContent();
  } catch (e) {
    logoSvg = '';
  }

  var previewPresets = isPreviewMode
    ? [
        {
          type: 'new_exam',
          badgeLabel: 'ข้อสอบใหม่',
          heading: 'มีข้อสอบชุดใหม่รอคุณอยู่',
          messageText: 'รายวิชา CS101 โครงสร้างข้อมูลและอัลกอริทึม ได้เพิ่มข้อสอบกลางภาคชุดใหม่สำหรับคุณแล้ว',
          buttonLabel: 'เข้าสู่หน้าข้อสอบ',
        },
        {
          type: 'exam_opened',
          badgeLabel: 'เปิดสอบแล้ว',
          heading: 'ข้อสอบเปิดให้เข้าทำแล้ว',
          messageText: 'แบบทดสอบกลางภาค CS101 เปิดให้เข้าทำแล้ว กรุณาเข้าสอบภายในเวลาที่กำหนด',
          buttonLabel: 'เริ่มทำข้อสอบ',
        },
        {
          type: 'exam_submitted',
          badgeLabel: 'ส่งข้อสอบแล้ว',
          heading: 'ผู้เข้าสอบส่งคำตอบเรียบร้อยแล้ว',
          messageText: 'นายสมชาย ใจดี ได้ส่งคำตอบแบบทดสอบกลางภาค CS101 เรียบร้อยแล้ว',
          buttonLabel: 'ตรวจสอบผลสอบ',
        },
        {
          type: 'result_published',
          badgeLabel: 'ประกาศผลสอบ',
          heading: 'ประกาศผลคะแนนสอบเรียบร้อยแล้ว',
          messageText: 'ผลคะแนนแบบทดสอบกลางภาค CS101 ของคุณประกาศแล้ว (85/100 คะแนน - ผ่าน)',
          buttonLabel: 'ดูผลคะแนน',
        },
        {
          type: 'exam_updated',
          badgeLabel: 'อัปเดตข้อสอบ',
          heading: 'รายละเอียดข้อสอบมีการเปลี่ยนแปลง',
          messageText: 'มีการปรับปรุงกำหนดเวลาปิดรับคำตอบของแบบทดสอบกลางภาค CS101',
          buttonLabel: 'ตรวจสอบรายละเอียด',
        },
      ]
    : [];

  var template = HtmlService.createTemplateFromFile('13. ExamNotificationTemplate');
  template.systemName = systemName;
  template.systemOwner = systemOwner;
  template.supportEmail = supportEmail;
  template.recipientName = recipientName;
  template.badgeLabel = badgeLabel;
  template.heading = heading;
  template.messageText = messageText || heading;
  template.actionUrl = actionUrl;
  template.buttonLabel = buttonLabel;
  template.logoSvg = logoSvg;
  template.isPreviewMode = isPreviewMode;
  template.activeType = type;
  template.previewBaseUrl = previewBaseUrl;
  template.previewPresets = previewPresets;
  template.fontFamily =
    typeof FONT_CONFIG !== 'undefined' && FONT_CONFIG.overrideDefault
      ? FONT_CONFIG.fontFamily
      : "'Noto Sans Thai', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";

  var htmlBody = template.evaluate().getContent();
  var plainBody =
    systemName + ' (' + badgeLabel + ')\n' +
    '==============================\n' +
    'เรียนคุณ ' + recipientName + '\n\n' +
    heading + '\n' +
    (messageText ? messageText + '\n\n' : '\n') +
    (actionUrl ? buttonLabel + ': ' + actionUrl + '\n\n' : '') +
    (supportEmail ? 'ติดต่อสนับสนุน: ' + supportEmail + '\n' : '');

  return {
    subject: subject,
    senderName: systemName,
    htmlBody: htmlBody,
    plainBody: plainBody,
  };
}
