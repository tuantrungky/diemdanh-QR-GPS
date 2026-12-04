(function (root) {
  'use strict';

  var Presets = root.QRStudio.Presets;
  var Engine = root.QRStudio.Engine;
  var Verify = root.QRStudio.Verify;
  var Export = root.QRStudio.Export;

  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  function defaultBaseUrl() {
    try {
      if (location.protocol === 'http:' || location.protocol === 'https:') {
        return new URL('checkin.html', location.href).href;
      }
    } catch (e) { /* fallback */ }
    return 'https://example.github.io/diemdanh/checkin.html';
  }

  function loadStoredBaseUrl() {
    try {
      return localStorage.getItem('qr_studio_base_url_v1') || defaultBaseUrl();
    } catch (e) {
      return defaultBaseUrl();
    }
  }

  function saveStoredBaseUrl(url) {
    try {
      localStorage.setItem('qr_studio_base_url_v1', url);
    } catch (e) { /* ignore */ }
  }

  var S = {
    tab: 'content',
    type: 'attendance',
    // Attendance fields
    attBaseUrl: loadStoredBaseUrl(),
    attSessionId: Engine.generateShortId(6),
    attMode: 'rotating',
    attRotateSec: '30',
    attTitle: 'Buổi học / Cuộc họp',
    attLoc: '',
    attPin: '',
    attToken: 'DEMO01',
    // Legacy types
    url: 'https://drive.google.com/drive/folders/1Aw5dIaQGF49cLSfuZnBQ8zhAVIHIt-h-',
    ssid: '', wpass: '', wenc: 'WPA', whidden: false,
    vname: '', vorg: '', vtitle: '', vtel: '', vmail: '', vurl: '',
    mto: '', msub: '', mbody: '', stel: '', smsg: '', ptel: '',
    // Style
    ec: 'M',
    dot: 'rounded',
    eyeFrame: 'rounded',
    eyeBall: 'rounded',
    fgMode: 'solid',
    c1: '#111111',
    c2: '#c8202f',
    angle: 45,
    eyeColorMode: 'same',
    eyeColor: '#111111',
    eyeC1: '#c8202f',
    eyeC2: '#0f766e',
    eyeC3: '#1d4ed8',
    bgMode: 'solid',
    bg: '#ffffff',
    bg2: '#f1f5f9',
    bgClear: false,
    quiet: 4,
    radius: 0,
    frame: 'none',
    fhead: 'ĐIỂM DANH',
    ftext: 'Quét để điểm danh',
    fcolor: '#c8202f',
    logoGroup: 'org',
    logoId: 'dang-uy',
    logoCustom: null,
    logoScale: 20,
    logoShape: 'circle',
    px: '1024',
    // Poster modal state
    posterSize: 'a4',
    posterIncludePin: false
  };

  var cur = null;
  var raf = 0;
  var toastTimer = 0;
  var lastScanText = '';

  function toast(m) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = m;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }

  function setScanStatus(kind, msg) {
    var box = $('#scanBox');
    if (!box) return;
    box.className = 'scan-box' + (kind ? ' scan-' + kind : '');
    $('#scanMsg').textContent = msg;
  }

  function runScanVerify() {
    if (!cur) return;
    setScanStatus('wait', 'Đang quét thử mã QR…');
    Verify.verifyQrSvg(cur.svg, cur.text, cur.w, cur.h).then(function (res) {
      setScanStatus(res.ok ? 'ok' : 'fail', res.message);
    }).catch(function () {
      setScanStatus('fail', 'Không thể dựng ảnh quét thử.');
    });
  }

  function render() {
    var r = Engine.buildQR(S, typeof qrcode !== 'undefined' ? qrcode : null, Presets.PRESET_MAP);
    cur = r.svg ? r : null;
    var img = $('#img'), err = $('#err');
    img.hidden = !cur;
    err.hidden = !!cur;
    if (cur) {
      img.src = Engine.svgUrl(cur.svg);
      Presets.PresetStore.saveActiveStyle(S);
      if (cur.text !== lastScanText) {
        lastScanText = cur.text;
        setScanStatus('', 'Bấm "Quét thử" để kiểm tra khả năng đọc mã.');
      }
    } else {
      err.textContent = r.err;
      setScanStatus('', 'Chưa có mã QR để kiểm tra.');
    }
    $('#stage').classList.toggle('ck', !!cur && S.bgClear && S.frame === 'none');
    $('#meta').textContent = cur ? cur.meta : '';
    $('#warns').innerHTML = cur ? cur.warns.map(function (w) {
      return '<li' + (cur.ok ? ' class="ok"' : '') + '>' + Engine.xml(w) + '</li>';
    }).join('') : '';
    $('#dlPng').disabled = $('#dlSvg').disabled = $('#copy').disabled = $('#btnVerify').disabled = $('#btnPoster').disabled = !cur;

    var urlPrev = $('#attUrlPreview');
    if (urlPrev) {
      urlPrev.textContent = S.type === 'attendance' ? (Engine.buildPayload(S) || '—') : '';
    }
  }

  function sync() {
    $$('[data-show]').forEach(function (el) {
      var m = el.dataset.show.match(/^(\w+)(!?=)(.*)$/);
      if (!m) return;
      var v = String(S[m[1]]);
      el.hidden = m[2] === '=' ? v !== m[3] : v === m[3];
    });
    $$('.seg').forEach(function (sg) {
      var k = sg.dataset.k;
      $$( '.seg[data-k="' + k + '"] > button' ).forEach(function (b) {
        b.classList.toggle('on', String(S[k]) === b.dataset.v);
      });
    });
    $$('input[data-k],textarea[data-k],select[data-k]').forEach(function (el) {
      var v = S[el.dataset.k];
      if (el.type === 'checkbox') el.checked = !!v;
      else if (el.value !== String(v)) el.value = v;
    });
    $$('[data-out]').forEach(function (o) {
      o.textContent = S[o.dataset.out] + (o.dataset.u || '');
    });
    var hasLogo = !!(S.logoCustom || (S.logoId && S.logoId !== 'none'));
    $$('.seg[data-k="ec"] button').forEach(function (b) { b.disabled = hasLogo; });
    $('#ecHint').textContent = hasLogo
      ? 'Đang dùng logo nên mã tự động chuyển sang mức H (30%) để quét chắc chắn.'
      : 'Mức thấp cho mã thưa, dễ quét hơn. Mức cao chịu được trầy xước hoặc logo che.';

    // Mode comparison highlight
    var boxStatic = $('#modeBoxStatic');
    var boxRot = $('#modeBoxRotating');
    if (boxStatic && boxRot) {
      boxStatic.classList.toggle('active', S.attMode === 'static');
      boxRot.classList.toggle('active', S.attMode === 'rotating');
    }

    // Update display link
    var openDisp = $('#openDisplay');
    if (openDisp) {
      var params = new URLSearchParams({
        s: S.attSessionId || 'DEMO',
        sec: S.attRotateSec || '30',
        title: S.attTitle || 'Điểm danh',
        loc: S.attLoc || '',
        base: S.attBaseUrl || defaultBaseUrl()
      });
      openDisp.href = 'display.html?' + params.toString();
    }
  }

  function ui() {
    sync();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(render);
  }

  function renderLogoGrid() {
    var g = $('#grid');
    if (!g) return;
    g.innerHTML = '';
    Presets.ICON_PRESETS.filter(function (p) { return p.group === S.logoGroup; }).forEach(function (p) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'lg' + (!S.logoCustom && S.logoId === p.id ? ' on' : '');
      b.innerHTML = '<img alt="" src="' + Engine.svgUrl(p.svg) + '"><span>' + Engine.xml(p.name) + '</span>';
      b.onclick = function () {
        S.logoId = p.id;
        S.logoCustom = null;
        $('#file').value = '';
        $('#fname').hidden = true;
        renderLogoGrid();
        ui();
      };
      g.append(b);
    });
  }

  function renderSavedPresets() {
    var box = $('#savedPresets');
    if (!box) return;
    var items = Presets.PresetStore.list();
    if (!items.length) {
      box.innerHTML = '<span class="hint" style="margin:0">Chưa có bộ mẫu đã lưu. Bấm "Lưu bộ mẫu hiện tại" để lưu phong cách thương hiệu.</span>';
      return;
    }
    box.innerHTML = '';
    items.forEach(function (it) {
      var chip = document.createElement('div');
      chip.className = 'preset-chip';
      var applyBtn = document.createElement('button');
      applyBtn.type = 'button';
      applyBtn.textContent = it.name;
      applyBtn.title = 'Áp dụng bộ mẫu này';
      applyBtn.onclick = function () {
        Object.assign(S, it.style);
        renderLogoGrid();
        ui();
        toast('Đã áp dụng bộ mẫu "' + it.name + '".');
      };
      var delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'del';
      delBtn.textContent = '×';
      delBtn.title = 'Xóa bộ mẫu';
      delBtn.onclick = function () {
        Presets.PresetStore.remove(it.id);
        renderSavedPresets();
        toast('Đã xóa bộ mẫu.');
      };
      chip.append(applyBtn, delBtn);
      box.append(chip);
    });
  }

  function posterOptions() {
    return {
      svg: cur ? cur.svg : '',
      qrW: cur ? cur.w : 1,
      qrH: cur ? cur.h : 1,
      size: S.posterSize || 'a4',
      accent: S.fcolor || S.c1 || '#c8202f',
      title: S.type === 'attendance' ? (S.attTitle || 'PHIÊN ĐIỂM DANH') : (S.ftext || 'QUÉT MÃ QR'),
      subtitle: S.type === 'attendance' ? (S.attLoc || '') : '',
      pin: (S.type === 'attendance' && S.attMode === 'static' && S.posterIncludePin && S.attPin) ? S.attPin : '',
      sessionId: S.type === 'attendance' ? S.attSessionId : S.type
    };
  }

  function refreshPosterPreview() {
    if (!cur) return;
    var img = $('#posterImg');
    if (!img) return;
    Export.renderPosterCanvas(posterOptions()).then(function (cv) {
      img.src = cv.toDataURL('image/png');
    }).catch(function () {
      toast('Không tạo được bản xem trước poster.');
    });
  }

  function initThemes() {
    var el = $('#themes');
    if (!el) return;
    el.innerHTML = Presets.THEMES.map(function (t, i) {
      var bg = t[1] === 'solid'
        ? t[2]
        : (t[1] === 'radial' ? 'radial-gradient(circle,' + t[2] + ',' + t[3] + ')' : 'linear-gradient(135deg,' + t[2] + ',' + t[3] + ')');
      return '<button type="button" class="theme" data-i="' + i + '" title="' + Engine.xml(t[0]) +
        '" aria-label="' + Engine.xml(t[0]) + '" style="background:' + bg + '"></button>';
    }).join('');
    el.onclick = function (e) {
      var b = e.target.closest('.theme');
      if (!b) return;
      var th = Presets.THEMES[b.dataset.i];
      Object.assign(S, {
        fgMode: th[1],
        c1: th[2],
        c2: th[3],
        eyeColorMode: 'same',
        eyeColor: th[2],
        fcolor: th[2]
      });
      ui();
    };
  }

  function bindEvents() {
    document.addEventListener('input', function (e) {
      var t = e.target, k = t.dataset && t.dataset.k;
      if (!k) return;
      S[k] = t.type === 'checkbox' ? t.checked : (t.type === 'range' ? +t.value : t.value);
      if (k === 'attBaseUrl') saveStoredBaseUrl(S.attBaseUrl);
      ui();
      if (k === 'posterIncludePin' && !$('#posterModal').hidden) refreshPosterPreview();
    });

    document.addEventListener('click', function (e) {
      var b = e.target.closest('.seg > button');
      if (!b || b.disabled) return;
      var k = b.parentElement.dataset.k;
      S[k] = b.dataset.v;
      if (k === 'logoGroup') renderLogoGrid();
      ui();
      if (k === 'posterSize' && !$('#posterModal').hidden) refreshPosterPreview();
    });

    $('#genSessionId').onclick = function () {
      S.attSessionId = Engine.generateShortId(6);
      ui();
      toast('Đã tạo mã phiên mới: ' + S.attSessionId);
    };

    $('#genPin').onclick = function () {
      S.attPin = String(Math.floor(1000 + Math.random() * 9000));
      ui();
    };

    $('#noLogo').onclick = function () {
      S.logoId = 'none';
      S.logoCustom = null;
      $('#file').value = '';
      $('#fname').hidden = true;
      renderLogoGrid();
      ui();
    };

    $('#file').onchange = function (e) {
      var file = e.target.files[0];
      if (!file) return;
      var r = new FileReader();
      r.onload = function () {
        var im = new Image();
        im.onload = function () {
          var w = im.naturalWidth || 512, h = im.naturalHeight || 512, m = Math.min(w, h);
          var cv = document.createElement('canvas');
          cv.width = cv.height = 512;
          cv.getContext('2d').drawImage(im, (w - m) / 2, (h - m) / 2, m, m, 0, 0, 512, 512);
          S.logoCustom = cv.toDataURL('image/png');
          $('#fname').textContent = 'Đang dùng ảnh: ' + file.name;
          $('#fname').hidden = false;
          renderLogoGrid();
          ui();
          toast('Đã chèn ảnh vào giữa mã QR.');
        };
        im.onerror = function () { toast('Không đọc được ảnh này. Hãy chọn PNG, JPG hoặc SVG hợp lệ.'); };
        im.src = r.result;
      };
      r.readAsDataURL(file);
    };

    $('#btnVerify').onclick = runScanVerify;

    $('#dlPng').onclick = function () {
      Export.svgToPngBlob(cur.svg, cur.w, cur.h, +S.px).then(function (blob) {
        Export.downloadBlob(blob, 'qr-' + S.type + '-' + S.px + 'px.png');
        toast('Đã tải PNG ' + S.px + 'px.');
      }).catch(function () {
        toast('Không xuất được PNG. Hãy thử kích thước nhỏ hơn.');
      });
    };

    $('#dlSvg').onclick = function () {
      Export.downloadBlob(new Blob([cur.svg], { type: 'image/svg+xml' }), 'qr-' + S.type + '.svg');
      toast('Đã tải SVG vector.');
    };

    $('#copy').onclick = function () {
      if (!navigator.clipboard || !window.ClipboardItem) {
        toast('Trình duyệt chưa hỗ trợ sao chép ảnh. Hãy dùng nút Tải PNG.');
        return;
      }
      Export.svgToPngBlob(cur.svg, cur.w, cur.h, 1024).then(function (blob) {
        return navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      }).then(function () {
        toast('Đã sao chép ảnh mã QR.');
      }).catch(function () {
        toast('Không sao chép được. Hãy dùng nút Tải PNG.');
      });
    };

    // Save / Export / Import brand presets
    $('#btnSavePreset').onclick = function () {
      var name = prompt('Đặt tên cho bộ mẫu (ví dụ: Đảng ủy Đỏ, Lớp K15):', 'Mẫu ' + (Presets.PresetStore.list().length + 1));
      if (!name || !name.trim()) return;
      Presets.PresetStore.save(name.trim(), S);
      renderSavedPresets();
      toast('Đã lưu bộ mẫu "' + name.trim() + '".');
    };

    $('#btnExportPresets').onclick = function () {
      var json = Presets.PresetStore.exportJson();
      Export.downloadBlob(new Blob([json], { type: 'application/json' }), 'qr-studio-presets.json');
      toast('Đã xuất file JSON bộ mẫu.');
    };

    $('#importPresetsFile').onchange = function (e) {
      var file = e.target.files[0];
      if (!file) return;
      var r = new FileReader();
      r.onload = function () {
        try {
          var n = Presets.PresetStore.importJson(r.result);
          renderSavedPresets();
          toast('Đã nhập ' + n + ' bộ mẫu.');
        } catch (err) {
          toast('File JSON bộ mẫu không hợp lệ.');
        }
        e.target.value = '';
      };
      r.readAsText(file);
    };

    // Poster modal
    $('#btnPoster').onclick = function () {
      if (!cur) return;
      $('#posterModal').hidden = false;
      refreshPosterPreview();
    };
    $('#closePoster').onclick = function () { $('#posterModal').hidden = true; };
    $('#posterModal').onclick = function (e) {
      if (e.target === $('#posterModal')) $('#posterModal').hidden = true;
    };
    $('#btnPosterPdf').onclick = function () {
      Export.exportPosterPdf(posterOptions()).then(function () {
        toast('Đã xuất PDF Poster.');
      }).catch(function (err) {
        toast(err.message === 'NO_JSPDF'
          ? 'Chưa tải được thư viện jsPDF (cần Internet). Hãy dùng nút In trực tiếp.'
          : 'Không xuất được PDF.');
      });
    };
    $('#btnPosterPrint').onclick = function () {
      Export.printPoster(posterOptions()).catch(function () {
        toast('Trình duyệt đã chặn cửa sổ in. Hãy cho phép popup.');
      });
    };
  }

  function applyQueryParams() {
    try {
      var p = new URLSearchParams(location.search);
      if (!p.get('s')) return;
      S.type = 'attendance';
      S.attSessionId = p.get('s');
      if (p.get('title')) S.attTitle = p.get('title');
      if (p.get('loc')) S.attLoc = p.get('loc');
      if (p.get('mode') === 'static' || p.get('mode') === 'rotating') S.attMode = p.get('mode');
      if (p.get('sec')) S.attRotateSec = p.get('sec');
      if (p.get('base')) S.attBaseUrl = p.get('base');
    } catch (e) { /* ignore */ }
  }

  function init() {
    if (window.DiemDanhNav) window.DiemDanhNav.init('studio', 'index.html');
    applyQueryParams();
    initThemes();
    renderLogoGrid();
    renderSavedPresets();
    bindEvents();
    ui();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
