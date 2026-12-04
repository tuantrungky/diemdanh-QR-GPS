/**
 * Code.gs — API backend cho hệ thống điểm danh QR + GPS.
 * Deploy: Web app · Execute as: Me · Who has access: Anyone.
 * Client gọi POST với Content-Type: text/plain;charset=utf-8 để tránh preflight CORS.
 */
function doGet(e) {
  return json_({ ok: true, service: 'diemdanh-qr-gps', version: '2.0', time: new Date().toISOString() });
}

function doPost(e) {
  try {
    var req = JSON.parse(e.postData.contents || '{}');
    switch (req.action) {
      case 'ping':
        return json_({ ok: true, serverTime: Date.now() });
      case 'whoami':
        return json_({ ok: true, user: verifyIdToken_(req.idToken) });

      // Public / Attendee routes
      case 'getPublicConfig':
        return json_(getPublicConfig_());
      case 'getSessionPublic':
        return json_(getSessionPublic_(req));
      case 'submitCheckin':
        return json_(submitCheckin_(req));

      // Host / Display routes
      case 'listMySessions':
        return json_(listMySessions_(req));
      case 'createSession':
        return json_(createSession_(req));
      case 'updateSession':
        return json_(updateSession_(req));
      case 'getRotatingToken':
        return json_(getRotatingToken_(req));
      case 'getSessionReport':
        return json_(getSessionReport_(req));
      case 'reviewAttendance':
        return json_(reviewAttendance_(req));
      case 'triggerSummaryEmail':
        return json_(triggerSummaryEmail_(req));
      case 'listMyGroups':
        return json_(listMyGroups_(req));
      case 'saveGroup':
        return json_(saveGroup_(req));
      case 'deleteGroup':
        return json_(deleteGroup_(req));
      case 'getAnalytics':
        return json_(getAnalytics_(req));

      default:
        return json_({ ok: false, error: 'UNKNOWN_ACTION' });
    }
  } catch (err) {
    var msg = String(err && err.message ? err.message : err);
    if (/^[A-Z][A-Z0-9_]*$/.test(msg)) return json_({ ok: false, error: msg });
    console.error(err);
    return json_({ ok: false, error: 'INTERNAL_ERROR' });
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/** Xác minh Google ID token qua tokeninfo; kiểm tra aud khớp CLIENT_ID. */
function verifyIdToken_(idToken) {
  if (!idToken) throw new Error('NO_ID_TOKEN');
  var res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken), {
    muteHttpExceptions: true
  });
  if (res.getResponseCode() !== 200) throw new Error('INVALID_ID_TOKEN');
  var t = JSON.parse(res.getContentText());
  var cid = PropertiesService.getScriptProperties().getProperty('GOOGLE_CLIENT_ID');
  if (!cid || t.aud !== cid) throw new Error('AUD_MISMATCH');
  if (t.email_verified !== 'true' && t.email_verified !== true) throw new Error('EMAIL_NOT_VERIFIED');
  return { email: String(t.email).toLowerCase(), name: t.name || '' };
}

function requireHost_(req) {
  var email = '';
  var newHostToken = '';
  if (req.idToken) {
    var user = verifyIdToken_(req.idToken);
    email = user.email;
    newHostToken = issueHostToken_(hmacHex_, getServerSecret_(), email, Date.now()).token;
  } else if (req.hostToken) {
    var verified = verifyHostToken_(hmacHex_, getServerSecret_(), req.hostToken, Date.now());
    if (!verified) throw new Error('HOST_SESSION_EXPIRED');
    email = verified.email;
  } else {
    throw new Error('NO_ID_TOKEN');
  }
  var host = findHost_(email);
  if (!host) throw new Error('NOT_A_HOST');
  if (newHostToken) host._newHostToken = newHostToken;
  return host;
}

function findSession_(sessionId) {
  var sid = String(sessionId || '').trim();
  if (!sid) throw new Error('MISSING_SESSION_ID');
  var sessions = readObjects_('Sessions');
  for (var i = 0; i < sessions.length; i++) {
    if (String(sessions[i].SessionId) === sid) return sessions[i];
  }
  throw new Error('SESSION_NOT_FOUND');
}

function assertOwnsSession_(host, session) {
  if (host.role === 'admin') return;
  if (String(session.HostEmail || '').toLowerCase() !== host.email) {
    throw new Error('FORBIDDEN_SESSION');
  }
}

function getPublicConfig_() {
  var cfg = getConfigMap_();
  var cid = PropertiesService.getScriptProperties().getProperty('GOOGLE_CLIENT_ID') || '';
  return {
    ok: true,
    googleClientId: String(cid).trim(),
    exceptionFormUrl: String(cfg.EXCEPTION_FORM_URL || '').trim()
  };
}

function getSessionPublic_(req) {
  var s = findSession_(req.sessionId);
  var cfg = getConfigMap_();
  var nowMs = Date.now();
  var qrMode = String(s.QrMode || 'static').toLowerCase();
  var rotateSec = Math.max(10, Number(s.RotateSec) || 30);

  var tokenStatus = 'STATIC';
  var fillTicket = '';
  var tokenExpiresInSec = 0;
  if (qrMode === 'rotating') {
    var tok = String(req.token || '').trim();
    if (!tok) {
      tokenStatus = 'MISSING';
    } else if (tokenValidShort_(hmacHex_, getServerSecret_(), s.SessionId, tok, nowMs, rotateSec)) {
      var tk = issueFillTicket_(hmacHex_, getServerSecret_(), s.SessionId, nowMs, CFG.TICKET_TTL_SEC);
      tokenStatus = 'VALID';
      fillTicket = tk.ticket;
      tokenExpiresInSec = tk.ttlSec;
    } else {
      tokenStatus = 'EXPIRED';
    }
  }

  return {
    ok: true,
    session: {
      sessionId: s.SessionId,
      title: s.Title,
      locationName: s.LocationName,
      effectiveRadius: effectiveRadius_(s.HostAccuracy, s.Radius_m),
      qrMode: qrMode,
      rotateSec: rotateSec,
      accessMode: s.AccessMode || 'open',
      requirePin: !!String(s.PinHash || '').trim(),
      requireGoogle: toBool_(s.RequireGoogle),
      twoPhase: toBool_(s.TwoPhase),
      currentPhase: String(s.CurrentPhase || 'IN').toUpperCase() === 'OUT' ? 'OUT' : 'IN',
      startTime: s.StartTime || '',
      endTime: s.EndTime || '',
      active: toBool_(s.Active),
      exceptionFormUrl: cfg.EXCEPTION_FORM_URL || '',
      serverTime: nowMs,
      tokenStatus: tokenStatus,
      fillTicket: fillTicket,
      tokenExpiresInSec: tokenExpiresInSec
    }
  };
}

function submitCheckin_(req) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
  } catch (e) {
    return { ok: false, error: 'SERVER_BUSY' };
  }
  var res;
  var pending = null;
  try {
    res = submitCheckinCore_(req, function (sess, rec) { pending = { s: sess, rec: rec }; });
  } finally {
    lock.releaseLock();
  }
  // Gửi email SAU khi đã nhả khóa; lỗi email không được làm hỏng kết quả điểm danh.
  if (pending && res && res.ok) {
    try { res.mailSent = !!sendCheckinConfirmation_(pending.s, pending.rec); } catch (e2) { res.mailSent = false; }
  }
  return res;
}

/** Phần kiểm tra + ghi; PHẢI gọi trong script lock. */
function submitCheckinCore_(req, queueMail) {
  {
    var s = findSession_(req.sessionId);
    var nowMs = Date.now();
    var win = validateSessionWindow_({
      active: s.Active,
      startTime: s.StartTime,
      endTime: s.EndTime
    }, nowMs);
    if (!win.ok) return { ok: false, error: win.code };

    var qrMode = String(s.QrMode || 'static').toLowerCase();
    if (qrMode === 'rotating') {
      var rotateSec = Math.max(10, Number(s.RotateSec) || 30);
      var secret = getServerSecret_();
      var okTok = tokenValidShort_(hmacHex_, secret, s.SessionId, req.token, nowMs, rotateSec);
      var okTicket = verifyFillTicket_(hmacHex_, secret, s.SessionId, req.fillTicket, nowMs);
      if (!okTok && !okTicket) return { ok: false, error: 'TOKEN_EXPIRED' };
    }

    var pinHash = String(s.PinHash || '').trim();
    if (qrMode === 'static' && pinHash) {
      var pinCache = CacheService.getScriptCache();
      var pinKey = 'PIN_FAIL|' + s.SessionId + '|' + String(req.deviceHash || 'anon');
      var pinSessKey = 'PIN_FAIL_S|' + s.SessionId;
      var failCount = Number(pinCache.get(pinKey) || 0);
      var sessFails = Number(pinCache.get(pinSessKey) || 0);
      if (failCount >= 5 || sessFails >= CFG.PIN_SESSION_MAX_FAILS) return { ok: false, error: 'PIN_LOCKED' };

      var pinInput = String(req.pin || '').trim();
      if (!pinInput) return { ok: false, error: 'PIN_REQUIRED' };
      if (sha256Hex_(s.SessionId + '|' + pinInput) !== pinHash) {
        pinCache.put(pinKey, String(failCount + 1), 600);
        pinCache.put(pinSessKey, String(sessFails + 1), CFG.PIN_SESSION_WINDOW_SEC);
        return { ok: false, error: 'PIN_INVALID' };
      }
      pinCache.remove(pinKey);
    }

    var authUser = null;
    if (req.idToken) {
      authUser = verifyIdToken_(req.idToken);
    }
    var reqGoogle = toBool_(s.RequireGoogle);
    if (reqGoogle && !authUser) {
      return { ok: false, error: 'GOOGLE_LOGIN_REQUIRED' };
    }

    var email = authUser ? authUser.email : '';
    var fullName = String(req.fullName || (authUser ? authUser.name : '') || '').trim();
    var userCode = String(req.userCode || '').trim();
    var unit = String(req.unit || '').trim();

    var accessMode = String(s.AccessMode || 'open').toLowerCase();
    var roster = readObjectsBySession_('Roster', s.SessionId);

    if (accessMode === 'roster') {
      var matched = reqGoogle ? checkRosterMatch_(roster, email, '') : checkRosterMatch_(roster, email, userCode);
      if (!matched) return { ok: false, error: 'NOT_IN_ROSTER' };
      if (!fullName) fullName = String(matched.FullName || '').trim();
      if (!userCode) userCode = String(matched.UserCode || '').trim();
      if (!unit) unit = String(matched.Unit || '').trim();
      if (!email && matched.Email) email = String(matched.Email).trim().toLowerCase();
    } else {
      if (!fullName || (!email && !userCode)) {
        return { ok: false, error: 'IDENTITY_REQUIRED' };
      }
    }

    var twoPhase = toBool_(s.TwoPhase);
    var phase = twoPhase ? (String(s.CurrentPhase || 'IN').toUpperCase() === 'OUT' ? 'OUT' : 'IN') : 'IN';

    var sessionAtt = readObjectsBySession_('Attendance', s.SessionId);

    for (var i = 0; i < sessionAtt.length; i++) {
      var a = sessionAtt[i];
      var st = String(a.Status || '').toUpperCase();
      if (st !== 'VALID' && st !== 'BORDERLINE' && st !== 'APPROVED') continue;
      var aPhase = String(a.Phase || 'IN').toUpperCase() === 'OUT' ? 'OUT' : 'IN';
      if (aPhase !== phase) continue;
      var sameEmail = email && String(a.Email || '').toLowerCase() === email;
      var sameCode = userCode && normalizeCode_(a.UserCode) === normalizeCode_(userCode);
      if (sameEmail || sameCode) {
        return {
          ok: false,
          error: 'ALREADY_CHECKED_IN',
          existingStatus: st,
          existingTime: a.Timestamp,
          phase: phase
        };
      }
    }

    var lat = Number(req.lat), lng = Number(req.lng), accuracy = Number(req.accuracy);
    var geo = evalLocation_({
      lat: Number(s.Lat),
      lng: Number(s.Lng),
      hostAccuracy: Number(s.HostAccuracy) || 0,
      radius: Number(s.Radius_m) || 0
    }, lat, lng, accuracy);

    if (geo.status === 'BAD_INPUT') return { ok: false, error: 'BAD_GPS_INPUT' };

    var deviceHash = String(req.deviceHash || '').trim();
    var normRows = sessionAtt.map(function (r) {
      return {
        email: String(r.Email || r.UserCode || '').toLowerCase(),
        lat: Number(r.Lat),
        lng: Number(r.Lng),
        deviceHash: String(r.DeviceHash || '')
      };
    });
    var flags = anomalyFlags_({
      email: (email || userCode).toLowerCase(),
      lat: lat,
      lng: lng,
      accuracy: accuracy,
      deviceHash: deviceHash
    }, normRows);

    var timestamp = Utilities.formatDate(new Date(nowMs), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd HH:mm:ss');
    var record = {
      Timestamp: timestamp,
      SessionId: s.SessionId,
      Email: email,
      UserCode: userCode,
      FullName: fullName,
      Unit: unit,
      Lat: lat,
      Lng: lng,
      Accuracy: Math.round(accuracy),
      Distance_m: geo.distance,
      EffectiveRadius_m: geo.effective,
      Status: geo.status,
      Flags: flags.join(','),
      DeviceHash: deviceHash,
      UserAgent: String(req.userAgent || '').slice(0, 140),
      ReviewedBy: '',
      Note: '',
      Phase: phase
    };
    appendObject_('Attendance', record);

    var mailSent = false;
    if (geo.status === 'VALID' || geo.status === 'BORDERLINE') {
      if (queueMail) queueMail(s, record);
    }

    return {
      ok: true,
      status: geo.status,
      phase: phase,
      twoPhase: twoPhase,
      distance: geo.distance,
      effectiveRadius: geo.effective,
      accuracy: Math.round(accuracy),
      flags: flags,
      timestamp: timestamp,
      fullName: fullName,
      mailSent: mailSent
    };
  }
}

function parseSessionStyle_(s) {
  var raw = s && s.StyleJson;
  if (!raw) return null;
  var res = sanitizeStyleJson_(raw);
  return res.ok ? res.style : null;
}

function listMySessions_(req) {
  var host = requireHost_(req);
  var sessions = readObjects_('Sessions').filter(function (s) {
    return host.role === 'admin' || String(s.HostEmail || '').toLowerCase() === host.email;
  });
  var out = sessions.map(function (s) {
    return {
      sessionId: s.SessionId,
      hostEmail: s.HostEmail,
      title: s.Title,
      locationName: s.LocationName,
      lat: Number(s.Lat),
      lng: Number(s.Lng),
      hostAccuracy: Number(s.HostAccuracy) || 0,
      radius: Number(s.Radius_m) || 30,
      effectiveRadius: effectiveRadius_(s.HostAccuracy, s.Radius_m),
      qrMode: s.QrMode,
      rotateSec: Number(s.RotateSec) || 30,
      accessMode: s.AccessMode,
      hasPin: !!String(s.PinHash || '').trim(),
      startTime: s.StartTime || '',
      endTime: s.EndTime || '',
      active: toBool_(s.Active),
      emailConfirm: toBool_(s.EmailConfirm),
      emailSummary: toBool_(s.EmailSummary),
      requireGoogle: toBool_(s.RequireGoogle),
      twoPhase: toBool_(s.TwoPhase),
      currentPhase: String(s.CurrentPhase || 'IN').toUpperCase() === 'OUT' ? 'OUT' : 'IN',
      createdAt: s.CreatedAt || '',
      displayKey: displayKeyForSession_(s.SessionId),
      style: parseSessionStyle_(s)
    };
  }).reverse();

  return {
    ok: true,
    host: { email: host.email, fullName: host.fullName, role: host.role },
    hostToken: host._newHostToken || req.hostToken || '',
    sessions: out,
    remainingMailQuota: getRemainingMailQuota_()
  };
}

function createSession_(req) {
  var host = requireHost_(req);
  var title = String(req.title || '').trim();
  if (!title) throw new Error('MISSING_TITLE');

  var lat = Number(req.lat), lng = Number(req.lng);
  var hostAcc = Number(req.hostAccuracy) || 0;
  if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    throw new Error('INVALID_COORDS');
  }

  var sid = generateSessionId_(6);
  var radius = effectiveRadius_(hostAcc, req.radius);
  var qrMode = req.qrMode === 'static' ? 'static' : 'rotating';
  var rotateSec = Math.max(10, Math.min(300, Number(req.rotateSec) || 30));
  var accessMode = req.accessMode === 'roster' ? 'roster' : 'open';
  var pin = String(req.pin || '').trim();
  if (pin && !isValidPin_(pin)) throw new Error('INVALID_PIN');
  var pinHash = (qrMode === 'static' && pin) ? sha256Hex_(sid + '|' + pin) : '';

  var startStr = String(req.startTime || '').trim();
  var endStr = String(req.endTime || '').trim();
  if (!validateTimeRange_(startStr, endStr).ok) {
    throw new Error('INVALID_TIME_RANGE');
  }
  var styleRes = sanitizeStyleJson_(req.styleJson);
  if (!styleRes.ok) throw new Error(styleRes.error || 'INVALID_STYLE');

  var row = {
    SessionId: sid,
    HostEmail: host.email,
    Title: title,
    LocationName: String(req.locationName || '').trim(),
    Lat: lat,
    Lng: lng,
    HostAccuracy: Math.round(hostAcc),
    Radius_m: radius,
    QrMode: qrMode,
    RotateSec: rotateSec,
    AccessMode: accessMode,
    PinHash: pinHash,
    StartTime: startStr,
    EndTime: endStr,
    Active: true,
    EmailConfirm: !!req.emailConfirm,
    EmailSummary: !!req.emailSummary,
    CreatedAt: new Date().toISOString(),
    RequireGoogle: !!(accessMode === 'roster' && req.requireGoogle),
    TwoPhase: !!req.twoPhase,
    CurrentPhase: 'IN',
    StyleJson: styleRes.json
  };
  appendObject_('Sessions', row);

  var roster = Array.isArray(req.roster) ? req.roster : [];
  for (var i = 0; i < roster.length; i++) {
    var item = roster[i];
    if (!item || (!item.email && !item.userCode)) continue;
    appendObject_('Roster', {
      SessionId: sid,
      Email: String(item.email || '').trim().toLowerCase(),
      UserCode: String(item.userCode || '').trim(),
      FullName: String(item.fullName || '').trim(),
      Unit: String(item.unit || '').trim()
    });
  }

  return {
    ok: true,
    sessionId: sid,
    effectiveRadius: radius,
    displayKey: displayKeyForSession_(sid),
    rosterCount: roster.length
  };
}

function updateSession_(req) {
  var host = requireHost_(req);
  var s = findSession_(req.sessionId);
  assertOwnsSession_(host, s);

  var patch = {};
  if (req.title !== undefined) {
    var t = String(req.title || '').trim();
    if (!t) throw new Error('MISSING_TITLE');
    patch.Title = t;
  }
  if (req.locationName !== undefined) patch.LocationName = String(req.locationName || '').trim();
  if (req.lat !== undefined && req.lng !== undefined) {
    var lat = Number(req.lat), lng = Number(req.lng);
    if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      throw new Error('INVALID_COORDS');
    }
    patch.Lat = lat;
    patch.Lng = lng;
  }
  if (req.active !== undefined) patch.Active = !!req.active;
  if (req.radius !== undefined) patch.Radius_m = effectiveRadius_(0, req.radius);
  if (req.qrMode !== undefined) patch.QrMode = req.qrMode === 'static' ? 'static' : 'rotating';
  if (req.rotateSec !== undefined) patch.RotateSec = Math.max(10, Math.min(300, Number(req.rotateSec) || 30));
  if (req.accessMode !== undefined) patch.AccessMode = req.accessMode === 'roster' ? 'roster' : 'open';
  if (req.pin !== undefined && String(req.pin).trim()) {
    if (!isValidPin_(String(req.pin).trim())) throw new Error('INVALID_PIN');
    patch.PinHash = sha256Hex_(s.SessionId + '|' + String(req.pin).trim());
  } else if (req.clearPin === true) {
    patch.PinHash = '';
  }
  if (req.startTime !== undefined) patch.StartTime = String(req.startTime || '').trim();
  if (req.endTime !== undefined) patch.EndTime = String(req.endTime || '').trim();

  var nextStart = patch.StartTime !== undefined ? patch.StartTime : s.StartTime;
  var nextEnd = patch.EndTime !== undefined ? patch.EndTime : s.EndTime;
  if (!validateTimeRange_(nextStart, nextEnd).ok) {
    throw new Error('INVALID_TIME_RANGE');
  }
  if (req.emailConfirm !== undefined) patch.EmailConfirm = !!req.emailConfirm;
  if (req.emailSummary !== undefined) patch.EmailSummary = !!req.emailSummary;
  if (req.requireGoogle !== undefined) patch.RequireGoogle = !!req.requireGoogle;
  if (req.twoPhase !== undefined) patch.TwoPhase = !!req.twoPhase;
  if (req.currentPhase !== undefined) {
    patch.CurrentPhase = String(req.currentPhase).toUpperCase() === 'OUT' ? 'OUT' : 'IN';
  }
  if (req.styleJson !== undefined) {
    var styleRes = sanitizeStyleJson_(req.styleJson);
    if (!styleRes.ok) throw new Error(styleRes.error || 'INVALID_STYLE');
    patch.StyleJson = styleRes.json;
  }

  updateRowByIndex_('Sessions', s._row, patch);
  return {
    ok: true,
    sessionId: s.SessionId,
    radius: patch.Radius_m || Number(s.Radius_m),
    currentPhase: patch.CurrentPhase || s.CurrentPhase || 'IN'
  };
}

function getRotatingToken_(req) {
  var s = findSession_(req.sessionId);
  var authorized = false;
  if (req.displayKey && String(req.displayKey).toUpperCase() === displayKeyForSession_(s.SessionId)) {
    authorized = true;
  } else if (req.idToken) {
    var host = requireHost_(req);
    assertOwnsSession_(host, s);
    authorized = true;
  }
  if (!authorized) throw new Error('UNAUTHORIZED_DISPLAY');

  var rotateSec = Math.max(10, Number(s.RotateSec) || 30);
  var nowMs = Date.now();
  var slot = tokenSlot_(nowMs, rotateSec);
  var tok = shortToken_(hmacHex_(getServerSecret_(), s.SessionId + '|' + slot));
  var elapsed = (nowMs / 1000) - slot * rotateSec;
  return {
    ok: true,
    token: tok,
    rotateSec: rotateSec,
    expiresInSec: Math.max(1, Math.ceil(rotateSec - elapsed)),
    style: parseSessionStyle_(s)
  };
}

function getSessionReport_(req) {
  var host = requireHost_(req);
  var s = findSession_(req.sessionId);
  assertOwnsSession_(host, s);

  var att = readObjects_('Attendance').filter(function (a) {
    return String(a.SessionId) === String(s.SessionId);
  });
  var roster = readObjects_('Roster').filter(function (r) {
    return String(r.SessionId) === String(s.SessionId);
  });
  var summary = summarizeAttendance_(att, roster, toBool_(s.TwoPhase));

  return {
    ok: true,
    session: {
      sessionId: s.SessionId,
      title: s.Title,
      locationName: s.LocationName,
      lat: Number(s.Lat),
      lng: Number(s.Lng),
      effectiveRadius: effectiveRadius_(s.HostAccuracy, s.Radius_m),
      qrMode: s.QrMode,
      accessMode: s.AccessMode,
      active: toBool_(s.Active),
      startTime: s.StartTime || '',
      endTime: s.EndTime || '',
      emailConfirm: toBool_(s.EmailConfirm),
      emailSummary: toBool_(s.EmailSummary),
      requireGoogle: toBool_(s.RequireGoogle),
      twoPhase: toBool_(s.TwoPhase),
      currentPhase: String(s.CurrentPhase || 'IN').toUpperCase() === 'OUT' ? 'OUT' : 'IN'
    },
    summary: summary,
    attendance: att,
    roster: roster,
    remainingMailQuota: getRemainingMailQuota_()
  };
}

function reviewAttendance_(req) {
  var host = requireHost_(req);
  var s = findSession_(req.sessionId);
  assertOwnsSession_(host, s);

  var rowNum = Number(req.row);
  var decision = String(req.decision || '').toUpperCase();
  if (decision !== 'APPROVED' && decision !== 'REJECTED') {
    throw new Error('INVALID_DECISION');
  }

  var att = readObjects_('Attendance');
  var target = null;
  for (var i = 0; i < att.length; i++) {
    if (att[i]._row === rowNum && String(att[i].SessionId) === String(s.SessionId)) {
      target = att[i];
      break;
    }
  }
  if (!target) throw new Error('ATTENDANCE_ROW_NOT_FOUND');

  updateRowByIndex_('Attendance', rowNum, {
    Status: decision,
    ReviewedBy: host.email,
    Note: String(req.note || '').slice(0, 200)
  });
  return { ok: true, row: rowNum, status: decision };
}

function triggerSummaryEmail_(req) {
  var host = requireHost_(req);
  var s = findSession_(req.sessionId);
  assertOwnsSession_(host, s);
  var res = sendHostSummary_(s);
  return { ok: res.sent, result: res };
}

function listMyGroups_(req) {
  var host = requireHost_(req);
  var rows = readObjects_('Groups').filter(function (g) {
    return host.role === 'admin' || String(g.HostEmail || '').toLowerCase() === host.email;
  });
  var groups = rows.map(function (g) {
    var members = [];
    try { members = JSON.parse(g.MembersJson || '[]'); } catch (e) {}
    return {
      groupId: g.GroupId,
      groupName: g.GroupName,
      members: Array.isArray(members) ? members : [],
      updatedAt: g.UpdatedAt || ''
    };
  });
  return { ok: true, groups: groups };
}

function saveGroup_(req) {
  var host = requireHost_(req);
  var name = String(req.groupName || '').trim();
  if (!name) throw new Error('MISSING_GROUP_NAME');
  var members = Array.isArray(req.members) ? req.members : [];
  var cleanMembers = members.filter(function (m) {
    return m && (m.email || m.userCode);
  }).map(function (m) {
    return {
      email: String(m.email || '').trim().toLowerCase(),
      userCode: String(m.userCode || '').trim(),
      fullName: String(m.fullName || '').trim(),
      unit: String(m.unit || '').trim()
    };
  });

  var gid = String(req.groupId || '').trim();
  var nowIso = new Date().toISOString();
  if (gid) {
    var rows = readObjects_('Groups');
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i].GroupId) === gid) {
        if (host.role !== 'admin' && String(rows[i].HostEmail || '').toLowerCase() !== host.email) {
          throw new Error('FORBIDDEN_GROUP');
        }
        updateRowByIndex_('Groups', rows[i]._row, {
          GroupName: name,
          MembersJson: JSON.stringify(cleanMembers),
          UpdatedAt: nowIso
        });
        return { ok: true, groupId: gid, count: cleanMembers.length };
      }
    }
  }

  gid = 'G_' + generateSessionId_(6);
  appendObject_('Groups', {
    GroupId: gid,
    HostEmail: host.email,
    GroupName: name,
    MembersJson: JSON.stringify(cleanMembers),
    UpdatedAt: nowIso
  });
  return { ok: true, groupId: gid, count: cleanMembers.length };
}

function deleteGroup_(req) {
  var host = requireHost_(req);
  var gid = String(req.groupId || '').trim();
  if (!gid) throw new Error('MISSING_GROUP_ID');
  var rows = readObjects_('Groups');
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].GroupId) === gid) {
      if (host.role !== 'admin' && String(rows[i].HostEmail || '').toLowerCase() !== host.email) {
        throw new Error('FORBIDDEN_GROUP');
      }
      getSheet_('Groups').deleteRow(rows[i]._row);
      return { ok: true, groupId: gid };
    }
  }
  throw new Error('GROUP_NOT_FOUND');
}

function getAnalytics_(req) {
  var host = requireHost_(req);
  var sessions = readObjects_('Sessions').filter(function (s) {
    return host.role === 'admin' || String(s.HostEmail || '').toLowerCase() === host.email;
  });
  var sidSet = {};
  for (var i = 0; i < sessions.length; i++) sidSet[String(sessions[i].SessionId)] = true;
  var att = readObjects_('Attendance').filter(function (a) {
    return !!sidSet[String(a.SessionId)];
  });
  return { ok: true, analytics: buildAnalytics_(sessions, att) };
}
