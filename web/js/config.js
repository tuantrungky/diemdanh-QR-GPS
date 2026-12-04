(function (root) {
  'use strict';

  /**
   * Cấu hình mặc định cho toàn bộ frontend (GitHub Pages: https://tuantrungky.github.io/diemdanh-QR-GPS/).
   * Sau khi deploy Apps Script và tạo OAuth Client ID, bạn có thể dán trực tiếp vào DEFAULTS bên dưới
   * hoặc nhập trên giao diện web (sẽ lưu vào localStorage của trình duyệt).
   */
  var DEFAULTS = {
    apiUrl: '',            // VD: 'https://script.google.com/macros/s/AKfycb.../exec'
    googleClientId: '',    // VD: '1234567890-abc.apps.googleusercontent.com'
    exceptionFormUrl: ''   // Link Google Form giải trình (tuỳ chọn)
  };

  var CFG_KEY = 'diemdanh_qr_gps_config_v1';
  var DEV_KEY = 'diemdanh_device_hash_v1';

  function getConfig() {
    var saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(CFG_KEY) || '{}') || {};
    } catch (e) {
      saved = {};
    }
    return {
      apiUrl: (saved.apiUrl || DEFAULTS.apiUrl || '').trim(),
      googleClientId: (saved.googleClientId || DEFAULTS.googleClientId || '').trim(),
      exceptionFormUrl: (saved.exceptionFormUrl || DEFAULTS.exceptionFormUrl || '').trim()
    };
  }

  function saveConfig(patch) {
    var cur = getConfig();
    var next = {
      apiUrl: patch.apiUrl !== undefined ? String(patch.apiUrl).trim() : cur.apiUrl,
      googleClientId: patch.googleClientId !== undefined ? String(patch.googleClientId).trim() : cur.googleClientId,
      exceptionFormUrl: patch.exceptionFormUrl !== undefined ? String(patch.exceptionFormUrl).trim() : cur.exceptionFormUrl
    };
    try {
      localStorage.setItem(CFG_KEY, JSON.stringify(next));
    } catch (e) { /* ignore */ }
    return next;
  }

  function callApi(payload, customApiUrl) {
    var url = (customApiUrl || getConfig().apiUrl || '').trim();
    if (!url) {
      return Promise.reject(new Error('Chưa cấu hình URL Web App Apps Script (…/exec).'));
    }
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }

  function getDeviceHash() {
    try {
      var v = localStorage.getItem(DEV_KEY);
      if (v) return v;
      var buf = new Uint8Array(12);
      if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
        crypto.getRandomValues(buf);
      } else {
        for (var i = 0; i < buf.length; i++) buf[i] = Math.floor(Math.random() * 256);
      }
      v = Array.prototype.map.call(buf, function (b) {
        return ('0' + b.toString(16)).slice(-2);
      }).join('');
      localStorage.setItem(DEV_KEY, v);
      return v;
    } catch (e) {
      return 'no-storage';
    }
  }

  function detectInAppBrowser() {
    var ua = (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : '';
    if (/Zalo/i.test(ua)) return 'Zalo';
    if (/FBAN|FBAV|FB_IAB/i.test(ua)) return 'Facebook';
    if (/Messenger/i.test(ua)) return 'Messenger';
    if (/Line\//i.test(ua)) return 'LINE';
    if (/TikTok/i.test(ua)) return 'TikTok';
    return null;
  }

  root.DiemDanhConfig = {
    DEFAULTS: DEFAULTS,
    getConfig: getConfig,
    saveConfig: saveConfig,
    callApi: callApi,
    getDeviceHash: getDeviceHash,
    detectInAppBrowser: detectInAppBrowser
  };
})(typeof window !== 'undefined' ? window : globalThis);
