const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const crypto = require('crypto');

const APPS_DIR = path.resolve(__dirname, '../apps-script');
const CODE_FILES = ['Core.gs', 'Sheet.gs', 'Mail.gs', 'Code.gs'];

function createMockEnv() {
  let nowMs = Date.UTC(2026, 11, 4, 3, 0, 0); // 10:00 +07:00
  const eventLog = [];
  const propsMap = { GOOGLE_CLIENT_ID: 'test-client-id' };
  const cacheMap = new Map();
  const sheets = new Map();
  let lockShouldFail = false;
  let mailQuota = 50;
  const sentEmails = [];
  const idTokenUsers = {
    'tok-admin': { email: 'admin@example.com', name: 'Admin', aud: 'test-client-id', email_verified: 'true' },
    'tok-host1': { email: 'host1@example.com', name: 'Host 1', aud: 'test-client-id', email_verified: 'true' },
    'tok-host2': { email: 'host2@example.com', name: 'Host 2', aud: 'test-client-id', email_verified: 'true' },
    'tok-disabled': { email: 'disabled@example.com', name: 'Disabled', aud: 'test-client-id', email_verified: 'true' },
    'tok-stranger': { email: 'stranger@example.com', name: 'Stranger', aud: 'test-client-id', email_verified: 'true' },
    'tok-student1': { email: 'sv01@example.com', name: 'SV 01', aud: 'test-client-id', email_verified: 'true' }
  };

  function makeSheet(name) {
    const data = [];
    const sh = {
      _name: name,
      _data: data,
      getLastRow() { return data.length; },
      getLastColumn() { return data.reduce((m, r) => Math.max(m, r.length), 0); },
      setFrozenRows() {},
      appendRow(row) { data.push(row.slice()); },
      deleteRow(rowNum) { data.splice(rowNum - 1, 1); },
      getRange(row, col, numRows, numCols) {
        return {
          getValues() {
            const out = [];
            for (let r = 0; r < numRows; r++) {
              const src = data[row - 1 + r] || [];
              const line = [];
              for (let c = 0; c < numCols; c++) {
                line.push(src[col - 1 + c] !== undefined ? src[col - 1 + c] : '');
              }
              out.push(line);
            }
            return out;
          },
          setValues(vals) {
            for (let r = 0; r < vals.length; r++) {
              const idx = row - 1 + r;
              while (data.length <= idx) data.push([]);
              for (let c = 0; c < vals[r].length; c++) {
                data[idx][col - 1 + c] = vals[r][c];
              }
            }
            return this;
          },
          setFontWeight() { return this; },
          setBackground() { return this; }
        };
      }
    };
    return sh;
  }

  const RealDate = Date;
  function FakeDate(...args) {
    if (args.length === 0) return new RealDate(nowMs);
    return new RealDate(...args);
  }
  FakeDate.now = () => nowMs;
  FakeDate.parse = RealDate.parse;
  FakeDate.UTC = RealDate.UTC;
  FakeDate.prototype = RealDate.prototype;

  const ctx = {
    Date: FakeDate,
    console: { log() {}, warn() {}, error() {} },
    Utilities: {
      Charset: { UTF_8: 'UTF_8' },
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      computeHmacSha256Signature(msg, secret) {
        return Array.from(crypto.createHmac('sha256', String(secret)).update(String(msg)).digest());
      },
      computeDigest(alg, str) {
        return Array.from(crypto.createHash('sha256').update(String(str)).digest());
      },
      getUuid() { return crypto.randomUUID(); },
      formatDate(d) { return new RealDate(d.getTime() + 7 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 19); },
      newBlob(data, type, name) { return { data, type, name }; }
    },
    PropertiesService: {
      getScriptProperties() {
        return {
          getProperty(k) { return propsMap[k] !== undefined ? propsMap[k] : null; },
          setProperty(k, v) { propsMap[k] = String(v); }
        };
      }
    },
    CacheService: {
      getScriptCache() {
        return {
          get(k) {
            const it = cacheMap.get(k);
            if (!it) return null;
            if (nowMs >= it.exp) { cacheMap.delete(k); return null; }
            return it.val;
          },
          put(k, v, ttlSec) {
            cacheMap.set(k, { val: String(v), exp: nowMs + (Number(ttlSec) || 60) * 1000 });
          },
          remove(k) { cacheMap.delete(k); }
        };
      }
    },
    LockService: {
      getScriptLock() {
        return {
          waitLock() {
            eventLog.push('waitLock');
            if (lockShouldFail) throw new Error('Lock timeout');
          },
          releaseLock() { eventLog.push('releaseLock'); }
        };
      }
    },
    SpreadsheetApp: {
      getActiveSpreadsheet() {
        return {
          getSheetByName(n) { return sheets.get(n) || null; },
          insertSheet(n) { const s = makeSheet(n); sheets.set(n, s); return s; }
        };
      },
      getUi() { return { createMenu() { return this; }, addItem() { return this; }, addToUi() {}, alert() {} }; }
    },
    MailApp: {
      getRemainingDailyQuota() { return mailQuota; },
      sendEmail(a, b, c) {
        eventLog.push('sendEmail');
        sentEmails.push(typeof a === 'object' ? a : { to: a, subject: b, body: c });
      }
    },
    Session: {
      getEffectiveUser() { return { getEmail() { return 'admin@example.com'; } }; }
    },
    UrlFetchApp: {
      fetch(url) {
        const tok = decodeURIComponent(url.split('id_token=')[1] || '');
        const u = idTokenUsers[tok];
        if (!u) return { getResponseCode() { return 400; }, getContentText() { return '{}'; } };
        return { getResponseCode() { return 200; }, getContentText() { return JSON.stringify(u); } };
      }
    },
    ContentService: {
      MimeType: { JSON: 'JSON' },
      createTextOutput(str) {
        return { setMimeType() { return this; }, getContent() { return str; } };
      }
    }
  };

  vm.createContext(ctx);
  for (const file of CODE_FILES) {
    vm.runInContext(fs.readFileSync(path.join(APPS_DIR, file), 'utf8'), ctx, { filename: file });
  }
  ctx.setupDatabase();

  // Seed Hosts: host1 (active), host2 (active), disabled (inactive)
  const hostsSh = sheets.get('Hosts');
  hostsSh.appendRow(['host1@example.com', 'Host 1', 'host', true, '2026-01-01']);
  hostsSh.appendRow(['host2@example.com', 'Host 2', 'host', true, '2026-01-01']);
  hostsSh.appendRow(['disabled@example.com', 'Disabled', 'host', false, '2026-01-01']);

  function post(body) {
    const out = ctx.doPost({ postData: { contents: JSON.stringify(body) } });
    return JSON.parse(out.getContent());
  }

  return {
    ctx,
    post,
    sheets,
    eventLog,
    sentEmails,
    getNow: () => nowMs,
    advanceMs: (ms) => { nowMs += ms; },
    setLockFail: (v) => { lockShouldFail = v; },
    setMailQuota: (q) => { mailQuota = q; }
  };
}

const env = createMockEnv();
const { ctx, post } = env;

// 1. Ping & doPost error handling (T13)
const pingRes = post({ action: 'ping' });
assert.strictEqual(pingRes.ok, true);
assert.strictEqual(pingRes.serverTime, env.getNow());
assert.strictEqual(post({ action: 'unknownAction' }).error, 'UNKNOWN_ACTION');

// T13: non-uppercase unexpected error -> INTERNAL_ERROR
const origGetSheet = ctx.getSheet_;
ctx.getSheet_ = () => { throw new Error('TypeError: cannot read x of undefined'); };
assert.strictEqual(post({ action: 'listMySessions', idToken: 'tok-host1' }).error, 'INTERNAL_ERROR');
ctx.getSheet_ = origGetSheet;

// 2. requireHost_ & session ownership
assert.strictEqual(post({ action: 'listMySessions' }).error, 'NO_ID_TOKEN');
assert.strictEqual(post({ action: 'listMySessions', idToken: 'tok-stranger' }).error, 'NOT_A_HOST');
assert.strictEqual(post({ action: 'listMySessions', idToken: 'tok-disabled' }).error, 'NOT_A_HOST');

const loginRes = post({ action: 'listMySessions', idToken: 'tok-host1' });
assert.strictEqual(loginRes.ok, true);
assert.ok(loginRes.hostToken);
const host1Token = loginRes.hostToken;

// Expired hostToken -> HOST_SESSION_EXPIRED
env.advanceMs(8 * 24 * 3600 * 1000);
assert.strictEqual(post({ action: 'listMySessions', hostToken: host1Token }).error, 'HOST_SESSION_EXPIRED');
env.advanceMs(-8 * 24 * 3600 * 1000);
assert.strictEqual(post({ action: 'listMySessions', hostToken: host1Token }).ok, true);

// 3. createSession_ (T19 PIN, radius clamp, T07 styleJson)
assert.strictEqual(post({
  action: 'createSession', hostToken: host1Token, title: 'Bad PIN',
  lat: 10.77, lng: 106.7, qrMode: 'static', pin: '1234'
}).error, 'INVALID_PIN');

assert.strictEqual(post({
  action: 'createSession', hostToken: host1Token, title: 'Bad Style',
  lat: 10.77, lng: 106.7, styleJson: { c1: 'x'.repeat(4200) }
}).error, 'INVALID_STYLE');

assert.strictEqual(post({
  action: 'createSession', hostToken: host1Token, title: 'Bad Time',
  lat: 10.77, lng: 106.7, startTime: '2026-12-04T15:00', endTime: '2026-12-04T14:00'
}).error, 'INVALID_TIME_RANGE');

const cStatic = post({
  action: 'createSession', hostToken: host1Token, title: 'Phiên cố định',
  lat: 10.7769, lng: 106.7009, hostAccuracy: 5, radius: 500,
  qrMode: 'static', pin: '123456', accessMode: 'open', emailConfirm: true,
  styleJson: { c1: '#0b5cab', radius: 6, logoCustom: 'data:image/png;base64,HUGE', unknownKey: 99 }
});
assert.strictEqual(cStatic.ok, true);
assert.strictEqual(cStatic.effectiveRadius, 150); // clamped to R_MAX

const listCheck = post({ action: 'listMySessions', hostToken: host1Token });
const foundStatic = listCheck.sessions.find(s => s.sessionId === cStatic.sessionId);
assert.ok(foundStatic.hasPin);
assert.strictEqual(foundStatic.style.c1, '#0b5cab');
assert.strictEqual(foundStatic.style.logoCustom, undefined);
assert.strictEqual(foundStatic.style.unknownKey, undefined);

// Host2 cannot update Host1's session -> FORBIDDEN_SESSION; Admin can
assert.strictEqual(post({
  action: 'updateSession', idToken: 'tok-host2', sessionId: cStatic.sessionId, title: 'Hack'
}).error, 'FORBIDDEN_SESSION');
assert.strictEqual(post({
  action: 'updateSession', idToken: 'tok-admin', sessionId: cStatic.sessionId, title: 'Phiên cố định'
}).ok, true);

// 4. T01 PIN lockout across changing deviceHash + recovery after TTL
for (let i = 0; i < 30; i++) {
  const r = post({
    action: 'submitCheckin', sessionId: cStatic.sessionId, pin: '000000',
    fullName: 'A', userCode: 'NV' + i, lat: 10.7769, lng: 106.7009, accuracy: 5,
    deviceHash: 'dev-' + i
  });
  assert.strictEqual(r.error, 'PIN_INVALID');
}
// 31st attempt with yet another deviceHash and even the RIGHT PIN is locked at session level
const lockedRes = post({
  action: 'submitCheckin', sessionId: cStatic.sessionId, pin: '123456',
  fullName: 'A', userCode: 'NV99', lat: 10.7769, lng: 106.7009, accuracy: 5,
  deviceHash: 'dev-brand-new'
});
assert.strictEqual(lockedRes.error, 'PIN_LOCKED');

// Advance past PIN_SESSION_WINDOW_SEC (600s) -> unlocks
env.advanceMs(601 * 1000);

// 5. T03 Lock release before MailApp.sendEmail & SERVER_BUSY when lock fails
env.eventLog.length = 0;
const okCheckin = post({
  action: 'submitCheckin', sessionId: cStatic.sessionId, pin: '123456',
  idToken: 'tok-student1', fullName: 'Nguyễn Văn A', userCode: 'SV 01',
  lat: 10.7769, lng: 106.7009, accuracy: 5, deviceHash: 'd1'
});
assert.strictEqual(okCheckin.ok, true);
assert.strictEqual(okCheckin.status, 'VALID');
assert.strictEqual(okCheckin.mailSent, true);
const relIdx = env.eventLog.indexOf('releaseLock');
const mailIdx = env.eventLog.indexOf('sendEmail');
assert.ok(relIdx >= 0 && mailIdx > relIdx, 'sendEmail must run strictly after releaseLock');

// T15: duplicate check with normalized userCode ("sv01" vs "SV 01")
const dupCheck = post({
  action: 'submitCheckin', sessionId: cStatic.sessionId, pin: '123456',
  fullName: 'Nguyễn Văn A', userCode: 'sv01',
  lat: 10.7769, lng: 106.7009, accuracy: 5, deviceHash: 'd2'
});
assert.strictEqual(dupCheck.error, 'ALREADY_CHECKED_IN');

// T03: waitLock throws -> SERVER_BUSY
env.setLockFail(true);
assert.strictEqual(post({
  action: 'submitCheckin', sessionId: cStatic.sessionId, pin: '123456',
  fullName: 'B', userCode: 'SV02', lat: 10.7769, lng: 106.7009, accuracy: 5
}).error, 'SERVER_BUSY');
env.setLockFail(false);

// 6. T19 updateSession_ keeps PinHash when empty, clears with clearPin:true, legacy 4-digit PIN works
const sRows = env.sheets.get('Sessions')._data;
const staticRowIdx = sRows.findIndex(r => r[0] === cStatic.sessionId);
const oldPinHash = sRows[staticRowIdx][11];
assert.ok(oldPinHash);
assert.strictEqual(post({ action: 'updateSession', hostToken: host1Token, sessionId: cStatic.sessionId, pin: '' }).ok, true);
assert.strictEqual(sRows[staticRowIdx][11], oldPinHash); // preserved

// Legacy 4-digit PIN still checks in
const legacyPinHash = ctx.sha256Hex_(cStatic.sessionId + '|4321');
sRows[staticRowIdx][11] = legacyPinHash;
assert.strictEqual(post({
  action: 'submitCheckin', sessionId: cStatic.sessionId, pin: '4321',
  fullName: 'Legacy User', userCode: 'LEG1', lat: 10.7769, lng: 106.7009, accuracy: 5, deviceHash: 'd-leg'
}).ok, true);

assert.strictEqual(post({ action: 'updateSession', hostToken: host1Token, sessionId: cStatic.sessionId, clearPin: true }).ok, true);
assert.strictEqual(sRows[staticRowIdx][11], '');

// 7. Rotating QR, getRotatingToken_, style null fallback, Roster, TwoPhase, Window errors
const cRot = post({
  action: 'createSession', hostToken: host1Token, title: 'Phiên xoay',
  lat: 10.7769, lng: 106.7009, hostAccuracy: 5, radius: 10,
  qrMode: 'rotating', rotateSec: 30, accessMode: 'roster', requireGoogle: true, twoPhase: true,
  roster: [{ email: 'sv01@example.com', userCode: 'SV01', fullName: 'SV 01', unit: 'K15' }]
});
assert.strictEqual(cRot.ok, true);
assert.strictEqual(cRot.effectiveRadius, 30);

assert.strictEqual(post({ action: 'getRotatingToken', sessionId: cRot.sessionId, displayKey: 'WRONGBAD' }).error, 'UNAUTHORIZED_DISPLAY');
const rotTok = post({ action: 'getRotatingToken', sessionId: cRot.sessionId, displayKey: cRot.displayKey });
assert.strictEqual(rotTok.ok, true);
assert.ok(rotTok.token);
assert.strictEqual(rotTok.style, null); // T07: null when absent

// getSessionPublic exchanges rotating token for 90s fillTicket
const pubRot = post({ action: 'getSessionPublic', sessionId: cRot.sessionId, token: rotTok.token });
assert.strictEqual(pubRot.ok, true);
assert.strictEqual(pubRot.session.tokenStatus, 'VALID');
assert.strictEqual(pubRot.session.tokenExpiresInSec, 90);
assert.ok(pubRot.session.fillTicket);

// submitCheckin error order on rotating + roster + requireGoogle + twoPhase
assert.strictEqual(post({
  action: 'submitCheckin', sessionId: cRot.sessionId, token: 'BADTOK',
  lat: 10.7769, lng: 106.7009, accuracy: 5
}).error, 'TOKEN_EXPIRED');

assert.strictEqual(post({
  action: 'submitCheckin', sessionId: cRot.sessionId, fillTicket: pubRot.session.fillTicket,
  lat: 10.7769, lng: 106.7009, accuracy: 5
}).error, 'GOOGLE_LOGIN_REQUIRED');

assert.strictEqual(post({
  action: 'submitCheckin', sessionId: cRot.sessionId, fillTicket: pubRot.session.fillTicket,
  idToken: 'tok-stranger', lat: 10.7769, lng: 106.7009, accuracy: 5
}).error, 'NOT_IN_ROSTER');

// Low accuracy, out of range, borderline, valid IN -> OUT
assert.strictEqual(post({
  action: 'submitCheckin', sessionId: cRot.sessionId, fillTicket: pubRot.session.fillTicket,
  idToken: 'tok-student1', lat: 10.7769, lng: 106.7009, accuracy: 120
}).status, 'LOW_ACCURACY');

assert.strictEqual(post({
  action: 'submitCheckin', sessionId: cRot.sessionId, fillTicket: pubRot.session.fillTicket,
  idToken: 'tok-student1', lat: 10.7769 + 40 / 111320, lng: 106.7009, accuracy: 50
}).status, 'OUT_OF_RANGE'); // T20: no accuracy credit

assert.strictEqual(post({
  action: 'submitCheckin', sessionId: cRot.sessionId, fillTicket: pubRot.session.fillTicket,
  idToken: 'tok-student1', lat: 10.7769 + 20 / 111320, lng: 106.7009, accuracy: 5
}).status, 'BORDERLINE');

// Switch phase IN -> OUT and check in again
assert.strictEqual(post({
  action: 'updateSession', hostToken: host1Token, sessionId: cRot.sessionId, currentPhase: 'OUT'
}).currentPhase, 'OUT');
const outCheckin = post({
  action: 'submitCheckin', sessionId: cRot.sessionId, fillTicket: pubRot.session.fillTicket,
  idToken: 'tok-student1', lat: 10.7769, lng: 106.7009, accuracy: 5
});
assert.strictEqual(outCheckin.ok, true);
assert.strictEqual(outCheckin.phase, 'OUT');
assert.strictEqual(outCheckin.status, 'VALID');

// Session window errors: NOT_STARTED, ENDED, SESSION_INACTIVE
assert.strictEqual(post({
  action: 'updateSession', hostToken: host1Token, sessionId: cRot.sessionId,
  startTime: new Date(env.getNow() + 600000).toISOString()
}).ok, true);
assert.strictEqual(post({ action: 'submitCheckin', sessionId: cRot.sessionId }).error, 'NOT_STARTED');

assert.strictEqual(post({
  action: 'updateSession', hostToken: host1Token, sessionId: cRot.sessionId,
  startTime: '', endTime: new Date(env.getNow() - 60000).toISOString()
}).ok, true);
assert.strictEqual(post({ action: 'submitCheckin', sessionId: cRot.sessionId }).error, 'ENDED');

assert.strictEqual(post({
  action: 'updateSession', hostToken: host1Token, sessionId: cRot.sessionId, active: false
}).ok, true);
assert.strictEqual(post({ action: 'submitCheckin', sessionId: cRot.sessionId }).error, 'SESSION_INACTIVE');

// 8. T15: generateSessionId_ collision retry & Mail.gs processScheduledTasks with timezone-less EndTime
const origRandom = Math.random;
let seq = 0;
Math.random = () => (seq++ < 6 ? 0 : 0.5); // first 6 calls produce '000000', next produces non-colliding
env.sheets.get('Sessions').appendRow(['000000']);
const uniqueId = ctx.generateSessionId_(6);
Math.random = origRandom;
assert.notStrictEqual(uniqueId, '000000');

const cMail = post({
  action: 'createSession', hostToken: host1Token, title: 'Auto summary',
  lat: 10.7769, lng: 106.7009, emailSummary: true,
  startTime: '2026-12-04T08:00', endTime: '2026-12-04T09:00' // 09:00 +07:00 < 10:00 +07:00
});
assert.strictEqual(cMail.ok, true);
assert.strictEqual(ctx.processScheduledTasks(), 1);

console.log('OK: tất cả test Code.gs (mock Apps Script) đạt');
