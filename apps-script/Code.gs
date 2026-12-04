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
      case 'spikeCheckin':
        return json_(spikeCheckin_(req));

      // Public / Attendee routes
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

      default:
        return json_({ ok: false, error: 'UNKNOWN_ACTION' });
    }
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message ? err.message : err) });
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
  var user = verifyIdToken_(req.idToken);
  var host = findHost_(user.email);
  if (!host) throw new Error('NOT_A_HOST');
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

function spikeCheckin_(req) {
  var session = { lat: Number(req.targetLat), lng: Number(req.targetLng), radius: 0, hostAccuracy: 10 };
  var r = evalLocation_(session, Number(req.lat), Number(req.lng), Number(req.accuracy));
  return { ok: true, result: r };
}

function getSessionPublic_(req) {
  var s = findSession_(req.sessionId);
  var cfg = getConfigMap_();
  return {
    ok: true,
    session: {
      sessionId: s.SessionId,
      title: s.Title,
      locationName: s.LocationName,
      lat: Number(s.Lat),
      lng: Number(s.Lng),
      effectiveRadius: effectiveRadius_(s.HostAccuracy, s.Radius_m),
      qrMode: s.QrMode || 'static',
      rotateSec: Number(s.RotateSec) || 30,
      accessMode: s.AccessMode || 'open',
      requirePin: !!String(s.PinHash || '').trim(),
      startTime: s.StartTime || '',
      endTime: s.EndTime || '',
      active: toBool_(s.Active),
      exceptionFormUrl: cfg.EXCEPTION_FORM_URL || ''
    }
  };
}

function submitCheckin_(req) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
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
      var okTok = tokenValidShort_(hmacHex_, getServerSecret_(), s.SessionId, req.token, nowMs, rotateSec);
      if (!okTok) return { ok: false, error: 'TOKEN_EXPIRED' };
    }

    var pinHash = String(s.PinHash || '').trim();
    if (qrMode === 'static' && pinHash) {
      var pinInput = String(req.pin || '').trim();
      if (!pinInput) return { ok: false, error: 'PIN_REQUIRED' };
      if (sha256Hex_(s.SessionId + '|' + pinInput) !== pinHash) {
        return { ok: false, error: 'PIN_INVALID' };
      }
    }

    var authUser = null;
    if (req.idToken) {
      authUser = verifyIdToken_(req.idToken);
    }

    var email = authUser ? authUser.email : '';
    var fullName = String(req.fullName || (authUser ? authUser.name : '') || '').trim();
    var userCode = String(req.userCode || '').trim();
    var unit = String(req.unit || '').trim();

    var accessMode = String(s.AccessMode || 'open').toLowerCase();
    var roster = readObjects_('Roster').filter(function (r) {
      return String(r.SessionId) === String(s.SessionId);
    });

    if (accessMode === 'roster') {
      var matched = checkRosterMatch_(roster, email, userCode);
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

    var sessionAtt = readObjects_('Attendance').filter(function (a) {
      return String(a.SessionId) === String(s.SessionId);
    });

    for (var i = 0; i < sessionAtt.length; i++) {
      var a = sessionAtt[i];
      var st = String(a.Status || '').toUpperCase();
      if (st !== 'VALID' && st !== 'BORDERLINE' && st !== 'APPROVED') continue;
      var sameEmail = email && String(a.Email || '').toLowerCase() === email;
      var sameCode = userCode && String(a.UserCode || '').toLowerCase() === userCode.toLowerCase();
      if (sameEmail || sameCode) {
        return {
          ok: false,
          error: 'ALREADY_CHECKED_IN',
          existingStatus: st,
          existingTime: a.Timestamp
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
      Note: ''
    };
    appendObject_('Attendance', record);

    var mailSent = false;
    if (geo.status === 'VALID' || geo.status === 'BORDERLINE') {
      try { mailSent = sendCheckinConfirmation_(s, record); } catch (e) {}
    }

    return {
      ok: true,
      status: geo.status,
      distance: geo.distance,
      effectiveRadius: geo.effective,
      accuracy: Math.round(accuracy),
      flags: flags,
      timestamp: timestamp,
      fullName: fullName,
      mailSent: mailSent
    };
  } finally {
    lock.releaseLock();
  }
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
      createdAt: s.CreatedAt || '',
      displayKey: displayKeyForSession_(s.SessionId)
    };
  }).reverse();

  return {
    ok: true,
    host: host,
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
  var pinHash = (qrMode === 'static' && pin) ? sha256Hex_(sid + '|' + pin) : '';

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
    StartTime: String(req.startTime || '').trim(),
    EndTime: String(req.endTime || '').trim(),
    Active: true,
    EmailConfirm: !!req.emailConfirm,
    EmailSummary: !!req.emailSummary,
    CreatedAt: new Date().toISOString()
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
  if (req.active !== undefined) patch.Active = !!req.active;
  if (req.radius !== undefined) patch.Radius_m = effectiveRadius_(0, req.radius);
  if (req.endTime !== undefined) patch.EndTime = String(req.endTime || '').trim();
  if (req.emailConfirm !== undefined) patch.EmailConfirm = !!req.emailConfirm;
  if (req.emailSummary !== undefined) patch.EmailSummary = !!req.emailSummary;

  updateRowByIndex_('Sessions', s._row, patch);
  return { ok: true, sessionId: s.SessionId, radius: patch.Radius_m || Number(s.Radius_m) };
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
    expiresInSec: Math.max(1, Math.ceil(rotateSec - elapsed))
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
  var summary = summarizeAttendance_(att, roster);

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
      emailSummary: toBool_(s.EmailSummary)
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
