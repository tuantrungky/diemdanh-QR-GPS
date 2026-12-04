(function (root) {
  'use strict';

  var JSQR_CDN = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js';
  var JSQR_SRI = 'sha384-hStSInNIZ8ljtOVrmrgf7zdHMapaLBWoSnPTtF0nzsybp4+LuhDz6sHuEVpWIX8o';
  var stream = null;
  var rafId = 0;
  var activeCallback = null;
  var modalEl = null;

  function ensureJsQR() {
    if (typeof root.jsQR === 'function') return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = JSQR_CDN;
      s.integrity = JSQR_SRI;
      s.crossOrigin = 'anonymous';
      s.onload = resolve;
      s.onerror = function () { reject(new Error('LOAD_JSQR_FAIL')); };
      document.head.appendChild(s);
    });
  }

  function ensureModal() {
    if (modalEl) return modalEl;
    var wrap = document.createElement('div');
    wrap.id = 'qrScannerModal';
    wrap.className = 'modal-backdrop';
    wrap.hidden = true;
    wrap.innerHTML =
      '<div class="modal" style="width:min(480px,100%)" role="dialog" aria-modal="true" aria-labelledby="scanModalTitle">' +
        '<div class="modal-head">' +
          '<h2 id="scanModalTitle">Quét mã QR Điểm danh</h2>' +
          '<button type="button" class="btn sm" id="qrScanClose">Đóng</button>' +
        '</div>' +
        '<div class="scanner-box">' +
          '<video id="qrScanVideo" class="scanner-video" playsinline muted></video>' +
          '<div class="scanner-frame" aria-hidden="true"></div>' +
        '</div>' +
        '<p class="hint" id="qrScanStatus" style="margin:0;text-align:center">Đang mở camera sau…</p>' +
        '<div class="row" style="justify-content:center;gap:10px">' +
          '<label class="btn sm" for="qrScanFile" style="margin:0;cursor:pointer">Chụp / Chọn ảnh QR từ máy</label>' +
          '<input type="file" id="qrScanFile" accept="image/*" capture="environment" hidden>' +
        '</div>' +
      '</div>';
    document.body.appendChild(wrap);
    modalEl = wrap;

    wrap.querySelector('#qrScanClose').onclick = close;
    wrap.onclick = function (e) {
      if (e.target === wrap) close();
    };
    wrap.querySelector('#qrScanFile').onchange = handleFileUpload;
    return modalEl;
  }

  function stopStream() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (stream) {
      try {
        stream.getTracks().forEach(function (t) { t.stop(); });
      } catch (e) { /* ignore */ }
      stream = null;
    }
    var video = modalEl ? modalEl.querySelector('#qrScanVideo') : null;
    if (video) video.srcObject = null;
  }

  function close() {
    stopStream();
    if (modalEl) modalEl.hidden = true;
    activeCallback = null;
  }

  function onFound(rawText) {
    var cb = activeCallback;
    close();
    if (typeof cb === 'function') cb(rawText);
  }

  function handleFileUpload(e) {
    var file = e.target.files[0];
    if (!file) return;
    var status = modalEl.querySelector('#qrScanStatus');
    status.textContent = 'Đang đọc mã QR từ ảnh…';
    var r = new FileReader();
    r.onload = function () {
      var im = new Image();
      im.onload = function () {
        var cv = document.createElement('canvas');
        var maxDim = 960;
        var scale = Math.min(1, maxDim / Math.max(im.naturalWidth || 1, im.naturalHeight || 1));
        cv.width = Math.round((im.naturalWidth || 640) * scale);
        cv.height = Math.round((im.naturalHeight || 480) * scale);
        var ctx = cv.getContext('2d');
        ctx.drawImage(im, 0, 0, cv.width, cv.height);

        var tryJsQr = function () {
          ensureJsQR().then(function () {
            var imgData = ctx.getImageData(0, 0, cv.width, cv.height);
            var code = root.jsQR(imgData.data, cv.width, cv.height);
            if (code && code.data) onFound(code.data);
            else status.textContent = 'Không thấy mã QR trong ảnh này. Hãy thử chụp rõ hơn.';
          }).catch(function () {
            status.textContent = 'Không tải được bộ giải mã QR.';
          });
        };

        if (typeof root.BarcodeDetector === 'function') {
          try {
            new root.BarcodeDetector({ formats: ['qr_code'] }).detect(cv).then(function (codes) {
              if (codes && codes.length && codes[0].rawValue) onFound(codes[0].rawValue);
              else tryJsQr();
            }).catch(tryJsQr);
          } catch (err) {
            tryJsQr();
          }
        } else {
          tryJsQr();
        }
      };
      im.src = r.result;
    };
    r.readAsDataURL(file);
    e.target.value = '';
  }

  function open(onDecoded) {
    ensureModal();
    activeCallback = onDecoded;
    modalEl.hidden = false;
    var video = modalEl.querySelector('#qrScanVideo');
    var status = modalEl.querySelector('#qrScanStatus');
    status.textContent = 'Đang xin quyền camera…';

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      status.textContent = 'Trình duyệt không mở được camera trực tiếp. Hãy dùng nút "Chụp / Chọn ảnh QR từ máy".';
      return;
    }

    var detector = null;
    if (typeof root.BarcodeDetector === 'function') {
      try { detector = new root.BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { detector = null; }
    }

    var readyPromise = detector ? Promise.resolve() : ensureJsQR();
    var cv = document.createElement('canvas');
    var ctx = cv.getContext('2d', { willReadFrequently: true });
    var busy = false;

    Promise.all([
      readyPromise,
      navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
    ]).then(function (results) {
      stream = results[1];
      if (modalEl.hidden) {
        stopStream();
        return;
      }
      video.srcObject = stream;
      return video.play();
    }).then(function () {
      if (!stream) return;
      status.textContent = 'Đưa mã QR vào giữa khung hình…';

      var scanLoop = function () {
        if (!stream || modalEl.hidden) return;
        if (video.readyState >= 2 && video.videoWidth > 0 && !busy) {
          if (detector) {
            busy = true;
            detector.detect(video).then(function (codes) {
              busy = false;
              if (codes && codes.length && codes[0].rawValue) {
                onFound(codes[0].rawValue);
              }
            }).catch(function () { busy = false; });
          } else if (typeof root.jsQR === 'function') {
            var w = Math.min(640, video.videoWidth);
            var h = Math.round(w * video.videoHeight / video.videoWidth);
            if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
            ctx.drawImage(video, 0, 0, w, h);
            var imgData = ctx.getImageData(0, 0, w, h);
            var code = root.jsQR(imgData.data, w, h, { inversionAttempts: 'dontInvert' });
            if (code && code.data) {
              onFound(code.data);
              return;
            }
          }
        }
        rafId = requestAnimationFrame(scanLoop);
      };
      rafId = requestAnimationFrame(scanLoop);
    }).catch(function () {
      status.textContent = 'Không mở được camera (hoặc bị từ chối quyền). Hãy dùng nút "Chụp / Chọn ảnh QR từ máy" bên dưới.';
    });
  }

  function parseAttendanceQr(rawText) {
    var txt = String(rawText || '').trim();
    if (!txt) return null;
    try {
      var u = new URL(txt, location.href);
      var s = u.searchParams.get('s');
      if (s) return { sessionId: s, token: u.searchParams.get('t') || '', url: txt };
    } catch (e) { /* not a full URL */ }
    if (/^[0-9A-Za-z_-]{4,24}$/.test(txt)) {
      return { sessionId: txt, token: '', url: '' };
    }
    return { sessionId: '', token: '', url: txt };
  }

  function handleAttendanceQr(rawText, onSamePage) {
    var parsed = parseAttendanceQr(rawText);
    if (!parsed) return;
    if (parsed.sessionId) {
      if (typeof onSamePage === 'function') {
        onSamePage(parsed);
        return;
      }
      var q = new URLSearchParams({ s: parsed.sessionId });
      if (parsed.token) q.set('t', parsed.token);
      location.href = 'checkin.html?' + q.toString();
      return;
    }
    if (/^https?:\/\//i.test(parsed.url)) {
      location.href = parsed.url;
    } else {
      alert('Nội dung mã QR: ' + rawText);
    }
  }

  root.DiemDanhScanner = {
    open: open,
    close: close,
    parseAttendanceQr: parseAttendanceQr,
    handleAttendanceQr: handleAttendanceQr
  };
})(typeof window !== 'undefined' ? window : globalThis);
