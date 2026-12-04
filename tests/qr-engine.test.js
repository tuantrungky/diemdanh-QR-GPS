const assert = require('assert');
const Presets = require('../web/js/presets.js');
const Engine = require('../web/js/qr-engine.js');

// Deterministic mock QR factory (simulates qrcode-generator API)
function createMockQrFactory(moduleCount = 29) {
  const calls = [];
  function factory(typeNumber, ec) {
    let data = '';
    const inst = {
      addData(d) { data = d; },
      make() { calls.push({ typeNumber, ec, data }); },
      getModuleCount() { return moduleCount; },
      isDark(r, k) { return (r + k) % 2 === 0; }
    };
    return inst;
  }
  factory.calls = calls;
  return factory;
}

// 1. Presets sanity check (all 8 original icons preserved + brand logo)
assert.ok(Presets.ICON_PRESETS.length >= 8);
assert.ok(Presets.PRESET_MAP['diem-danh']);
assert.ok(Presets.PRESET_MAP['dang-uy']);
assert.ok(Presets.PRESET_MAP['mat-tran-to-quoc']);
assert.ok(Presets.PRESET_MAP['chi-hoi-phu-nu']);
assert.ok(Presets.PRESET_MAP['blonde-girl']);
assert.ok(Presets.THEMES.length >= 7);

// 2. generateShortId: length + base62 charset
const id1 = Engine.generateShortId(6);
assert.strictEqual(id1.length, 6);
assert.match(id1, /^[0-9A-Za-z]{6}$/);
const id2 = Engine.generateShortId(10);
assert.strictEqual(id2.length, 10);
assert.match(id2, /^[0-9A-Za-z]{10}$/);

// 3. buildPayload for all 7 types
assert.strictEqual(
  Engine.buildPayload({
    type: 'attendance',
    attBaseUrl: 'https://a.io/checkin.html',
    attSessionId: 'ABC123',
    attMode: 'static',
    attPin: '9999',
    attToken: 'SHOULD_NOT_APPEND'
  }),
  'https://a.io/checkin.html?s=ABC123'
);

const rotatingUrl = Engine.buildPayload({
  type: 'attendance',
  attBaseUrl: 'https://a.io/checkin.html',
  attSessionId: 'ABC123',
  attMode: 'rotating',
  attPin: '9999',
  attToken: 'TOK42'
});
assert.strictEqual(rotatingUrl, 'https://a.io/checkin.html?s=ABC123&t=TOK42');
assert.ok(!rotatingUrl.includes('9999'), 'PIN must never be embedded in QR URL');
// T02: attToken rỗng ⇒ không có t= (Studio không còn nhúng token giả)
const rotatingNoTok = Engine.buildPayload({
  type: 'attendance', attBaseUrl: 'https://a.io/checkin.html',
  attSessionId: 'ABC123', attMode: 'rotating', attToken: ''
});
assert.strictEqual(rotatingNoTok, 'https://a.io/checkin.html?s=ABC123');
assert.ok(!/[?&]t=/.test(rotatingNoTok));

assert.strictEqual(Engine.buildPayload({ type: 'url', url: '  https://vne.vn  ' }), 'https://vne.vn');
assert.strictEqual(
  Engine.buildPayload({ type: 'wifi', ssid: 'MyNet', wenc: 'WPA', wpass: '1234', whidden: false }),
  'WIFI:T:WPA;S:MyNet;P:1234;H:false;;'
);
assert.strictEqual(
  Engine.buildPayload({ type: 'wifi', ssid: 'OpenNet', wenc: 'nopass', wpass: 'ignored', whidden: true }),
  'WIFI:T:nopass;S:OpenNet;H:true;;'
);
const vcard = Engine.buildPayload({ type: 'vcard', vname: 'Nguyễn Văn A', vtel: '0901234567', vmail: 'a@b.vn' });
assert.ok(vcard.includes('BEGIN:VCARD') && vcard.includes('FN:Nguyễn Văn A') && vcard.includes('END:VCARD'));
assert.strictEqual(
  Engine.buildPayload({ type: 'mail', mto: 'a@b.vn', msub: 'Chào', mbody: 'Nội dung' }),
  'mailto:a@b.vn?subject=Ch%C3%A0o&body=N%E1%BB%99i%20dung'
);
assert.strictEqual(Engine.buildPayload({ type: 'sms', stel: '0901', smsg: 'Hi' }), 'SMSTO:0901:Hi');
assert.strictEqual(Engine.buildPayload({ type: 'tel', ptel: '0901' }), 'tel:0901');

// 4. lum & ratio
assert.ok(Engine.ratio('#000000', '#ffffff') > 20.9);
assert.strictEqual(Engine.ratio('#123456', '#123456'), 1);

// 5. buildQR with logo auto-upgrades EC to H and outputs valid SVG with href + xlink:href
const mock1 = createMockQrFactory(29);
const rLogo = Engine.buildQR({
  type: 'attendance',
  attBaseUrl: 'https://a.io/c.html',
  attSessionId: 'S1',
  attMode: 'static',
  ec: 'L',
  dot: 'diamond',
  eyeFrame: 'rounded',
  eyeBall: 'circle',
  fgMode: 'solid',
  c1: '#111111',
  bgMode: 'solid',
  bg: '#ffffff',
  quiet: 4,
  frame: 'none',
  logoId: 'dang-uy',
  logoScale: 20,
  logoShape: 'circle'
}, mock1, Presets.PRESET_MAP);

assert.ok(rLogo.svg.startsWith('<svg ') && rLogo.svg.endsWith('</svg>'));
assert.strictEqual(rLogo.ec, 'H');
assert.strictEqual(mock1.calls[0].ec, 'H');
assert.ok(rLogo.svg.includes('href="data:image/svg+xml'));
assert.ok(rLogo.svg.includes('xlink:href="data:image/svg+xml'));
assert.strictEqual(rLogo.ok, true);

// 6. ISO/IEC 18004 warnings: low contrast, inverted colors, quiet < 4, logo > 26%
const mock2 = createMockQrFactory(61); // version (61-17)/4 = 11 (>10)
const rWarn = Engine.buildQR({
  type: 'url',
  url: 'https://example.com',
  ec: 'M',
  fgMode: 'solid',
  c1: '#777777', // gray
  bgMode: 'solid',
  bg: '#555555', // darker gray -> inverted + low contrast (<3:1)
  quiet: 2,      // < 4
  frame: 'none',
  logoId: 'dang-uy',
  logoScale: 28  // > 26
}, mock2, Presets.PRESET_MAP);

assert.strictEqual(rWarn.ok, false);
assert.ok(rWarn.warns.some(w => w.includes('tương phản thấp')));
assert.ok(rWarn.warns.some(w => w.includes('đảo màu')));
assert.ok(rWarn.warns.some(w => w.includes('Viền an toàn dưới 4 ô')));
assert.ok(rWarn.warns.some(w => w.includes('Logo khá lớn')));
assert.ok(rWarn.warns.some(w => w.includes('Phiên bản 11')));

// 7. Tri-color eyes + Banner frame (top header + bottom label)
const mock3 = createMockQrFactory(25);
const rTriBanner = Engine.buildQR({
  type: 'url',
  url: 'https://example.com',
  ec: 'M',
  fgMode: 'linear',
  c1: '#111111',
  c2: '#c8202f',
  angle: 45,
  eyeColorMode: 'tri',
  eyeC1: '#c8202f',
  eyeC2: '#0f766e',
  eyeC3: '#1d4ed8',
  bgMode: 'linear',
  bg: '#ffffff',
  bg2: '#f1f5f9',
  quiet: 4,
  frame: 'banner',
  fhead: 'ĐIỂM DANH',
  ftext: 'Quét tại đây',
  fcolor: '#c8202f',
  logoId: 'none'
}, mock3, Presets.PRESET_MAP);

assert.ok(rTriBanner.svg.includes('<g fill="#c8202f">'));
assert.ok(rTriBanner.svg.includes('<g fill="#0f766e">'));
assert.ok(rTriBanner.svg.includes('<g fill="#1d4ed8">'));
assert.ok(rTriBanner.svg.includes('ĐIỂM DANH'));
assert.ok(rTriBanner.svg.includes('Quét tại đây'));
assert.ok(rTriBanner.svg.includes('id="bgG"'));

console.log('OK: tất cả test QR Engine đạt');
