(function (root) {
  'use strict';

  var ICON_PRESETS = [
    // === NHÓM 1: TỔ CHỨC / ĐOÀN THỂ ===
    {
      id: 'diem-danh',
      group: 'org',
      name: 'Điểm danh GPS',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">' +
        '<rect x="4" y="4" width="120" height="120" rx="60" fill="#c8202f"/>' +
        '<rect x="20" y="20" width="88" height="88" rx="18" fill="#ffffff"/>' +
        '<path d="M64 30c-16.5 0-30 13.3-30 29.7 0 19.8 23.5 41.2 27.3 44.5a4 4 0 0 0 5.4 0C70.5 100.9 94 79.5 94 59.7 94 43.3 80.5 30 64 30z" fill="#0f766e"/>' +
        '<path d="M52 59l8 8 16-16" fill="none" stroke="#ffffff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>' +
        '</svg>'
    },
    {
      id: 'dang-uy',
      group: 'org',
      name: 'Đảng ủy',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">' +
        '<circle cx="100" cy="100" r="98" fill="#DA251D"/>' +
        '<circle cx="100" cy="100" r="90" fill="none" stroke="#FFDE00" stroke-width="5"/>' +
        '<g fill="#FFDE00">' +
        '<path d="M112 42 C145 55, 160 95, 140 128 C122 156, 85 162, 60 144 C76 146, 108 140, 122 118 C138 92, 128 62, 106 48 Z"/>' +
        '<path d="M62 138 L44 156 C40 160, 46 168, 52 164 L70 146 Z"/>' +
        '<path d="M74 72 L144 142 C148 146, 140 154, 136 150 L66 80 Z"/>' +
        '<path d="M52 82 L82 52 L98 68 L74 92 L66 84 L58 92 Z"/>' +
        '</g></svg>'
    },
    {
      id: 'mat-tran-to-quoc',
      group: 'org',
      name: 'Mặt trận TQ',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">' +
        '<circle cx="100" cy="100" r="98" fill="#DA251D"/>' +
        '<circle cx="100" cy="100" r="91" fill="none" stroke="#FFDE00" stroke-width="4.5"/>' +
        '<path d="M22 115 A80 80 0 0 0 178 115 Z" fill="#0284C7" opacity="0.35"/>' +
        '<g fill="#FFDE00">' +
        '<path d="M44 142 C28 110, 32 70, 56 44 C48 75, 48 108, 60 136 Z"/>' +
        '<ellipse cx="42" cy="70" rx="5" ry="10" transform="rotate(-25 42 70)"/>' +
        '<ellipse cx="38" cy="92" rx="5" ry="10" transform="rotate(-10 38 92)"/>' +
        '<ellipse cx="42" cy="114" rx="5" ry="10" transform="rotate(15 42 114)"/>' +
        '<path d="M156 142 C172 110, 168 70, 144 44 C152 75, 152 108, 140 136 Z"/>' +
        '<ellipse cx="158" cy="70" rx="5" ry="10" transform="rotate(25 158 70)"/>' +
        '<ellipse cx="162" cy="92" rx="5" ry="10" transform="rotate(10 162 92)"/>' +
        '<ellipse cx="158" cy="114" rx="5" ry="10" transform="rotate(-15 158 114)"/>' +
        '</g>' +
        '<path d="M62 146 A42 42 0 0 0 138 146 L128 140 A30 30 0 0 1 72 140 Z" fill="#FACC15"/>' +
        '<rect x="94" y="156" width="12" height="12" rx="2" fill="#FACC15"/>' +
        '<rect x="74" y="150" width="10" height="10" rx="2" transform="rotate(25 74 150)" fill="#FACC15"/>' +
        '<rect x="116" y="150" width="10" height="10" rx="2" transform="rotate(-25 116 150)" fill="#FACC15"/>' +
        '<path d="M100 108 C86 124, 72 132, 64 134 C76 144, 92 144, 100 138 C108 144, 124 144, 136 134 C128 132, 114 124, 100 108 Z" fill="#FDE047"/>' +
        '<path d="M100 100 C92 118, 86 128, 100 136 C114 128, 108 118, 100 100 Z" fill="#FFFFFF"/>' +
        '<polygon points="100,32 109,58 137,58 114,74 123,100 100,84 77,100 86,74 63,58 91,58" fill="#FFDE00"/>' +
        '</svg>'
    },
    {
      id: 'chi-hoi-phu-nu',
      group: 'org',
      name: 'Chi hội Phụ nữ',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">' +
        '<circle cx="100" cy="100" r="98" fill="#0284C7"/>' +
        '<path d="M14 126 Q100 156 186 126 A96 96 0 0 1 14 126 Z" fill="#DA251D"/>' +
        '<circle cx="100" cy="100" r="91" fill="none" stroke="#FFDE00" stroke-width="5"/>' +
        '<polygon points="100,26 104,38 117,38 107,46 111,58 100,50 89,58 93,46 83,38 96,38" fill="#FFDE00"/>' +
        '<g fill="#FFFFFF">' +
        '<path d="M98 102 C112 72, 144 58, 162 66 C148 86, 134 102, 112 112 Z"/>' +
        '<path d="M94 100 C82 70, 56 58, 38 68 C52 88, 68 102, 88 112 Z"/>' +
        '<path d="M76 118 C88 100, 108 98, 124 108 C118 122, 100 132, 76 128 C66 126, 62 120, 76 118 Z"/>' +
        '<circle cx="122" cy="104" r="9"/>' +
        '<polygon points="130,102 140,105 130,109" fill="#FFDE00"/>' +
        '</g>' +
        '<path d="M100 142 C92 154, 80 162, 72 162 C82 170, 94 170, 100 166 C106 170, 118 170, 128 162 C120 162, 108 154, 100 142 Z" fill="#FFDE00"/>' +
        '</svg>'
    },

    // === NHÓM 2: ANIME CHIBI ===
    {
      id: 'pink-girl',
      group: 'anime',
      name: 'Tóc hồng',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">' +
        '<circle cx="100" cy="100" r="100" fill="#FFE4EE"/>' +
        '<path d="M35 110 C35 45, 165 45, 165 110 C165 155, 155 175, 145 180 L55 180 C45 175, 35 155, 35 110 Z" fill="#FF7EB3"/>' +
        '<path d="M68 165 Q100 185 132 165 L145 200 L55 200 Z" fill="#6366F1"/>' +
        '<path d="M88 165 L100 182 L112 165 Z" fill="#FFFFFF"/>' +
        '<ellipse cx="100" cy="112" rx="48" ry="44" fill="#FFF0E5"/>' +
        '<ellipse cx="70" cy="124" rx="9" ry="5" fill="#FF9EBB" opacity="0.7"/>' +
        '<ellipse cx="130" cy="124" rx="9" ry="5" fill="#FF9EBB" opacity="0.7"/>' +
        '<ellipse cx="78" cy="112" rx="10" ry="12" fill="#2D1B36"/>' +
        '<circle cx="75" cy="107" r="4" fill="#FFFFFF"/>' +
        '<circle cx="82" cy="117" r="2" fill="#FFFFFF"/>' +
        '<ellipse cx="122" cy="112" rx="10" ry="12" fill="#2D1B36"/>' +
        '<circle cx="119" cy="107" r="4" fill="#FFFFFF"/>' +
        '<circle cx="126" cy="117" r="2" fill="#FFFFFF"/>' +
        '<path d="M93 130 Q100 138 107 130" fill="none" stroke="#D96B8A" stroke-width="3.5" stroke-linecap="round"/>' +
        '<path d="M48 95 C52 48, 148 48, 152 95 C140 78, 128 96, 118 76 C106 96, 94 76, 82 96 C70 78, 58 95, 48 95 Z" fill="#FF7EB3"/>' +
        '<circle cx="136" cy="74" r="8" fill="#FDE047"/>' +
        '</svg>'
    },
    {
      id: 'neko-girl',
      group: 'anime',
      name: 'Tai mèo',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">' +
        '<circle cx="100" cy="100" r="100" fill="#F3E8FF"/>' +
        '<polygon points="48,88 58,34 92,66" fill="#4C1D95"/>' +
        '<polygon points="56,80 62,48 82,68" fill="#F9A8D4"/>' +
        '<polygon points="152,88 142,34 108,66" fill="#4C1D95"/>' +
        '<polygon points="144,80 138,48 118,68" fill="#F9A8D4"/>' +
        '<circle cx="100" cy="108" r="58" fill="#4C1D95"/>' +
        '<path d="M62 168 Q100 186 138 168 L150 200 L50 200 Z" fill="#EC4899"/>' +
        '<ellipse cx="100" cy="115" rx="46" ry="42" fill="#FFF1E6"/>' +
        '<ellipse cx="70" cy="126" rx="8" ry="4.5" fill="#F472B6" opacity="0.65"/>' +
        '<ellipse cx="130" cy="126" rx="8" ry="4.5" fill="#F472B6" opacity="0.65"/>' +
        '<ellipse cx="78" cy="114" rx="10" ry="12" fill="#6D28D9"/>' +
        '<circle cx="75" cy="109" r="4" fill="#FFFFFF"/>' +
        '<circle cx="81" cy="119" r="2" fill="#FFFFFF"/>' +
        '<ellipse cx="122" cy="114" rx="10" ry="12" fill="#6D28D9"/>' +
        '<circle cx="119" cy="109" r="4" fill="#FFFFFF"/>' +
        '<circle cx="125" cy="119" r="2" fill="#FFFFFF"/>' +
        '<path d="M90 132 Q95 137 100 132 Q105 137 110 132" fill="none" stroke="#9D174D" stroke-width="3" stroke-linecap="round"/>' +
        '<path d="M50 100 C55 56, 145 56, 150 100 C134 80, 118 98, 100 78 C82 98, 66 80, 50 100 Z" fill="#5B21B6"/>' +
        '</svg>'
    },
    {
      id: 'blue-cool',
      group: 'anime',
      name: 'Tóc xanh',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">' +
        '<circle cx="100" cy="100" r="100" fill="#E0F2FE"/>' +
        '<path d="M40 105 C40 42, 160 42, 160 105 L155 150 L45 150 Z" fill="#0284C7"/>' +
        '<path d="M60 164 L100 182 L140 164 L152 200 L48 200 Z" fill="#0F172A"/>' +
        '<path d="M84 168 L100 184 L116 168 Z" fill="#38BDF8"/>' +
        '<ellipse cx="100" cy="114" rx="45" ry="43" fill="#FFF3E8"/>' +
        '<rect x="68" y="106" width="20" height="16" rx="8" fill="#0369A1"/>' +
        '<circle cx="74" cy="111" r="3.5" fill="#FFFFFF"/>' +
        '<rect x="112" y="106" width="20" height="16" rx="8" fill="#0369A1"/>' +
        '<circle cx="118" cy="111" r="3.5" fill="#FFFFFF"/>' +
        '<path d="M67 99 L88 102" stroke="#0369A1" stroke-width="3.5" stroke-linecap="round"/>' +
        '<path d="M133 99 L112 102" stroke="#0369A1" stroke-width="3.5" stroke-linecap="round"/>' +
        '<path d="M92 134 Q102 138 110 131" fill="none" stroke="#9A3412" stroke-width="3" stroke-linecap="round"/>' +
        '<path d="M46 98 C50 48, 150 48, 154 98 L138 78 L124 102 L106 74 L86 104 L68 78 Z" fill="#0EA5E9"/>' +
        '</svg>'
    },
    {
      id: 'lucky-cat',
      group: 'anime',
      name: 'Mèo Anime',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">' +
        '<circle cx="100" cy="100" r="100" fill="#FEF3C7"/>' +
        '<polygon points="48,96 56,36 96,68" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="3"/>' +
        '<polygon points="58,84 63,50 86,70" fill="#FDA4AF"/>' +
        '<polygon points="152,96 144,36 104,68" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="3"/>' +
        '<polygon points="142,84 137,50 114,70" fill="#FDA4AF"/>' +
        '<ellipse cx="100" cy="116" rx="58" ry="50" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="3"/>' +
        '<path d="M58 156 Q100 172 142 156" fill="none" stroke="#EF4444" stroke-width="10" stroke-linecap="round"/>' +
        '<circle cx="100" cy="166" r="11" fill="#FACC15" stroke="#CA8A04" stroke-width="2"/>' +
        '<circle cx="76" cy="112" r="11" fill="#1E293B"/>' +
        '<circle cx="73" cy="108" r="4" fill="#FFFFFF"/>' +
        '<circle cx="124" cy="112" r="11" fill="#1E293B"/>' +
        '<circle cx="121" cy="108" r="4" fill="#FFFFFF"/>' +
        '<ellipse cx="60" cy="124" rx="9" ry="5" fill="#FDA4AF" opacity="0.8"/>' +
        '<ellipse cx="140" cy="124" rx="9" ry="5" fill="#FDA4AF" opacity="0.8"/>' +
        '<polygon points="96,120 104,120 100,125" fill="#FB7185"/>' +
        '<path d="M90 130 Q95 136 100 129 Q105 136 110 130" fill="none" stroke="#334155" stroke-width="3" stroke-linecap="round"/>' +
        '</svg>'
    },
    {
      id: 'blonde-girl',
      group: 'anime',
      name: 'Tóc vàng',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">' +
        '<circle cx="100" cy="100" r="100" fill="#FEF9C3"/>' +
        '<ellipse cx="75" cy="52" rx="22" ry="14" transform="rotate(-20 75 52)" fill="#EF4444"/>' +
        '<ellipse cx="125" cy="52" rx="22" ry="14" transform="rotate(20 125 52)" fill="#EF4444"/>' +
        '<circle cx="100" cy="54" r="9" fill="#DC2626"/>' +
        '<path d="M36 112 C36 48, 164 48, 164 112 C164 155, 152 175, 142 182 L58 182 C48 175, 36 155, 36 112 Z" fill="#FACC15"/>' +
        '<path d="M64 166 Q100 184 136 166 L148 200 L52 200 Z" fill="#10B981"/>' +
        '<ellipse cx="100" cy="115" rx="46" ry="43" fill="#FFF2E6"/>' +
        '<ellipse cx="70" cy="126" rx="8" ry="4.5" fill="#FB7185" opacity="0.6"/>' +
        '<ellipse cx="130" cy="126" rx="8" ry="4.5" fill="#FB7185" opacity="0.6"/>' +
        '<ellipse cx="78" cy="114" rx="10" ry="12" fill="#059669"/>' +
        '<circle cx="75" cy="109" r="4" fill="#FFFFFF"/>' +
        '<circle cx="82" cy="118" r="2" fill="#FFFFFF"/>' +
        '<ellipse cx="122" cy="114" rx="10" ry="12" fill="#059669"/>' +
        '<circle cx="119" cy="109" r="4" fill="#FFFFFF"/>' +
        '<circle cx="126" cy="118" r="2" fill="#FFFFFF"/>' +
        '<path d="M93 132 Q100 139 107 132" fill="none" stroke="#E11D48" stroke-width="3" stroke-linecap="round"/>' +
        '<path d="M48 98 C54 54, 146 54, 152 98 C136 82, 120 98, 100 80 C80 98, 64 82, 48 98 Z" fill="#FDE047"/>' +
        '</svg>'
    }
  ];

  var PRESET_MAP = {};
  for (var i = 0; i < ICON_PRESETS.length; i++) {
    PRESET_MAP[ICON_PRESETS[i].id] = ICON_PRESETS[i];
  }

  var THEMES = [
    ['Đen cổ điển', 'solid', '#111111', '#111111'],
    ['Cờ đỏ', 'linear', '#9f1239', '#ea580c'],
    ['Đại dương', 'linear', '#0f766e', '#1d4ed8'],
    ['Hoàng hôn', 'linear', '#7c3aed', '#db2777'],
    ['Rừng xanh', 'solid', '#065f46', '#065f46'],
    ['Xanh Đoàn', 'solid', '#0b5cab', '#0b5cab'],
    ['Kẹo anime', 'radial', '#ec4899', '#6366f1'],
    ['Hội nghị trang trọng', 'linear', '#1e293b', '#0f766e'],
    ['Công sở tối giản', 'solid', '#1e3a8a', '#1e3a8a'],
    ['Cà phê 2025', 'linear', '#5c3d2e', '#8d5b4c'],
    ['Ngọc lam 2026', 'linear', '#0d5c63', '#1e3a5f'],
    ['Tím hoàng hôn 2026', 'linear', '#3b1d5e', '#7c2d6e'],
    ['Lam rực rỡ 2027', 'linear', '#1b3b8c', '#0284c7'],
    ['Đất nung 2027', 'linear', '#8a3324', '#c2592c'],
    ['Ngọc bích 2027', 'radial', '#046c4e', '#064e3b']
  ];

  var PRESETS_KEY = 'qr_studio_brand_presets_v1';
  var ACTIVE_KEY = 'qr_studio_active_style_v1';
  var STYLE_FIELDS = [
    'ec', 'dot', 'eyeFrame', 'eyeBall',
    'fgMode', 'c1', 'c2', 'angle',
    'eyeColorMode', 'eyeColor', 'eyeC1', 'eyeC2', 'eyeC3',
    'bgMode', 'bg', 'bg2', 'bgClear', 'quiet', 'radius',
    'frame', 'fhead', 'ftext', 'fcolor',
    'logoGroup', 'logoId', 'logoCustom', 'logoScale', 'logoShape'
  ];

  function getStorage() {
    try {
      return typeof localStorage !== 'undefined' ? localStorage : null;
    } catch (e) {
      return null;
    }
  }

  function pickStyle(state) {
    var snap = {};
    for (var j = 0; j < STYLE_FIELDS.length; j++) {
      var k = STYLE_FIELDS[j];
      if (state[k] !== undefined) snap[k] = state[k];
    }
    return snap;
  }

  var PresetStore = {
    STYLE_FIELDS: STYLE_FIELDS,
    pickStyle: pickStyle,
    list: function () {
      var ls = getStorage();
      if (!ls) return [];
      try {
        var arr = JSON.parse(ls.getItem(PRESETS_KEY) || '[]');
        return Array.isArray(arr) ? arr : [];
      } catch (e) {
        return [];
      }
    },
    save: function (name, state) {
      var ls = getStorage();
      if (!ls) return null;
      var items = PresetStore.list();
      var item = {
        id: 'p_' + Date.now().toString(36),
        name: String(name || 'Bộ mẫu').trim().slice(0, 40),
        createdAt: new Date().toISOString(),
        style: pickStyle(state)
      };
      items.unshift(item);
      if (items.length > 20) items = items.slice(0, 20);
      ls.setItem(PRESETS_KEY, JSON.stringify(items));
      return item;
    },
    remove: function (id) {
      var ls = getStorage();
      if (!ls) return [];
      var items = PresetStore.list().filter(function (x) { return x.id !== id; });
      ls.setItem(PRESETS_KEY, JSON.stringify(items));
      return items;
    },
    exportJson: function () {
      return JSON.stringify(PresetStore.list(), null, 2);
    },
    importJson: function (jsonStr) {
      var ls = getStorage();
      if (!ls) return 0;
      var parsed = JSON.parse(jsonStr);
      if (!Array.isArray(parsed)) throw new Error('INVALID_PRESET_JSON');
      var cur = PresetStore.list();
      var ids = {};
      cur.forEach(function (x) { ids[x.id] = true; });
      var added = 0;
      for (var j = 0; j < parsed.length; j++) {
        var it = parsed[j];
        if (it && it.name && it.style && typeof it.style === 'object') {
          var id = it.id && !ids[it.id] ? it.id : ('p_' + Date.now().toString(36) + '_' + j);
          ids[id] = true;
          cur.push({ id: id, name: String(it.name).slice(0, 40), createdAt: it.createdAt || new Date().toISOString(), style: pickStyle(it.style) });
          added++;
        }
      }
      ls.setItem(PRESETS_KEY, JSON.stringify(cur.slice(0, 20)));
      return added;
    },
    saveActiveStyle: function (state) {
      var ls = getStorage();
      if (!ls) return;
      try {
        ls.setItem(ACTIVE_KEY, JSON.stringify(pickStyle(state)));
      } catch (e) { /* quota ignore */ }
    },
    loadActiveStyle: function () {
      var ls = getStorage();
      if (!ls) return null;
      try {
        var raw = ls.getItem(ACTIVE_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (e) {
        return null;
      }
    }
  };

  var api = {
    ICON_PRESETS: ICON_PRESETS,
    PRESET_MAP: PRESET_MAP,
    THEMES: THEMES,
    PresetStore: PresetStore
  };

  root.QRStudio = root.QRStudio || {};
  root.QRStudio.Presets = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
