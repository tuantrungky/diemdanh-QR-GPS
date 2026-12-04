/**
 * Mail.gs — gửi email xác nhận / tổng kết (tôn trọng quota Gmail cá nhân ~100/ngày)
 * và xử lý Google Form giải trình (onFormSubmit).
 */
function getRemainingMailQuota_() {
  try {
    return MailApp.getRemainingDailyQuota();
  } catch (e) {
    return 0;
  }
}

function toBool_(v) {
  return v === true || String(v).toLowerCase() === 'true';
}

function sendCheckinConfirmation_(session, record) {
  if (!toBool_(session.EmailConfirm)) return false;
  if (!record.Email) return false;
  if (getRemainingMailQuota_() <= 15) return false; // giữ quota cho email tổng kết chủ trì

  var subject = '[Xác nhận điểm danh] ' + (session.Title || session.SessionId);
  var body = 'Xin chào ' + (record.FullName || record.Email) + ',\n\n' +
    'Hệ thống đã ghi nhận lượt điểm danh của bạn:\n' +
    '- Phiên: ' + (session.Title || session.SessionId) + '\n' +
    '- Địa điểm: ' + (session.LocationName || '—') + '\n' +
    '- Thời gian: ' + record.Timestamp + '\n' +
    '- Trạng thái: ' + record.Status + ' (khoảng cách ' + record.Distance_m + 'm, sai số GPS ' + record.Accuracy + 'm)\n\n' +
    'Trân trọng.';
  MailApp.sendEmail(record.Email, subject, body);
  return true;
}

function csvCell_(v) {
  var s = String(v === undefined || v === null ? '' : v);
  if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function sendHostSummary_(session) {
  if (!session.HostEmail) return { sent: false, reason: 'NO_HOST_EMAIL' };
  var quota = getRemainingMailQuota_();
  if (quota <= 2) return { sent: false, reason: 'LOW_QUOTA_' + quota };

  var allAtt = readObjects_('Attendance').filter(function (a) {
    return String(a.SessionId) === String(session.SessionId);
  });
  var roster = readObjects_('Roster').filter(function (r) {
    return String(r.SessionId) === String(session.SessionId);
  });
  var twoPhase = toBool_(session.TwoPhase);
  var sum = summarizeAttendance_(allAtt, roster, twoPhase);

  var csvLines = [SCHEMA.Attendance.join(',')];
  allAtt.forEach(function (row) {
    csvLines.push(SCHEMA.Attendance.map(function (h) { return safeCsvCell_(row[h]); }).join(','));
  });
  var csvBlob = Utilities.newBlob('\uFEFF' + csvLines.join('\r\n'), 'text/csv;charset=utf-8',
    'diemdanh-' + session.SessionId + '.csv');

  var titleSafe = escapeHtml_(session.Title || session.SessionId);
  var sidSafe = escapeHtml_(session.SessionId);
  var locSafe = escapeHtml_(session.LocationName || '—');
  var subject = '[Tổng kết điểm danh] ' + (session.Title || session.SessionId);
  var html = '<h3>Tổng kết phiên: ' + titleSafe + '</h3>' +
    '<p><strong>Mã phiên:</strong> ' + sidSafe + '<br>' +
    '<strong>Địa điểm:</strong> ' + locSafe + '<br>' +
    '<strong>Bán kính hiệu lực:</strong> ' + effectiveRadius_(session.HostAccuracy, session.Radius_m) + 'm</p>' +
    '<ul>' +
    '<li>Tổng lượt ghi nhận: <strong>' + sum.total + '</strong></li>' +
    '<li>Hợp lệ (VALID): <strong>' + sum.valid + '</strong></li>' +
    '<li>Sát biên cần duyệt (BORDERLINE): <strong>' + sum.borderline + '</strong></li>' +
    '<li>Đã duyệt tay (APPROVED): <strong>' + sum.approved + '</strong></li>' +
    '<li>Từ chối / Ngoài vùng: <strong>' + sum.rejected + '</strong></li>' +
    '<li>Có cờ cảnh báo: <strong>' + sum.flagged + '</strong></li>' +
    (twoPhase ? ('<li>2 lượt (Vào / Ra / Đủ 2 lượt): <strong>' + sum.countIn + ' / ' + sum.countOut + ' / ' + sum.completedBoth + '</strong></li>') : '') +
    (roster.length ? ('<li>Vắng mặt theo danh sách: <strong>' + sum.absent.length + '/' + roster.length + '</strong></li>') : '') +
    '</ul>' +
    '<p>File CSV chi tiết được đính kèm theo email này. Quota gửi mail còn lại hôm nay: ' + (quota - 1) + '.</p>';

  MailApp.sendEmail({
    to: session.HostEmail,
    subject: subject,
    htmlBody: html,
    attachments: [csvBlob]
  });
  return { sent: true, quotaLeft: quota - 1 };
}

/**
 * Hàm chạy theo 1 trigger định kỳ duy nhất (mỗi 5 phút) để gửi tổng kết cho các phiên vừa kết thúc.
 */
function processScheduledTasks() {
  var props = PropertiesService.getScriptProperties();
  var emailedMap = {};
  try { emailedMap = JSON.parse(props.getProperty('EMAILED_SESSIONS') || '{}'); } catch (e) {}

  var nowMs = Date.now();
  var sessions = readObjects_('Sessions');
  var sentCount = 0;

  for (var i = 0; i < sessions.length; i++) {
    var s = sessions[i];
    if (!toBool_(s.EmailSummary)) continue;
    if (emailedMap[s.SessionId]) continue;
    if (!s.EndTime) continue;
    var endMs = typeof s.EndTime === 'number' ? s.EndTime : Date.parse(s.EndTime);
    if (!isFinite(endMs) || nowMs < endMs) continue;

    var res = sendHostSummary_(s);
    if (res.sent) {
      emailedMap[s.SessionId] = new Date().toISOString();
      sentCount++;
    }
  }
  props.setProperty('EMAILED_SESSIONS', JSON.stringify(emailedMap));
  return sentCount;
}

/**
 * Trigger Google Form giải trình (gắn vào sự kiện "Khi gửi biểu mẫu" nếu dùng Google Form phụ).
 * Form nên có các câu hỏi chứa từ khoá: Mã phiên, Email, Mã NV/SV, Họ tên, Lý do.
 */
function onFormSubmit(e) {
  if (!e || !e.namedValues) return;
  var nv = e.namedValues;
  var pick = function (keys) {
    var nvKeys = Object.keys(nv);
    for (var i = 0; i < nvKeys.length; i++) {
      var k = nvKeys[i].toLowerCase();
      for (var j = 0; j < keys.length; j++) {
        if (k.indexOf(keys[j]) >= 0 && nv[nvKeys[i]][0]) return nv[nvKeys[i]][0];
      }
    }
    return '';
  };
  appendObject_('Exceptions', {
    Timestamp: new Date().toISOString(),
    SessionId: pick(['phiên', 'session', 'mã buổi']),
    Email: pick(['email', 'thư']),
    UserCode: pick(['mã nv', 'mssv', 'mã sv', 'mã số']),
    FullName: pick(['họ tên', 'tên']),
    Reason: pick(['lý do', 'giải trình', 'nội dung']),
    Status: 'PENDING',
    ReviewedBy: ''
  });
}
