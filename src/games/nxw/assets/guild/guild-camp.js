/* 奶蛙小窝 0.10.186 · 公会星空篝火营地 NaiwaGuildCamp（3D）
 *
 *   星空穹顶（渐变 + 会眨眼的星星）、树影一圈、篝火（火焰 + 火星 + 暖光）、咕嘟冒泡的大锅、萤火虫、
 *   一圈树桩上站着自己和会友的奶蛙（共用小窝奶蛙的网格和贴图，每只只多一套骨骼；会友按 TA 的典藏配色染一点星光色），
 *   会挥手、点头，头上冒带气泡皮肤的台词。
 * 省电：星星、萤火虫、火星、锅里的泡泡全在着色器里动（每帧只改一个时间值）；树影是实例化的；
 *   营地开着时只画营地（借用游戏渲染器，别的场景跳过），探险 / 公会战打起来时整个营地暂停、不画。
 * open({ host, members:[{uid,name,me,bubble,look}], hat, pot, onHot(name) }) / close() / pause() / resume() / setPot(frac) / say(uid, text)
 */
(function () {
  'use strict';
  if (window.NaiwaGuildCamp) return;
  var H = null, A = null, T = null, R = null, inner = null, hooked = false;
  var C = null;     // 当前营地
  var AURA = { prince: 0x6f7dff, opera: 0xff6f8e, opal: 0xbfe6ff, keeper: 0x8fd36f, none: 0xffd76a };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function hook() {
    if (hooked || !R) return;
    hooked = true; inner = R.render;
    R.render = function (scene, cam) {
      if (C && !C.paused && scene !== C.scene && R.getRenderTarget() === null) return;   // 营地开着：别的场景先不画
      return inner.apply(this, arguments);
    };
  }

  // ---------------------------------------------------------------- 着色器（WebGL1 / WebGL2 都能跑）
  var SKY_VS = 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';
  var SKY_FS = 'varying vec3 vP; uniform float uT;' +
    'void main(){ float h = clamp(vP.y,-0.2,1.0);' +
    ' vec3 top = vec3(0.47,0.50,0.64), mid = vec3(0.76,0.66,0.70), low = vec3(0.98,0.84,0.70);' +
    ' vec3 c = mix(low, mid, smoothstep(-0.05,0.25,h)); c = mix(c, top, smoothstep(0.25,0.9,h));' +
    ' float band = exp(-pow((vP.y-0.42+0.06*sin(vP.x*3.0+uT*0.05))*7.0,2.0)) * smoothstep(-0.3,0.6,vP.x);' +   // 一道淡淡的银河
    ' c += vec3(0.08,0.07,0.09)*band; gl_FragColor = vec4(c,1.0); }';
  var STAR_VS = 'attribute float aS; uniform float uT; uniform float uPx; varying float vA;' +
    'void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;' +
    ' vA = 0.45 + 0.55*sin(uT*(0.8+aS*2.2) + aS*50.0); gl_PointSize = (1.2 + aS*2.6) * uPx; }';
  var STAR_FS = 'varying float vA; void main(){ vec2 c = gl_PointCoord-0.5; float d = length(c); if(d>0.5) discard;' +
    ' float a = smoothstep(0.5,0.0,d); a = a*a*vA; gl_FragColor = vec4(1.0,0.96,0.86,a); }';
  // 萤火虫：围着原点慢慢绕、一闪一闪
  var FLY_VS = 'attribute vec3 aS; uniform float uT; uniform float uPx; varying float vA;' +
    'void main(){ vec3 p = position + vec3(sin(uT*0.45+aS.x*6.3)*1.1, sin(uT*0.7+aS.y*6.3)*0.45, cos(uT*0.38+aS.z*6.3)*1.1);' +
    ' vec4 mv = modelViewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv;' +
    ' vA = pow(0.5+0.5*sin(uT*(1.4+aS.x)+aS.y*20.0), 3.0); gl_PointSize = (9.0+aS.z*6.0) * uPx / max(1.0,-mv.z*0.12); }';
  var GLOW_FS = 'varying float vA; uniform vec3 uC; void main(){ vec2 c = gl_PointCoord-0.5; float d = length(c); if(d>0.5) discard;' +
    ' float a = exp(-d*d*18.0)*vA; gl_FragColor = vec4(uC*(0.6+0.8*a), a); }';
  // 火星：从火堆往上飘、转圈、慢慢变暗
  var EMB_VS = 'attribute vec3 aS; uniform float uT; uniform float uPx; uniform float uH; varying float vA;' +
    'void main(){ float k = fract(uT*(0.18+aS.x*0.2) + aS.y); float r = 0.15 + k*0.9;' +
    ' vec3 p = position + vec3(cos(aS.z*6.3+k*4.0)*r, k*uH, sin(aS.z*6.3+k*4.0)*r);' +
    ' vec4 mv = modelViewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv;' +
    ' vA = (1.0-k)*smoothstep(0.0,0.08,k); gl_PointSize = (5.0+aS.x*5.0)*(1.0-k*0.6) * uPx / max(1.0,-mv.z*0.12); }';

  // 0.10.194 小灯泡：慢慢明暗呼吸，不随距离缩太多
  var BULB_VS = 'attribute float aS; uniform float uT; uniform float uPx; varying float vA;' +
    'void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv;' +
    ' vA = 0.75 + 0.25*sin(uT*(1.2+aS*1.5) + aS*30.0); gl_PointSize = (13.0+aS*5.0) * uPx / max(1.0,-mv.z*0.075); }';

  // ---------------------------------------------------------------- 0.10.194 公会配色和画布贴图（旗子、徽章盾、门头牌匾）
  var PAL = [
    { c: '#c7707a', d: '#8e4a52', l: '#f2c9cd' },   // 莓果
    { c: '#6f93bf', d: '#4a6488', l: '#cddcef' },   // 晴空
    { c: '#d6a24e', d: '#9a7130', l: '#f4dcae' },   // 蜂蜜
    { c: '#9585bd', d: '#665a8c', l: '#dcd5ee' },   // 灰芋
    { c: '#c98a5e', d: '#8f5c3a', l: '#f1d6c0' }    // 暖杏
  ];
  function hashStr(s) { var h = 2166136261; s = String(s || ''); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function guildPal(g) { return PAL[hashStr(g && (g.id || g.name)) % PAL.length]; }
  function canvasTex(w, h, draw) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var g = c.getContext('2d'); draw(g, w, h, null);
    var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    t.userData.redraw = function (img) { g.clearRect(0, 0, w, h); draw(g, w, h, img); t.needsUpdate = true; };
    return t;
  }
  function badgeImg(g, cb) {
    var url = ''; try { url = g && g.badge && window.NaiwaSocialCard ? NaiwaSocialCard.emoteUrl(g.badge) : ''; } catch (e) {}
    if (!url) return;
    var im = new Image(); im.onload = function () { cb(im); }; im.src = url;
  }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  // 燕尾旗：公会色底、金边、徽章圆、竖排公会名
  function drawFlag(p, name) {
    return function (g, w, h, img) {
      g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, h); g.lineTo(w / 2, h * 0.84); g.lineTo(0, h); g.closePath();
      g.fillStyle = p.c; g.fill();
      g.lineWidth = 14; g.strokeStyle = p.d; g.stroke();
      g.lineWidth = 5; g.strokeStyle = '#f3dca0';
      g.beginPath(); g.moveTo(18, 18); g.lineTo(w - 18, 18); g.lineTo(w - 18, h - 40); g.lineTo(w / 2, h * 0.84 - 26); g.lineTo(18, h - 40); g.closePath(); g.stroke();
      g.fillStyle = '#fff7e6'; g.beginPath(); g.arc(w / 2, 120, 78, 0, Math.PI * 2); g.fill();
      g.lineWidth = 6; g.strokeStyle = '#f3dca0'; g.stroke();
      if (img) { g.imageSmoothingEnabled = false; g.drawImage(img, w / 2 - 60, 60, 120, 120); }
      g.fillStyle = '#fff7e6'; g.font = '700 46px "PingFang SC","Microsoft YaHei",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      var chars = Array.from(String(name || '公会')).slice(0, 5);
      chars.forEach(function (ch, i) { g.fillText(ch, w / 2, 250 + i * 54); });
    };
  }
  // 山墙上的圆盾：公会色 + 徽章
  function drawCrest(p) {
    return function (g, w, h, img) {
      var r = w / 2;
      g.fillStyle = '#e6c27a'; g.beginPath(); g.arc(r, r, r - 2, 0, Math.PI * 2); g.fill();
      g.fillStyle = p.c; g.beginPath(); g.arc(r, r, r - 22, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff7e6'; g.beginPath(); g.arc(r, r, r - 52, 0, Math.PI * 2); g.fill();
      g.strokeStyle = p.d; g.lineWidth = 6; g.beginPath(); g.arc(r, r, r - 22, 0, Math.PI * 2); g.stroke();
      for (var i = 0; i < 12; i++) { var a = i / 12 * Math.PI * 2; g.fillStyle = '#f7e3b0'; g.beginPath(); g.arc(r + Math.cos(a) * (r - 11), r + Math.sin(a) * (r - 11), 5, 0, Math.PI * 2); g.fill(); }
      if (img) { g.imageSmoothingEnabled = false; g.drawImage(img, r - 70, r - 70, 140, 140); }
    };
  }
  // 门头牌匾：木板 + 公会名 + 等级
  function drawPlaque(p, name, lv) {
    return function (g, w, h) {
      roundRect(g, 4, 4, w - 8, h - 8, 26); g.fillStyle = '#8a5a36'; g.fill();
      roundRect(g, 16, 16, w - 32, h - 32, 18); g.fillStyle = '#b07a4c'; g.fill();
      g.strokeStyle = '#e6c27a'; g.lineWidth = 5; g.stroke();
      for (var i = 0; i < 5; i++) { g.strokeStyle = 'rgba(90,58,32,.25)'; g.lineWidth = 3; g.beginPath(); g.moveTo(30, 36 + i * 16); g.lineTo(w - 30, 40 + i * 16); g.stroke(); }
      g.fillStyle = '#fff3d6'; g.font = '800 58px "PingFang SC","Microsoft YaHei",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = 'rgba(60,35,15,.55)'; g.shadowOffsetY = 3; g.shadowBlur = 0;
      g.fillText(String(name || '公会'), w / 2 - (lv ? 34 : 0), h / 2 + 2);
      g.shadowColor = 'transparent';
      if (lv) { g.fillStyle = p.c; roundRect(g, w - 118, h / 2 - 24, 86, 48, 20); g.fill(); g.fillStyle = '#fff7e6'; g.font = '800 30px sans-serif'; g.fillText('Lv.' + lv, w - 75, h / 2 + 1); }
    };
  }
  // 木桩顶：年轮
  function drawRings(g, w, h) {
    var r = w / 2; g.fillStyle = '#e8c690'; g.beginPath(); g.arc(r, r, r, 0, Math.PI * 2); g.fill();
    for (var i = 1; i < 6; i++) { g.strokeStyle = 'rgba(150,100,55,' + (0.25 + i * 0.05) + ')'; g.lineWidth = 3; g.beginPath(); g.arc(r + 2, r - 1, r * i / 6.4, 0, Math.PI * 2); g.stroke(); }
    g.strokeStyle = '#8f6440'; g.lineWidth = 10; g.beginPath(); g.arc(r, r, r - 5, 0, Math.PI * 2); g.stroke();
  }

  function pts(T2, n, fill, attrs) {
    var g = new T2.BufferGeometry(), pos = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) fill(i, pos);
    g.setAttribute('position', new T2.BufferAttribute(pos, 3));
    Object.keys(attrs || {}).forEach(function (k) { var a = attrs[k]; g.setAttribute(k, new T2.BufferAttribute(a.arr, a.size)); });
    return g;
  }
  function rnd(n, size) { var a = new Float32Array(n * size); for (var i = 0; i < a.length; i++) a[i] = Math.random(); return { arr: a, size: size }; }

  // ---------------------------------------------------------------- 搭营地
  function build(o) {
    var scene = new T.Scene(), px = R.getPixelRatio();
    scene.fog = new T.Fog(0xb7a7ad, 24, 62);   // 0.10.193 暮色水彩：暖灰薰衣草雾（原来是深紫黑 0x241f44）；0.10.194 推远，会馆不发灰
    var mats = [], geos = [], shaders = [];
    function M(m) { mats.push(m); return m; }
    function Gm(g) { geos.push(g); return g; }
    var uT = { value: 0 }, uPx = { value: px };

    // 天空、星星
    var sky = new T.Mesh(Gm(new T.SphereGeometry(80, 24, 16)), M(new T.ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: SKY_FS, uniforms: { uT: uT }, side: T.BackSide, depthWrite: false })));
    sky.renderOrder = -10; scene.add(sky);
    var stars = new T.Points(Gm(pts(T, 520, function (i, p) {
      var u = Math.random() * Math.PI * 2, v = 0.08 + Math.random() * 0.9, r = 70;
      p[i * 3] = Math.cos(u) * Math.cos(v) * r; p[i * 3 + 1] = Math.sin(v) * r; p[i * 3 + 2] = Math.sin(u) * Math.cos(v) * r;
    }, { aS: rnd(520, 1) })), M(new T.ShaderMaterial({ vertexShader: STAR_VS, fragmentShader: STAR_FS, uniforms: { uT: uT, uPx: uPx }, transparent: true, depthWrite: false })));
    stars.renderOrder = -9; scene.add(stars);

    // 0.10.194 灯光：暖白天光 + 暮色斜阳 + 篝火（跟着火苗闪）。以前偏暗，奶蛙看起来发棕
    var hemi = new T.HemisphereLight(0xfff6ea, 0x9a8a78, 1.55); scene.add(hemi);
    var moon = new T.DirectionalLight(0xfff0dc, 0.75); moon.position.set(-5, 9, 7); scene.add(moon);
    var fireL = new T.PointLight(0xffb36b, 2.1, 14, 1.6); fireL.position.set(0, 1.4, 0); scene.add(fireL);
    var P = guildPal(o.guild), PC = new T.Color(P.c), PD = new T.Color(P.d);
    var dm = new T.Object3D(), i;

    // 地面：草地 + 火堆一圈石板小广场（实例化六边形石板，颜色各有深浅）
    var gGeo = Gm(new T.CircleGeometry(40, 48)); gGeo.rotateX(-Math.PI / 2);
    scene.add(new T.Mesh(gGeo, M(new T.MeshLambertMaterial({ color: 0x93a07c }))));
    var cGeo = Gm(new T.CircleGeometry(7.2, 40)); cGeo.rotateX(-Math.PI / 2);
    var clearing = new T.Mesh(cGeo, M(new T.MeshLambertMaterial({ color: 0xc7b49b }))); clearing.position.y = 0.01; scene.add(clearing);
    var flagG = Gm(new T.CylinderGeometry(0.34, 0.36, 0.06, 6)), flagM = M(new T.MeshLambertMaterial({ color: 0xffffff }));
    var stoneSpots = [];
    for (var ring = 0; ring < 7; ring++) {
      var rr0 = 1.45 + ring * 0.68, cnt = Math.round(rr0 * Math.PI * 2 / 0.7);
      for (var q = 0; q < cnt; q++) { var aa = q / cnt * Math.PI * 2 + ring * 0.37; stoneSpots.push([Math.cos(aa) * rr0, Math.sin(aa) * rr0]); }
    }
    // 会馆门口铺一条石板路
    for (var zz = -4.2; zz > -7.4; zz -= 0.62) for (var xx = -0.65; xx <= 0.66; xx += 0.65) stoneSpots.push([xx + (Math.round(zz * 3) % 2) * 0.2, zz]);
    var flags = new T.InstancedMesh(flagG, flagM, stoneSpots.length), tc = new T.Color();
    stoneSpots.forEach(function (sp, k) {
      var h0 = hashStr(k + 'st') / 4294967295;
      dm.position.set(sp[0], 0.04, sp[1]); dm.rotation.set(0, h0 * 3, 0); dm.scale.set(0.85 + h0 * 0.25, 1, 0.8 + h0 * 0.3); dm.updateMatrix(); flags.setMatrixAt(k, dm.matrix);
      flags.setColorAt(k, tc.setHSL(0.08 + h0 * 0.03, 0.16 + h0 * 0.06, 0.72 + h0 * 0.07));
    });
    scene.add(flags);

    // 远处的树（往后退、颜色调浅，只当底色，不抢会馆）
    var NT = 40, treeM = M(new T.MeshLambertMaterial({ color: 0x5d7a68 })), trunkM = M(new T.MeshLambertMaterial({ color: 0x6b5446 }));
    var cone1 = Gm(new T.ConeGeometry(1.6, 3.0, 7)), cone2 = Gm(new T.ConeGeometry(1.15, 2.3, 7)), trunk = Gm(new T.CylinderGeometry(0.22, 0.28, 1.2, 6));
    var t1 = new T.InstancedMesh(cone1, treeM, NT), t2 = new T.InstancedMesh(cone2, treeM, NT), t3 = new T.InstancedMesh(trunk, trunkM, NT);
    for (i = 0; i < NT; i++) {
      var a = Math.PI * (0.95 + i / NT * 1.1) + Math.random() * 0.05, rr = 16 + Math.random() * 10, s = 0.9 + Math.random() * 0.9;
      var x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      dm.position.set(x, 0.6 * s, z); dm.scale.setScalar(s); dm.rotation.set(0, Math.random() * 3, 0); dm.updateMatrix(); t3.setMatrixAt(i, dm.matrix);
      dm.position.set(x, 2.5 * s, z); dm.updateMatrix(); t1.setMatrixAt(i, dm.matrix);
      dm.position.set(x, 3.9 * s, z); dm.updateMatrix(); t2.setMatrixAt(i, dm.matrix);
    }
    scene.add(t1, t2, t3);

    // ---- 公会会馆（火堆正后方）：石基、白墙木筋、坡屋顶、山墙徽章盾、门头牌匾、亮着暖光的拱门和窗户、屋檐灯笼
    var g0 = o.guild || {}, hall = new T.Group(); hall.position.set(0, 0, -9.2); hall.scale.setScalar(0.78); scene.add(hall);
    var plaster = M(new T.MeshLambertMaterial({ color: 0xf2e6cf })), beam = M(new T.MeshLambertMaterial({ color: 0x7a5236 })), stoneB = M(new T.MeshLambertMaterial({ color: 0xa9a097 }));
    var roofM = M(new T.MeshLambertMaterial({ color: PD.clone().lerp(new T.Color(0x8a5a44), 0.45) })), roofEdge = M(new T.MeshLambertMaterial({ color: 0x6a4630 }));
    var glowM = M(new T.MeshBasicMaterial({ color: 0xffd08a, fog: false }));
    function box(w, h, d, m, x, y, z, ry) { var b = new T.Mesh(Gm(new T.BoxGeometry(w, h, d)), m); b.position.set(x, y, z); if (ry) b.rotation.y = ry; hall.add(b); return b; }
    var HW = 6.8, HD = 4.2, WH = 3.0, BASE = 0.5, FZ = HD / 2;           // 宽、进深、墙高、石基高、前墙 z
    box(HW + 0.6, BASE, HD + 0.6, stoneB, 0, BASE / 2, 0);
    box(HW, WH, HD, plaster, 0, BASE + WH / 2, 0);
    // 木筋：竖梁、腰梁、顶梁
    [-HW / 2, -HW / 4 - 0.4, HW / 4 + 0.4, HW / 2].forEach(function (x) { box(0.22, WH, 0.22, beam, x, BASE + WH / 2, FZ + 0.02); });
    box(HW + 0.2, 0.2, 0.24, beam, 0, BASE + WH, FZ + 0.03);
    box(HW + 0.2, 0.16, 0.22, beam, 0, BASE + 0.1, FZ + 0.03);
    // 山墙三角 + 屋顶两坡
    var RH = 2.3, gs = new T.Shape(); gs.moveTo(-HW / 2, 0); gs.lineTo(HW / 2, 0); gs.lineTo(0, RH); gs.closePath();
    var gable = new T.Mesh(Gm(new T.ShapeGeometry(gs)), plaster); gable.position.set(0, BASE + WH, FZ - 0.01); hall.add(gable);
    var gable2 = gable.clone(); gable2.position.z = -FZ + 0.01; gable2.rotation.y = Math.PI; hall.add(gable2);
    var th0 = Math.atan2(RH, HW / 2), sl = Math.hypot(HW / 2 + 0.5, RH + 0.32);
    [-1, 1].forEach(function (sd) {
      var slab = box(sl, 0.24, HD + 0.9, roofM, sd * (HW / 4 + 0.12), BASE + WH + RH / 2 + 0.05, 0);
      slab.rotation.z = -sd * th0;
      var edge = box(sl, 0.1, 0.12, roofEdge, sd * (HW / 4 + 0.12), BASE + WH + RH / 2 + 0.03, FZ + 0.46);
      edge.rotation.z = -sd * th0;
    });
    // 山墙斜梁
    [-1, 1].forEach(function (sd) { var b = box(Math.hypot(HW / 2, RH), 0.18, 0.2, beam, sd * HW / 4, BASE + WH + RH / 2, FZ + 0.04); b.rotation.z = -sd * th0; });
    // 拱门（门洞透出暖光）+ 台阶
    var DW = 1.7, DH = 2.0;
    var door = new T.Mesh(Gm(new T.PlaneGeometry(DW, DH)), glowM); door.position.set(0, BASE + DH / 2, FZ + 0.03); hall.add(door);
    var arch = new T.Mesh(Gm(new T.CircleGeometry(DW / 2, 20, 0, Math.PI)), glowM); arch.position.set(0, BASE + DH, FZ + 0.03); hall.add(arch);
    var archF = new T.Mesh(Gm(new T.TorusGeometry(DW / 2 + 0.06, 0.12, 6, 20, Math.PI)), beam); archF.position.set(0, BASE + DH, FZ + 0.08); hall.add(archF);
    box(0.2, DH, 0.24, beam, -DW / 2 - 0.06, BASE + DH / 2, FZ + 0.08); box(0.2, DH, 0.24, beam, DW / 2 + 0.06, BASE + DH / 2, FZ + 0.08);
    box(DW + 1.0, 0.18, 0.7, stoneB, 0, 0.09, FZ + 0.55); box(DW + 0.6, 0.18, 0.45, stoneB, 0, 0.27, FZ + 0.42);
    // 两扇窗（暖光 + 十字窗格 + 小花箱）
    [-1, 1].forEach(function (sd) {
      var wx = sd * 2.25, wy = BASE + 1.75;
      var wg = new T.Mesh(Gm(new T.PlaneGeometry(0.95, 0.95)), glowM); wg.position.set(wx, wy, FZ + 0.03); hall.add(wg);
      box(1.15, 0.12, 0.16, beam, wx, wy + 0.53, FZ + 0.08); box(1.15, 0.12, 0.16, beam, wx, wy - 0.53, FZ + 0.08);
      box(0.12, 1.15, 0.16, beam, wx - 0.53, wy, FZ + 0.08); box(0.12, 1.15, 0.16, beam, wx + 0.53, wy, FZ + 0.08);
      box(0.07, 0.95, 0.08, beam, wx, wy, FZ + 0.07); box(0.95, 0.07, 0.08, beam, wx, wy, FZ + 0.07);
      box(1.2, 0.26, 0.3, M(new T.MeshLambertMaterial({ color: 0x9a6a44 })), wx, wy - 0.72, FZ + 0.2);
      for (var f = 0; f < 5; f++) { var fl = new T.Mesh(Gm(new T.SphereGeometry(0.1, 6, 5)), M(new T.MeshLambertMaterial({ color: f % 2 ? 0xf3b6c0 : PC.getHex() }))); fl.position.set(wx - 0.44 + f * 0.22, wy - 0.52, FZ + 0.22); hall.add(fl); }
    });
    // 门头牌匾（公会名 + 等级）
    var plaqueT = canvasTex(512, 128, drawPlaque(P, g0.name, g0.level));
    var plaque = new T.Mesh(Gm(new T.PlaneGeometry(2.9, 0.72)), M(new T.MeshLambertMaterial({ map: plaqueT, transparent: true }))); plaque.position.set(0, BASE + WH + 0.32, FZ + 0.2); hall.add(plaque);
    // 山墙徽章盾
    var crestT = canvasTex(256, 256, drawCrest(P));
    var crest = new T.Mesh(Gm(new T.CircleGeometry(0.72, 32)), M(new T.MeshLambertMaterial({ map: crestT, transparent: true }))); crest.position.set(0, BASE + WH + 1.15, FZ + 0.06); hall.add(crest);
    // 屋檐两盏灯笼
    var lanternM = M(new T.MeshBasicMaterial({ color: 0xffc46e, fog: false })), lanterns = [];
    [-1, 1].forEach(function (sd) {
      var lx = sd * (HW / 2 + 0.15);
      var rope = box(0.03, 0.4, 0.03, beam, lx, BASE + WH - 0.2, FZ + 0.42);
      var lt = new T.Mesh(Gm(new T.SphereGeometry(0.2, 10, 8)), lanternM); lt.scale.set(1, 1.25, 1); lt.position.set(lx, BASE + WH - 0.58, FZ + 0.42); hall.add(lt); lanterns.push(lt);
      box(0.26, 0.06, 0.26, beam, lx, BASE + WH - 0.31, FZ + 0.42); box(0.26, 0.06, 0.26, beam, lx, BASE + WH - 0.85, FZ + 0.42);
    });
    // 门边的木桶和箱子
    var barrelM = M(new T.MeshLambertMaterial({ color: 0xa8744a })), hoopM = M(new T.MeshLambertMaterial({ color: 0x5e4a3c }));
    [[2.6, FZ + 0.9, 1], [3.25, FZ + 0.6, 0.85]].forEach(function (b) {
      var br = new T.Mesh(Gm(new T.CylinderGeometry(0.36 * b[2], 0.32 * b[2], 0.9 * b[2], 12)), barrelM); br.position.set(b[0], 0.45 * b[2], b[1]); hall.add(br);
      [0.25, 0.7].forEach(function (k) { var hp = new T.Mesh(Gm(new T.TorusGeometry(0.36 * b[2], 0.03, 4, 16)), hoopM); hp.rotation.x = Math.PI / 2; hp.position.set(b[0], 0.9 * b[2] * k, b[1]); hall.add(hp); });
    });
    var crateM = M(new T.MeshLambertMaterial({ color: 0xc08e5c }));
    box(0.8, 0.7, 0.7, crateM, -2.75, 0.35, FZ + 0.8, 0.2); box(0.6, 0.5, 0.55, crateM, -2.9, 0.95, FZ + 0.78, -0.15); box(0.6, 0.55, 0.55, crateM, -3.45, 0.28, FZ + 0.4, 0.5);

    // ---- 两根旗杆 + 公会燕尾旗（风里飘），旗杆之间拉一串三角彩旗和小灯泡
    var poleM = M(new T.MeshLambertMaterial({ color: 0x7a5236 })), goldM = M(new T.MeshLambertMaterial({ color: 0xe6c27a }));
    var flagT = canvasTex(256, 512, drawFlag(P, g0.name)), flagsW = [];
    var POLE_H = 5.4, POLES = [[-4.9, -5.0], [4.9, -5.0]];
    POLES.forEach(function (pp, k) {
      var pole = new T.Mesh(Gm(new T.CylinderGeometry(0.08, 0.11, POLE_H, 8)), poleM); pole.position.set(pp[0], POLE_H / 2, pp[1]); scene.add(pole);
      var knob = new T.Mesh(Gm(new T.SphereGeometry(0.16, 10, 8)), goldM); knob.position.set(pp[0], POLE_H + 0.1, pp[1]); scene.add(knob);
      var base = new T.Mesh(Gm(new T.CylinderGeometry(0.35, 0.45, 0.3, 8)), stoneB); base.position.set(pp[0], 0.15, pp[1]); scene.add(base);
      var fg = Gm(new T.PlaneGeometry(1.1, 2.2, 6, 10)); fg.translate(0.55, -1.1, 0);
      var flag = new T.Mesh(fg, M(new T.MeshLambertMaterial({ map: flagT, side: T.DoubleSide, alphaTest: 0.5, transparent: false })));
      var dir = k ? -1 : 1;                          // 旗子都朝中间飘
      if (k) { var fu = fg.attributes.uv; for (var ui = 0; ui < fu.count; ui++) fu.setX(ui, 1 - fu.getX(ui)); }   // 右边那面左右翻过来了，贴图也翻回来，字才是正的
      flag.position.set(pp[0] + dir * 0.1, POLE_H - 0.15, pp[1] + 0.02); flag.scale.x = dir; scene.add(flag);
      flagsW.push({ m: flag, base: Float32Array.from(fg.attributes.position.array), ph: k * 1.7 });
    });
    // 彩旗串：从左旗杆到右旗杆，中间垂下来
    var A0 = new T.Vector3(POLES[0][0], POLE_H - 0.5, POLES[0][1]), A1 = new T.Vector3(POLES[1][0], POLE_H - 0.5, POLES[1][1]);
    function sag(u) { var p = A0.clone().lerp(A1, u); p.y -= Math.sin(u * Math.PI) * 1.25; p.z += Math.sin(u * Math.PI) * 0.6; return p; }
    var linePts = []; for (i = 0; i <= 40; i++) linePts.push(sag(i / 40));
    var cord = new T.Line(Gm(new T.BufferGeometry().setFromPoints(linePts)), M(new T.LineBasicMaterial({ color: 0x6a4a34 }))); scene.add(cord);
    var tri = new T.Shape(); tri.moveTo(-0.2, 0); tri.lineTo(0.2, 0); tri.lineTo(0, -0.42); tri.closePath();
    var NB = 17, bunt = new T.InstancedMesh(Gm(new T.ShapeGeometry(tri)), M(new T.MeshLambertMaterial({ color: 0xffffff, side: T.DoubleSide })), NB);
    var BC = [PC, new T.Color(0xf6ead2), new T.Color(0xe7b65c), PD.clone().lerp(new T.Color(0xffffff), 0.35)];
    for (i = 0; i < NB; i++) { var p0 = sag((i + 0.5) / NB); dm.position.copy(p0); dm.rotation.set(0, 0, 0); dm.scale.setScalar(1); dm.updateMatrix(); bunt.setMatrixAt(i, dm.matrix); bunt.setColorAt(i, BC[i % BC.length]); }
    scene.add(bunt);
    var bulbs = new T.Points(Gm(pts(T, NB + 1, function (k, p) { var v = sag(k / NB); p[k * 3] = v.x; p[k * 3 + 1] = v.y + 0.02; p[k * 3 + 2] = v.z; }, { aS: rnd(NB + 1, 1) })),
      M(new T.ShaderMaterial({ vertexShader: BULB_VS, fragmentShader: GLOW_FS, uniforms: { uT: uT, uPx: uPx, uC: { value: new T.Color(0xffd59a) } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending })));
    scene.add(bulbs);

    // ---- 木栅栏（两侧和后面一圈，镜头这一边空着）+ 四支火把
    var logG = Gm(new T.CylinderGeometry(0.15, 0.17, 1.9, 6)), tipG = Gm(new T.ConeGeometry(0.15, 0.32, 6)), fenceM = M(new T.MeshLambertMaterial({ color: 0x9a7350 }));
    var fSpots = [];
    for (var fa = 0; fa < 1; fa += 1 / 150) { var ang = fa * Math.PI * 2, fx = Math.cos(ang) * 11.5, fz = Math.sin(ang) * 11.5; if (fz > -1.5) continue; if (Math.abs(fx) < 4.2 && fz < -8) continue; fSpots.push([fx, fz]); }
    var fl1 = new T.InstancedMesh(logG, fenceM, fSpots.length), fl2 = new T.InstancedMesh(tipG, fenceM, fSpots.length);
    fSpots.forEach(function (sp, k) {
      var hh = 0.85 + (hashStr(k + 'f') % 100) / 100 * 0.3;
      dm.rotation.set(0, 0, 0); dm.scale.set(1, hh, 1); dm.position.set(sp[0], 0.95 * hh, sp[1]); dm.updateMatrix(); fl1.setMatrixAt(k, dm.matrix);
      dm.scale.set(1, 1, 1); dm.position.set(sp[0], 1.9 * hh + 0.16, sp[1]); dm.updateMatrix(); fl2.setMatrixAt(k, dm.matrix);
    });
    scene.add(fl1, fl2);
    var torchFlameG = Gm(new T.ConeGeometry(0.16, 0.5, 8, 1, true)), torchFM = M(new T.MeshBasicMaterial({ color: 0xffb04a, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
    var torches = [], TS = [[-6.6, -1.6], [6.6, -1.6], [-1.75, -6.75], [1.75, -6.75]];
    TS.forEach(function (tp) {
      var post = new T.Mesh(Gm(new T.CylinderGeometry(0.06, 0.08, 1.7, 6)), poleM); post.position.set(tp[0], 0.85, tp[1]); scene.add(post);
      var cup = new T.Mesh(Gm(new T.CylinderGeometry(0.2, 0.12, 0.22, 8)), hoopM); cup.position.set(tp[0], 1.78, tp[1]); scene.add(cup);
      var fm = new T.Mesh(torchFlameG, torchFM); fm.position.set(tp[0], 2.1, tp[1]); scene.add(fm); torches.push(fm);
    });
    var torchGlow = new T.Points(Gm(pts(T, TS.length + 2, function (k, p) {
      var v = k < TS.length ? [TS[k][0], 2.05, TS[k][1]] : [(k === TS.length ? -1 : 1) * (HW / 2 + 0.15), BASE + WH - 0.58, -9.0 + FZ + 0.42];
      p[k * 3] = v[0]; p[k * 3 + 1] = v[1]; p[k * 3 + 2] = v[2];
      if (k >= TS.length) { p[k * 3] *= 0.78; p[k * 3 + 1] *= 0.78; p[k * 3 + 2] = -9.2 + (FZ + 0.42) * 0.78; }
    }, { aS: rnd(TS.length + 2, 1) })), M(new T.ShaderMaterial({ vertexShader: BULB_VS.replace('13.0+aS*5.0', '30.0+aS*8.0'), fragmentShader: GLOW_FS, uniforms: { uT: uT, uPx: uPx, uC: { value: new T.Color(0xffb85a) } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending })));
    scene.add(torchGlow);
    var deco = { flags: flagsW, torches: torches, lanterns: lanterns, texs: [plaqueT, crestT, flagT] };
    badgeImg(g0, function (im) { try { crestT.userData.redraw(im); flagT.userData.redraw(im); } catch (e) {} });

    // 篝火：木柴、石头圈、三层火苗、火星
    var fire = new T.Group(); scene.add(fire);
    var logM = M(new T.MeshLambertMaterial({ color: 0x8a5634 })), stoneM = M(new T.MeshLambertMaterial({ color: 0x9a92a6 }));
    var logG = Gm(new T.CylinderGeometry(0.14, 0.17, 1.5, 8));
    for (i = 0; i < 4; i++) { var lg = new T.Mesh(logG, logM); lg.rotation.set(Math.PI / 2 - 0.35, i * Math.PI / 2 + 0.4, 0); lg.position.set(Math.cos(i * Math.PI / 2 + 0.4) * 0.25, 0.3, Math.sin(i * Math.PI / 2 + 0.4) * 0.25); fire.add(lg); }
    var stoneG = Gm(new T.DodecahedronGeometry(0.22, 0)), stones = new T.InstancedMesh(stoneG, stoneM, 12);
    for (i = 0; i < 12; i++) { var sa = i / 12 * Math.PI * 2; dm.position.set(Math.cos(sa) * 0.95, 0.1, Math.sin(sa) * 0.95); dm.scale.set(1, 0.7, 1); dm.rotation.set(Math.random(), Math.random(), 0); dm.updateMatrix(); stones.setMatrixAt(i, dm.matrix); }
    fire.add(stones);
    var flames = [[0.5, 1.5, 0xff7a2a, 0.85], [0.36, 1.15, 0xffb347, 0.9], [0.2, 0.75, 0xfff2a8, 0.95]].map(function (f) {
      var m = new T.Mesh(Gm(new T.ConeGeometry(f[0], f[1], 12, 1, true)), M(new T.MeshBasicMaterial({ color: f[2], transparent: true, opacity: f[3], depthWrite: false, blending: T.AdditiveBlending, fog: false })));
      m.position.y = 0.3 + f[1] / 2; m.userData.h = f[1]; fire.add(m); return m;
    });
    var emb = new T.Points(Gm(pts(T, 70, function (i, p) { p[i * 3] = 0; p[i * 3 + 1] = 0.5; p[i * 3 + 2] = 0; }, { aS: rnd(70, 3) })),
      M(new T.ShaderMaterial({ vertexShader: EMB_VS, fragmentShader: GLOW_FS, uniforms: { uT: uT, uPx: uPx, uH: { value: 4.2 }, uC: { value: new T.Color(0xffa040) } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending })));
    fire.add(emb);

    // 大锅：三脚架 + 锅身 + 锅沿 + 汤面（满了会发光）+ 泡泡
    var pot = new T.Group(); pot.position.set(3.35, 0, -4.3); pot.scale.setScalar(1.1); scene.add(pot);   // 0.10.194 挪到会馆门口右边（伙房），不挡会友
    var potM = M(new T.MeshStandardMaterial({ color: 0x3b3346, roughness: 0.5, metalness: 0.4 }));
    var prof = []; for (i = 0; i <= 10; i++) { var tt = i / 10; prof.push(new T.Vector2(0.15 + Math.sin(tt * Math.PI * 0.55) * 0.72, tt * 0.85)); }
    var body = new T.Mesh(Gm(new T.LatheGeometry(prof, 20)), potM); body.position.y = 0.32; pot.add(body);
    var rim = new T.Mesh(Gm(new T.TorusGeometry(0.71, 0.07, 8, 24)), potM); rim.rotation.x = Math.PI / 2; rim.position.y = 1.17; pot.add(rim);
    var legM = M(new T.MeshLambertMaterial({ color: 0x6b4a32 }));
    for (i = 0; i < 3; i++) { var lgg = new T.Mesh(Gm(new T.CylinderGeometry(0.05, 0.05, 2.4, 6)), legM); var la = i / 3 * Math.PI * 2; lgg.position.set(Math.cos(la) * 0.75, 1.05, Math.sin(la) * 0.75); lgg.rotation.set(Math.sin(la) * 0.3, 0, -Math.cos(la) * 0.3); pot.add(lgg); }
    var soupM = M(new T.MeshBasicMaterial({ color: 0xffb26b, fog: false }));
    var soup = new T.Mesh(Gm(new T.CircleGeometry(0.66, 24)), soupM); soup.rotation.x = -Math.PI / 2; soup.position.y = 1.08; pot.add(soup);
    var potFire = new T.Mesh(Gm(new T.ConeGeometry(0.3, 0.5, 10, 1, true)), M(new T.MeshBasicMaterial({ color: 0xff9a3d, transparent: true, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false, fog: false })));
    potFire.position.y = 0.2; pot.add(potFire);
    var bubU = { uT: uT, uPx: uPx, uH: { value: 1.2 }, uC: { value: new T.Color(0xffe0a8) } };
    var bub = new T.Points(Gm(pts(T, 26, function (i, p) { p[i * 3] = 0; p[i * 3 + 1] = 1.08; p[i * 3 + 2] = 0; }, { aS: rnd(26, 3) })),
      M(new T.ShaderMaterial({ vertexShader: EMB_VS.replace('0.15 + k*0.9', '0.05 + k*0.25'), fragmentShader: GLOW_FS, uniforms: bubU, transparent: true, depthWrite: false, blending: T.AdditiveBlending })));
    pot.add(bub);

    // 对决战报木牌（左边；0.10.197 以前是星屿战报）
    var sign = new T.Group(); sign.position.set(-3.4, 0, -4.4); sign.rotation.y = 0.3; sign.scale.setScalar(1.05); scene.add(sign);   // 0.10.194 会馆门口左边的公告栏
    var woodM = M(new T.MeshLambertMaterial({ color: 0xb07a4a }));
    var post = new T.Mesh(Gm(new T.CylinderGeometry(0.08, 0.08, 1.8, 6)), woodM); post.position.y = 0.9; sign.add(post);
    var board = new T.Mesh(Gm(new T.BoxGeometry(1.5, 0.95, 0.08)), woodM); board.position.y = 1.7; sign.add(board);
    var map = new T.Mesh(Gm(new T.PlaneGeometry(1.25, 0.7)), M(new T.MeshBasicMaterial({ color: 0xfff1d0 }))); map.position.set(0, 1.7, 0.05); sign.add(map);
    // 0.10.197 公会对决战报：左右两枚公会徽章，中间一条比分拉锯条
    [[-0.36, 0xf0c45a], [0.36, 0xe9a3b8]].forEach(function (q) {
      var m = new T.Mesh(Gm(new T.CircleGeometry(0.17, 14)), M(new T.MeshBasicMaterial({ color: q[1] }))); m.position.set(q[0], 1.76, 0.06); sign.add(m);
    });
    [[-0.13, 0.26, 0xf0c45a], [0.13, 0.26, 0xe9a3b8]].forEach(function (q) {
      var m = new T.Mesh(Gm(new T.PlaneGeometry(q[1], 0.07)), M(new T.MeshBasicMaterial({ color: q[2] }))); m.position.set(q[0], 1.5, 0.06); sign.add(m);
    });

    // 萤火虫
    var flies = new T.Points(Gm(pts(T, 46, function (i, p) { var a2 = Math.random() * Math.PI * 2, r2 = 3 + Math.random() * 9; p[i * 3] = Math.cos(a2) * r2; p[i * 3 + 1] = 0.6 + Math.random() * 2.6; p[i * 3 + 2] = Math.sin(a2) * r2; }, { aS: rnd(46, 3) })),
      M(new T.ShaderMaterial({ vertexShader: FLY_VS, fragmentShader: GLOW_FS, uniforms: { uT: uT, uPx: uPx, uC: { value: new T.Color(0xd8ff7a) } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending })));
    scene.add(flies);

    // 树桩：围着火一圈，镜头这一侧空出来
    // 每只奶蛙约 16 万个三角形：默认 4 位，低内存 / WebGL1 3 位
    var low = (navigator.deviceMemory && navigator.deviceMemory <= 4) || !(R.capabilities && R.capabilities.isWebGL2);
    var seats = [], N = Math.min(low ? 3 : 4, (o.members || []).length || 1);
    var angs = (N <= 3 ? [222, 262, 318] : [206, 246, 294, 334]).map(function (x) { return x * Math.PI / 180; });
    // 0.10.194：木桩做成矮凳（带树根、年轮顶面），奶蛙坐在上面；两边再多放两个空木桩，像一圈围炉座位
    var STUMP_H = 0.42;
    var stumpG = Gm(new T.CylinderGeometry(0.44, 0.52, STUMP_H, 14)), stumpM = M(new T.MeshLambertMaterial({ color: 0x8f6440 }));
    var rootG = Gm(new T.ConeGeometry(0.13, 0.32, 5)), ringT = canvasTex(128, 128, drawRings);
    var ringM = M(new T.MeshLambertMaterial({ map: ringT })), ringG = Gm(new T.CircleGeometry(0.44, 24)); ringG.rotateX(-Math.PI / 2);
    function stump(sx, sz) {
      var g = new T.Group(); g.position.set(sx, 0, sz); scene.add(g);
      var st = new T.Mesh(stumpG, stumpM); st.position.y = STUMP_H / 2; g.add(st);
      var top = new T.Mesh(ringG, ringM); top.position.y = STUMP_H + 0.004; g.add(top);
      for (var r = 0; r < 4; r++) { var ra = r / 4 * Math.PI * 2 + 0.4, rt = new T.Mesh(rootG, stumpM); rt.position.set(Math.cos(ra) * 0.5, 0.08, Math.sin(ra) * 0.5); rt.rotation.set(Math.sin(ra) * 1.1, 0, -Math.cos(ra) * 1.1); g.add(rt); }
      return g;
    }
    for (i = 0; i < N; i++) {
      var sa2 = angs[i], sx = Math.cos(sa2) * 2.75, sz = Math.sin(sa2) * 2.75;
      seats.push({ x: sx, z: sz, y: STUMP_H, face: Math.atan2(-sx, -sz), stump: stump(sx, sz) });
    }
    deco.texs.push(ringT);

    var cam = new T.PerspectiveCamera(40, 1, 0.3, 120);
    return { scene: scene, cam: cam, uT: uT, uPx: uPx, fire: fire, fireL: fireL, flames: flames, pot: pot, soup: soup, soupM: soupM, bubU: bubU, sign: sign, seats: seats,
      mats: mats, geos: geos, t: 0, yaw: 0, yawV: 0, drag: null, members: [], paused: false, potFrac: 0, insts: [t1, t2, t3, stones, flags, bunt, fl1, fl2], deco: deco, hall: hall };
  }

  // ---------------------------------------------------------------- 奶蛙们
  function crown(T2) {
    var g = new T2.Group(), m = new T2.MeshStandardMaterial({ color: 0xf3c45a, metalness: 0.7, roughness: 0.3, emissive: 0x4a3000 });
    var band = new T2.Mesh(new T2.CylinderGeometry(0.2, 0.22, 0.12, 14, 1, true), m); g.add(band);
    for (var i = 0; i < 5; i++) { var a = i / 5 * Math.PI * 2, sp = new T2.Mesh(new T2.ConeGeometry(0.05, 0.14, 6), m); sp.position.set(Math.cos(a) * 0.2, 0.12, Math.sin(a) * 0.2); g.add(sp); }
    var key = new T2.Mesh(new T2.TorusGeometry(0.06, 0.02, 6, 12), m); key.position.set(0, 0.06, -0.26); g.add(key);
    var gem = new T2.Mesh(new T2.OctahedronGeometry(0.05), new T2.MeshBasicMaterial({ color: 0xff6f8e })); gem.position.set(0, 0.02, 0.22); g.add(gem);
    g.userData.own = true;
    return g;
  }
  // 0.10.194 坐姿：和小院 town.js 坐长椅同一组角度。每帧先把腿还原成站姿，再让动作走一帧，再弯腿（不还原会越弯越多）
  var SIT_BONES = ['Pelvis', 'Spine', 'Thigh_L', 'Thigh_R', 'Shin_L', 'Shin_R', 'Foot_L', 'Foot_R'], SIT_DROP = 0.72;
  function sitSetup(P) {
    var b = {}, rest = [];
    P.root.traverse(function (q) { if (q.isBone && SIT_BONES.indexOf(q.name) >= 0 && !b[q.name]) b[q.name] = q; });
    SIT_BONES.forEach(function (n) { if (b[n]) rest.push([b[n], b[n].quaternion.clone()]); });
    var hip = P.h * 0.4;
    try {
      P.pivot.position.set(0, 0, 0); P.pivot.rotation.set(0, 0, 0); P.pivot.updateMatrixWorld(true);
      if (b.Pelvis) { var v = new T.Vector3(); b.Pelvis.getWorldPosition(v); if (v.y > 0.05 && v.y < P.h) hip = v.y; }
    } catch (e) {}
    P.sit = { b: b, rest: rest, hip: hip, ok: !!(b.Thigh_L && b.Thigh_R && b.Shin_L && b.Shin_R) };
  }
  function sitRestore(P) { if (P.sit) P.sit.rest.forEach(function (r) { r[0].quaternion.copy(r[1]); }); }
  function sitBend(P, t, k) {
    var S = P.sit; if (!S || !S.ok) return;
    var sw = Math.sin(t * 2.2 + k) * 0.1;            // 小腿一晃一晃
    function bend(n, x) { var bn = S.b[n]; if (!bn) return; te.set(x, 0, 0); bn.quaternion.multiply(tq.setFromEuler(te)); }
    bend('Pelvis', -0.06); bend('Spine', 0.025);
    bend('Thigh_L', -1.32); bend('Thigh_R', -1.32);
    bend('Shin_L', 1.22 + sw); bend('Shin_R', 1.22 - sw);
    bend('Foot_L', -0.07); bend('Foot_R', -0.07);
  }
  function seatMembers(o) {
    var list = (o.members || []).slice(0, C.seats.length);
    if (!tq) { tq = new T.Quaternion(); te = new T.Euler(); tv = new T.Vector3(); }
    list.forEach(function (m, i) {
      var P = null; try { P = NaiwaExpClone.make(T, A, { height: 1.75, keepOutfit: !!m.me }); } catch (e) { P = null; }
      if (!P) return;
      var s = C.seats[i];
      sitSetup(P);
      // 屁股落在木桩顶面上：身体整体放低“站着时骨盆高度的 72%”
      s.sy = P.sit.ok ? s.y - P.sit.hip * SIT_DROP + 0.04 : s.y;
      P.pivot.position.set(s.x, s.sy, s.z); P.pivot.rotation.y = s.face;
      if (!m.me) {
        var L = m.look || {}, key = L.couture === 'astral' ? (L.variant || 'prince') : L.couture || 'none';
        NaiwaExpClone.tint(T, P, 'gc-' + key, AURA[key] || AURA.none, { glow: L.couture ? 0.32 : 0.12, mix: 0.12 });
      }
      NaiwaExpClone.play(P, 'Idle');
      P.mixer.update(Math.random() * 2);     // 每只的呼吸错开
      C.scene.add(P.pivot);
      var hat = null;
      if (m.me && o.hat && P.bones.Head) { hat = crown(T); P.bones.Head.add(hat); P.root.updateMatrixWorld(true); var ws = new T.Vector3(); P.bones.Head.getWorldScale(ws); hat.scale.setScalar(1 / Math.max(1e-4, ws.x) * 0.9); hat.position.set(0, 0.55 / Math.max(1e-4, ws.x), 0); }
      // 0.10.187 星月守夜人阶位：第三阶王座 + 光环 + 体型 1.1；第二阶名牌带歌剧红徽记
      var E = window.NaiwaEconomy, t3 = m.me && E && E.tier(3), t2 = m.me && E && E.tier(2), halo = null;
      if (t3) {
        P.pivot.scale.multiplyScalar(1.1);
        var gm = new T.MeshStandardMaterial({ color: 0xf6d88a, metalness: 0.8, roughness: 0.3, emissive: 0x5a3a08, emissiveIntensity: 0.4 }), vm = new T.MeshStandardMaterial({ color: 0xf3eef8, roughness: 0.6, emissive: 0x2a2440, emissiveIntensity: 0.2 });
        var back = new T.BoxGeometry(1.5, 2.3, 0.22), arm = new T.BoxGeometry(0.22, 0.5, 1.0), seatG = new T.BoxGeometry(1.5, 0.22, 1.0), top = new T.TorusGeometry(0.42, 0.07, 8, 24, Math.PI);
        var th = new T.Group(); th.name = 'gc-throne';
        var b1 = new T.Mesh(back, vm); b1.position.set(0, 1.15, -0.55); th.add(b1);
        var b2 = new T.Mesh(top, gm); b2.position.set(0, 2.3, -0.55); th.add(b2);
        [-0.75, 0.75].forEach(function (ax) { var a1 = new T.Mesh(arm, gm); a1.position.set(ax, 0.55, -0.05); th.add(a1); });
        var s1 = new T.Mesh(seatG, gm); s1.position.set(0, 0.25, -0.05); th.add(s1);
        th.position.set(s.x, 0.08, s.z); th.rotation.y = s.face; C.scene.add(th);   // 0.10.194 王座代替木桩，座面和木桩一样高
        if (s.stump) s.stump.visible = false;
        var hg = new T.TorusGeometry(0.36, 0.035, 8, 40), hm = new T.MeshBasicMaterial({ color: 0xfff1b8, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false });
        halo = new T.Mesh(hg, hm); halo.rotation.x = Math.PI / 2; halo.position.set(s.x, s.sy + P.h * 1.1 + 0.3, s.z); C.scene.add(halo);
        C.geos.push(back, arm, seatG, top, hg); C.mats.push(gm, vm, hm);
      }
      var tag = document.createElement('div'); tag.className = 'gc-tag' + (m.me ? ' me' : '') + (t3 ? ' t3' : t2 ? ' t2' : ''); tag.innerHTML = (t3 ? '<i class="gc-tier">欧泊</i>' : t2 ? '<i class="gc-tier">歌剧红</i>' : '') + '<b>' + esc(m.name) + '</b>';
      var bubble = document.createElement('div'); bubble.className = 'gc-bub'; bubble.hidden = true; if (m.bubble) bubble.setAttribute('data-bubble-skin', m.bubble);
      C.host.appendChild(tag); C.host.appendChild(bubble);
      C.members.push({ m: m, P: P, seat: s, tag: tag, bub: bubble, hat: hat, halo: halo, y0: s.sy, hgt: P.h * (t3 ? 1.1 : 1), k: i * 1.9, hop: -1, act: null, actT: 0, next: 2 + Math.random() * 6, sayT: 0 });
    });
  }

  // ---------------------------------------------------------------- 每帧
  var tq = null, te = null, tv = null;
  function frame(dt) {
    var c = C; c.t += dt; c.uT.value = c.t;
    // 火苗跳动、火光闪
    var f = 1 + Math.sin(c.t * 13) * 0.07 + Math.sin(c.t * 7.3) * 0.05;
    c.flames.forEach(function (m, i) { var s = 1 + Math.sin(c.t * (9 + i * 3) + i) * 0.1; m.scale.set(f * (1 - i * 0.04), s, f); m.rotation.y = c.t * (0.6 + i * 0.4); });
    c.fireL.intensity = 2 + Math.sin(c.t * 11) * 0.25 + Math.sin(c.t * 23) * 0.1;
    // 0.10.194 公会旗在风里飘（离旗杆越远摆得越大）、火把跳、屋檐灯笼轻轻晃
    var D = c.deco;
    if (D) {
      D.flags.forEach(function (fw) {
        var pa = fw.m.geometry.attributes.position, b = fw.base;
        for (var vi = 0; vi < pa.count; vi++) { var bx = b[vi * 3], by = b[vi * 3 + 1]; pa.array[vi * 3 + 2] = Math.sin(c.t * 2.6 + bx * 3.2 - by * 0.9 + fw.ph) * 0.16 * bx + Math.sin(c.t * 1.3 + fw.ph) * 0.04 * bx; }
        pa.needsUpdate = true;
      });
      D.torches.forEach(function (fm, ti) { var s2 = 1 + Math.sin(c.t * (11 + ti) + ti * 2) * 0.12; fm.scale.set(1 + Math.sin(c.t * 7 + ti) * 0.08, s2, 1); });
      D.lanterns.forEach(function (lt, li) { lt.rotation.z = Math.sin(c.t * 1.4 + li * 1.7) * 0.08; });
    }
    // 锅：越满汤越亮、泡泡越高
    var pf = c.potFrac;
    c.soupM.color.setRGB(0.95, 0.55 + 0.25 * pf, 0.3 + 0.25 * pf);
    c.bubU.uH.value = 0.3 + pf * 1.2;
    c.soup.position.y = 1.08 + Math.sin(c.t * 3) * 0.01;
    // 镜头：慢慢左右晃，可以拖动转一点
    if (!c.drag) c.yawV += (-c.yaw * 0.6 - c.yawV * 1.6) * dt;
    c.yaw += c.yawV * dt;
    var yaw = c.yaw + Math.sin(c.t * 0.12) * 0.08, dist = c.dist || 10.5;
    c.cam.position.set(Math.sin(yaw) * dist, c.camH || 4.4, Math.cos(yaw) * dist + 0.6);
    c.cam.lookAt(0, c.lookY || 1.0, c.lookZ || -0.4);
    // 奶蛙们：挥手 / 点头 / 说话
    if (!tq) { tq = new T.Quaternion(); te = new T.Euler(); tv = new T.Vector3(); }
    var w = innerWidth, h = innerHeight, talking = c.members.some(function (x) { return !x.bub.hidden; });
    c.members.forEach(function (x) {
      sitRestore(x.P);
      NaiwaExpClone.pose(x.P, dt);
      x.next -= dt;
      if (x.next <= 0 && !x.act) { x.act = Math.random() < 0.55 ? 'wave' : 'nod'; x.actT = 0; x.next = 5 + Math.random() * 9; if (!talking && Math.random() < 0.6) say(x, null); }
      if (x.act) {
        x.actT += dt; var k = x.actT / (x.act === 'wave' ? 1.6 : 1.1);
        if (k >= 1) x.act = null;
        else if (x.act === 'wave' && x.P.bones.UpperArm_R) { te.set(-2.3 * Math.sin(Math.min(1, k * 3) * Math.PI / 2) * (1 - Math.max(0, (k - 0.75) * 4)), 0, -0.4 + Math.sin(k * 26) * 0.35 * (k < 0.75 ? 1 : 0)); x.P.bones.UpperArm_R.quaternion.multiply(tq.setFromEuler(te)); }
        else if (x.act === 'nod' && x.P.bones.Head) { te.set(Math.sin(k * Math.PI * 4) * 0.22, 0, 0); x.P.bones.Head.quaternion.multiply(tq.setFromEuler(te)); }
      }
      sitBend(x.P, c.t, x.k);
      // 0.10.187 派福袋：会友原地蹦两下；第三阶光环慢转、轻浮
      if (x.hop >= 0) { x.hop += dt; var hk = x.hop / 0.9; if (hk >= 1) { x.hop = -1; x.P.pivot.position.y = x.y0; } else if (hk > 0) x.P.pivot.position.y = x.y0 + Math.abs(Math.sin(hk * Math.PI * 2)) * 0.45; }
      if (x.halo) { x.halo.rotation.z = c.t * 0.8; x.halo.position.y = x.y0 + x.hgt + 0.3 + Math.sin(c.t * 2) * 0.05 + (x.P.pivot.position.y - x.y0); }
      if (x.m.me) { try { if (window.NaiwaCouture && NaiwaCouture.yardFrame) NaiwaCouture.yardFrame({ dt: dt, T: T, model: x.P.root, cam: c.cam, night: 0.85, ground: x.P.pivot.position.y, light: null, shadow: false, reduced: false }); } catch (e) {} }
      // 名字和气泡跟着头
      tv.set(x.seat.x, x.P.pivot.position.y + x.hgt + 0.18, x.seat.z).project(c.cam);
      var sx = (tv.x + 1) / 2 * w, sy = (1 - tv.y) / 2 * h, vis = tv.z < 1;
      // 0.10.195 名字放在木桩脚下（以前在头顶往下 6 像素，会挡住脸）
      var tdx = c.cam.position.x - x.seat.x, tdz = c.cam.position.z - x.seat.z, tdl = Math.hypot(tdx, tdz) || 1;
      tv.set(x.seat.x + tdx / tdl * 0.62, 0.02, x.seat.z + tdz / tdl * 0.62).project(c.cam);   // 木桩前沿，名字不压在木桩上
      var fx = (tv.x + 1) / 2 * w, fy = (1 - tv.y) / 2 * h;
      x.tag.style.transform = 'translate(' + fx.toFixed(0) + 'px,' + (fy + 2).toFixed(0) + 'px) translate(-50%,0)'; x.tag.style.opacity = vis ? '' : '0';
      if (!x.bub.hidden) { x.bub.style.transform = 'translate(' + sx.toFixed(0) + 'px,' + (sy - 4).toFixed(0) + 'px) translate(-50%,-100%)'; x.sayT -= dt; if (x.sayT <= 0) x.bub.hidden = true; }
    });
    // 可点的地方（大锅、战报木牌）
    (c.hots || []).forEach(function (hs) { tv.copy(hs.at).project(c.cam); hs.el.style.transform = 'translate(' + ((tv.x + 1) / 2 * w).toFixed(0) + 'px,' + ((1 - tv.y) / 2 * h).toFixed(0) + 'px) translate(-50%,-50%)'; });
  }
  function say(x, text) {
    var L = (window.NAIWA_GUILD_CONFIG || {}).lines || ['～'];
    x.bub.textContent = text || L[Math.floor(Math.random() * L.length)];
    x.bub.hidden = false; x.bub.classList.remove('in'); void x.bub.offsetWidth; x.bub.classList.add('in'); x.sayT = 3.2;
  }
  var raf = 0, last = 0;
  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (!C || C.paused || document.hidden) { last = 0; return; }
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; last = now;
    try { frame(dt); } catch (e) { console.warn('[guild-camp]', e); }
    try { inner.call(R, C.scene, C.cam); } catch (e) { console.warn('[guild-camp] render', e); }
  }
  function resize() {
    if (!C) return;
    var cv = R.domElement, w = cv.clientWidth || innerWidth, h = cv.clientHeight || innerHeight, a = w / Math.max(1, h);
    // 竖屏：下面一半是卡片，画面整体往上挪（setViewOffset），镜头拉远一点，篝火和树桩落在卡片上面
    var tall = a < 0.75;
    C.cam.aspect = a; C.cam.fov = tall ? 50 : 40;
    if (tall) C.cam.setViewOffset(w, h, 0, h * 0.2, w, h); else C.cam.clearViewOffset();
    C.cam.updateProjectionMatrix();
    C.dist = tall ? 16.8 : 14; C.camH = tall ? 6.2 : 5.0; C.lookY = tall ? 3.0 : 2.4; C.lookZ = -3.2;
    if (tall) { C.cam.fov = 48; C.cam.setViewOffset(w, h, 0, h * 0.26, w, h); C.cam.updateProjectionMatrix(); }
    var O = C.camO; if (O) { if (O.dist) C.dist = O.dist; if (O.camH) C.camH = O.camH; if (O.lookY != null) C.lookY = O.lookY; if (O.lookZ != null) C.lookZ = O.lookZ; if (O.fov) { C.cam.fov = O.fov; } if (O.off != null && tall) C.cam.setViewOffset(w, h, 0, h * O.off, w, h); C.cam.updateProjectionMatrix(); }
  }

  function open(o) {
    if (C) return true;
    H = window.NaiwaHost; if (!H || !window.NaiwaExpClone) return false;
    try { A = H.char() && H.char().runnerAssets(); } catch (e) { A = null; }
    if (!A || !A.THREE || !A.renderer || !A.model) return false;
    T = A.THREE; R = A.renderer; hook();
    try { C = build(o); } catch (e) { console.warn('[guild-camp] build', e); C = null; return false; }
    C.host = o.host; C.onHot = o.onHot;
    if (A.scene && A.scene.environment) C.scene.environment = A.scene.environment;
    seatMembers(o);
    // 可点的地方
    C.hots = [['pot', '大锅', C.pot, 2.75], ['war', '对决战报', C.sign, 2.95]].map(function (q) {
      var e = document.createElement('button'); e.type = 'button'; e.className = 'gc-hot gc-' + q[0]; e.innerHTML = '<i></i><b>' + q[1] + '</b>';
      e.addEventListener('click', function () { if (C && C.onHot) C.onHot(q[0]); });
      o.host.appendChild(e);
      return { el: e, at: new T.Vector3().copy(q[2].position).setY(q[3]) };
    });
    // 拖动转镜头
    C.onDown = function (e) { if (e.target.closest('button,.gd-sheet,.gd-top,.gd-tabs,.gd-chips')) return; C.drag = { x: e.clientX, yaw: C.yaw }; };
    C.onMove = function (e) { if (!C.drag) return; C.yaw = Math.max(-0.7, Math.min(0.7, C.drag.yaw - (e.clientX - C.drag.x) / 400)); C.yawV = 0; };
    C.onUp = function () { if (C) C.drag = null; };
    o.host.addEventListener('pointerdown', C.onDown); window.addEventListener('pointermove', C.onMove); window.addEventListener('pointerup', C.onUp);
    window.addEventListener('resize', resize);
    resize();
    C.potFrac = o.pot || 0;
    last = 0; if (!raf) raf = requestAnimationFrame(loop);
    return true;
  }
  function close() {
    if (!C) return;
    var c = C; C = null;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    window.removeEventListener('resize', resize); window.removeEventListener('pointermove', c.onMove); window.removeEventListener('pointerup', c.onUp);
    if (c.host) c.host.removeEventListener('pointerdown', c.onDown);
    c.members.forEach(function (x) {
      if (x.hat) { x.hat.parent && x.hat.parent.remove(x.hat); x.hat.traverse(function (q) { if (q.geometry) q.geometry.dispose(); if (q.material) q.material.dispose(); }); }
      NaiwaExpClone.untint(x.P); NaiwaExpClone.dispose(x.P); x.tag.remove(); x.bub.remove();
    });
    (c.hots || []).forEach(function (hs) { hs.el.remove(); });
    c.insts.forEach(function (m) { m.dispose && m.dispose(); });
    c.geos.forEach(function (g) { g.dispose(); }); c.mats.forEach(function (m) { m.dispose(); });
    if (c.deco) c.deco.texs.forEach(function (tx) { try { tx.dispose(); } catch (e) {} });
    try { NaiwaExpClone.disposeTints('gc-'); } catch (e) {}
    // 礼装搬回小窝那只（yardFrame 下一次在小窝画时会自己挪回去）
  }
  window.NaiwaGuildCamp = {
    version: '0.1.0', open: open, close: close,
    isOpen: function () { return !!C; },
    pause: function () { if (C) C.paused = true; },
    resume: function () { if (C) { C.paused = false; last = 0; resize(); } },
    setPot: function (f) { if (C) C.potFrac = Math.max(0, Math.min(1, f)); },
    say: function (uid, text) { if (!C) return; var x = C.members.filter(function (q) { return q.m.uid === uid || (uid === 'me' && q.m.me); })[0]; if (x) say(x, text); },
    cheer: function () { if (!C) return; C.members.forEach(function (x, i) { x.act = 'wave'; x.actT = -i * 0.12; }); },
    // 0.10.187 派福袋：会友一起蹦、说同一句（自己只挥手）
    party: function (text) { if (!C) return; C.members.forEach(function (x, i) { x.act = 'wave'; x.actT = -i * 0.1; if (!x.m.me) { x.hop = -i * 0.15; if (text) setTimeout(function () { if (C) say(x, text); }, 200 + i * 260); } }); },
    debug: null,
    state: function () { return C ? { sit: C.members.map(function (x) { return x.P.sit ? [x.P.sit.ok, +x.P.sit.hip.toFixed(2), +x.P.pivot.position.y.toFixed(2)] : null; }), members: C.members.length, paused: C.paused, pot: C.potFrac, calls: R.info.render.calls, tris: R.info.render.triangles } : null; }
  };
})();
