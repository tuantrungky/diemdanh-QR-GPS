(function () {
  'use strict';

  var C = window.DiemDanhConfig;
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  if (window.DiemDanhNav) window.DiemDanhNav.init('host', 'index.html');

  var HOST_AUTH_KEY = 'diemdanh_host_auth_v1';

  var state = {
    idToken: '',
    hostToken: '',
    host: null,
    sessions: [],
    groups: [],
    editingGroupId: '',
    editingSessionId: '',
    formDirty: false,
    _hashHandled: false,
    currentReport: null,
    currentAnalytics: null,
    map: null,
    marker: null,
    circle: null,
    hostLiveCoords: null
  };

  function saveHostAuth(tok) {
    if (!tok) return;
    state.hostToken = tok;
    try { localStorage.setItem(HOST_AUTH_KEY, tok); } catch (e) {}
    if (window.DiemDanhNav) window.DiemDanhNav.syncHostVisibility();
  }

  function loadHostAuth() {
    try { return localStorage.getItem(HOST_AUTH_KEY) || ''; } catch (e) { return ''; }
  }

  function clearHostAuth() {
    state.idToken = '';
    state.hostToken = '';
    try { localStorage.removeItem(HOST_AUTH_KEY); } catch (e) {}
    if (window.DiemDanhNav) window.DiemDanhNav.syncHostVisibility();
  }

  function authFields() {
    return { idToken: state.idToken, hostToken: state.hostToken };
  }

  function hostApi(payload, opts) {
    return C.callApi(Object.assign({}, authFields(), payload), null, opts);
  }

  function toast(m) {
    var t = $('#toast');
    t.textContent = m;
    t.classList.add('show');
    setTimeout(function () { t.classList.remove('show'); }, 2800);
  }

  function esc(s) {
    return String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function haversine(lat1, lng1, lat2, lng2) {
    var R = 6371000, rad = Math.PI / 180;
    var dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(a));
  }

  function switchTab(name, force) {
    if (!force && !$('#tabCreate').hidden && name !== 'create' && state.formDirty) {
      showConfirmModal(
        'Thay đổi chưa được lưu',
        'Biểu mẫu tạo/chỉnh sửa phiên đang có thay đổi chưa lưu. Bạn có chắc muốn chuyển tab và bỏ các thay đổi này?',
        function () {
          state.formDirty = false;
          switchTab(name, true);
        }
      );
      return;
    }
    $$('[data-htab] button').forEach(function (b) {
      b.classList.toggle('on', b.dataset.v === name);
    });
    $('#tabCreate').hidden = name !== 'create';
    $('#tabList').hidden = name !== 'list';
    $('#tabReport').hidden = name !== 'report';
    $('#tabGroups').hidden = name !== 'groups';
    $('#tabAnalytics').hidden = name !== 'analytics';
    if (name === 'create' && state.map) {
      setTimeout(function () { state.map.invalidateSize(); }, 100);
    }
    if (name === 'analytics' && (state.idToken || state.hostToken) && !state.currentAnalytics) {
      loadAnalytics();
    }
  }

  var _confirmCb = null;
  var _confirmReturnFocus = null;
  function closeConfirmModal() {
    $('#confirmModal').hidden = true;
    _confirmCb = null;
    if (_confirmReturnFocus && _confirmReturnFocus.focus) {
      try { _confirmReturnFocus.focus(); } catch (e) {}
    }
    _confirmReturnFocus = null;
  }
  function showConfirmModal(title, msg, onYes) {
    _confirmReturnFocus = document.activeElement;
    _confirmCb = onYes;
    $('#confirmTitle').textContent = title || 'Xác nhận';
    $('#confirmMsg').textContent = msg || '';
    $('#confirmModal').hidden = false;
    setTimeout(function () { $('#btnConfirmCancel').focus(); }, 20);
  }
  $('#btnConfirmCancel').onclick = closeConfirmModal;
  $('#btnConfirmOk').onclick = function () {
    var cb = _confirmCb;
    closeConfirmModal();
    if (cb) cb();
  };
  $('#confirmModal').onclick = function (e) {
    if (e.target === $('#confirmModal')) closeConfirmModal();
  };
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !$('#confirmModal').hidden) closeConfirmModal();
  });

  var _scriptPromises = {};
  var CDN_LIBS = {
    xlsx: { url: 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js', integrity: 'sha384-vtjasyidUo0kW94K5MXDXntzOJpQgBKXmE7e2Ga4LG0skTTLeBi97eFAXsqewJjw' },
    jspdf: { url: 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js', integrity: 'sha384-JcnsjUPPylna1s1fvi1u12X5qjY5OL56iySh75FdtrwhO/SWXgMjoVqcKyIIWOLk' },
    qrcode: { url: 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js', integrity: 'sha384-lQXOAyZwHXE55JFyrOMB7nY2Wv+m5ZWNtJcHrd1rceRQXAYNLak8ukN5TjBTcIwz' }
  };
  function loadScriptOnce(libKey) {
    var info = CDN_LIBS[libKey];
    if (!info) return Promise.reject(new Error('UNKNOWN_LIB'));
    if (libKey === 'xlsx' && typeof XLSX !== 'undefined') return Promise.resolve();
    if (libKey === 'jspdf' && window.jspdf && window.jspdf.jsPDF) return Promise.resolve();
    if (libKey === 'qrcode' && typeof qrcode !== 'undefined') return Promise.resolve();
    if (_scriptPromises[libKey]) return _scriptPromises[libKey];
    _scriptPromises[libKey] = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = info.url;
      if (info.integrity) {
        s.integrity = info.integrity;
        s.crossOrigin = 'anonymous';
      }
      s.onload = function () { resolve(); };
      s.onerror = function () {
        delete _scriptPromises[libKey];
        reject(new Error('LOAD_FAILED'));
      };
      document.head.appendChild(s);
    });
    return _scriptPromises[libKey];
  }

  function initConfigBar() {
    var cfg = C.getConfig();
    $('#hApi').value = cfg.apiUrl;
    $('#hCid').value = cfg.googleClientId;
    if (!cfg.apiUrl || !cfg.googleClientId) $('#cfgBox').hidden = false;
    $('#btnToggleCfg').onclick = function () { $('#cfgBox').hidden = !$('#cfgBox').hidden; };
    $('#btnSaveHostCfg').onclick = function () {
      C.saveConfig({ apiUrl: $('#hApi').value, googleClientId: $('#hCid').value });
      location.reload();
    };
  }

  function initGoogleLogin() {
    var cfg = C.getConfig();
    if (!cfg.googleClientId) {
      $('#hostStatus').textContent = 'Chưa có Google OAuth Client ID. Bấm "Cài đặt API" để nhập.';
      return;
    }
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      if (window.google && window.google.accounts && window.google.accounts.id) {
        clearInterval(timer);
        window.google.accounts.id.initialize({
          client_id: cfg.googleClientId,
          callback: function (resp) {
            state.idToken = resp.credential || '';
            loadSessions();
          }
        });
        window.google.accounts.id.renderButton($('#hostGisBtn'), { theme: 'outline', size: 'large' });
      } else if (tries > 25) {
        clearInterval(timer);
      }
    }, 200);
  }

  function initMap() {
    if (typeof L === 'undefined' || state.map) return;
    state.map = L.map('hostMap').setView([10.7769, 106.7009], 14);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap'
    }).addTo(state.map);
    state.map.on('click', function (e) {
      state.formDirty = true;
      setPickedLocation(e.latlng.lat, e.latlng.lng, null, 'Đã chấm trên bản đồ');
    });
  }

  function setPickedLocation(lat, lng, acc, label) {
    $('#fLat').value = lat.toFixed(6);
    $('#fLng').value = lng.toFixed(6);
    if (acc && isFinite(acc)) {
      var autoR = Math.min(150, Math.max(30, Math.round(acc)));
      if (Number($('#fRadius').value) < autoR) $('#fRadius').value = autoR;
    }
    var r = Math.max(30, Number($('#fRadius').value) || 30);

    if (state.map && typeof L !== 'undefined') {
      state.map.setView([lat, lng], 17);
      if (state.marker) state.marker.remove();
      if (state.circle) state.circle.remove();
      state.marker = L.marker([lat, lng]).addTo(state.map);
      state.circle = L.circle([lat, lng], {
        radius: r, color: '#c8202f', fillColor: '#c8202f', fillOpacity: 0.14
      }).addTo(state.map);
    }

    if (label) {
      $('#gpsLocStatus').textContent = label + ' (' + lat.toFixed(6) + ', ' + lng.toFixed(6) + (acc ? ', sai số ±' + Math.round(acc) + 'm' : '') + ')';
    }

    if (state.hostLiveCoords) {
      var diff = haversine(state.hostLiveCoords.lat, state.hostLiveCoords.lng, lat, lng);
      if (diff > 200) {
        $('#gpsMismatchWarn').hidden = false;
        $('#gpsMismatchWarn').textContent = 'Cảnh báo: Vị trí bạn chọn cách GPS hiện tại của bạn ' + Math.round(diff) + 'm.';
      } else {
        $('#gpsMismatchWarn').hidden = true;
      }
    }
  }

  function captureHostGps() {
    if (!navigator.geolocation) return toast('Trình duyệt không hỗ trợ GPS.');
    var btn = $('#btnMyGps');
    btn.disabled = true;
    $('#gpsLocStatus').textContent = 'Đang đo GPS tại chỗ trong 8 giây để chọn mẫu chính xác nhất…';
    C.showLoading('Đang đo GPS tại chỗ (8 giây)…');

    var samples = [];
    var settled = false;
    var wid = navigator.geolocation.watchPosition(
      function (pos) {
        samples.push(pos.coords);
        var bestAcc = Math.min.apply(null, samples.map(function (c) { return c.accuracy; }));
        var txt = 'Đang đo GPS tại chỗ… (mẫu ' + samples.length + ', tốt nhất ±' + Math.round(bestAcc) + 'm)';
        $('#gpsLocStatus').textContent = txt;
        C.updateLoadingText(txt);
      },
      function (err) {
        if (settled) return;
        settled = true;
        navigator.geolocation.clearWatch(wid);
        btn.disabled = false;
        C.hideLoading();
        toast('Lỗi GPS: ' + err.message);
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
    );

    setTimeout(function () {
      if (settled) return;
      settled = true;
      navigator.geolocation.clearWatch(wid);
      btn.disabled = false;
      C.hideLoading();
      if (!samples.length) return toast('Không thu được mẫu GPS nào.');
      var best = samples.reduce(function (a, b) { return b.accuracy < a.accuracy ? b : a; });
      state.hostLiveCoords = { lat: best.latitude, lng: best.longitude, accuracy: best.accuracy };
      state._lastHostAcc = best.accuracy;
      setPickedLocation(best.latitude, best.longitude, best.accuracy, 'Đã lấy GPS tại chỗ');
    }, 8000);
  }

  function searchAddressOrCoords() {
    var q = $('#fSearchAddr').value.trim();
    if (!q) return;
    var m = q.match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
    if (m) {
      setPickedLocation(parseFloat(m[1]), parseFloat(m[2]), null, 'Đã đặt theo toạ độ dán');
      return;
    }
    C.showLoading('Đang tìm kiếm địa điểm…');
    fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(q))
      .then(function (r) { return r.json(); })
      .then(function (arr) {
        C.hideLoading();
        if (!arr || !arr.length) return toast('Không tìm thấy địa điểm này.');
        setPickedLocation(parseFloat(arr[0].lat), parseFloat(arr[0].lon), null, 'Tìm thấy: ' + arr[0].display_name);
      }).catch(function () {
        C.hideLoading();
        toast('Không gọi được dịch vụ tìm địa chỉ.');
      });
  }

  function parseRoster(txt) {
    return String(txt || '').split(/\r?\n/).map(function (line) {
      return line.trim();
    }).filter(Boolean).map(function (line) {
      var p = line.split(/[,\t;]/).map(function (x) { return x.trim(); });
      return { email: p[0] || '', userCode: p[1] || '', fullName: p[2] || '', unit: p[3] || '' };
    });
  }

  function loadSessions() {
    if (!state.idToken && !state.hostToken) return;
    hostApi({ action: 'listMySessions' }).then(function (res) {
      if (!res.ok) {
        if (res.error === 'HOST_SESSION_EXPIRED' || res.error === 'INVALID_ID_TOKEN' || res.error === 'NO_ID_TOKEN') {
          clearHostAuth();
          $('#hostWorkspace').hidden = true;
          $('#btnSignOut').hidden = true;
          $('#hostGisBtn').hidden = false;
          $('#hostStatus').textContent = 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập Google lại.';
          return;
        }
        $('#hostStatus').textContent = res.error === 'NOT_A_HOST'
          ? 'Tài khoản này chưa được cấp quyền trong sheet Hosts.'
          : ('Lỗi: ' + hostErrText(res.error));
        return;
      }
      if (res.hostToken) saveHostAuth(res.hostToken);
      state.host = res.host;
      state.sessions = res.sessions || [];
      $('#hostWorkspace').hidden = false;
      $('#btnSignOut').hidden = false;
      $('#hostGisBtn').hidden = true;
      $('#hostStatus').textContent = 'Đã đăng nhập: ' + res.host.email + ' (' + res.host.role + ')';
      $('#sessionCount').textContent = state.sessions.length;
      $('#quotaHint').textContent = 'Quota Gmail hôm nay còn: ' + res.remainingMailQuota + ' email';
      initMap();
      renderSessionList();
      loadGroups(true);
      if (!state._hashHandled && location.hash === '#list') {
        state._hashHandled = true;
        switchTab('list', true);
      }
    }).catch(function (e) {
      toast('Lỗi tải danh sách phiên: ' + e.message);
    });
  }

  function buildStudioUrl(s) {
    var checkinBase = new URL('checkin.html', location.href).href;
    return 'qr-studio.html?' + new URLSearchParams({
      s: s.sessionId,
      title: s.title || '',
      loc: s.locationName || '',
      mode: s.qrMode || 'rotating',
      sec: s.rotateSec || 30,
      base: checkinBase
    }).toString();
  }

  function downloadStaticSessionQrPng(s) {
    var Q = window.QRStudio;
    if (!Q || !Q.Engine || !Q.Export || !Q.Presets) {
      return toast('Thiếu mô-đun tạo ảnh QR trên trang.');
    }
    loadScriptOnce('qrcode').then(function () {
      var fallbackStyle = Q.Presets.PresetStore ? Q.Presets.PresetStore.loadActiveStyle() : null;
      var style = (s.style && typeof s.style === 'object') ? s.style : (fallbackStyle || {});
      var qrState = Object.assign({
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
        bgMode: 'solid',
        bg: '#ffffff',
        bg2: '#f1f5f9',
        bgClear: false,
        quiet: 4,
        radius: 0,
        frame: 'none',
        logoId: 'none',
        logoCustom: null,
        logoScale: 20,
        logoShape: 'circle'
      }, style, {
        type: 'attendance',
        attBaseUrl: new URL('checkin.html', location.href).href,
        attSessionId: s.sessionId,
        attMode: 'static',
        attToken: ''
      });
      var res = Q.Engine.buildQR(qrState, window.qrcode, Q.Presets.PRESET_MAP);
      if (!res || !res.svg) {
        return toast(res && res.err ? res.err : 'Không tạo được mã QR.');
      }
      return Q.Export.svgToPngBlob(res.svg, res.w, res.h, 1024).then(function (blob) {
        Q.Export.downloadBlob(blob, 'qr-' + s.sessionId + '.png');
        toast('Đã tải ảnh QR cố định (' + s.sessionId + ').');
      });
    }).catch(function () {
      toast('Không tải được thư viện tạo QR (cần kết nối Internet) hoặc không xuất được PNG.');
    });
  }

  function renderSessionList() {
    var box = $('#sessionList');
    if (!state.sessions.length) {
      box.innerHTML = '<p class="hint">Chưa có phiên nào. Hãy tạo phiên ở tab "Tạo phiên mới".</p>';
      return;
    }
    box.innerHTML = '';
    var apiUrl = C.getConfig().apiUrl;
    var checkinBase = new URL('checkin.html', location.href).href;

    state.sessions.forEach(function (s) {
      var el = document.createElement('div');
      el.className = 'session-item';

      var displayUrl = 'display.html?' + new URLSearchParams({
        s: s.sessionId,
        sec: s.rotateSec || 30,
        title: s.title,
        loc: s.locationName || '',
        base: checkinBase
      }).toString() + '#' + new URLSearchParams({
        k: s.displayKey || '',
        api: apiUrl
      }).toString();

      el.innerHTML =
        '<div class="session-head">' +
          '<div>' +
            '<strong>' + esc(s.title) + '</strong> ' +
            '<span class="pill ' + (s.active ? 'VALID' : 'REJECTED') + '">' + (s.active ? 'Đang mở' : 'Đã đóng') + '</span> ' +
            (s.twoPhase ? ('<span class="pill BORDERLINE">2 lượt: ' + (s.currentPhase === 'OUT' ? 'Lượt RA' : 'Lượt VÀO') + '</span>') : '') +
            '<div class="hint" style="margin-top:4px">Mã phiên: <b>' + esc(s.sessionId) + '</b> · ' +
              esc(s.locationName || (s.lat + ', ' + s.lng)) + ' · Bán kính ' + s.effectiveRadius + 'm · ' +
              (s.qrMode === 'rotating' ? 'QR xoay ' + s.rotateSec + 's' : 'QR cố định') + ' · ' +
              (s.accessMode === 'roster' ? (s.requireGoogle ? 'Danh sách (bắt buộc Google)' : 'Theo danh sách') : 'Phiên mở') +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="session-actions">' +
          (s.qrMode === 'rotating'
            ? '<a class="btn sm p" href="' + esc(displayUrl) + '" target="_blank">Chiếu QR xoay</a>'
            : '<button type="button" class="btn sm p" data-act="dlqr" data-id="' + esc(s.sessionId) + '">Tải QR PNG</button>') +
          '<button type="button" class="btn sm" data-act="studio" data-id="' + esc(s.sessionId) + '">Thiết kế QR / Poster</button>' +
          '<button type="button" class="btn sm ok" data-act="report" data-id="' + esc(s.sessionId) + '">Báo cáo &amp; Duyệt</button>' +
          (s.twoPhase ? '<button type="button" class="btn sm warn" data-act="phase" data-id="' + esc(s.sessionId) + '">' + (s.currentPhase === 'OUT' ? 'Chuyển về lượt VÀO' : 'Chuyển sang lượt RA') + '</button>' : '') +
          '<button type="button" class="btn sm" data-act="edit" data-id="' + esc(s.sessionId) + '">Chỉnh sửa</button>' +
          '<button type="button" class="btn sm" data-act="expand" data-id="' + esc(s.sessionId) + '">+20m bán kính</button>' +
          '<button type="button" class="btn sm ' + (s.active ? 'danger' : '') + '" data-act="toggle" data-id="' + esc(s.sessionId) + '">' + (s.active ? 'Đóng phiên' : 'Mở lại') + '</button>' +
        '</div>';
      box.append(el);
    });

    box.onclick = function (e) {
      var b = e.target.closest('button[data-act]');
      if (!b) return;
      var sid = b.dataset.id;
      var sess = state.sessions.find(function (x) { return x.sessionId === sid; });
      if (!sess) return;
      if (b.dataset.act === 'report') {
        loadReport(sid);
      } else if (b.dataset.act === 'dlqr') {
        downloadStaticSessionQrPng(sess);
      } else if (b.dataset.act === 'studio') {
        try {
          if (sess.style) sessionStorage.setItem('qr_studio_session_style_' + sid, JSON.stringify(sess.style));
          else sessionStorage.removeItem('qr_studio_session_style_' + sid);
        } catch (err) {}
        location.href = buildStudioUrl(sess);
      } else if (b.dataset.act === 'edit') {
        startEditSession(sess);
      } else if (b.dataset.act === 'phase') {
        var nextP = sess.currentPhase === 'OUT' ? 'IN' : 'OUT';
        hostApi({ action: 'updateSession', sessionId: sid, currentPhase: nextP }).then(function (r) {
          if (r.ok) { toast('Đã chuyển sang ' + (nextP === 'OUT' ? 'Lượt RA (Cuối giờ)' : 'Lượt VÀO (Đầu giờ)') + '.'); loadSessions(); }
        });
      } else if (b.dataset.act === 'toggle') {
        hostApi({ action: 'updateSession', sessionId: sid, active: !sess.active }).then(function (r) {
          if (r.ok) { toast('Đã cập nhật trạng thái phiên.'); loadSessions(); }
        });
      } else if (b.dataset.act === 'expand') {
        var nextR = Math.min(150, (Number(sess.effectiveRadius) || 30) + 20);
        hostApi({ action: 'updateSession', sessionId: sid, radius: nextR }).then(function (r) {
          if (r.ok) { toast('Đã mở rộng bán kính thành ' + r.radius + 'm.'); loadSessions(); }
        });
      }
    };
  }

  function loadReport(sid) {
    switchTab('report');
    hostApi({ action: 'getSessionReport', sessionId: sid }).then(function (res) {
      if (!res.ok) return toast('Lỗi tải báo cáo: ' + hostErrText(res.error));
      state.currentReport = res;
      var s = res.session, sum = res.summary;
      $('#repTitle').textContent = 'Báo cáo: ' + s.title + ' (' + s.sessionId + ')';
      $('#repMeta').textContent = (s.locationName || '—') + ' · Bán kính ' + s.effectiveRadius + 'm · Quota email còn ' + res.remainingMailQuota;
      $('#repExportBtns').hidden = false;
      $('#btnExpToggle').hidden = false;
      $('#repStats').hidden = false;
      $('#repTables').hidden = false;

      $('#repStats').innerHTML =
        '<div class="stat-box"><span>Tổng lượt</span><strong>' + sum.total + '</strong></div>' +
        '<div class="stat-box"><span>Hợp lệ</span><strong>' + sum.valid + '</strong></div>' +
        '<div class="stat-box"><span>Sát biên</span><strong>' + sum.borderline + '</strong></div>' +
        '<div class="stat-box"><span>Đã duyệt</span><strong>' + sum.approved + '</strong></div>' +
        '<div class="stat-box"><span>Từ chối</span><strong>' + sum.rejected + '</strong></div>' +
        (s.twoPhase ? ('<div class="stat-box"><span>Đủ 2 lượt (Vào/Ra)</span><strong>' + sum.completedBoth + ' (' + sum.countIn + '/' + sum.countOut + ')</strong></div>') : '') +
        '<div class="stat-box"><span>Vắng (Roster)</span><strong>' + (sum.absent ? sum.absent.length : 0) + '</strong></div>';

      var tbody = $('#repBody');
      tbody.innerHTML = '';
      (res.attendance || []).forEach(function (r) {
        var tr = document.createElement('tr');
        var mapUrl = 'https://maps.google.com/?q=' + encodeURIComponent(r.Lat + ',' + r.Lng);
        var phLabel = (String(r.Phase || 'IN').toUpperCase() === 'OUT') ? 'RA' : 'VÀO';
        tr.innerHTML =
          '<td data-label="Thời gian">' + esc(r.Timestamp) + '</td>' +
          '<td data-label="Lượt">' + esc(phLabel) + '</td>' +
          '<td data-label="Người tham dự"><b>' + esc(r.FullName) + '</b><br><span class="hint" style="margin:0">' + esc(r.Email || r.UserCode) + '</span></td>' +
          '<td data-label="Đơn vị">' + esc(r.Unit) + '</td>' +
          '<td data-label="Khoảng cách">' + esc(r.Distance_m) + 'm (±' + esc(r.Accuracy) + 'm)</td>' +
          '<td data-label="Trạng thái"><span class="pill ' + esc(r.Status) + '">' + esc(r.Status) + '</span></td>' +
          '<td data-label="Cảnh báo">' + esc(r.Flags || '—') + '</td>' +
          '<td data-label="Bản đồ"><a href="' + esc(mapUrl) + '" target="_blank" rel="noopener">Xem</a></td>' +
          '<td data-label="Duyệt tay">' +
            '<button type="button" class="btn sm" data-rev="APPROVED" data-row="' + r._row + '">Duyệt</button> ' +
            '<button type="button" class="btn sm" data-rev="REJECTED" data-row="' + r._row + '">Từ chối</button>' +
          '</td>';
        tbody.append(tr);
      });

      var abs = sum.absent || [];
      $('#absentWrap').hidden = !abs.length;
      $('#absentBody').innerHTML = abs.map(function (a) {
        return '<tr><td data-label="Email">' + esc(a.Email) + '</td><td data-label="Mã NV/MSSV">' + esc(a.UserCode) + '</td><td data-label="Họ tên">' + esc(a.FullName) + '</td><td data-label="Đơn vị">' + esc(a.Unit) + '</td></tr>';
      }).join('');
    });
  }

  function downloadFile(blob, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }

  function bindReportActions() {
    $('#btnExpToggle').onclick = function () {
      var menu = $('#repExportBtns');
      var open = !menu.classList.contains('open');
      menu.classList.toggle('open', open);
      $('#btnExpToggle').setAttribute('aria-expanded', open ? 'true' : 'false');
    };

    $('#repBody').onclick = function (e) {
      var b = e.target.closest('button[data-rev]');
      if (!b || !state.currentReport) return;
      var sid = state.currentReport.session.sessionId;
      hostApi({
        action: 'reviewAttendance',
        sessionId: sid,
        row: Number(b.dataset.row),
        decision: b.dataset.rev
      }).then(function (r) {
        if (r.ok) { toast('Đã cập nhật trạng thái: ' + r.status); loadReport(sid); }
        else toast('Lỗi duyệt: ' + hostErrText(r.error));
      });
    };

    $('#expCsv').onclick = function () {
      var rep = state.currentReport;
      if (!rep) return;
      var cols = ['Timestamp', 'Phase', 'Email', 'UserCode', 'FullName', 'Unit', 'Distance_m', 'Accuracy', 'Status', 'Flags', 'Lat', 'Lng'];
      var lines = [cols.join(',')].concat((rep.attendance || []).map(function (r) {
        return cols.map(function (k) {
          var v = String(r[k] !== undefined ? r[k] : '');
          if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;
          return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
        }).join(',');
      }));
      downloadFile(new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }), 'baocao-' + rep.session.sessionId + '.csv');
    };

    $('#expXlsx').onclick = function () {
      var rep = state.currentReport;
      if (!rep) return;
      loadScriptOnce('xlsx').then(function () {
        var wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rep.attendance || []), 'DiemDanh');
        if (rep.summary && rep.summary.absent && rep.summary.absent.length) {
          XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rep.summary.absent), 'VangMat');
        }
        XLSX.writeFile(wb, 'baocao-' + rep.session.sessionId + '.xlsx');
      }).catch(function () {
        toast('Không tải được thư viện xuất Excel (cần kết nối Internet).');
      });
    };

    $('#expJson').onclick = function () {
      var rep = state.currentReport;
      if (!rep) return;
      downloadFile(new Blob([JSON.stringify(rep, null, 2)], { type: 'application/json' }), 'baocao-' + rep.session.sessionId + '.json');
    };

    $('#expPdf').onclick = function () {
      var rep = state.currentReport;
      if (!rep) return;
      loadScriptOnce('jspdf').then(function () {
        var cv = document.createElement('canvas');
        cv.width = 1240;
        cv.height = Math.max(900, 360 + (rep.attendance || []).length * 42);
        var ctx = cv.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.fillStyle = '#111827';
        ctx.font = '700 32px Arial, sans-serif';
        ctx.fillText('BÁO CÁO ĐIỂM DANH: ' + rep.session.title, 48, 64);
        ctx.font = '500 22px Arial, sans-serif';
        ctx.fillStyle = '#4b5563';
        ctx.fillText('Mã phiên: ' + rep.session.sessionId + ' · Địa điểm: ' + (rep.session.locationName || '—') + ' · Hợp lệ: ' + rep.summary.valid + ' · Sát biên: ' + rep.summary.borderline, 48, 106);

        var y = 165;
        ctx.fillStyle = '#111827';
        ctx.font = '600 20px Arial, sans-serif';
        (rep.attendance || []).forEach(function (r, idx) {
          ctx.fillText((idx + 1) + '. ' + (r.FullName || r.Email || r.UserCode) + ' | ' + r.Status + ' | ' + r.Distance_m + 'm | ' + r.Timestamp, 48, y);
          y += 38;
        });
        var doc = new window.jspdf.jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
        doc.addImage(cv.toDataURL('image/png'), 'PNG', 0, 0, 210, Math.min(297, 210 * cv.height / cv.width));
        doc.save('baocao-' + rep.session.sessionId + '.pdf');
      }).catch(function () {
        toast('Không tải được thư viện xuất PDF (cần kết nối Internet).');
      });
    };

    $('#btnSendSummaryNow').onclick = function () {
      var rep = state.currentReport;
      if (!rep) return;
      hostApi({ action: 'triggerSummaryEmail', sessionId: rep.session.sessionId }).then(function (r) {
        toast(r.ok ? 'Đã gửi email tổng kết về Gmail của bạn.' : ('Không gửi được: ' + JSON.stringify(r.result)));
      });
    };
  }

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function hostErrText(code) {
    switch (code) {
      case 'HOST_SESSION_EXPIRED': return 'Phiên đăng nhập Chủ trì đã hết hạn. Vui lòng đăng nhập lại.';
      case 'NOT_A_HOST': return 'Tài khoản của bạn chưa có quyền Chủ trì trong bảng Hosts.';
      case 'FORBIDDEN_SESSION': return 'Bạn không có quyền thao tác trên phiên của người khác.';
      case 'MISSING_TITLE': return 'Vui lòng nhập tên buổi học / cuộc họp.';
      case 'INVALID_COORDS': return 'Tọa độ GPS không hợp lệ.';
      case 'INVALID_TIME_RANGE': return 'Thời gian kết thúc phải sau thời gian bắt đầu.';
      case 'INVALID_PIN': return 'PIN phải gồm 6–8 chữ số.';
      case 'INVALID_STYLE': return 'Kiểu dáng QR vượt quá dung lượng hoặc không hợp lệ.';
      case 'SESSION_NOT_FOUND': return 'Không tìm thấy phiên điểm danh.';
      case 'SERVER_BUSY': return 'Hệ thống đang bận, vui lòng thử lại sau vài giây.';
      case 'INTERNAL_ERROR': return 'Hệ thống gặp sự cố tạm thời, vui lòng thử lại.';
      default: return code || 'Lỗi không xác định.';
    }
  }

  function initTimePickers() {
    var hOpts = '';
    for (var h = 0; h < 24; h++) hOpts += '<option value="' + pad2(h) + '">' + pad2(h) + 'h</option>';
    var mOpts = '';
    for (var m = 0; m < 60; m++) mOpts += '<option value="' + pad2(m) + '">' + pad2(m) + 'p</option>';

    $('#fStartHour').innerHTML = hOpts;
    $('#fEndHour').innerHTML = hOpts;
    $('#fStartMin').innerHTML = mOpts;
    $('#fEndMin').innerHTML = mOpts;
    $('#fStartHour').value = '08';
    $('#fEndHour').value = '10';
    $('#fStartMin').value = '00';
    $('#fEndMin').value = '00';

    var onStartChange = function () {
      var sd = $('#fStartDate').value;
      if (sd && !$('#fEndDate').value) $('#fEndDate').value = sd;
      validateTimePickers();
    };
    ['#fStartDate', '#fStartHour', '#fStartMin'].forEach(function (sel) {
      $(sel).addEventListener('change', onStartChange);
    });
    ['#fEndDate', '#fEndHour', '#fEndMin'].forEach(function (sel) {
      $(sel).addEventListener('change', validateTimePickers);
    });

    $('#btnTimeNow').onclick = function () {
      var now = new Date();
      setPickerFromDate('Start', now);
      setPickerFromDate('End', new Date(now.getTime() + 120 * 60000));
      validateTimePickers();
    };
    $('#btnTimeClear').onclick = function () {
      setPickerFromVal('Start', '');
      setPickerFromVal('End', '');
      validateTimePickers();
    };
    $$('[data-dur]').forEach(function (b) {
      b.onclick = function () {
        var mins = Number(b.dataset.dur) || 60;
        var stIso = getPickerIso('Start');
        var baseMs = stIso ? Date.parse(stIso) : Date.now();
        if (!stIso) setPickerFromDate('Start', new Date(baseMs));
        setPickerFromDate('End', new Date(baseMs + mins * 60000));
        validateTimePickers();
      };
    });
    validateTimePickers();
  }

  function setPickerFromDate(prefix, d) {
    var dateStr = d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
    $('#f' + prefix + 'Date').value = dateStr;
    $('#f' + prefix + 'Hour').value = pad2(d.getHours());
    $('#f' + prefix + 'Min').value = pad2(d.getMinutes());
  }

  function setPickerFromVal(prefix, val) {
    if (!val) {
      $('#f' + prefix + 'Date').value = '';
      $('#f' + prefix + 'Hour').value = prefix === 'Start' ? '08' : '10';
      $('#f' + prefix + 'Min').value = '00';
      return;
    }
    var s = String(val).trim();
    var m = s.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/);
    if (m) {
      $('#f' + prefix + 'Date').value = m[1];
      $('#f' + prefix + 'Hour').value = m[2];
      $('#f' + prefix + 'Min').value = m[3];
      return;
    }
    var ms = Date.parse(s);
    if (isFinite(ms)) setPickerFromDate(prefix, new Date(ms));
  }

  function getPickerIso(prefix) {
    var d = $('#f' + prefix + 'Date').value;
    if (!d) return '';
    return d + 'T' + $('#f' + prefix + 'Hour').value + ':' + $('#f' + prefix + 'Min').value;
  }

  function formatVi24(iso) {
    var m = iso.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
    return m ? (m[4] + ':' + m[5] + ' ' + m[3] + '/' + m[2] + '/' + m[1]) : iso;
  }

  function validateTimePickers() {
    var start = getPickerIso('Start');
    var end = getPickerIso('End');
    var info = $('#timeRangeInfo');
    var endCard = $('#endCard');

    if (start && end) {
      var stMs = Date.parse(start), enMs = Date.parse(end);
      if (enMs <= stMs) {
        endCard.classList.add('invalid');
        info.className = 'dt-summary err';
        info.textContent = 'Lỗi: Thời gian kết thúc (' + formatVi24(end) + ') phải SAU thời gian bắt đầu (' + formatVi24(start) + ')!';
        return { ok: false, start: start, end: end };
      }
      var diffMin = Math.round((enMs - stMs) / 60000);
      var hrs = Math.floor(diffMin / 60), rem = diffMin % 60;
      var durTxt = (hrs ? hrs + ' giờ ' : '') + (rem ? rem + ' phút' : '');
      endCard.classList.remove('invalid');
      info.className = 'dt-summary';
      info.textContent = 'Hợp lệ · Thời lượng: ' + durTxt.trim() + ' (' + formatVi24(start) + ' → ' + formatVi24(end) + ')';
      return { ok: true, start: start, end: end };
    }

    endCard.classList.remove('invalid');
    info.className = 'dt-summary mut';
    if (start && !end) info.textContent = 'Bắt đầu lúc ' + formatVi24(start) + ' · Không giới hạn giờ kết thúc.';
    else if (!start && end) info.textContent = 'Mở ngay · Kết thúc lúc ' + formatVi24(end) + '.';
    else info.textContent = 'Để trống nếu mở ngay và không giới hạn giờ kết thúc.';
    return { ok: true, start: start, end: end };
  }

  function startEditSession(s) {
    state.editingSessionId = s.sessionId;
    $('#formHeading').textContent = 'Chỉnh sửa phiên: ' + s.title + ' (' + s.sessionId + ')';
    $('#btnCreateSession').textContent = 'Lưu thay đổi';
    $('#btnCancelEdit').hidden = false;
    $('#btnCloneLast').hidden = true;

    $('#fTitle').value = s.title || '';
    $('#fLocName').value = s.locationName || '';
    $('#fRadius').value = s.effectiveRadius || s.radius || 30;
    $('#fQrMode').value = s.qrMode || 'rotating';
    $('#fQrMode').onchange();
    $('#fRotateSec').value = String(s.rotateSec || 30);
    $('#fAccessMode').value = s.accessMode || 'open';
    $('#fAccessMode').onchange();
    setPickerFromVal('Start', s.startTime);
    setPickerFromVal('End', s.endTime);
    validateTimePickers();
    $('#fPin').value = '';
    $('#fPin').placeholder = s.hasPin ? 'Để trống nếu giữ nguyên PIN cũ' : 'Để trống nếu không dùng PIN';
    $('#fTwoPhase').checked = !!s.twoPhase;
    $('#fRequireGoogle').checked = !!s.requireGoogle;
    $('#fEmailConfirm').checked = !!s.emailConfirm;
    $('#fEmailSummary').checked = !!s.emailSummary;
    switchTab('create', true);
    if (isFinite(s.lat) && isFinite(s.lng)) {
      setPickedLocation(s.lat, s.lng, null, 'Toạ độ hiện tại của phiên');
    }
    state.formDirty = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function exitEditMode(goToList) {
    state.editingSessionId = '';
    state.formDirty = false;
    $('#formHeading').textContent = 'Tạo phiên điểm danh mới (4 bước)';
    $('#btnCreateSession').textContent = 'Tạo phiên điểm danh';
    $('#btnCancelEdit').hidden = true;
    $('#btnCloneLast').hidden = false;
    $('#fTitle').value = '';
    $('#fLocName').value = '';
    setPickerFromVal('Start', '');
    setPickerFromVal('End', '');
    validateTimePickers();
    $('#fPin').value = '';
    $('#fPin').placeholder = 'Để trống nếu không dùng PIN';
    if (goToList) switchTab('list', true);
  }

  function bindCreateForm() {
    initTimePickers();
    $('#tabCreate').addEventListener('input', function () { state.formDirty = true; });
    $('#tabCreate').addEventListener('change', function () { state.formDirty = true; });
    window.addEventListener('beforeunload', function (e) {
      if (state.formDirty && !$('#hostWorkspace').hidden) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
    $('#fQrMode').onchange = function () {
      var isRot = $('#fQrMode').value === 'rotating';
      $('#rotSecBox').hidden = !isRot;
      $('#pinBoxHost').hidden = isRot;
    };
    $('#fAccessMode').onchange = function () {
      $('#rosterBox').hidden = $('#fAccessMode').value !== 'roster';
    };
    $('#btnGenHostPin').onclick = function () {
      var buf = new Uint32Array(1);
      window.crypto.getRandomValues(buf);
      $('#fPin').value = String(100000 + (buf[0] % 900000));
    };
    $('#btnMyGps').onclick = captureHostGps;
    $('#btnFindAddr').onclick = searchAddressOrCoords;
    $('#fRadius').oninput = function () {
      var lat = parseFloat($('#fLat').value), lng = parseFloat($('#fLng').value);
      if (isFinite(lat) && isFinite(lng)) setPickedLocation(lat, lng, null, null);
    };

    $('#btnCloneLast').onclick = function () {
      if (!state.sessions.length) return toast('Chưa có phiên cũ để nhân bản.');
      var s = state.sessions[0];
      $('#fTitle').value = s.title + ' (tiếp)';
      $('#fLocName').value = s.locationName || '';
      $('#fRadius').value = s.effectiveRadius || 30;
      $('#fQrMode').value = s.qrMode || 'rotating';
      $('#fQrMode').onchange();
      $('#fAccessMode').value = s.accessMode || 'open';
      $('#fAccessMode').onchange();
      $('#fTwoPhase').checked = !!s.twoPhase;
      $('#fRequireGoogle').checked = !!s.requireGoogle;
      if (isFinite(s.lat) && isFinite(s.lng)) setPickedLocation(s.lat, s.lng, null, 'Đã lấy toạ độ từ phiên trước');
      toast('Đã điền thông tin từ phiên gần nhất.');
    };

    $('#fGroupPick').onchange = function () {
      var gid = $('#fGroupPick').value;
      if (!gid) return;
      var g = state.groups.find(function (x) { return x.groupId === gid; });
      if (!g) return;
      $('#fRoster').value = formatMembersText(g.members || []);
      toast('Đã điền ' + (g.members || []).length + ' thành viên từ "' + g.groupName + '".');
    };

    $('#fRosterFile').onchange = function (e) {
      readSpreadsheetFile(e.target.files[0], function (text, count) {
        $('#fRoster').value = text;
        toast('Đã đọc ' + count + ' thành viên từ file.');
      });
      e.target.value = '';
    };

    $('#btnCancelEdit').onclick = function () {
      if (state.formDirty) {
        showConfirmModal('Hủy chỉnh sửa', 'Bạn có thay đổi chưa lưu. Bỏ thay đổi và quay về danh sách phiên?', function () {
          exitEditMode(true);
        });
      } else {
        exitEditMode(true);
      }
    };

    $('#btnCreateSession').onclick = function () {
      var title = $('#fTitle').value.trim();
      var lat = parseFloat($('#fLat').value), lng = parseFloat($('#fLng').value);
      if (!title) return toast('Nhập tên buổi học / cuộc họp.');
      if (!isFinite(lat) || !isFinite(lng)) return toast('Vui lòng chọn vị trí trên bản đồ hoặc bấm "Tôi đang ở đây".');
      var timeCheck = validateTimePickers();
      if (!timeCheck.ok) return toast('Thời gian kết thúc phải sau thời gian bắt đầu!');
      var pinVal = $('#fPin').value.trim();
      if (pinVal && !/^\d{6,8}$/.test(pinVal)) return toast('PIN phải gồm 6–8 chữ số.');

      var btn = $('#btnCreateSession');
      btn.disabled = true;

      if (state.editingSessionId) {
        var editSid = state.editingSessionId;
        hostApi({
          action: 'updateSession',
          sessionId: editSid,
          title: title,
          locationName: $('#fLocName').value.trim(),
          lat: lat,
          lng: lng,
          radius: Number($('#fRadius').value) || 30,
          qrMode: $('#fQrMode').value,
          rotateSec: Number($('#fRotateSec').value) || 30,
          accessMode: $('#fAccessMode').value,
          pin: $('#fPin').value.trim(),
          startTime: timeCheck.start,
          endTime: timeCheck.end,
          emailConfirm: $('#fEmailConfirm').checked,
          emailSummary: $('#fEmailSummary').checked,
          requireGoogle: $('#fRequireGoogle').checked,
          twoPhase: $('#fTwoPhase').checked
        }).then(function (res) {
          btn.disabled = false;
          if (!res.ok) return toast(res.error === 'INVALID_TIME_RANGE' ? 'Thời gian kết thúc phải sau thời gian bắt đầu!' : ('Lỗi cập nhật phiên: ' + hostErrText(res.error)));
          toast('Đã lưu thay đổi phiên ' + editSid + '.');
          exitEditMode(true);
          loadSessions();
        }).catch(function (e) {
          btn.disabled = false;
          toast('Lỗi: ' + e.message);
        });
        return;
      }

      hostApi({
        action: 'createSession',
        title: title,
        locationName: $('#fLocName').value.trim(),
        lat: lat,
        lng: lng,
        hostAccuracy: state._lastHostAcc || 0,
        radius: Number($('#fRadius').value) || 30,
        qrMode: $('#fQrMode').value,
        rotateSec: Number($('#fRotateSec').value) || 30,
        accessMode: $('#fAccessMode').value,
        pin: $('#fPin').value.trim(),
        startTime: timeCheck.start,
        endTime: timeCheck.end,
        emailConfirm: $('#fEmailConfirm').checked,
        emailSummary: $('#fEmailSummary').checked,
        requireGoogle: $('#fRequireGoogle').checked,
        twoPhase: $('#fTwoPhase').checked,
        roster: $('#fAccessMode').value === 'roster' ? parseRoster($('#fRoster').value) : []
      }).then(function (res) {
        btn.disabled = false;
        if (!res.ok) return toast(res.error === 'INVALID_TIME_RANGE' ? 'Thời gian kết thúc phải sau thời gian bắt đầu!' : ('Lỗi tạo phiên: ' + hostErrText(res.error)));
        state.formDirty = false;
        toast('Đã tạo phiên ' + res.sessionId + ' (bán kính ' + res.effectiveRadius + 'm).');
        loadSessions();
        switchTab('list', true);
      }).catch(function (e) {
        btn.disabled = false;
        toast('Lỗi: ' + e.message);
      });
    };
  }

  $$('[data-htab] button').forEach(function (b) {
    b.onclick = function () { switchTab(b.dataset.v); };
  });
  $('#btnRefreshList').onclick = loadSessions;
  $('#btnBackToList').onclick = function () { switchTab('list'); };
  $('#btnSignOut').onclick = function () {
    clearHostAuth();
    state.host = null;
    state.sessions = [];
    $('#hostWorkspace').hidden = true;
    $('#btnSignOut').hidden = true;
    $('#hostGisBtn').hidden = false;
    $('#hostStatus').textContent = 'Đã đăng xuất. Bấm nút Google bên phải để đăng nhập lại.';
    if (window.google && window.google.accounts && window.google.accounts.id) {
      window.google.accounts.id.disableAutoSelect();
    }
  };

  function formatMembersText(members) {
    return (members || []).map(function (m) {
      return [m.email || '', m.userCode || '', m.fullName || '', m.unit || ''].join(', ');
    }).join('\n');
  }

  function readSpreadsheetFile(file, onDone) {
    if (!file) return;
    loadScriptOnce('xlsx').then(function () {
      var r = new FileReader();
      r.onload = function () {
        try {
          var wb = XLSX.read(new Uint8Array(r.result), { type: 'array' });
          var sheet = wb.Sheets[wb.SheetNames[0]];
          var rows = XLSX.utils.sheet_to_json(sheet, { header: 1 });
          var lines = [];
          rows.forEach(function (row, idx) {
            if (!row || !row.length) return;
            var joined = row.join(' ').toLowerCase();
            if (idx === 0 && (joined.indexOf('email') >= 0 || joined.indexOf('họ tên') >= 0)) return;
            var c0 = String(row[0] || '').trim();
            var c1 = String(row[1] || '').trim();
            var c2 = String(row[2] || '').trim();
            var c3 = String(row[3] || '').trim();
            if (c0 || c1 || c2) lines.push([c0, c1, c2, c3].join(', '));
          });
          onDone(lines.join('\n'), lines.length);
        } catch (err) {
          toast('Không đọc được file này. Hãy dùng .xlsx hoặc .csv hợp lệ.');
        }
      };
      r.readAsArrayBuffer(file);
    }).catch(function () {
      toast('Không tải được thư viện đọc Excel (cần kết nối Internet).');
    });
  }

  function loadGroups(silent) {
    hostApi({ action: 'listMyGroups' }, { silent: !!silent }).then(function (res) {
      if (!res.ok) return;
      state.groups = res.groups || [];
      $('#groupCount').textContent = state.groups.length;

      var pick = $('#fGroupPick');
      pick.innerHTML = '<option value="">— Tự nhập hoặc chọn nhóm —</option>' +
        state.groups.map(function (g) {
          return '<option value="' + esc(g.groupId) + '">' + esc(g.groupName) + ' (' + g.members.length + ' người)</option>';
        }).join('');

      var box = $('#groupList');
      if (!state.groups.length) {
        box.innerHTML = '<p class="hint">Chưa có danh sách lớp/đơn vị nào được lưu.</p>';
        return;
      }
      box.innerHTML = state.groups.map(function (g) {
        return '<div class="session-item">' +
          '<div class="session-head"><div><strong>' + esc(g.groupName) + '</strong> · <span class="hint">' + g.members.length + ' thành viên</span></div>' +
          '<div class="row">' +
            '<button type="button" class="btn sm" data-gedit="' + esc(g.groupId) + '">Sửa</button>' +
            '<button type="button" class="btn sm" data-gdel="' + esc(g.groupId) + '">Xóa</button>' +
          '</div></div></div>';
      }).join('');
    });
  }

  function bindGroupsAndAnalytics() {
    $('#gFile').onchange = function (e) {
      readSpreadsheetFile(e.target.files[0], function (text, count) {
        $('#gMembers').value = text;
        toast('Đã đọc ' + count + ' thành viên.');
      });
      e.target.value = '';
    };

    $('#btnSaveGroup').onclick = function () {
      var name = $('#gName').value.trim();
      var members = parseRoster($('#gMembers').value);
      if (!name) return toast('Nhập tên lớp / đơn vị.');
      if (!members.length) return toast('Nhập ít nhất 1 thành viên.');
      hostApi({
        action: 'saveGroup',
        groupId: state.editingGroupId,
        groupName: name,
        members: members
      }).then(function (res) {
        if (!res.ok) return toast('Lỗi lưu nhóm: ' + hostErrText(res.error));
        state.editingGroupId = '';
        $('#gName').value = '';
        $('#gMembers').value = '';
        toast('Đã lưu danh sách (' + res.count + ' người).');
        loadGroups();
      });
    };

    $('#btnClearGroup').onclick = function () {
      state.editingGroupId = '';
      $('#gName').value = '';
      $('#gMembers').value = '';
    };

    $('#groupList').onclick = function (e) {
      var editBtn = e.target.closest('button[data-gedit]');
      if (editBtn) {
        var g = state.groups.find(function (x) { return x.groupId === editBtn.dataset.gedit; });
        if (!g) return;
        state.editingGroupId = g.groupId;
        $('#gName').value = g.groupName;
        $('#gMembers').value = formatMembersText(g.members);
        return;
      }
      var delBtn = e.target.closest('button[data-gdel]');
      if (delBtn) {
        hostApi({ action: 'deleteGroup', groupId: delBtn.dataset.gdel }).then(function (res) {
          if (res.ok) { toast('Đã xóa danh sách.'); loadGroups(); }
        });
      }
    };

    $('#btnRefreshAnalytics').onclick = loadAnalytics;
    $('#btnExportAnalyticsXlsx').onclick = function () {
      var ana = state.currentAnalytics;
      if (!ana) return toast('Chưa có dữ liệu tổng hợp.');
      loadScriptOnce('xlsx').then(function () {
        var wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(ana.perPerson || []), 'ChuyenCanNguoi');
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(ana.perSession || []), 'ThongKeBuoi');
        XLSX.writeFile(wb, 'tong-hop-chuyen-can.xlsx');
      }).catch(function () {
        toast('Không tải được thư viện xuất Excel (cần kết nối Internet).');
      });
    };
  }

  function loadAnalytics() {
    hostApi({ action: 'getAnalytics' }).then(function (res) {
      if (!res.ok) return toast('Lỗi tải tổng hợp: ' + hostErrText(res.error));
      var a = res.analytics;
      state.currentAnalytics = a;
      $('#anaStats').innerHTML =
        '<div class="stat-box"><span>Tổng số buổi</span><strong>' + a.totalSessions + '</strong></div>' +
        '<div class="stat-box"><span>Tổng lượt hợp lệ</span><strong>' + a.totalCheckins + '</strong></div>' +
        '<div class="stat-box"><span>Trung bình / buổi</span><strong>' + a.avgPerSession + '</strong></div>' +
        '<div class="stat-box"><span>Số người tham gia</span><strong>' + a.perPerson.length + '</strong></div>';

      $('#anaPersonBody').innerHTML = (a.perPerson || []).map(function (p) {
        return '<tr><td data-label="Họ tên"><b>' + esc(p.fullName) + '</b></td><td data-label="Email / Mã">' + esc(p.email || p.userCode) + '</td><td data-label="Đơn vị">' +
          esc(p.unit) + '</td><td data-label="Số buổi có mặt">' + p.attended + '/' + p.totalSessions + '</td><td data-label="Tỷ lệ"><b>' + p.ratePct + '%</b></td><td data-label="Tổng lượt quét">' + p.checkins + '</td></tr>';
      }).join('');

      $('#anaSessionBody').innerHTML = (a.perSession || []).map(function (s) {
        return '<tr><td data-label="Tên buổi"><b>' + esc(s.title) + '</b></td><td data-label="Địa điểm">' + esc(s.locationName || '—') + '</td><td data-label="Loại">' +
          (s.twoPhase ? '2 lượt' : '1 lượt') + '</td><td data-label="Hợp lệ">' + s.validCount + '</td><td data-label="Từ chối / Ngoài vùng">' + s.rejectedCount + '</td></tr>';
      }).join('');
    });
  }

  initConfigBar();
  C.loadRemoteConfig().then(function () {
    initGoogleLogin();
    var savedTok = loadHostAuth();
    if (savedTok) {
      state.hostToken = savedTok;
      $('#hostStatus').textContent = 'Đang khôi phục phiên đăng nhập…';
      loadSessions();
    }
  });
  bindCreateForm();
  bindReportActions();
  bindGroupsAndAnalytics();
})();
