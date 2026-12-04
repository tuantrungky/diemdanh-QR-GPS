/**
 * Sheet.gs — quản lý schema Google Sheet, menu quản trị và hàm tiện ích server.
 */
var SCHEMA = {
  Hosts: ['Email', 'FullName', 'Role', 'Active', 'CreatedAt'],
  Sessions: [
    'SessionId', 'HostEmail', 'Title', 'LocationName', 'Lat', 'Lng',
    'HostAccuracy', 'Radius_m', 'QrMode', 'RotateSec', 'AccessMode',
    'PinHash', 'StartTime', 'EndTime', 'Active', 'EmailConfirm',
    'EmailSummary', 'CreatedAt', 'RequireGoogle', 'TwoPhase', 'CurrentPhase', 'StyleJson'
  ],
  Roster: ['SessionId', 'Email', 'UserCode', 'FullName', 'Unit'],
  Attendance: [
    'Timestamp', 'SessionId', 'Email', 'UserCode', 'FullName', 'Unit',
    'Lat', 'Lng', 'Accuracy', 'Distance_m', 'EffectiveRadius_m',
    'Status', 'Flags', 'DeviceHash', 'UserAgent', 'ReviewedBy', 'Note', 'Phase'
  ],
  Groups: ['GroupId', 'HostEmail', 'GroupName', 'MembersJson', 'UpdatedAt'],
  Exceptions: ['Timestamp', 'SessionId', 'Email', 'UserCode', 'FullName', 'Reason', 'Status', 'ReviewedBy'],
  Config: ['Key', 'Value', 'Description']
};

function getSs_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getSheet_(name) {
  var ss = getSs_();
  var sh = ss.getSheetByName(name);
  if (!sh) throw new Error('MISSING_SHEET_' + name + '_RUN_SETUP');
  return sh;
}

/** Chạy 1 lần đầu tiên từ Apps Script Editor hoặc menu Sheet để tạo đủ 6 bảng. */
function setupDatabase() {
  var ss = getSs_();
  Object.keys(SCHEMA).forEach(function (name) {
    var sh = ss.getSheetByName(name);
    var headers = SCHEMA[name];
    if (!sh) {
      sh = ss.insertSheet(name);
      sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#f3f4f6');
      sh.setFrozenRows(1);
    } else if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#f3f4f6');
      sh.setFrozenRows(1);
    } else {
      // Nâng cấp an toàn: nối thêm các cột mới vào cuối hàng tiêu đề nếu sheet cũ thiếu cột
      var lastCol = sh.getLastColumn();
      var existing = lastCol > 0 ? sh.getRange(1, 1, 1, lastCol).getValues()[0] : [];
      var missing = headers.slice(existing.length);
      if (missing.length) {
        sh.getRange(1, existing.length + 1, 1, missing.length).setValues([missing]).setFontWeight('bold').setBackground('#f3f4f6');
      }
    }
  });

  // Khởi tạo Config mặc định nếu trống
  var cfgSh = ss.getSheetByName('Config');
  if (cfgSh.getLastRow() <= 1) {
    cfgSh.getRange(2, 1, 3, 3).setValues([
      ['TIMEZONE', 'Asia/Ho_Chi_Minh', 'Múi giờ hiển thị'],
      ['RETENTION_DAYS', '180', 'Số ngày lưu trữ dữ liệu tham khảo'],
      ['EXCEPTION_FORM_URL', '', 'Link Google Form giải trình (tuỳ chọn)']
    ]);
  }

  // Tự thêm chủ sở hữu Sheet vào bảng Hosts nếu bảng Hosts đang trống
  var hostSh = ss.getSheetByName('Hosts');
  if (hostSh.getLastRow() <= 1) {
    var owner = '';
    try { owner = Session.getEffectiveUser().getEmail() || ''; } catch (e) {}
    if (owner) {
      hostSh.appendRow([owner.toLowerCase(), 'Quản trị hệ thống', 'admin', true, new Date().toISOString()]);
    }
  }
  getServerSecret_();
  return 'Đã khởi tạo / cập nhật xong 7 bảng trong Google Sheet.';
}

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Điểm danh QR-GPS')
    .addItem('1. Khởi tạo bảng (Setup)', 'menuSetupDatabase_')
    .addItem('2. Xem quota email còn lại hôm nay', 'menuShowQuota_')
    .addItem('3. Gửi tổng kết các phiên đã kết thúc', 'menuRunScheduled_')
    .addToUi();
}

function menuSetupDatabase_() {
  var msg = setupDatabase();
  SpreadsheetApp.getUi().alert(msg);
}

function menuShowQuota_() {
  var q = getRemainingMailQuota_();
  SpreadsheetApp.getUi().alert('Quota gửi email còn lại hôm nay (Gmail): ' + q + ' người nhận.');
}

function menuRunScheduled_() {
  var count = processScheduledTasks();
  SpreadsheetApp.getUi().alert('Đã kiểm tra và gửi tổng kết cho ' + count + ' phiên.');
}

function readObjects_(sheetName) {
  var sh = getSheet_(sheetName);
  var lastRow = sh.getLastRow();
  var headers = SCHEMA[sheetName];
  if (lastRow < 2) return [];
  var values = sh.getRange(2, 1, lastRow - 1, headers.length).getValues();
  var out = [];
  for (var r = 0; r < values.length; r++) {
    var obj = { _row: r + 2 };
    for (var c = 0; c < headers.length; c++) {
      obj[headers[c]] = values[r][c];
    }
    out.push(obj);
  }
  return out;
}

/** Chỉ đọc các dòng thuộc một sessionId (tránh quét toàn bộ sheet ở đường nóng). */
function readObjectsBySession_(sheetName, sessionId) {
  var sid = String(sessionId || '');
  var sh = getSheet_(sheetName);
  var lastRow = sh.getLastRow();
  var headers = SCHEMA[sheetName];
  if (lastRow < 2) return [];
  var sidCol = headers.indexOf('SessionId') + 1;
  if (sidCol <= 0) return readObjects_(sheetName);

  var sidVals = sh.getRange(2, sidCol, lastRow - 1, 1).getValues();
  var rows = [];
  for (var i = 0; i < sidVals.length; i++) {
    if (String(sidVals[i][0]) === sid) rows.push(i + 2);
  }
  if (!rows.length) return [];

  // Gom các dòng liên tiếp thành ít lượt getRange nhất
  var out = [];
  var rIdx = 0;
  while (rIdx < rows.length) {
    var startRow = rows[rIdx];
    var count = 1;
    while (rIdx + count < rows.length && rows[rIdx + count] === startRow + count) {
      count++;
    }
    var values = sh.getRange(startRow, 1, count, headers.length).getValues();
    for (var j = 0; j < values.length; j++) {
      var obj = { _row: startRow + j };
      for (var c = 0; c < headers.length; c++) {
        obj[headers[c]] = values[j][c];
      }
      out.push(obj);
    }
    rIdx += count;
  }
  return out;
}

function appendObject_(sheetName, obj) {
  var sh = getSheet_(sheetName);
  var headers = SCHEMA[sheetName];
  var row = headers.map(function (h) {
    return obj[h] !== undefined && obj[h] !== null ? obj[h] : '';
  });
  sh.appendRow(row);
}

function updateRowByIndex_(sheetName, rowNum, patch) {
  var sh = getSheet_(sheetName);
  var headers = SCHEMA[sheetName];
  var current = sh.getRange(rowNum, 1, 1, headers.length).getValues()[0];
  for (var c = 0; c < headers.length; c++) {
    var key = headers[c];
    if (patch[key] !== undefined) current[c] = patch[key];
  }
  sh.getRange(rowNum, 1, 1, headers.length).setValues([current]);
}

function getConfigMap_() {
  var cache = CacheService.getScriptCache();
  var cached = cache.get('CFG_MAP_V1');
  if (cached) {
    try { return JSON.parse(cached); } catch (e) {}
  }
  var rows = readObjects_('Config');
  var map = {};
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].Key) map[String(rows[i].Key).trim()] = String(rows[i].Value || '').trim();
  }
  cache.put('CFG_MAP_V1', JSON.stringify(map), 120);
  return map;
}

function findHost_(email) {
  var em = String(email || '').trim().toLowerCase();
  if (!em) return null;
  var hosts = readObjects_('Hosts');
  for (var i = 0; i < hosts.length; i++) {
    var h = hosts[i];
    var active = h.Active === true || String(h.Active).toLowerCase() === 'true' || h.Active === '';
    if (String(h.Email || '').trim().toLowerCase() === em && active) {
      return { email: em, fullName: h.FullName || '', role: String(h.Role || 'host').toLowerCase() };
    }
  }
  return null;
}

function getServerSecret_() {
  var props = PropertiesService.getScriptProperties();
  var s = props.getProperty('SERVER_SECRET');
  if (!s) {
    s = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 16);
    props.setProperty('SERVER_SECRET', s);
  }
  return s;
}

function bytesToHex_(bytes) {
  return bytes.map(function (b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function hmacHex_(secret, msg) {
  var sig = Utilities.computeHmacSha256Signature(String(msg), String(secret), Utilities.Charset.UTF_8);
  return bytesToHex_(sig);
}

function sha256Hex_(str) {
  var raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(str), Utilities.Charset.UTF_8);
  return bytesToHex_(raw);
}

function generateSessionId_(len) {
  len = len || 6;
  var chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  var existing = {};
  try {
    var sh = getSheet_('Sessions');
    var lastRow = sh.getLastRow();
    if (lastRow >= 2) {
      var vals = sh.getRange(2, 1, lastRow - 1, 1).getValues();
      for (var r = 0; r < vals.length; r++) {
        if (vals[r][0]) existing[String(vals[r][0])] = true;
      }
    }
  } catch (e) {}

  for (var attempt = 0; attempt < 5; attempt++) {
    var out = '';
    for (var i = 0; i < len; i++) {
      out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    if (!existing[out]) return out;
  }
  return out;
}

function displayKeyForSession_(sessionId) {
  return hmacHex_(getServerSecret_(), 'DISP|' + sessionId).slice(0, 12).toUpperCase();
}
