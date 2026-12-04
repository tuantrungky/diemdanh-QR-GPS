(function (root) {
  'use strict';

  var POSTER_SIZES = {
    a4: { w: 1240, h: 1754, mm: [210, 297], label: 'A4 (210×297 mm)' },
    a5: { w: 874, h: 1240, mm: [148, 210], label: 'A5 (148×210 mm)' },
    standee: { w: 800, h: 1600, mm: [100, 200], label: 'Standee để bàn (100×200 mm)' }
  };

  function svgToPngBlob(svgString, w, h, px) {
    if (!svgString) return Promise.reject(new Error('EMPTY_SVG'));
    px = Math.max(128, Math.min(4096, Number(px) || 1024));
    return new Promise(function (resolve, reject) {
      var im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = function () {
        var cv = document.createElement('canvas');
        cv.width = px;
        cv.height = Math.round(px * (h || 1) / (w || 1));
        cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
        var fallbackFromDataUrl = function () {
          try {
            var dataUrl = cv.toDataURL('image/png');
            var b64 = dataUrl.split(',')[1] || '';
            var bin = atob(b64);
            var bytes = new Uint8Array(bin.length);
            for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            var fb = new Blob([bytes], { type: 'image/png' });
            if (fb.size > 0) resolve(fb);
            else reject(new Error('EMPTY_PNG'));
          } catch (e) {
            reject(e);
          }
        };
        if (cv.toBlob) {
          cv.toBlob(function (b) {
            if (b && b.size > 0) resolve(b);
            else fallbackFromDataUrl();
          }, 'image/png');
        } else {
          fallbackFromDataUrl();
        }
      };
      im.onerror = reject;
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgString);
    });
  }

  function downloadBlob(blob, filename) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }

  function wrapLines(ctx, text, maxWidth) {
    var words = String(text || '').split(/\s+/);
    var lines = [];
    var cur = '';
    for (var i = 0; i < words.length; i++) {
      var test = cur ? cur + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxWidth && cur) {
        lines.push(cur);
        cur = words[i];
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function renderPosterCanvas(opts) {
    var spec = POSTER_SIZES[opts.size] || POSTER_SIZES.a4;
    var W = spec.w, H = spec.h;
    var accent = opts.accent || '#c8202f';
    var font = "'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', Arial, sans-serif";

    return new Promise(function (resolve, reject) {
      var im = new Image();
      im.onload = function () {
        var cv = document.createElement('canvas');
        cv.width = W;
        cv.height = H;
        var ctx = cv.getContext('2d');

        // Background
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, W, H);

        // Top accent bar
        var barH = Math.round(H * 0.085);
        ctx.fillStyle = accent;
        ctx.fillRect(0, 0, W, barH);

        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '700 ' + Math.round(W * 0.036) + 'px ' + font;
        ctx.fillText('ĐIỂM DANH BẰNG MÃ QR & VỊ TRÍ GPS', W / 2, barH / 2);

        // Title
        var y = barH + Math.round(H * 0.055);
        ctx.fillStyle = '#111827';
        ctx.font = '700 ' + Math.round(W * 0.048) + 'px ' + font;
        var titleLines = wrapLines(ctx, opts.title || 'PHIÊN ĐIỂM DANH', W * 0.86);
        for (var t = 0; t < Math.min(titleLines.length, 2); t++) {
          ctx.fillText(titleLines[t], W / 2, y);
          y += Math.round(W * 0.06);
        }

        // Subtitle (location / note)
        if (opts.subtitle) {
          ctx.fillStyle = '#4b5563';
          ctx.font = '500 ' + Math.round(W * 0.028) + 'px ' + font;
          var subLines = wrapLines(ctx, opts.subtitle, W * 0.86);
          for (var s = 0; s < Math.min(subLines.length, 2); s++) {
            ctx.fillText(subLines[s], W / 2, y);
            y += Math.round(W * 0.038);
          }
        }

        // QR Frame box
        var qrMaxW = W * 0.62;
        var qrMaxH = H * 0.43;
        var aspect = (opts.qrW || 1) / (opts.qrH || 1);
        var drawW = qrMaxW;
        var drawH = drawW / aspect;
        if (drawH > qrMaxH) {
          drawH = qrMaxH;
          drawW = drawH * aspect;
        }
        var qrX = (W - drawW) / 2;
        var qrY = y + Math.round(H * 0.02);

        ctx.strokeStyle = '#e5e7eb';
        ctx.lineWidth = Math.max(2, Math.round(W * 0.004));
        ctx.strokeRect(qrX - 16, qrY - 16, drawW + 32, drawH + 32);
        ctx.drawImage(im, qrX, qrY, drawW, drawH);

        y = qrY + drawH + Math.round(H * 0.045);

        // Optional 6-digit PIN box
        if (opts.pin) {
          var boxW = Math.round(W * 0.44);
          var boxH = Math.round(H * 0.068);
          var boxX = (W - boxW) / 2;
          ctx.fillStyle = '#fef2f2';
          ctx.fillRect(boxX, y, boxW, boxH);
          ctx.strokeStyle = accent;
          ctx.lineWidth = 3;
          ctx.strokeRect(boxX, y, boxW, boxH);

          ctx.fillStyle = accent;
          ctx.font = '700 ' + Math.round(W * 0.036) + 'px ' + font;
          ctx.fillText('MÃ PIN: ' + opts.pin, W / 2, y + boxH / 2);
          y += boxH + Math.round(H * 0.035);
        }

        // 3-step guide box
        var gPad = Math.round(W * 0.08);
        var gW = W - gPad * 2;
        var gH = Math.round(H * 0.19);
        ctx.fillStyle = '#f9fafb';
        ctx.fillRect(gPad, y, gW, gH);
        ctx.strokeStyle = '#e5e7eb';
        ctx.lineWidth = 2;
        ctx.strokeRect(gPad, y, gW, gH);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#111827';
        ctx.font = '700 ' + Math.round(W * 0.028) + 'px ' + font;
        ctx.fillText('HƯỚNG DẪN ĐIỂM DANH (3 BƯỚC):', gPad + 24, y + Math.round(gH * 0.2));

        ctx.fillStyle = '#374151';
        ctx.font = '500 ' + Math.round(W * 0.024) + 'px ' + font;
        var steps = [
          '1. Mở Camera điện thoại hoặc Zalo để quét mã QR.',
          '2. Nếu mở trong Zalo/FB, chọn "Mở bằng Chrome / Safari".',
          '3. Cho phép quyền Vị trí (GPS) và xác nhận điểm danh.'
        ];
        for (var k = 0; k < steps.length; k++) {
          ctx.fillText(steps[k], gPad + 24, y + Math.round(gH * (0.44 + k * 0.22)));
        }

        // Footer
        ctx.textAlign = 'center';
        ctx.fillStyle = '#6b7280';
        ctx.font = '500 ' + Math.round(W * 0.02) + 'px ' + font;
        var foot = opts.footer || (opts.sessionId ? 'Mã phiên: ' + opts.sessionId : '');
        if (foot) ctx.fillText(foot, W / 2, H - Math.round(H * 0.035));

        resolve(cv);
      };
      im.onerror = function () { reject(new Error('POSTER_SVG_FAIL')); };
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(opts.svg);
    });
  }

  function exportPosterPdf(opts) {
    if (!root.jspdf || !root.jspdf.jsPDF) {
      return Promise.reject(new Error('NO_JSPDF'));
    }
    var spec = POSTER_SIZES[opts.size] || POSTER_SIZES.a4;
    return renderPosterCanvas(opts).then(function (cv) {
      var imgData = cv.toDataURL('image/png');
      var jsPDF = root.jspdf.jsPDF;
      var doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: spec.mm
      });
      doc.addImage(imgData, 'PNG', 0, 0, spec.mm[0], spec.mm[1]);
      var safeName = String(opts.sessionId || 'qr-poster').replace(/[^a-zA-Z0-9_-]/g, '_');
      doc.save('poster-' + safeName + '-' + (opts.size || 'a4') + '.pdf');
    });
  }

  function printPoster(opts) {
    return renderPosterCanvas(opts).then(function (cv) {
      var dataUrl = cv.toDataURL('image/png');
      var win = window.open('', '_blank');
      if (!win) throw new Error('POPUP_BLOCKED');
      win.document.write(
        '<!DOCTYPE html><html><head><title>In Poster QR</title>' +
        '<style>body{margin:0;display:grid;place-items:center;background:#fff}img{max-width:100%;max-height:100vh}@media print{img{width:100%;height:auto}}</style>' +
        '</head><body><img src="' + dataUrl + '" onload="window.print()"></body></html>'
      );
      win.document.close();
    });
  }

  var api = {
    POSTER_SIZES: POSTER_SIZES,
    svgToPngBlob: svgToPngBlob,
    downloadBlob: downloadBlob,
    renderPosterCanvas: renderPosterCanvas,
    exportPosterPdf: exportPosterPdf,
    printPoster: printPoster
  };

  root.QRStudio = root.QRStudio || {};
  root.QRStudio.Export = api;
})(typeof window !== 'undefined' ? window : globalThis);
