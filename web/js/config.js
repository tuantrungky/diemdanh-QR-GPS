(function (root) {
  'use strict';

  /**
   * Cấu hình mặc định.
   * Khi triển khai bằng GitHub Actions, API_URL được tự động bơm từ GitHub Secrets vào lúc build
   * nên file nguồn trên GitHub vẫn sạch hoàn toàn.
   * googleClientId và exceptionFormUrl sẽ được tự động tải từ Apps Script qua getPublicConfig.
   */
  var DEFAULTS = {
    apiUrl: '',
    googleClientId: '',
    exceptionFormUrl: ''
  };

  var CFG_KEY = 'diemdanh_qr_gps_config_v1';
  var REMOTE_KEY = 'diemdanh_remote_cfg_v1';
  var DEV_KEY = 'diemdanh_device_hash_v1';

  function readJsonStorage(storage, key) {
    try {
      return JSON.parse(storage.getItem(key) || '{}') || {};
    } catch (e) {
      return {};
    }
  }

  function getConfig() {
    var saved = typeof localStorage !== 'undefined' ? readJsonStorage(localStorage, CFG_KEY) : {};
    var remote = typeof sessionStorage !== 'undefined' ? readJsonStorage(sessionStorage, REMOTE_KEY) : {};
    return {
      apiUrl: (saved.apiUrl || DEFAULTS.apiUrl || '').trim(),
      googleClientId: (saved.googleClientId || remote.googleClientId || DEFAULTS.googleClientId || '').trim(),
      exceptionFormUrl: (saved.exceptionFormUrl || remote.exceptionFormUrl || DEFAULTS.exceptionFormUrl || '').trim()
    };
  }

  function saveConfig(patch) {
    var cur = typeof localStorage !== 'undefined' ? readJsonStorage(localStorage, CFG_KEY) : {};
    var next = {
      apiUrl: patch.apiUrl !== undefined ? String(patch.apiUrl).trim() : (cur.apiUrl || ''),
      googleClientId: patch.googleClientId !== undefined ? String(patch.googleClientId).trim() : (cur.googleClientId || ''),
      exceptionFormUrl: patch.exceptionFormUrl !== undefined ? String(patch.exceptionFormUrl).trim() : (cur.exceptionFormUrl || '')
    };
    try {
      localStorage.setItem(CFG_KEY, JSON.stringify(next));
    } catch (e) { /* ignore */ }
    return getConfig();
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

  function loadRemoteConfig() {
    var cfg = getConfig();
    if (!cfg.apiUrl) return Promise.resolve(cfg);
    if (cfg.googleClientId) return Promise.resolve(cfg);

    return callApi({ action: 'getPublicConfig' }, cfg.apiUrl).then(function (res) {
      if (res && res.ok) {
        try {
          sessionStorage.setItem(REMOTE_KEY, JSON.stringify({
            googleClientId: res.googleClientId || '',
            exceptionFormUrl: res.exceptionFormUrl || ''
          }));
        } catch (e) { /* ignore */ }
      }
      return getConfig();
    }).catch(function () {
      return getConfig();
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
    loadRemoteConfig: loadRemoteConfig,
    getDeviceHash: getDeviceHash,
    detectInAppBrowser: detectInAppBrowser
  };
})(typeof window !== 'undefined' ? window : globalThis);
