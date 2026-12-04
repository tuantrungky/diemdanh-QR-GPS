(function (root) {
  'use strict';

  var BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

  function generateShortId(len) {
    len = len || 6;
    var out = '';
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      var buf = new Uint8Array(len);
      crypto.getRandomValues(buf);
      for (var i = 0; i < len; i++) out += BASE62[buf[i] % BASE62.length];
      return out;
    }
    for (var j = 0; j < len; j++) {
      out += BASE62[Math.floor(Math.random() * BASE62.length)];
    }
    return out;
  }

  function svgUrl(s) {
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(String(s || '').trim());
  }

  function f(n) {
    return +Number(n).toFixed(3);
  }

  function esc(s) {
    return String(s || '').replace(/([\\;,:"])/g, '\\$1');
  }

  function ve(s) {
    return String(s || '').replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
  }

  function xml(s) {
    return String(s || '').replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function normalizeHex(h) {
    var s = String(h || '#000000').trim();
    if (/^#[0-9a-fA-F]{3}$/.test(s)) {
      return '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
    }
    if (/^#[0-9a-fA-F]{6}$/.test(s)) return s;
    return '#000000';
  }

  function lum(h) {
    var hex = normalizeHex(h);
    var c = [1, 3, 5].map(function (i) {
      var v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }

  function ratio(a, b) {
    var x = lum(a), y = lum(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }

  function buildPayload(S) {
    switch (S.type) {
      case 'attendance': {
        var base = String(S.attBaseUrl || '').trim();
        var sid = String(S.attSessionId || '').trim();
        if (!base || !sid) return '';
        var sep = base.indexOf('?') >= 0 ? '&' : '?';
        var url = base + sep + 's=' + encodeURIComponent(sid);
        if (S.attMode === 'rotating' && S.attToken && String(S.attToken).trim()) {
          url += '&t=' + encodeURIComponent(String(S.attToken).trim());
        }
        return url;
      }
      case 'wifi':
        return String(S.ssid || '').trim()
          ? 'WIFI:T:' + S.wenc + ';S:' + esc(S.ssid) + ';' +
            (S.wenc === 'nopass' ? '' : 'P:' + esc(S.wpass) + ';') +
            'H:' + (!!S.whidden) + ';;'
          : '';
      case 'vcard': {
        if (!String(S.vname || '').trim() && !String(S.vtel || '').trim() && !String(S.vmail || '').trim()) return '';
        var L = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:' + ve(S.vname), 'N:' + ve(S.vname) + ';;;;'];
        if (S.vorg) L.push('ORG:' + ve(S.vorg));
        if (S.vtitle) L.push('TITLE:' + ve(S.vtitle));
        if (S.vtel) L.push('TEL:' + String(S.vtel).trim());
        if (S.vmail) L.push('EMAIL:' + String(S.vmail).trim());
        if (S.vurl) L.push('URL:' + String(S.vurl).trim());
        L.push('END:VCARD');
        return L.join('\n');
      }
      case 'mail':
        return String(S.mto || '').trim()
          ? 'mailto:' + String(S.mto).trim() + '?subject=' + encodeURIComponent(S.msub || '') + '&body=' + encodeURIComponent(S.mbody || '')
          : '';
      case 'sms':
        return String(S.stel || '').trim() ? 'SMSTO:' + String(S.stel).trim() + ':' + (S.smsg || '') : '';
      case 'tel':
        return String(S.ptel || '').trim() ? 'tel:' + String(S.ptel).trim() : '';
      default:
        return String(S.url || '').trim();
    }
  }

  function rr(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    if (r <= 0) return 'M' + f(x) + ' ' + f(y) + 'h' + f(w) + 'v' + f(h) + 'h' + f(-w) + 'z';
    var a = 'a' + f(r) + ' ' + f(r) + ' 0 0 1';
    return 'M' + f(x + r) + ' ' + f(y) + 'h' + f(w - 2 * r) + a + ' ' + f(r) + ' ' + f(r) +
      'v' + f(h - 2 * r) + a + ' ' + f(-r) + ' ' + f(r) +
      'h' + f(-(w - 2 * r)) + a + ' ' + f(-r) + ' ' + f(-r) +
      'v' + f(-(h - 2 * r)) + a + ' ' + f(r) + ' ' + f(-r) + 'z';
  }

  function modPath(x, y, dot) {
    switch (dot) {
      case 'dots':
        return rr(x + 0.08, y + 0.08, 0.84, 0.84, 0.42);
      case 'rounded':
        return rr(x + 0.03, y + 0.03, 0.94, 0.94, 0.32);
      case 'classy': {
        var r = 0.45;
        return 'M' + f(x) + ' ' + f(y + r) + 'a' + r + ' ' + r + ' 0 0 1 ' + r + ' ' + (-r) +
          'h' + f(1 - r) + 'v' + f(1 - r) + 'a' + r + ' ' + r + ' 0 0 1 ' + (-r) + ' ' + r +
          'h' + f(-(1 - r)) + 'z';
      }
      case 'diamond': {
        var cx = f(x + 0.5), cy = f(y + 0.5);
        return 'M' + cx + ' ' + f(y + 0.04) + 'L' + f(x + 0.96) + ' ' + cy +
          'L' + cx + ' ' + f(y + 0.96) + 'L' + f(x + 0.04) + ' ' + cy + 'z';
      }
      default:
        return rr(x, y, 1, 1, 0);
    }
  }

  function resolveEyeMode(S) {
    if (S.eyeColorMode === 'same' || S.eyeColorMode === 'single' || S.eyeColorMode === 'tri') {
      return S.eyeColorMode;
    }
    return S.eyeSame === false ? 'single' : 'same';
  }

  function buildQR(S, qrFactory, presetMap) {
    var factory = qrFactory || (typeof qrcode !== 'undefined' ? qrcode : null);
    if (!factory) return { err: 'Chưa tải thư viện tạo mã QR.' };

    if (!presetMap && root.QRStudio && root.QRStudio.Presets) {
      presetMap = root.QRStudio.Presets.PRESET_MAP;
    }
    presetMap = presetMap || {};

    var text = buildPayload(S);
    if (!text) {
      return {
        err: S.type === 'attendance'
          ? 'Nhập URL trang điểm danh và Mã phiên để tạo mã QR.'
          : 'Nhập nội dung để tạo mã QR.'
      };
    }

    var logoUrl = S.logoCustom || (S.logoId && S.logoId !== 'none' && presetMap[S.logoId] ? svgUrl(presetMap[S.logoId].svg) : null);
    var ec = logoUrl ? 'H' : (S.ec || 'M');

    if (typeof factory.stringToBytes === 'function' && typeof TextEncoder !== 'undefined') {
      factory.stringToBytes = function (str) {
        return Array.from(new TextEncoder().encode(str));
      };
    }

    var qr;
    try {
      qr = factory(0, ec);
      qr.addData(text);
      qr.make();
    } catch (e) {
      return {
        err: 'Nội dung quá dài cho mức sửa lỗi này. Hãy rút gọn nội dung hoặc chọn mức sửa lỗi thấp hơn (nếu không dùng logo).'
      };
    }

    var N = qr.getModuleCount();
    var q = Number(S.quiet !== undefined ? S.quiet : 4);
    var T = N + 2 * q;
    var c = T / 2;
    var logoScale = Number(S.logoScale !== undefined ? S.logoScale : 20);
    var D = N * logoScale / 100;
    var P = D / 2 + Math.max(0.7, D * 0.09);

    var inPlate = function (r, k) {
      if (!logoUrl) return false;
      var dx = Math.abs(q + k + 0.5 - c), dy = Math.abs(q + r + 0.5 - c);
      return S.logoShape === 'circle' ? Math.hypot(dx, dy) <= P + 0.35 : Math.max(dx, dy) <= P + 0.35;
    };

    var defs = '';
    var fgMode = S.fgMode || 'solid';
    var c1 = S.c1 || '#111111';
    var c2 = S.c2 || '#c8202f';
    var fg = fgMode === 'solid' ? c1 : 'url(#g)';

    if (fgMode === 'linear') {
      var angle = Number(S.angle !== undefined ? S.angle : 45);
      var a = angle * Math.PI / 180, dx = Math.cos(a) * c, dy = Math.sin(a) * c;
      defs += '<linearGradient id="g" gradientUnits="userSpaceOnUse" x1="' + f(c - dx) + '" y1="' + f(c - dy) +
        '" x2="' + f(c + dx) + '" y2="' + f(c + dy) + '"><stop offset="0" stop-color="' + xml(c1) +
        '"/><stop offset="1" stop-color="' + xml(c2) + '"/></linearGradient>';
    } else if (fgMode === 'radial') {
      defs += '<radialGradient id="g" gradientUnits="userSpaceOnUse" cx="' + f(c) + '" cy="' + f(c) + '" r="' + f(T * 0.72) +
        '"><stop offset="0" stop-color="' + xml(c1) + '"/><stop offset="1" stop-color="' + xml(c2) + '"/></radialGradient>';
    }

    var bgMode = S.bgMode || 'solid';
    var bg1 = S.bg || '#ffffff';
    var bg2 = S.bg2 || '#f3f4f6';
    if (!S.bgClear && bgMode === 'linear') {
      defs += '<linearGradient id="bgG" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="' + f(T) + '" y2="' + f(T) +
        '"><stop offset="0" stop-color="' + xml(bg1) + '"/><stop offset="1" stop-color="' + xml(bg2) + '"/></linearGradient>';
    }

    var body = '';
    var dot = S.dot || 'rounded';
    for (var r = 0; r < N; r++) {
      for (var k = 0; k < N; k++) {
        if (!qr.isDark(r, k)) continue;
        if ((r < 7 && k < 7) || (r < 7 && k >= N - 7) || (r >= N - 7 && k < 7)) continue;
        if (inPlate(r, k)) continue;
        body += modPath(q + k, q + r, dot);
      }
    }

    var EF = { square: [0, 0], rounded: [2, 1.2], circle: [3.5, 2.5] };
    var EB = { square: 0, rounded: 1, circle: 1.5 };
    var ef = EF[S.eyeFrame] || EF.rounded;
    var eb = EB[S.eyeBall] !== undefined ? EB[S.eyeBall] : 1;

    var eyeCoords = [[q, q], [q + N - 7, q], [q, q + N - 7]];
    var eyeColorMode = resolveEyeMode(S);
    var eyeSvg = '';
    if (eyeColorMode === 'tri') {
      var eyeColors = [S.eyeC1 || c1, S.eyeC2 || c2, S.eyeC3 || c1];
      eyeSvg = eyeCoords.map(function (pt, idx) {
        var x = pt[0], y = pt[1];
        return '<g fill="' + xml(eyeColors[idx]) + '"><path fill-rule="evenodd" d="' +
          rr(x, y, 7, 7, ef[0]) + rr(x + 1, y + 1, 5, 5, ef[1]) +
          '"/><path d="' + rr(x + 2, y + 2, 3, 3, eb) + '"/></g>';
      }).join('');
    } else {
      var singleFill = eyeColorMode === 'single' ? (S.eyeColor || c1) : fg;
      var paths = eyeCoords.map(function (pt) {
        var x = pt[0], y = pt[1];
        return '<path fill-rule="evenodd" d="' +
          rr(x, y, 7, 7, ef[0]) + rr(x + 1, y + 1, 5, 5, ef[1]) +
          '"/><path d="' + rr(x + 2, y + 2, 3, 3, eb) + '"/>';
      }).join('');
      eyeSvg = '<g fill="' + xml(singleFill) + '">' + paths + '</g>';
    }

    var plateFill = S.bgClear ? '#ffffff' : bg1;
    var qrBgFill = S.bgClear ? '#ffffff' : (bgMode === 'linear' ? 'url(#bgG)' : bg1);

    var logo = '';
    if (logoUrl) {
      var circ = S.logoShape !== 'rounded';
      defs += circ
        ? '<clipPath id="lc"><circle cx="' + f(c) + '" cy="' + f(c) + '" r="' + f(D / 2) + '"/></clipPath>'
        : '<clipPath id="lc"><path d="' + rr(c - D / 2, c - D / 2, D, D, D * 0.3) + '"/></clipPath>';
      logo = (circ
        ? '<circle cx="' + f(c) + '" cy="' + f(c) + '" r="' + f(P) + '" fill="' + xml(plateFill) + '"/>'
        : '<path d="' + rr(c - P, c - P, 2 * P, 2 * P, P * 0.36) + '" fill="' + xml(plateFill) + '"/>') +
        '<image href="' + xml(logoUrl) + '" xlink:href="' + xml(logoUrl) + '" x="' + f(c - D / 2) + '" y="' + f(c - D / 2) +
        '" width="' + f(D) + '" height="' + f(D) + '" preserveAspectRatio="xMidYMid slice" clip-path="url(#lc)"/>';
    }

    var frame = S.frame || 'none';
    var hasBottom = frame === 'label' || frame === 'banner';
    var hasTop = frame === 'banner';
    var fp = hasBottom ? T * 0.06 : 0;
    var topBand = hasTop ? T * 0.14 : 0;
    var botBand = hasBottom ? T * 0.17 : 0;
    var W = T + 2 * fp;
    var H = (hasBottom ? fp : 0) + topBand + T + botBand;
    var bgRx = hasBottom ? T * 0.045 : T * Number(S.radius || 0) / 100;
    var fcolor = S.fcolor || '#c8202f';
    var fontStack = "'Be Vietnam Pro',system-ui,-apple-system,'Segoe UI',Arial,sans-serif";
    var frameTextFill = lum(fcolor) > 0.5 ? '#111111' : '#ffffff';

    var out = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1024" height="' +
      Math.round(1024 * H / W) + '" viewBox="0 0 ' + f(W) + ' ' + f(H) + '"><defs>' + defs + '</defs>';

    if (hasBottom) {
      out += '<rect width="' + f(W) + '" height="' + f(H) + '" rx="' + f(T * 0.07) + '" fill="' + xml(fcolor) + '"/>';
    }

    var qrY = hasBottom ? (hasTop ? topBand : fp) : 0;
    out += '<g transform="translate(' + f(fp) + ' ' + f(qrY) + ')">';
    if (hasBottom || !S.bgClear) {
      out += '<rect width="' + f(T) + '" height="' + f(T) + '" rx="' + f(bgRx) + '" fill="' + xml(qrBgFill) + '"/>';
    }
    out += '<path d="' + body + '" fill="' + xml(fg) + '"/>' + eyeSvg + logo + '</g>';

    if (hasTop && String(S.fhead || '').trim()) {
      var headTxt = String(S.fhead).trim();
      var hfs = Math.min(topBand * 0.48, W * 0.88 / (headTxt.length * 0.62));
      out += '<text x="' + f(W / 2) + '" y="' + f(topBand / 2) +
        '" text-anchor="middle" dominant-baseline="central" font-family="' + fontStack +
        '" font-weight="700" font-size="' + f(hfs) + '" fill="' + frameTextFill + '">' + xml(headTxt) + '</text>';
    }

    if (hasBottom && String(S.ftext || '').trim()) {
      var botTxt = String(S.ftext).trim();
      var fs = Math.min(botBand * 0.46, W * 0.88 / (botTxt.length * 0.62));
      out += '<text x="' + f(W / 2) + '" y="' + f(qrY + T + botBand / 2) +
        '" text-anchor="middle" dominant-baseline="central" font-family="' + fontStack +
        '" font-weight="700" font-size="' + f(fs) + '" fill="' + frameTextFill + '">' + xml(botTxt) + '</text>';
    }
    out += '</svg>';

    var warns = [];
    var bases = S.bgClear ? ['#ffffff'] : (bgMode === 'linear' ? [bg1, bg2] : [bg1]);
    var fgs = [c1];
    if (fgMode !== 'solid') fgs.push(c2);
    if (eyeColorMode === 'single') fgs.push(S.eyeColor || c1);
    else if (eyeColorMode === 'tri') fgs.push(S.eyeC1 || c1, S.eyeC2 || c2, S.eyeC3 || c1);

    var worst = Infinity;
    var inverted = false;
    for (var fi = 0; fi < fgs.length; fi++) {
      for (var bi = 0; bi < bases.length; bi++) {
        var rVal = ratio(fgs[fi], bases[bi]);
        if (rVal < worst) worst = rVal;
        if (lum(fgs[fi]) > lum(bases[bi])) inverted = true;
      }
    }

    if (worst < 3) warns.push('Độ tương phản thấp (' + worst.toFixed(1) + ':1) — mã có thể khó quét. Nên chọn màu đậm hơn.');
    if (inverted) warns.push('Mã sáng hơn nền (đảo màu) — nhiều máy quét cũ không đọc được.');
    if (S.bgClear) warns.push('Nền trong suốt: hãy đặt mã lên nền sáng, đồng màu.');
    if (logoUrl && logoScale > 26) warns.push('Logo khá lớn — hãy bấm Quét thử trước khi in.');
    if (q < 4) warns.push('Viền an toàn dưới 4 ô có thể làm một số máy quét đọc chậm (chuẩn ISO tối thiểu 4 ô).');

    var version = Math.round((N - 17) / 4);
    if (version > 10) warns.push('Phiên bản ' + version + ' khá dày (' + N + '×' + N + ' ô) — nên in kích thước lớn hơn 3×3 cm.');

    if (!warns.length) warns.push('Đã kiểm tra tương phản, viền an toàn và kích thước logo — mã đạt chuẩn để quét.');

    return {
      svg: out,
      w: W,
      h: H,
      text: text,
      version: version,
      modules: N,
      ec: ec,
      warns: warns,
      ok: warns.length === 1 && warns[0].indexOf('Đã kiểm tra') === 0,
      meta: 'Phiên bản ' + version + ' · ' + N + '×' + N + ' ô · sửa lỗi ' + ec + (logoUrl ? ' (tự động vì có logo)' : '')
    };
  }

  var api = {
    generateShortId: generateShortId,
    svgUrl: svgUrl,
    lum: lum,
    ratio: ratio,
    xml: xml,
    rr: rr,
    buildPayload: buildPayload,
    buildQR: buildQR
  };

  root.QRStudio = root.QRStudio || {};
  root.QRStudio.Engine = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
