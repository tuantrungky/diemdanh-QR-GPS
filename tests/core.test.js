const fs = require('fs'), vm = require('vm'), assert = require('assert'), crypto = require('crypto');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + '/../apps-script/Core.gs', 'utf8'), ctx);
const hm = (k, m) => crypto.createHmac('sha256', k).update(m).digest('hex');
const S = { lat: 10.7769, lng: 106.7009, radius: 0, hostAccuracy: 10 };
const off = m => m / 111320; // mét → độ vĩ

// bán kính
assert.strictEqual(ctx.effectiveRadius_(10, 0), 30);
assert.strictEqual(ctx.effectiveRadius_(60, 0), 60);
assert.strictEqual(ctx.effectiveRadius_(500, 0), 150);
// khoảng cách
assert.ok(Math.abs(ctx.haversine_(S.lat, S.lng, S.lat + off(100), S.lng) - 100) < 1);
// đánh giá vị trí (R=30, biên 15..30)
const ev = (m, acc) => ctx.evalLocation_(S, S.lat + off(m), S.lng, acc).status;
assert.strictEqual(ev(0, 10), 'VALID');
assert.strictEqual(ev(10, 5), 'VALID');
assert.strictEqual(ev(14, 5), 'VALID');
assert.strictEqual(ev(20, 5), 'BORDERLINE');
assert.strictEqual(ev(29, 5), 'BORDERLINE');
assert.strictEqual(ev(35, 5), 'OUT_OF_RANGE');
assert.strictEqual(ev(40, 50), 'OUT_OF_RANGE'); // không còn tín dụng độ chính xác
assert.strictEqual(ev(10, 120), 'LOW_ACCURACY');
assert.strictEqual(ctx.CFG.ACC_CREDIT_CAP, undefined);
// PIN
assert.ok(ctx.isValidPin_('123456') && ctx.isValidPin_('12345678'));
['1234', '12345', '123456789', 'abcdef', '12 456', ''].forEach(p => assert.ok(!ctx.isValidPin_(p), p));
// accuracy = 0 bị gắn cờ
assert.ok(ctx.anomalyFlags_({ email: 'z', lat: 1, lng: 2, accuracy: 0, deviceHash: 'q' }, []).indexOf('ACC_TOO_PERFECT') >= 0);
assert.strictEqual(ctx.evalLocation_(S, NaN, 0, 5).status, 'BAD_INPUT');
assert.strictEqual(ctx.evalLocation_(S, 91, 0, 5).status, 'BAD_INPUT');
// token xoay
const now = Date.UTC(2026, 11, 4, 2, 0, 0), sec = 30;
const tk = slot => hm('k', 'S1|' + slot);
const slot = ctx.tokenSlot_(now, sec);
assert.ok(ctx.tokenValid_(hm, 'k', 'S1', tk(slot), now, sec));
assert.ok(ctx.tokenValid_(hm, 'k', 'S1', tk(slot - 1), now, sec));
assert.ok(!ctx.tokenValid_(hm, 'k', 'S1', tk(slot - 2), now, sec));
assert.ok(!ctx.tokenValid_(hm, 'k', 'S1', tk(slot + 1), now, sec));
assert.ok(!ctx.tokenValid_(hm, 'bad', 'S1', tk(slot), now, sec));
// cờ bất thường
const rows = [{ email: 'a', lat: 1, lng: 2, deviceHash: 'd' }, { email: 'b', lat: 1, lng: 2, deviceHash: 'x' }];
assert.strictEqual(JSON.stringify(ctx.anomalyFlags_({ email: 'c', lat: 1, lng: 2, accuracy: 0.5, deviceHash: 'd' }, rows)),
  JSON.stringify(['ACC_TOO_PERFECT', 'SAME_COORD_MANY', 'SHARED_DEVICE']));

// shortToken_ & tokenValidShort_
const stCur = ctx.shortToken_(tk(slot));
const stPrev = ctx.shortToken_(tk(slot - 1));
const stOld = ctx.shortToken_(tk(slot - 2));
assert.strictEqual(stCur.length, 10);
assert.ok(ctx.tokenValidShort_(hm, 'k', 'S1', stCur.toLowerCase(), now, sec));
assert.ok(ctx.tokenValidShort_(hm, 'k', 'S1', stPrev, now, sec));
assert.ok(!ctx.tokenValidShort_(hm, 'k', 'S1', stOld, now, sec));
assert.ok(!ctx.tokenValidShort_(hm, 'k', 'S1', '', now, sec));

// validateSessionWindow_
assert.strictEqual(ctx.validateSessionWindow_({ active: false }, now).code, 'SESSION_INACTIVE');
assert.strictEqual(ctx.validateSessionWindow_({ active: true, startTime: now + 60000 }, now).code, 'NOT_STARTED');
assert.strictEqual(ctx.validateSessionWindow_({ active: true, endTime: now - 1000 }, now).code, 'ENDED');
assert.strictEqual(ctx.validateSessionWindow_({ active: 'true', startTime: now - 1000, endTime: now + 60000 }, now).ok, true);

// checkRosterMatch_ & summarizeAttendance_
const roster = [
  { Email: 'a@gmail.com', UserCode: 'NV01', FullName: 'A' },
  { Email: 'b@gmail.com', UserCode: 'NV02', FullName: 'B' },
  { Email: '', UserCode: 'NV03', FullName: 'C' }
];
assert.strictEqual(ctx.checkRosterMatch_(roster, 'A@GMAIL.COM', '').UserCode, 'NV01');
assert.strictEqual(ctx.checkRosterMatch_(roster, '', 'nv03').FullName, 'C');
assert.strictEqual(ctx.checkRosterMatch_(roster, 'x@y.z', 'NV99'), null);

const attRows = [
  { Email: 'a@gmail.com', UserCode: 'NV01', Status: 'VALID', Flags: '' },
  { Email: 'b@gmail.com', UserCode: 'NV02', Status: 'OUT_OF_RANGE', Flags: 'SHARED_DEVICE' },
  { Email: '', UserCode: 'NV03', Status: 'APPROVED', Flags: '' }
];
const sum = ctx.summarizeAttendance_(attRows, roster);
assert.strictEqual(sum.total, 3);
assert.strictEqual(sum.valid, 1);
assert.strictEqual(sum.approved, 1);
assert.strictEqual(sum.rejected, 1);
assert.strictEqual(sum.flagged, 1);
assert.strictEqual(sum.absent.length, 1);
assert.strictEqual(sum.absent[0].UserCode, 'NV02');

// escapeHtml_ & safeCsvCell_
assert.strictEqual(ctx.escapeHtml_('<script>"a"&\'b\'</script>'), '&lt;script&gt;&quot;a&quot;&amp;&#39;b&#39;&lt;/script&gt;');
assert.strictEqual(ctx.safeCsvCell_('=SUM(A1)'), "'=SUM(A1)");
assert.strictEqual(ctx.safeCsvCell_('+123'), "'+123");
assert.strictEqual(ctx.safeCsvCell_('-cmd'), "'-cmd");
assert.strictEqual(ctx.safeCsvCell_('@evil'), "'@evil");
assert.strictEqual(ctx.safeCsvCell_('a, "b"'), '"a, ""b"""');

// summarizeAttendance_ 2-phase (IN / OUT / completedBoth)
const att2P = [
  { Email: 'a@gmail.com', Status: 'VALID', Phase: 'IN', Flags: '' },
  { Email: 'a@gmail.com', Status: 'VALID', Phase: 'OUT', Flags: '' },
  { Email: 'b@gmail.com', Status: 'VALID', Phase: 'IN', Flags: '' }
];
const sum2P = ctx.summarizeAttendance_(att2P, [], true);
assert.strictEqual(sum2P.countIn, 2);
assert.strictEqual(sum2P.countOut, 1);
assert.strictEqual(sum2P.completedBoth, 1);

// buildAnalytics_
const ana = ctx.buildAnalytics_(
  [{ SessionId: 'S1', Title: 'Buổi 1', TwoPhase: false }, { SessionId: 'S2', Title: 'Buổi 2', TwoPhase: true }],
  [
    { SessionId: 'S1', Email: 'a@g.com', FullName: 'A', Status: 'VALID' },
    { SessionId: 'S2', Email: 'a@g.com', FullName: 'A', Status: 'VALID' },
    { SessionId: 'S2', Email: 'b@g.com', FullName: 'B', Status: 'OUT_OF_RANGE' }
  ]
);
assert.strictEqual(ana.totalSessions, 2);
assert.strictEqual(ana.totalCheckins, 2);
assert.strictEqual(ana.avgPerSession, 1);
assert.strictEqual(ana.perPerson[0].email, 'a@g.com');
assert.strictEqual(ana.perPerson[0].attended, 2);
assert.strictEqual(ana.perPerson[0].ratePct, 100);

// issueFillTicket_ & verifyFillTicket_
const ft = ctx.issueFillTicket_(hm, 'sec', 'S1', now);
assert.strictEqual(ft.ttlSec, 90);
assert.ok(ctx.verifyFillTicket_(hm, 'sec', 'S1', ft.ticket, now + 60000));
assert.ok(ctx.verifyFillTicket_(hm, 'sec', 'S1', ft.ticket, now + 90000));
assert.ok(!ctx.verifyFillTicket_(hm, 'sec', 'S1', ft.ticket, now + 91000)); // hết hạn
assert.ok(!ctx.verifyFillTicket_(hm, 'sec', 'S2', ft.ticket, now + 1000));   // sai session
assert.ok(!ctx.verifyFillTicket_(hm, 'sec', 'S1', ft.ticket + 'A', now + 1000)); // giả mạo

// issueHostToken_ & verifyHostToken_
const ht = ctx.issueHostToken_(hm, 'sec', 'Host@Gmail.Com', now, 7 * 24 * 3600);
const hv = ctx.verifyHostToken_(hm, 'sec', ht.token, now + 3600 * 1000);
assert.strictEqual(hv.email, 'host@gmail.com');
assert.strictEqual(ctx.verifyHostToken_(hm, 'sec', ht.token, now + 8 * 24 * 3600 * 1000), null); // hết hạn
assert.strictEqual(ctx.verifyHostToken_(hm, 'sec', ht.token + 'X', now + 1000), null);           // giả mạo

// validateTimeRange_
assert.strictEqual(ctx.validateTimeRange_('2026-12-04T08:00', '2026-12-04T10:00').ok, true);
assert.strictEqual(ctx.validateTimeRange_('2026-12-04T14:00', '2026-12-04T14:00').code, 'INVALID_TIME_RANGE');
assert.strictEqual(ctx.validateTimeRange_('2026-12-04T15:00', '2026-12-04T14:00').code, 'INVALID_TIME_RANGE');
assert.strictEqual(ctx.validateTimeRange_('', '2026-12-04T14:00').ok, true);
assert.strictEqual(ctx.validateTimeRange_('2026-12-04T14:00', '').ok, true);

console.log('OK: tất cả test Core đạt');

assert.strictEqual(ctx.normalizeCode_(' Sv 001 '), 'sv001');
assert.ok(ctx.checkRosterMatch_([{ UserCode: 'SV001' }], '', ' sv 001'));
console.log('OK: normalizeCode_');

// parseSessionTimeMs_ (+07:00 mặc định khi thiếu múi giờ)
assert.strictEqual(ctx.parseSessionTimeMs_('2026-12-04T08:00'), Date.parse('2026-12-04T08:00+07:00'));
assert.strictEqual(ctx.parseSessionTimeMs_('2026-12-04 08:00:30'), Date.parse('2026-12-04T08:00:30+07:00'));
assert.strictEqual(ctx.parseSessionTimeMs_('2026-12-04T08:00Z'), Date.parse('2026-12-04T08:00Z'));
assert.ok(Number.isNaN(ctx.parseSessionTimeMs_('')));
assert.strictEqual(ctx.parseSessionTimeMs_(123456789), 123456789);

// summarizeAttendance_ dùng normalizeCode_ khi khớp Roster
const sumNorm = ctx.summarizeAttendance_(
  [{ Email: '', UserCode: ' sv 01 ', Status: 'VALID' }],
  [{ Email: '', UserCode: 'SV01', FullName: 'A' }]
);
assert.strictEqual(sumNorm.absent.length, 0);

// sanitizeStyleJson_
assert.strictEqual(ctx.sanitizeStyleJson_('').style, null);
assert.strictEqual(ctx.sanitizeStyleJson_(null).ok, true);
const stGood = ctx.sanitizeStyleJson_({ c1: '#111111', radius: 4, bgClear: true, logoCustom: 'data:image/png;base64,AAA', evil: 'x' });
assert.strictEqual(stGood.ok, true);
assert.strictEqual(stGood.style.c1, '#111111');
assert.strictEqual(stGood.style.logoCustom, undefined);
assert.strictEqual(stGood.style.evil, undefined);
assert.strictEqual(ctx.sanitizeStyleJson_('not json').ok, false);
assert.strictEqual(ctx.sanitizeStyleJson_([1, 2]).ok, false);
assert.strictEqual(ctx.sanitizeStyleJson_('{"c1":"' + 'a'.repeat(4100) + '"}').ok, false);
assert.strictEqual(ctx.sanitizeStyleJson_({ ftext: 'x'.repeat(4100) }).ok, false);
console.log('OK: parseSessionTimeMs_ & sanitizeStyleJson_');
