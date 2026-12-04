/**
 * Core.gs — logic thuần (không phụ thuộc dịch vụ Google) để test được bằng Node.
 */
var CFG = {
  R_MIN: 30,            // bán kính tối thiểu (m)
  R_MAX: 150,           // trần bán kính (m)
  MAX_USER_ACC: 80,     // từ chối nếu độ chính xác máy người điểm danh > ngưỡng (m)
  BORDER_BAND: 15,      // vùng sát biên → BORDERLINE (m)
  TICKET_TTL_SEC: 90,   // thời sống vé điền form (giây)
  PIN_SESSION_MAX_FAILS: 30,  // tổng số lần sai PIN tối đa theo phiên trong cửa sổ khóa
  PIN_SESSION_WINDOW_SEC: 600 // cửa sổ đếm sai PIN theo phiên (giây)
};

/** PIN mới phải gồm 6–8 chữ số (phiên cũ 4 số vẫn so khớp hash bình thường). */
function isValidPin_(pin) {
  return /^\d{6,8}$/.test(String(pin));
}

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
  // Dùng khoảng cách thô: sai số GPS do người điểm danh tự khai không được bù vào.
  var status = d <= R - CFG.BORDER_BAND ? 'VALID' : d <= R ? 'BORDERLINE' : 'OUT_OF_RANGE';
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

/**
 * Cấp vé điền form ngắn hạn (mặc định CFG.TICKET_TTL_SEC = 90s) sau khi người tham dự quét đúng QR xoay đang chạy.
 */
function issueFillTicket_(hmacFn, secret, sessionId, nowMs, ttlSec) {
  var ttl = Math.max(30, Number(ttlSec) || CFG.TICKET_TTL_SEC);
  var expMs = nowMs + ttl * 1000;
  var sig = String(hmacFn(secret, 'TICKET|' + sessionId + '|' + expMs)).slice(0, 16).toUpperCase();
  return { ticket: expMs + '.' + sig, expiresAt: expMs, ttlSec: ttl };
}

function verifyFillTicket_(hmacFn, secret, sessionId, ticket, nowMs) {
  var raw = String(ticket || '').trim();
  var dot = raw.indexOf('.');
  if (dot <= 0) return false;
  var expMs = Number(raw.slice(0, dot));
  var sig = raw.slice(dot + 1).toUpperCase();
  if (!isFinite(expMs) || nowMs > expMs) return false;
  var expected = String(hmacFn(secret, 'TICKET|' + sessionId + '|' + expMs)).slice(0, 16).toUpperCase();
  return sig === expected;
}

/**
 * Cấp phiên đăng nhập Chủ trì (mặc định 7 ngày) ký bằng HMAC để không phải đăng nhập lại khi chuyển trang.
 */
function issueHostToken_(hmacFn, secret, email, nowMs, ttlSec) {
  var ttl = Math.max(300, Number(ttlSec) || (7 * 24 * 3600));
  var em = String(email || '').trim().toLowerCase();
  var expMs = nowMs + ttl * 1000;
  var sig = String(hmacFn(secret, 'HOST|' + em + '|' + expMs)).slice(0, 20).toUpperCase();
  return { token: em + '|' + expMs + '|' + sig, expiresAt: expMs };
}

function verifyHostToken_(hmacFn, secret, token, nowMs) {
  var parts = String(token || '').trim().split('|');
  if (parts.length !== 3) return null;
  var em = String(parts[0] || '').trim().toLowerCase();
  var expMs = Number(parts[1]);
  var sig = String(parts[2] || '').toUpperCase();
  if (!em || !isFinite(expMs) || nowMs > expMs) return null;
  var expected = String(hmacFn(secret, 'HOST|' + em + '|' + expMs)).slice(0, 20).toUpperCase();
  return sig === expected ? { email: em, expiresAt: expMs } : null;
}

/** Gắn cờ bất thường (chỉ gắn cờ, không chặn). rows: các dòng Attendance của phiên. */
function anomalyFlags_(row, rows) {
  var flags = [];
  if (row.accuracy >= 0 && row.accuracy < 1) flags.push('ACC_TOO_PERFECT');
  var same = rows.filter(function (r) { return r.lat === row.lat && r.lng === row.lng && r.email !== row.email; });
  if (same.length >= 2) flags.push('SAME_COORD_MANY');
  var dev = rows.filter(function (r) { return r.deviceHash && r.deviceHash === row.deviceHash && r.email !== row.email; });
  if (dev.length) flags.push('SHARED_DEVICE');
  return flags;
}

/** Chuẩn hóa thời gian phiên: nếu không có múi giờ (YYYY-MM-DDTHH:mm[:ss]) hiểu là +07:00 (Việt Nam). */
function parseSessionTimeMs_(val) {
  if (typeof val === 'number') return val;
  var s = String(val === undefined || val === null ? '' : val).trim();
  if (!s) return NaN;
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?$/.test(s)) {
    s = s.replace(' ', 'T') + '+07:00';
  }
  return Date.parse(s);
}

/** Danh sách khóa kiểu QR hợp lệ lưu ở server (loại bỏ logoCustom quá lớn). */
var STYLE_WHITELIST = [
  'ec', 'dot', 'eyeFrame', 'eyeBall',
  'fgMode', 'c1', 'c2', 'angle',
  'eyeColorMode', 'eyeColor', 'eyeC1', 'eyeC2', 'eyeC3',
  'bgMode', 'bg', 'bg2', 'bgClear', 'quiet', 'radius',
  'frame', 'fhead', 'ftext', 'fcolor',
  'logoGroup', 'logoId', 'logoScale', 'logoShape'
];

/** Kiểm tra và làm sạch styleJson (<= 4KB, chỉ giữ khóa whitelist kiểu nguyên thủy). */
function sanitizeStyleJson_(raw) {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, json: '', style: null };
  }
  var obj = raw;
  if (typeof raw === 'string') {
    if (raw.length > 4096) return { ok: false, error: 'INVALID_STYLE' };
    try { obj = JSON.parse(raw); } catch (e) { return { ok: false, error: 'INVALID_STYLE' }; }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, error: 'INVALID_STYLE' };
  }
  var clean = {};
  for (var i = 0; i < STYLE_WHITELIST.length; i++) {
    var k = STYLE_WHITELIST[i];
    if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
    var v = obj[k];
    if (typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && isFinite(v))) {
      clean[k] = v;
    }
  }
  var json = JSON.stringify(clean);
  if (json.length > 4096) return { ok: false, error: 'INVALID_STYLE' };
  return { ok: true, json: json, style: clean };
}

/** Kiểm tra thời gian kết thúc phải sau thời gian bắt đầu (nếu cả 2 đều có). */
function validateTimeRange_(startTime, endTime) {
  var sRaw = String(startTime || '').trim();
  var eRaw = String(endTime || '').trim();
  if (!sRaw || !eRaw) return { ok: true };
  var st = parseSessionTimeMs_(sRaw);
  var en = parseSessionTimeMs_(eRaw);
  if (!isFinite(st) || !isFinite(en)) return { ok: true };
  if (en <= st) return { ok: false, code: 'INVALID_TIME_RANGE' };
  return { ok: true };
}

/** Kiểm tra phiên có đang mở và nằm trong khung thời gian không. */
function validateSessionWindow_(session, nowMs) {
  var active = session.active === true || String(session.active).toLowerCase() === 'true';
  if (!active) return { ok: false, code: 'SESSION_INACTIVE' };
  if (session.startTime) {
    var st = parseSessionTimeMs_(session.startTime);
    if (isFinite(st) && nowMs < st) return { ok: false, code: 'NOT_STARTED' };
  }
  if (session.endTime) {
    var en = parseSessionTimeMs_(session.endTime);
    if (isFinite(en) && nowMs > en) return { ok: false, code: 'ENDED' };
  }
  return { ok: true, code: 'OK' };
}

/** Đối chiếu danh sách Roster (theo email hoặc mã nhân viên/sinh viên, không phân biệt hoa thường). */
/** Chuẩn hóa mã người dùng để so khớp: bỏ mọi khoảng trắng, hạ chữ thường. */
function normalizeCode_(code) {
  return String(code == null ? '' : code).replace(/\s+/g, '').toLowerCase();
}

function checkRosterMatch_(rosterRows, email, userCode) {
  var em = String(email || '').trim().toLowerCase();
  var cd = normalizeCode_(userCode);
  if (!em && !cd) return null;
  for (var i = 0; i < rosterRows.length; i++) {
    var r = rosterRows[i];
    var rEm = String(r.Email || r.email || '').trim().toLowerCase();
    var rCd = normalizeCode_(r.UserCode || r.userCode);
    if (em && rEm && em === rEm) return r;
    if (cd && rCd && cd === rCd) return r;
  }
  return null;
}

/** Tổng hợp số liệu điểm danh và danh sách vắng mặt (nếu có Roster). */
function summarizeAttendance_(attendanceRows, rosterRows, twoPhase) {
  var valid = 0, borderline = 0, approved = 0, rejected = 0, flagged = 0;
  var countIn = 0, countOut = 0;
  var presentEmails = {}, presentCodes = {};
  var phaseMap = {}; // userKey -> { IN: bool, OUT: bool }

  for (var i = 0; i < attendanceRows.length; i++) {
    var a = attendanceRows[i];
    var st = String(a.Status || a.status || '').toUpperCase();
    var ph = String(a.Phase || a.phase || 'IN').toUpperCase() === 'OUT' ? 'OUT' : 'IN';
    if (st === 'VALID') valid++;
    else if (st === 'BORDERLINE') borderline++;
    else if (st === 'APPROVED') approved++;
    else if (st === 'REJECTED' || st === 'OUT_OF_RANGE' || st === 'LOW_ACCURACY') rejected++;

    if (String(a.Flags || a.flags || '').trim()) flagged++;

    if (st === 'VALID' || st === 'BORDERLINE' || st === 'APPROVED') {
      if (ph === 'OUT') countOut++; else countIn++;
      var em = String(a.Email || a.email || '').trim().toLowerCase();
      var cd = normalizeCode_(a.UserCode || a.userCode);
      if (em) presentEmails[em] = true;
      if (cd) presentCodes[cd] = true;
      var uKey = em || cd || String(a.FullName || '').trim().toLowerCase();
      if (uKey) {
        if (!phaseMap[uKey]) phaseMap[uKey] = { IN: false, OUT: false };
        phaseMap[uKey][ph] = true;
      }
    }
  }

  var completedBoth = 0;
  var pKeys = Object.keys(phaseMap);
  for (var pk = 0; pk < pKeys.length; pk++) {
    if (phaseMap[pKeys[pk]].IN && phaseMap[pKeys[pk]].OUT) completedBoth++;
  }

  var absent = [];
  var rList = rosterRows || [];
  for (var j = 0; j < rList.length; j++) {
    var r = rList[j];
    var rEm = String(r.Email || r.email || '').trim().toLowerCase();
    var rCd = normalizeCode_(r.UserCode || r.userCode);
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
    countIn: countIn,
    countOut: countOut,
    completedBoth: twoPhase ? completedBoth : Object.keys(phaseMap).length,
    absent: absent
  };
}

/** Tổng hợp chuyên cần qua nhiều phiên của chủ trì. */
function buildAnalytics_(sessions, attendanceRows) {
  var sessMap = {};
  var perSession = [];
  var totalCheckins = 0;
  var personMap = {}; // userKey -> { key, email, userCode, fullName, unit, sessions:{}, checkins }

  for (var i = 0; i < sessions.length; i++) {
    var s = sessions[i];
    var sid = String(s.SessionId || s.sessionId || '');
    var entry = {
      sessionId: sid,
      title: s.Title || s.title || sid,
      locationName: s.LocationName || s.locationName || '',
      createdAt: s.CreatedAt || s.createdAt || '',
      twoPhase: s.TwoPhase === true || String(s.TwoPhase).toLowerCase() === 'true' || !!s.twoPhase,
      validCount: 0,
      rejectedCount: 0
    };
    sessMap[sid] = entry;
    perSession.push(entry);
  }

  for (var j = 0; j < attendanceRows.length; j++) {
    var a = attendanceRows[j];
    var aSid = String(a.SessionId || a.sessionId || '');
    var se = sessMap[aSid];
    if (!se) continue;
    var st = String(a.Status || a.status || '').toUpperCase();
    var ok = st === 'VALID' || st === 'BORDERLINE' || st === 'APPROVED';
    if (ok) {
      se.validCount++;
      totalCheckins++;
      var em = String(a.Email || a.email || '').trim().toLowerCase();
      var cd = String(a.UserCode || a.userCode || '').trim().toLowerCase();
      var key = em || cd || String(a.FullName || '').trim().toLowerCase();
      if (key) {
        if (!personMap[key]) {
          personMap[key] = {
            key: key,
            email: em,
            userCode: a.UserCode || a.userCode || '',
            fullName: a.FullName || a.fullName || '',
            unit: a.Unit || a.unit || '',
            sessions: {},
            checkins: 0
          };
        }
        personMap[key].sessions[aSid] = true;
        personMap[key].checkins++;
      }
    } else {
      se.rejectedCount++;
    }
  }

  var perPerson = Object.keys(personMap).map(function (k) {
    var p = personMap[k];
    var attended = Object.keys(p.sessions).length;
    return {
      email: p.email,
      userCode: p.userCode,
      fullName: p.fullName,
      unit: p.unit,
      attended: attended,
      totalSessions: sessions.length,
      ratePct: sessions.length ? Math.round((attended / sessions.length) * 100) : 0,
      checkins: p.checkins
    };
  }).sort(function (a, b) {
    return b.attended - a.attended || b.checkins - a.checkins;
  });

  return {
    totalSessions: sessions.length,
    totalCheckins: totalCheckins,
    avgPerSession: sessions.length ? Math.round((totalCheckins / sessions.length) * 10) / 10 : 0,
    perSession: perSession,
    perPerson: perPerson
  };
}

function escapeHtml_(s) {
  return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function safeCsvCell_(v) {
  var s = String(v === undefined || v === null ? '' : v);
  if (/^[=+\-@\t\r]/.test(s)) {
    s = "'" + s;
  }
  if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}
