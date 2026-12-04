(function (root) {
  'use strict';

  function renderSvgToCanvas(svgString, w, h, targetWidth) {
    targetWidth = targetWidth || 640;
    return new Promise(function (resolve, reject) {
      var im = new Image();
      im.onload = function () {
        var cv = document.createElement('canvas');
        cv.width = targetWidth;
        cv.height = Math.round(targetWidth * (h || 1) / (w || 1));
        var ctx = cv.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.drawImage(im, 0, 0, cv.width, cv.height);
        resolve(cv);
      };
      im.onerror = function () {
        reject(new Error('SVG_RENDER_FAIL'));
      };
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgString);
    });
  }

  function verifyQrSvg(svgString, expectedText, w, h) {
    return renderSvgToCanvas(svgString, w, h, 640).then(function (cv) {
      var ctx = cv.getContext('2d');

      var tryJsQR = function () {
        if (typeof root.jsQR !== 'function') {
          return {
            ok: false,
            decoded: null,
            match: false,
            engine: 'none',
            message: 'Chưa tải được thư viện quét thử (jsQR). Hãy quét thử trực tiếp bằng điện thoại.'
          };
        }
        var imgData = ctx.getImageData(0, 0, cv.width, cv.height);
        var code = root.jsQR(imgData.data, cv.width, cv.height, { inversionAttempts: 'dontInvert' });
        if (!code || !code.data) {
          return {
            ok: false,
            decoded: null,
            match: false,
            engine: 'jsQR',
            message: 'Không giải mã được QR! Hãy giảm kích thước logo, tăng độ tương phản hoặc giữ viền ≥ 4 ô.'
          };
        }
        var match = code.data === expectedText;
        return {
          ok: match,
          decoded: code.data,
          match: match,
          engine: 'jsQR',
          message: match
            ? 'Quét thử thành công (jsQR): nội dung khớp 100%.'
            : 'Quét được nhưng nội dung lệch với dữ liệu gốc.'
        };
      };

      if (typeof root.BarcodeDetector === 'function') {
        try {
          var detector = new root.BarcodeDetector({ formats: ['qr_code'] });
          return detector.detect(cv).then(function (codes) {
            if (codes && codes.length && codes[0].rawValue) {
              var val = codes[0].rawValue;
              var match = val === expectedText;
              return {
                ok: match,
                decoded: val,
                match: match,
                engine: 'BarcodeDetector',
                message: match
                  ? 'Quét thử thành công (BarcodeDetector): nội dung khớp 100%.'
                  : 'Quét được nhưng nội dung lệch với dữ liệu gốc.'
              };
            }
            return tryJsQR();
          }).catch(function () {
            return tryJsQR();
          });
        } catch (e) {
          return tryJsQR();
        }
      }

      return tryJsQR();
    });
  }

  var api = {
    verifyQrSvg: verifyQrSvg
  };

  root.QRStudio = root.QRStudio || {};
  root.QRStudio.Verify = api;
})(typeof window !== 'undefined' ? window : globalThis);
