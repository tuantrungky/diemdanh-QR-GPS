(function (root) {
  'use strict';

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
    syncHostVisibility();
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
    init: init,
    isHostLoggedIn: isHostLoggedIn,
    syncHostVisibility: syncHostVisibility
  };
})(typeof window !== 'undefined' ? window : globalThis);
