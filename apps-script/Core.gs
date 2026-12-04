/**
 * Core.gs — logic thuần (không phụ thuộc dịch vụ Google) để test được bằng Node.
 */
var CFG = {
  R_MIN: 30,            // bán kính tối thiểu (m)
  R_MAX: 150,           // trần bán kính (m)
  MAX_USER_ACC: 80,     // từ chối nếu độ chính xác máy người điểm danh > ngưỡng (m)
  ACC_CREDIT_CAP: 50,   // tối đa sai số được "trừ" vào khoảng cách (m)
  BORDER_BAND: 15       // vùng sát biên → BORDERLINE (m)
};

function haversine_(lat1, lng1, lat2, lng2) {
  var R = 6371000, rad = Math.PI / 180;
  var dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
  var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** Bán kính hiệu lực = max(R_MIN, độ chính xác của chủ trì), kẹp trong [R_MIN, R_MAX]. */
function effectiveRadius_(hostAccuracy, requested) {
  var r = Math.max(CFG.R_MIN, Number(requested) || 0, Number(hostAccuracy) || 0);
  return Math.min(CFG.R_MAX, Math.round(r));
}

/**
 * Đánh giá một lần điểm danh theo vị trí.
 * @return {{status:string, distance:number, effective:number}}
 */
function evalLocation_(session, lat, lng, accuracy) {
  if (![lat, lng, accuracy].every(function (v) { return typeof v === 'number' && isFinite(v); }) ||
      Math.abs(lat) > 90 || Math.abs(lng) > 180 || accuracy < 0) {
    return { status: 'BAD_INPUT', distance: -1, effective: -1 };
  }
  var R = effectiveRadius_(session.hostAccuracy, session.radius);
  var d = haversine_(session.lat, session.lng, lat, lng);
  if (accuracy > CFG.MAX_USER_ACC) return { status: 'LOW_ACCURACY', distance: Math.round(d), effective: R };
  var eff = d - Math.min(accuracy, CFG.ACC_CREDIT_CAP);
  var status = eff <= R - CFG.BORDER_BAND ? 'VALID' : eff <= R ? 'BORDERLINE' : 'OUT_OF_RANGE';
  return { status: status, distance: Math.round(d), effective: R };
}

/** Token xoay: HMAC(secret, session|slot). slot = floor(nowSec / rotateSec). */
function tokenSlot_(nowMs, rotateSec) {
  return Math.floor(nowMs / 1000 / rotateSec);
}

/** Rút gọn mã HMAC hex thành token 10 ký tự in hoa cho QR thưa hơn. */
function shortToken_(hmacHex) {
  return String(hmacHex || '').slice(0, 10).toUpperCase();
}

/** Chấp nhận slot hiện tại và 1 slot liền trước (bù trễ mạng/quét). */
function tokenValid_(hmacFn, secret, sessionId, token, nowMs, rotateSec) {
  var s = tokenSlot_(nowMs, rotateSec);
  for (var i = 0; i <= 1; i++) {
    if (token === hmacFn(secret, sessionId + '|' + (s - i))) return true;
  }
  return false;
}

function tokenValidShort_(hmacFn, secret, sessionId, token, nowMs, rotateSec) {
  var t = String(token || '').trim().toUpperCase();
  if (!t) return false;
  var s = tokenSlot_(nowMs, rotateSec);
  for (var i = 0; i <= 1; i++) {
    if (t === shortToken_(hmacFn(secret, sessionId + '|' + (s - i)))) return true;
  }
  return false;
}

/** Gắn cờ bất thường (chỉ gắn cờ, không chặn). rows: các dòng Attendance của phiên. */
function anomalyFlags_(row, rows) {
  var flags = [];
  if (row.accuracy > 0 && row.accuracy < 1) flags.push('ACC_TOO_PERFECT');
  var same = rows.filter(function (r) { return r.lat === row.lat && r.lng === row.lng && r.email !== row.email; });
  if (same.length >= 2) flags.push('SAME_COORD_MANY');
  var dev = rows.filter(function (r) { return r.deviceHash && r.deviceHash === row.deviceHash && r.email !== row.email; });
  if (dev.length) flags.push('SHARED_DEVICE');
  return flags;
}

/** Kiểm tra phiên có đang mở và nằm trong khung thời gian không. */
function validateSessionWindow_(session, nowMs) {
  var active = session.active === true || String(session.active).toLowerCase() === 'true';
  if (!active) return { ok: false, code: 'SESSION_INACTIVE' };
  if (session.startTime) {
    var st = typeof session.startTime === 'number' ? session.startTime : Date.parse(session.startTime);
    if (isFinite(st) && nowMs < st) return { ok: false, code: 'NOT_STARTED' };
  }
  if (session.endTime) {
    var en = typeof session.endTime === 'number' ? session.endTime : Date.parse(session.endTime);
    if (isFinite(en) && nowMs > en) return { ok: false, code: 'ENDED' };
  }
  return { ok: true, code: 'OK' };
}

/** Đối chiếu danh sách Roster (theo email hoặc mã nhân viên/sinh viên, không phân biệt hoa thường). */
function checkRosterMatch_(rosterRows, email, userCode) {
  var em = String(email || '').trim().toLowerCase();
  var cd = String(userCode || '').trim().toLowerCase();
  if (!em && !cd) return null;
  for (var i = 0; i < rosterRows.length; i++) {
    var r = rosterRows[i];
    var rEm = String(r.Email || r.email || '').trim().toLowerCase();
    var rCd = String(r.UserCode || r.userCode || '').trim().toLowerCase();
    if (em && rEm && em === rEm) return r;
    if (cd && rCd && cd === rCd) return r;
  }
  return null;
}

/** Tổng hợp số liệu điểm danh và danh sách vắng mặt (nếu có Roster). */
function summarizeAttendance_(attendanceRows, rosterRows) {
  var valid = 0, borderline = 0, approved = 0, rejected = 0, flagged = 0;
  var presentEmails = {}, presentCodes = {};
  for (var i = 0; i < attendanceRows.length; i++) {
    var a = attendanceRows[i];
    var st = String(a.Status || a.status || '').toUpperCase();
    if (st === 'VALID') valid++;
    else if (st === 'BORDERLINE') borderline++;
    else if (st === 'APPROVED') approved++;
    else if (st === 'REJECTED' || st === 'OUT_OF_RANGE' || st === 'LOW_ACCURACY') rejected++;

    if (String(a.Flags || a.flags || '').trim()) flagged++;

    if (st === 'VALID' || st === 'BORDERLINE' || st === 'APPROVED') {
      var em = String(a.Email || a.email || '').trim().toLowerCase();
      var cd = String(a.UserCode || a.userCode || '').trim().toLowerCase();
      if (em) presentEmails[em] = true;
      if (cd) presentCodes[cd] = true;
    }
  }

  var absent = [];
  var rList = rosterRows || [];
  for (var j = 0; j < rList.length; j++) {
    var r = rList[j];
    var rEm = String(r.Email || r.email || '').trim().toLowerCase();
    var rCd = String(r.UserCode || r.userCode || '').trim().toLowerCase();
    var hit = (rEm && presentEmails[rEm]) || (rCd && presentCodes[rCd]);
    if (!hit) absent.push(r);
  }

  return {
    total: attendanceRows.length,
    valid: valid,
    borderline: borderline,
    approved: approved,
    rejected: rejected,
    flagged: flagged,
    absent: absent
  };
}
