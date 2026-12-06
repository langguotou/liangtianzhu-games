/* 奶蛙探险 · 水彩绘本柔色 NaiwaExpPalette 0.1（0.10.193）
 * 把高饱和的“霓虹”色收成低饱和、掺一点暖奶油的水彩色。3D 场景、怪物、特效都走这里，改一处全局生效。
 *   soft(hex, cap, cream)  饱和度超过 cap 的部分压到 15%，再向暖奶油色混 cream（0~1）
 *   env(hex)               环境用：饱和度 ≤ 0.32
 *   mob(hex)               怪物 / 首领用：≤ 0.5（还要认得出来）
 *   fx(hex)                特效用：≤ 0.55，淡淡掺奶油
 *   tel(red)               预警色：黄 = 蜂蜜杏、红 = 珊瑚（玩法要看清，保留中等饱和）
 */
(function () {
  'use strict';
  if (window.NaiwaExpPalette) return;
  var CREAM = [1, 0.957, 0.89];   // #fff4e3
  function hsl(r, g, b) {
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn, h = 0, s = 0;
    if (d > 1e-6) {
      s = d / (1 - Math.abs(2 * l - 1));
      if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
      h /= 6; if (h < 0) h += 1;
    }
    return [h, Math.min(1, s), l];
  }
  function rgb(h, s, l) {
    var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h * 6) % 2 - 1)), m = l - c / 2, r = 0, g = 0, b = 0, k = Math.floor(h * 6) % 6;
    if (k === 0) { r = c; g = x; } else if (k === 1) { r = x; g = c; } else if (k === 2) { g = c; b = x; } else if (k === 3) { g = x; b = c; } else if (k === 4) { r = x; b = c; } else { r = c; b = x; }
    return [r + m, g + m, b + m];
  }
  var cache = {};
  function soft(hex, cap, cream) {
    hex = hex | 0; cap = cap == null ? 0.42 : cap; cream = cream == null ? 0.12 : cream;
    var key = hex + ':' + cap + ':' + cream; if (cache[key] != null) return cache[key];
    var c = hsl((hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255);
    if (c[1] > cap) c[1] = cap + (c[1] - cap) * 0.15;
    // 很亮的纯色（荧光黄、亮粉）稍微压一点亮度，免得在奶油地面上发白发刺
    if (c[2] > 0.82 && c[1] > 0.3) c[2] = 0.82 + (c[2] - 0.82) * 0.6;
    var o = rgb(c[0], c[1], c[2]);
    for (var i = 0; i < 3; i++) o[i] = o[i] * (1 - cream) + CREAM[i] * cream;
    var out = (Math.round(o[0] * 255) << 16) | (Math.round(o[1] * 255) << 8) | Math.round(o[2] * 255);
    cache[key] = out; return out;
  }
  function css(hex) { return '#' + ('00000' + (hex >>> 0).toString(16)).slice(-6); }
  function parse(s) { if (typeof s === 'number') return s; s = String(s).replace('#', ''); if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2]; return parseInt(s, 16) | 0; }
  window.NaiwaExpPalette = {
    version: '0.1.0', soft: soft, css: css, parse: parse,
    env: function (h) { return soft(parse(h), 0.32, 0.08); },
    mob: function (h) { return soft(parse(h), 0.5, 0.06); },
    fx: function (h) { return soft(parse(h), 0.55, 0.1); },
    tel: function (red) { return red ? 0xe2756b : 0xe7b25a; },
    sat: function (h) { h = parse(h); return hsl((h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255)[1]; }
  };
})();
