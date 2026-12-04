(function () {
  'use strict';

  var C = window.DiemDanhConfig;
  var $ = function (s) { return document.querySelector(s); };
  var params = new URLSearchParams(location.search);
  var PROFILE_KEY = 'diemdanh_profile_v1';

  if (window.DiemDanhNav) window.DiemDanhNav.init('checkin', 'index.html');

  var state = {
    sessionId: params.get('s') || '',
    token: params.get('t') || '',
    fillTicket: '',
    tokenTimerId: 0,
    tokenDeadlineMs: 0,
    tokenTotalSec: 90,
    session: null,
    idToken: '',
    googleUser: null,
    map: null,
    userMarker: null,
    accCircle: null
  };

  function toast(m) {
    var t = $('#toast');
    t.textContent = m;
    t.classList.add('show');
    setTimeout(function () { t.classList.remove('show'); }, 2600);
  }

  function loadSavedProfile() {
    try {
      var p = JSON.parse(localStorage.getItem(PROFILE_KEY) || '{}') || {};
      if (p.fullName && !$('#inpName').value) $('#inpName').value = p.fullName;
      if (p.userCode && !$('#inpCode').value) $('#inpCode').value = p.userCode;
      if (p.unit && !$('#inpUnit').value) $('#inpUnit').value = p.unit;
    } catch (e) { /* ignore */ }
  }

  function saveProfile() {
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify({
        fullName: $('#inpName').value.trim(),
        userCode: $('#inpCode').value.trim(),
        unit: $('#inpUnit').value.trim()
      }));
    } catch (e) { /* ignore */ }
  }

  function formatDateTimeVi(val, fallbackText) {
    if (!val) return fallbackText;
    var ms = typeof val === 'number' ? val : Date.parse(val);
    if (!isFinite(ms)) return String(val);
    var d = new Date(ms);
    var pad = function (n) { return n < 10 ? '0' + n : String(n); };
    return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ' · ' +
      pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear();
  }

  function renderSessionTimes(s) {
    $('#sStartVal').textContent = formatDateTimeVi(s.startTime, 'Mở ngay');
    $('#sEndVal').textContent = formatDateTimeVi(s.endTime, 'Không giới hạn');

    var nowMs = s.serverTime || Date.now();
    var stMs = s.startTime ? Date.parse(s.startTime) : NaN;
    var enMs = s.endTime ? Date.parse(s.endTime) : NaN;
    var label = '';
    if (!s.active) label = '(Đã đóng)';
    else if (isFinite(stMs) && nowMs < stMs) label = '(Chưa tới giờ)';
    else if (isFinite(enMs) && nowMs > enMs) label = '(Đã kết thúc)';
    else label = '(Đang diễn ra)';
    $('#sTimeStatus').textContent = label;
  }

  function stopTokenCountdown() {
    if (state.tokenTimerId) {
      clearInterval(state.tokenTimerId);
      state.tokenTimerId = 0;
    }
  }

  function startTokenCountdown(s) {
    stopTokenCountdown();
    var box = $('#tokenTimerBox');
    if (s.qrMode !== 'rotating') {
      box.hidden = true;
      return;
    }
    box.hidden = false;

    if (s.tokenStatus !== 'VALID' || !s.fillTicket) {
      box.className = 'token-timer expired';
      $('#tokenTimerBar').style.width = '0%';
      $('#tokenTimerText').textContent = s.tokenStatus === 'MISSING'
        ? 'Phiên dùng QR xoay: bấm "Quét lại QR mới" hướng vào màn hình chiếu.'
        : 'Mã QR xoay vừa hết hạn! Bấm "Quét lại QR mới" để lấy mã đang chiếu.';
      return;
    }

    state.tokenTotalSec = Math.max(30, Number(s.tokenExpiresInSec) || 90);
    state.tokenDeadlineMs = Date.now() + state.tokenTotalSec * 1000;

    var updateTick = function () {
      var remain = Math.max(0, Math.ceil((state.tokenDeadlineMs - Date.now()) / 1000));
      var pct = Math.max(0, Math.min(100, (remain / state.tokenTotalSec) * 100));
      $('#tokenTimerBar').style.width = pct.toFixed(1) + '%';

      if (remain <= 0) {
        stopTokenCountdown();
        box.className = 'token-timer expired';
        $('#tokenTimerText').textContent = 'Hết thời gian hoàn tất (90 giây)! Bấm "Quét lại QR mới" để gia hạn.';
      } else if (remain <= 30) {
        box.className = 'token-timer warn';
        $('#tokenTimerText').textContent = 'Sắp hết giờ điền thông tin: còn ' + remain + 's (hãy bấm Điểm danh ngay)';
      } else {
        box.className = 'token-timer ok';
        $('#tokenTimerText').textContent = 'Đã giữ chỗ QR xoay — còn ' + remain + 's để hoàn tất & bấm Điểm danh';
      }
    };
    updateTick();
    state.tokenTimerId = setInterval(updateTick, 1000);
  }

  function showResult(kind, title, body, opts) {
    opts = opts || {};
    var box = $('#resBox');
    box.hidden = false;
    box.className = 'res-box ' + kind;
    $('#resTitle').textContent = title;
    $('#resBody').textContent = body;
    $('#btnRetry').hidden = !opts.retry;

    var formUrl = (state.session && state.session.exceptionFormUrl) || C.getConfig().exceptionFormUrl;
    var exBtn = $('#btnException');
    if (opts.exception && formUrl) {
      exBtn.hidden = false;
      exBtn.href = formUrl;
    } else {
      exBtn.hidden = true;
    }
  }

  function initInAppWarning() {
    var app = C.detectInAppBrowser();
    if (!app) return;
    $('#inappBanner').hidden = false;
    $('#inappName').textContent = app;
    $('#btnCopyUrl').onclick = function () {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(location.href).then(function () {
          toast('Đã sao chép liên kết. Hãy dán vào Chrome hoặc Safari.');
        });
      } else {
        try {
          var ta = document.createElement('textarea');
          ta.value = location.href;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          var copied = document.execCommand('copy');
          ta.remove();
          toast(copied ? 'Đã sao chép liên kết. Hãy dán vào Chrome hoặc Safari.' : 'Hãy chọn và sao chép liên kết trên thanh địa chỉ trình duyệt.');
        } catch (e) {
          toast('Hãy sao chép liên kết trên thanh địa chỉ để mở bằng Chrome hoặc Safari.');
        }
      }
    };
  }

  function initGoogleSignIn() {
    var cid = C.getConfig().googleClientId;
    if (!cid) return;
    $('#gisBox').hidden = false;

    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      if (window.google && window.google.accounts && window.google.accounts.id) {
        clearInterval(timer);
        window.google.accounts.id.initialize({
          client_id: cid,
          callback: function (resp) {
            state.idToken = resp.credential || '';
            try {
              var payload = JSON.parse(atob(state.idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
              state.googleUser = { email: payload.email || '', name: payload.name || '' };
              $('#gisUserInfo').textContent = 'Đã đăng nhập: ' + state.googleUser.email;
              if (!$('#inpName').value && state.googleUser.name) $('#inpName').value = state.googleUser.name;
            } catch (e) {
              $('#gisUserInfo').textContent = 'Đã đăng nhập Google.';
            }
          }
        });
        window.google.accounts.id.renderButton($('#gSignInBtn'), { theme: 'outline', size: 'large' });
      } else if (tries > 25) {
        clearInterval(timer);
      }
    }, 200);
  }

  function showUserLocationOnMap(lat, lng, accuracy) {
    if (typeof L === 'undefined') return;
    $('#mapWrap').hidden = false;
    if (!state.map) {
      state.map = L.map('map').setView([lat, lng], 17);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© OpenStreetMap'
      }).addTo(state.map);
    } else {
      state.map.setView([lat, lng], 17);
    }
    if (state.userMarker) state.userMarker.remove();
    if (state.accCircle) state.accCircle.remove();
    state.userMarker = L.circleMarker([lat, lng], {
      radius: 8, color: '#0f766e', fillColor: '#14b8a6', fillOpacity: 0.95
    }).addTo(state.map).bindPopup('Vị trí của bạn (±' + Math.round(accuracy) + 'm)').openPopup();
    state.accCircle = L.circle([lat, lng], {
      radius: Math.max(10, accuracy),
      color: '#0f766e',
      fillColor: '#14b8a6',
      fillOpacity: 0.14
    }).addTo(state.map);
    setTimeout(function () { state.map.invalidateSize(); }, 150);
  }

  function loadSession(sid, tok) {
    if (tok !== undefined) state.token = tok;
    var cfg = C.getConfig();
    if (!cfg.apiUrl) {
      $('#setupCard').hidden = false;
      $('#apiMissingBox').hidden = false;
      $('#manualSid').value = sid || '';
      return;
    }
    if (!sid) {
      $('#setupCard').hidden = false;
      return;
    }

    C.callApi({ action: 'getSessionPublic', sessionId: sid, token: state.token }).then(function (res) {
      if (!res.ok) {
        $('#setupCard').hidden = false;
        showResult('fail', 'Không tải được phiên điểm danh', 'Mã lỗi: ' + (res.error || 'UNKNOWN'), { retry: true });
        return;
      }
      var s = res.session;
      state.session = s;
      state.sessionId = s.sessionId;
      state.fillTicket = s.fillTicket || '';

      $('#setupCard').hidden = true;
      $('#sessionCard').hidden = false;
      $('#formCard').hidden = false;
      $('#sTitle').textContent = s.title;
      $('#sMeta').textContent =
        (s.locationName ? 'Địa điểm: ' + s.locationName + ' · ' : '') +
        'Phạm vi cho phép: ' + s.effectiveRadius + 'm · ' +
        (s.accessMode === 'roster' ? 'Theo danh sách' : 'Phiên mở') +
        (s.qrMode === 'rotating' ? ' · QR xoay' : ' · QR cố định');

      renderSessionTimes(s);
      startTokenCountdown(s);

      $('#pinBox').hidden = !s.requirePin;
      var phaseBadge = $('#phaseBadge');
      if (s.twoPhase) {
        phaseBadge.hidden = false;
        phaseBadge.textContent = s.currentPhase === 'OUT' ? 'Đang mở: Lượt RA (Cuối giờ)' : 'Đang mở: Lượt VÀO (Đầu giờ)';
      } else {
        phaseBadge.hidden = true;
      }

      if (s.requireGoogle) {
        $('#gisBox').hidden = false;
        $('#gisLabel').textContent = 'Bắt buộc đăng nhập Google (phiên này chống điểm danh hộ) *';
      }

      $('#reqName').textContent = s.accessMode === 'roster' ? '(tự điền nếu khớp)' : '*';
      $('#reqCode').textContent = s.accessMode === 'roster' ? (s.requireGoogle ? '(không cần nếu đã đăng nhập Google)' : '(hoặc đăng nhập Google)') : '*';

      if (!s.active) {
        showResult('warn', 'Phiên đã đóng', 'Chủ trì đã đóng phiên điểm danh này.');
      }
    }).catch(function (e) {
      $('#setupCard').hidden = false;
      showResult('fail', 'Lỗi kết nối máy chủ', e.message, { retry: true });
    });
  }

  function openInAppScanner() {
    if (!window.DiemDanhScanner) return toast('Chưa tải được bộ quét QR.');
    window.DiemDanhScanner.open(function (rawText) {
      window.DiemDanhScanner.handleAttendanceQr(rawText, function (parsed) {
        state.sessionId = parsed.sessionId;
        state.token = parsed.token || '';
        try {
          var q = new URLSearchParams({ s: state.sessionId });
          if (state.token) q.set('t', state.token);
          history.replaceState(null, '', 'checkin.html?' + q.toString());
        } catch (e) {}
        $('#resBox').hidden = true;
        toast('Đã quét mã QR mới!');
        loadSession(state.sessionId, state.token);
      });
    });
  }

  function collectBestGps(durationMs) {
    return new Promise(function (resolve, reject) {
      if (!navigator.geolocation) {
        return reject(new Error('Trình duyệt không hỗ trợ định vị GPS.'));
      }
      C.showLoading('Đang đo vị trí GPS chính xác (4 giây)…');
      var samples = [];
      var settled = false;
      var watchId = navigator.geolocation.watchPosition(
        function (pos) {
          samples.push(pos.coords);
          var txt = 'Đang đo GPS… (mẫu ' + samples.length + ', sai số tốt nhất ~' +
            Math.round(Math.min.apply(null, samples.map(function (c) { return c.accuracy; }))) + 'm)';
          $('#gpsProgress').textContent = txt;
          C.updateLoadingText(txt);
        },
        function (err) {
          if (settled) return;
          settled = true;
          navigator.geolocation.clearWatch(watchId);
          C.hideLoading();
          var msg = err.code === 1
            ? 'Bạn đã từ chối quyền Vị trí. Hãy bật quyền Vị trí trong cài đặt trình duyệt.'
            : (err.code === 2 ? 'Không thu được tín hiệu GPS. Hãy bật GPS / Vị trí chính xác và thử lại.' : 'Hết thời gian lấy GPS.');
          reject(new Error(msg));
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
      );

      setTimeout(function () {
        if (settled) return;
        settled = true;
        navigator.geolocation.clearWatch(watchId);
        C.hideLoading();
        if (!samples.length) {
          return reject(new Error('Không nhận được mẫu GPS nào. Hãy di chuyển gần cửa sổ hoặc bật Vị trí chính xác.'));
        }
        var best = samples.reduce(function (a, b) { return b.accuracy < a.accuracy ? b : a; });
        resolve(best);
      }, durationMs || 4000);
    });
  }

  function mapErrorText(code, res) {
    switch (code) {
      case 'SESSION_INACTIVE': return 'Phiên điểm danh hiện đang đóng.';
      case 'NOT_STARTED': return 'Phiên điểm danh chưa tới giờ bắt đầu.';
      case 'ENDED': return 'Phiên điểm danh đã hết giờ.';
      case 'TOKEN_EXPIRED': return 'Mã QR xoay (hoặc vé 90 giây) đã hết hạn. Hãy bấm "Quét lại QR mới" ở trên.';
      case 'PIN_REQUIRED': return 'Phiên này yêu cầu nhập mã PIN do chủ trì cung cấp.';
      case 'PIN_INVALID': return 'Mã PIN không đúng. Vui lòng kiểm tra lại.';
      case 'PIN_LOCKED': return 'Bạn đã nhập sai mã PIN quá 5 lần. Vui lòng chờ 10 phút hoặc liên hệ chủ trì.';
      case 'GOOGLE_LOGIN_REQUIRED': return 'Phiên này bắt buộc đăng nhập Google ở Bước 1 để chống điểm danh hộ.';
      case 'NOT_IN_ROSTER': return 'Email hoặc Mã của bạn không nằm trong danh sách lớp/cuộc họp này.';
      case 'IDENTITY_REQUIRED': return 'Vui lòng nhập Họ tên và (Mã NV/MSSV hoặc đăng nhập Google).';
      case 'ALREADY_CHECKED_IN': return 'Bạn đã điểm danh ' + (res.phase === 'OUT' ? 'lượt RA ' : 'lượt VÀO ') + 'của phiên này rồi (' + (res.existingStatus || '') + ' lúc ' + (res.existingTime || '') + ').';
      case 'INVALID_PIN': return 'PIN phải gồm 6–8 chữ số.';
      case 'SERVER_BUSY': return 'Hệ thống đang bận, vui lòng bấm Gửi lại sau vài giây.';
      case 'INTERNAL_ERROR': return 'Hệ thống gặp sự cố tạm thời. Vui lòng thử lại sau ít phút hoặc báo chủ trì.';
      default: return 'Có lỗi không xác định (mã: ' + code + '). Vui lòng thử lại hoặc báo chủ trì.';
    }
  }

  function doCheckin() {
    if (!state.session) return;
    if (state.session.requireGoogle && !state.idToken) {
      return toast('Phiên này bắt buộc đăng nhập Google ở Bước 1.');
    }
    if (!$('#chkConsent').checked) {
      return toast('Vui lòng tick đồng ý cung cấp toạ độ GPS trước khi điểm danh.');
    }
    if (state.session.requirePin && !$('#inpPin').value.trim()) {
      return toast('Vui lòng nhập mã PIN tại chỗ.');
    }
    if (state.session.qrMode === 'rotating' && !state.fillTicket && !state.token) {
      return toast('Hãy bấm "Quét lại QR mới" trên màn hình chiếu trước.');
    }

    saveProfile();

    var btn = $('#btnCheckin');
    btn.disabled = true;
    $('#gpsProgress').hidden = false;
    $('#gpsProgress').textContent = 'Đang lấy tín hiệu GPS chính xác (4 giây)…';
    $('#resBox').hidden = true;

    collectBestGps(4000).then(function (coords) {
      $('#gpsProgress').textContent = 'Đang gửi dữ liệu điểm danh…';
      showUserLocationOnMap(coords.latitude, coords.longitude, coords.accuracy);

      return C.callApi({
        action: 'submitCheckin',
        sessionId: state.session.sessionId,
        token: state.token,
        fillTicket: state.fillTicket,
        pin: $('#inpPin').value.trim(),
        idToken: state.idToken,
        fullName: $('#inpName').value.trim(),
        userCode: $('#inpCode').value.trim(),
        unit: $('#inpUnit').value.trim(),
        lat: coords.latitude,
        lng: coords.longitude,
        accuracy: coords.accuracy,
        deviceHash: C.getDeviceHash(),
        userAgent: navigator.userAgent
      });
    }).then(function (res) {
      btn.disabled = false;
      $('#gpsProgress').hidden = true;
      if (!res.ok) {
        showResult('fail', 'Không thể điểm danh', mapErrorText(res.error, res), {
          retry: true,
          exception: res.error !== 'ALREADY_CHECKED_IN'
        });
        return;
      }

      stopTokenCountdown();
      var detail = (res.twoPhase ? ('[Lượt ' + (res.phase === 'OUT' ? 'RA' : 'VÀO') + '] ') : '') +
        'Người điểm danh: ' + res.fullName + ' · Thời gian: ' + res.timestamp +
        ' · Khoảng cách: ' + res.distance + 'm (bán kính ' + res.effectiveRadius + 'm, sai số GPS ±' + res.accuracy + 'm).';
      if (res.status === 'VALID') {
        showResult('ok', 'Điểm danh thành công!', detail + (res.mailSent ? ' Đã gửi email xác nhận.' : ''));
      } else if (res.status === 'BORDERLINE') {
        showResult('warn', 'Ghi nhận (Sát biên — chờ chủ trì duyệt)', detail, { exception: true });
      } else if (res.status === 'LOW_ACCURACY') {
        showResult('fail', 'GPS chưa đủ chính xác (±' + res.accuracy + 'm)', detail + ' Hãy đứng gần cửa sổ/ngoài trời và thử lại.', { retry: true, exception: true });
      } else {
        showResult('fail', 'Ngoài phạm vi điểm danh (' + res.distance + 'm)', detail, { retry: true, exception: true });
      }
    }).catch(function (err) {
      btn.disabled = false;
      $('#gpsProgress').hidden = true;
      showResult('fail', 'Chưa điểm danh được', err.message, { retry: true, exception: true });
    });
  }

  $('#btnCheckin').onclick = doCheckin;
  $('#btnRetry').onclick = doCheckin;
  $('#btnScanQrTop').onclick = openInAppScanner;
  $('#btnScanQrSetup').onclick = openInAppScanner;
  $('#btnRescanToken').onclick = openInAppScanner;
  $('#btnSaveApi').onclick = function () {
    C.saveConfig({ apiUrl: $('#manualApi').value });
    $('#apiMissingBox').hidden = true;
    loadSession($('#manualSid').value.trim() || state.sessionId);
  };
  $('#btnLoadSid').onclick = function () {
    loadSession($('#manualSid').value.trim(), '');
  };

  loadSavedProfile();
  initInAppWarning();
  ['#inpName', '#inpCode', '#inpUnit', '#inpPin', '#manualSid'].forEach(function (sel) {
    var el = $(sel);
    if (!el) return;
    el.addEventListener('focus', function () {
      if (window.innerWidth <= 768 && el.scrollIntoView) {
        setTimeout(function () {
          try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
        }, 250);
      }
    });
  });
  C.loadRemoteConfig().then(function () {
    initGoogleSignIn();
    loadSession(state.sessionId);
  });
})();
