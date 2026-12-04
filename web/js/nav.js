(function (root) {
  'use strict';

  var PALETTE_KEY = 'diemdanh_ui_palette_v1';
  var MODE_KEY = 'diemdanh_ui_mode_v1';

  var UI_PALETTES = [
    { id: 'default', name: 'Đỏ mặc định', swatch: '#c8202f' },
    { id: 'mocha-2025', name: 'Cà phê 2025', swatch: '#6f4e37' },
    { id: 'teal-2026', name: 'Ngọc lam 2026', swatch: '#0d5c63' },
    { id: 'dusk-2026', name: 'Tím hoàng hôn 2026', swatch: '#5b2c6f' },
    { id: 'blue-2027', name: 'Lam rực rỡ 2027', swatch: '#1b499b' },
    { id: 'clay-2027', name: 'Đất nung 2027', swatch: '#a04028' },
    { id: 'jade-2027', name: 'Ngọc bích 2027', swatch: '#046c4e' }
  ];

  function getSavedPalette() {
    try { return localStorage.getItem(PALETTE_KEY) || 'default'; } catch (e) { return 'default'; }
  }

  function getSavedMode() {
    try { return localStorage.getItem(MODE_KEY) || 'auto'; } catch (e) { return 'auto'; }
  }

  function applyTheme(paletteId, mode) {
    if (typeof document === 'undefined') return;
    var rootEl = document.documentElement;
    var p = paletteId || getSavedPalette();
    var m = mode || getSavedMode();

    if (p && p !== 'default') rootEl.setAttribute('data-palette', p);
    else rootEl.removeAttribute('data-palette');

    if (m === 'light' || m === 'dark') rootEl.setAttribute('data-theme', m);
    else rootEl.removeAttribute('data-theme');

    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      var found = UI_PALETTES.find(function (x) { return x.id === p; });
      meta.setAttribute('content', found ? found.swatch : '#c8202f');
    }
  }

  // Áp dụng ngay lập tức khi tải script để tránh nháy giao diện
  applyTheme();

  function mountThemeSwitcher() {
    var hdrWrap = document.querySelector('header .wrap');
    if (!hdrWrap || document.getElementById('uiThemeWrap')) return;

    var wrap = document.createElement('div');
    wrap.id = 'uiThemeWrap';
    wrap.className = 'theme-wrap';
    wrap.innerHTML =
      '<button type="button" class="btn sm theme-btn" id="uiThemeBtn" aria-expanded="false" aria-label="Đổi giao diện màu">' +
        '<span class="theme-dot"></span><span class="theme-btn-lbl">Giao diện</span>' +
      '</button>' +
      '<div class="theme-pop" id="uiThemePop" hidden>' +
        '<div>' +
          '<div class="lbl" style="margin-bottom:6px">Chế độ hiển thị</div>' +
          '<div class="seg" id="uiModeSeg">' +
            '<button type="button" data-m="auto">Tự động</button>' +
            '<button type="button" data-m="light">Sáng</button>' +
            '<button type="button" data-m="dark">Tối</button>' +
          '</div>' +
        '</div>' +
        '<div>' +
          '<div class="lbl" style="margin-bottom:6px">Bảng màu ứng dụng</div>' +
          '<div class="theme-grid" id="uiPaletteGrid"></div>' +
        '</div>' +
      '</div>';

    var scanBtn = hdrWrap.querySelector('.btn-scan-qr, #btnScanQrTop');
    if (scanBtn) hdrWrap.insertBefore(wrap, scanBtn);
    else hdrWrap.appendChild(wrap);

    var btn = wrap.querySelector('#uiThemeBtn');
    var pop = wrap.querySelector('#uiThemePop');
    var modeSeg = wrap.querySelector('#uiModeSeg');
    var palGrid = wrap.querySelector('#uiPaletteGrid');

    function renderPopState() {
      var curMode = getSavedMode();
      var curPal = getSavedPalette();
      var modeBtns = modeSeg.querySelectorAll('button');
      for (var i = 0; i < modeBtns.length; i++) {
        modeBtns[i].classList.toggle('on', modeBtns[i].getAttribute('data-m') === curMode);
      }
      palGrid.innerHTML = UI_PALETTES.map(function (p) {
        return '<button type="button" class="theme-opt' + (p.id === curPal ? ' on' : '') + '" data-p="' + p.id + '">' +
          '<span class="theme-opt-sw" style="background:' + p.swatch + '"></span><span>' + p.name + '</span></button>';
      }).join('');
    }

    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var willOpen = pop.hidden;
      if (willOpen) renderPopState();
      pop.hidden = !willOpen;
      btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    });

    modeSeg.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-m]');
      if (!b) return;
      var m = b.getAttribute('data-m');
      try { localStorage.setItem(MODE_KEY, m); } catch (err) {}
      applyTheme(null, m);
      renderPopState();
    });

    palGrid.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-p]');
      if (!b) return;
      var p = b.getAttribute('data-p');
      try { localStorage.setItem(PALETTE_KEY, p); } catch (err) {}
      applyTheme(p, null);
      renderPopState();
    });

    document.addEventListener('click', function (e) {
      if (!pop.hidden && !wrap.contains(e.target)) {
        pop.hidden = true;
        btn.setAttribute('aria-expanded', 'false');
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !pop.hidden) {
        pop.hidden = true;
        btn.setAttribute('aria-expanded', 'false');
      }
    });
  }

  function isHostLoggedIn() {
    try {
      var tok = localStorage.getItem('diemdanh_host_auth_v1') || '';
      var parts = tok.split('|');
      if (parts.length !== 3) return false;
      var expMs = Number(parts[1]);
      return isFinite(expMs) && expMs > Date.now();
    } catch (e) {
      return false;
    }
  }

  function syncHostVisibility() {
    var logged = isHostLoggedIn();
    var els = document.querySelectorAll('[data-host-only]');
    for (var i = 0; i < els.length; i++) {
      els[i].hidden = !logged;
    }
  }

  function init(activeKey, fallbackBackUrl) {
    applyTheme();
    syncHostVisibility();
    mountThemeSwitcher();

    var links = document.querySelectorAll('[data-nav]');
    for (var i = 0; i < links.length; i++) {
      var el = links[i];
      el.classList.toggle('on', el.getAttribute('data-nav') === activeKey);
    }

    var backBtns = document.querySelectorAll('.btn-back');
    for (var j = 0; j < backBtns.length; j++) {
      backBtns[j].addEventListener('click', function (e) {
        e.preventDefault();
        var ref = document.referrer || '';
        var sameOrigin = false;
        try {
          sameOrigin = ref && (new URL(ref).origin === location.origin) && (new URL(ref).href !== location.href);
        } catch (err) {
          sameOrigin = false;
        }
        if (sameOrigin && window.history.length > 1) {
          window.history.back();
        } else {
          window.location.href = fallbackBackUrl || 'index.html';
        }
      });
    }
    var scanBtns = document.querySelectorAll('.btn-scan-qr');
    for (var k = 0; k < scanBtns.length; k++) {
      scanBtns[k].addEventListener('click', function () {
        if (root.DiemDanhScanner) {
          root.DiemDanhScanner.open(function (rawText) {
            root.DiemDanhScanner.handleAttendanceQr(rawText);
          });
        }
      });
    }
  }

  root.DiemDanhNav = {
    UI_PALETTES: UI_PALETTES,
    init: init,
    applyTheme: applyTheme,
    isHostLoggedIn: isHostLoggedIn,
    syncHostVisibility: syncHostVisibility
  };
})(typeof window !== 'undefined' ? window : globalThis);
