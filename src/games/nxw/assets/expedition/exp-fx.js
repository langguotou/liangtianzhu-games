/* 奶蛙探险 · 特效 NaiwaExpFx 0.2（0.10.182；0.10.193 水彩柔光：颜色统一过 NaiwaExpPalette.fx，冲击环 / 刀光 / 闪电改普通混合 + 暖奶油芯，不再叠加过曝）
 * 全部对象池：开局一次建好，战斗中只改位置 / 透明度 / 矩阵，不新建几何体和材质（目标手机 60fps）。
 *   粒子（一个 Points，图集：软点、星星、糖果、花瓣、雪花、爱心、闪光、叶子）
 *   冲击环、预警圈（黄 = 可弹刀 / 红 = 只能闪避；圆、长条、扇形）、月牙刀光、锯齿闪电、星云漩涡
 *   冰块 / 冰片 / 冰柱、花瓣、星弹、糖星（经验）、影子 —— 这些用 InstancedMesh，一种一次绘制
 * 着色器只用 WebGL1 也有的写法（gl_FragColor / texture2D / varying）。
 */
(function () {
  'use strict';
  if (window.NaiwaExpFx) return;

  function create(T, scene, opt) {
    opt = opt || {};
    var low = !!opt.low;
    var F = { T: T, scene: scene, objs: [], mats: [], geos: [], texs: [] };
    // 0.10.193 柔色：所有传进来的颜色先收成低饱和马卡龙色（带 RGB 缓存，零每帧分配）
    var PAL = window.NaiwaExpPalette, CREAM = 0xfff3e2;
    var col = new T.Color(), rgbCache = {};
    function sf(h) { return PAL ? PAL.fx(h) : h; }
    function rgbOf(hex) {
      var c = rgbCache[hex];
      if (!c) { col.setHex(sf(hex)); c = [col.r, col.g, col.b]; rgbCache[hex] = c; }
      return c;
    }
    function setRange(attr, count) {
      if (attr.clearUpdateRanges) { attr.clearUpdateRanges(); if (count > 0) attr.addUpdateRange(0, count); }
      else if (attr.updateRange) { attr.updateRange.offset = 0; attr.updateRange.count = count > 0 ? count : 0; }
      attr.needsUpdate = true;
    }
    var tmpM = new T.Matrix4(), tmpQ = new T.Quaternion(), tmpS = new T.Vector3(), tmpP = new T.Vector3(), tmpE = new T.Euler(), UP = new T.Vector3(0, 1, 0);
    function track(o) { F.objs.push(o); return o; }
    function mat(m) { F.mats.push(m); return m; }
    function geo(g) { F.geos.push(g); return g; }

    // ------------------------------------------------------------ 粒子图集（256×128，8 格）
    var atlas = document.createElement('canvas'); atlas.width = 256; atlas.height = 128;
    (function draw(g) {
      function cell(i, fn) { g.save(); g.translate((i % 4) * 64 + 32, Math.floor(i / 4) * 64 + 32); fn(); g.restore(); }
      function star(r1, r2, n) { g.beginPath(); for (var k = 0; k < n * 2; k++) { var a = k * Math.PI / n - Math.PI / 2, r = k % 2 ? r2 : r1; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); }
      cell(0, function () { var gr = g.createRadialGradient(0, 0, 0, 0, 0, 30); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,.65)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(-32, -32, 64, 64); });
      cell(1, function () { star(28, 12, 5); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.6)'; g.stroke(); });
      cell(2, function () { g.beginPath(); g.arc(0, 0, 22, 0, 7); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = 'rgba(200,200,200,1)'; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 13, 0.3, 2.6); g.stroke(); });
      cell(3, function () { g.beginPath(); g.moveTo(0, -28); g.bezierCurveTo(20, -14, 18, 16, 0, 28); g.bezierCurveTo(-18, 16, -20, -14, 0, -28); g.fillStyle = '#fff'; g.fill(); });
      cell(4, function () { g.strokeStyle = '#fff'; g.lineWidth = 5; g.lineCap = 'round'; for (var k = 0; k < 6; k++) { g.save(); g.rotate(k * Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -26); g.moveTo(0, -15); g.lineTo(7, -22); g.moveTo(0, -15); g.lineTo(-7, -22); g.stroke(); g.restore(); } });
      cell(5, function () { g.beginPath(); g.moveTo(0, 24); g.bezierCurveTo(-34, 0, -16, -28, 0, -10); g.bezierCurveTo(16, -28, 34, 0, 0, 24); g.fillStyle = '#fff'; g.fill(); });
      cell(6, function () { star(30, 5, 4); g.fillStyle = '#fff'; g.fill(); });
      cell(7, function () { g.beginPath(); g.moveTo(0, -28); g.quadraticCurveTo(24, 0, 0, 28); g.quadraticCurveTo(-24, 0, 0, -28); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = 'rgba(190,190,190,1)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -24); g.lineTo(0, 24); g.stroke(); });
    })(atlas.getContext('2d'));
    var atlasTex = new T.CanvasTexture(atlas); F.texs.push(atlasTex);
    var SHAPE = { dot: 0, star: 1, candy: 2, petal: 3, snow: 4, heart: 5, spark: 6, leaf: 7 };

    // ------------------------------------------------------------ 粒子
    var PN = low ? 520 : 900;
    var pPos = new Float32Array(PN * 3), pCol = new Float32Array(PN * 3), pSize = new Float32Array(PN), pAlpha = new Float32Array(PN), pShape = new Float32Array(PN), pRot = new Float32Array(PN);
    var pv = new Float32Array(PN * 3), plife = new Float32Array(PN), pmax = new Float32Array(PN), ps0 = new Float32Array(PN), ps1 = new Float32Array(PN), pgrav = new Float32Array(PN), pdrag = new Float32Array(PN), pspin = new Float32Array(PN), pa0 = new Float32Array(PN);
    var pCount = 0, prevPCount = 0;
    var pGeo = geo(new T.BufferGeometry());
    var pPosAttr = new T.BufferAttribute(pPos, 3).setUsage(T.DynamicDrawUsage);
    var pColAttr = new T.BufferAttribute(pCol, 3).setUsage(T.DynamicDrawUsage);
    var pSizeAttr = new T.BufferAttribute(pSize, 1).setUsage(T.DynamicDrawUsage);
    var pAlphaAttr = new T.BufferAttribute(pAlpha, 1).setUsage(T.DynamicDrawUsage);
    var pShapeAttr = new T.BufferAttribute(pShape, 1).setUsage(T.DynamicDrawUsage);
    var pRotAttr = new T.BufferAttribute(pRot, 1).setUsage(T.DynamicDrawUsage);
    pGeo.setAttribute('position', pPosAttr);
    pGeo.setAttribute('aCol', pColAttr);
    pGeo.setAttribute('aSize', pSizeAttr);
    pGeo.setAttribute('aAlpha', pAlphaAttr);
    pGeo.setAttribute('aShape', pShapeAttr);
    pGeo.setAttribute('aRot', pRotAttr);
    pGeo.setDrawRange(0, 0);
    var pMat = mat(new T.ShaderMaterial({
      uniforms: { uTex: { value: atlasTex }, uScale: { value: 600 } },
      vertexShader: 'attribute vec3 aCol; attribute float aSize; attribute float aAlpha; attribute float aShape; attribute float aRot;' +
        'uniform float uScale; varying vec3 vCol; varying float vA; varying float vShape; varying vec2 vRotCS;' +
        'void main(){ vCol=aCol; vA=aAlpha; vShape=aShape; vRotCS=vec2(cos(aRot), sin(aRot)); vec4 mv=modelViewMatrix*vec4(position,1.0);' +
        ' gl_PointSize=min(160.0, aSize*uScale/max(0.1,-mv.z)); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform sampler2D uTex; varying vec3 vCol; varying float vA; varying float vShape; varying vec2 vRotCS;' +
        'void main(){ vec2 p=gl_PointCoord-0.5; p=vec2(vRotCS.x*p.x-vRotCS.y*p.y, vRotCS.y*p.x+vRotCS.x*p.y)+0.5;' +
        ' if(p.x<0.0||p.x>1.0||p.y<0.0||p.y>1.0) discard;' +
        ' float col=mod(vShape,4.0), row=floor(vShape/4.0); vec4 t=texture2D(uTex, vec2((col+p.x)*0.25, 1.0-(row+p.y)*0.5));' +
        ' float a=t.a*vA; if(a<0.01) discard; gl_FragColor=vec4(vCol*mix(0.82,1.0,t.r), a); }',
      transparent: true, depthWrite: false
    }));
    var points = track(new T.Points(pGeo, pMat)); points.frustumCulled = false; points.renderOrder = 20; scene.add(points);
    // burst(x, y, z, {n, color(s), shape, speed, up, size, life, grav, drag, spread})
    function burst(x, y, z, o) {
      o = o || {};
      var n = Math.round((o.n || 10) * (low ? 0.6 : 1)), colors = o.colors, singleCol = colors ? null : rgbOf(o.color != null ? o.color : 0xffffff);
      var hasDir = !!o.dir, dirX = hasDir ? o.dir[0] : 0, dirZ = hasDir ? o.dir[1] : 0;
      var fixedShape = SHAPE[o.shape] != null ? SHAPE[o.shape] : -1, shapes = o.shapes;
      var baseSpeed = o.speed || 4, baseUp = o.up != null ? o.up : 3, sx = o.spread || 0.2;
      var baseLife = o.life || 0.7, baseSize = o.size || 0.45, noShrink = o.shrink === false;
      var grav = o.grav != null ? o.grav : 9, drag = o.drag != null ? o.drag : 1.6, spin = o.spin != null ? o.spin : 8, alpha = o.alpha || 1;
      var hasVx = o.vx != null, ovx = o.vx || 0;
      for (var i = 0; i < n && pCount < PN; i++) {
        var k = pCount++, k3 = k * 3, a = Math.random() * 6.2831853, sp = baseSpeed * (0.45 + Math.random() * 0.75), up = baseUp * (0.5 + Math.random());
        pPos[k3] = x + (Math.random() - 0.5) * sx; pPos[k3 + 1] = y + (Math.random() - 0.5) * sx * 0.6; pPos[k3 + 2] = z + (Math.random() - 0.5) * sx;
        var dx = hasDir ? dirX + (Math.random() - 0.5) * 0.8 : Math.cos(a), dz = hasDir ? dirZ + (Math.random() - 0.5) * 0.8 : Math.sin(a);
        pv[k3] = hasVx ? ovx : dx * sp; pv[k3 + 1] = up; pv[k3 + 2] = dz * sp;
        var rc = singleCol || rgbOf(colors[(Math.random() * colors.length) | 0]);
        pCol[k3] = rc[0]; pCol[k3 + 1] = rc[1]; pCol[k3 + 2] = rc[2];
        pmax[k] = plife[k] = baseLife * (0.7 + Math.random() * 0.6);
        ps0[k] = baseSize * (0.7 + Math.random() * 0.6); ps1[k] = noShrink ? ps0[k] : ps0[k] * 0.15;
        pgrav[k] = grav; pdrag[k] = drag;
        pShape[k] = fixedShape >= 0 ? fixedShape : (shapes ? SHAPE[shapes[(Math.random() * shapes.length) | 0]] : 0);
        pRot[k] = Math.random() * 6.28; pspin[k] = (Math.random() - 0.5) * spin;
        pa0[k] = alpha;
      }
    }
    function stepParticles(dt) {
      if (pCount === 0 && prevPCount === 0) return;
      var defDrag = Math.exp(-1.6 * dt);
      for (var k = 0; k < pCount; k++) {
        plife[k] -= dt;
        if (plife[k] <= 0) {     // 换成最后一个
          var j = --pCount;
          if (k !== j) {
            var k3 = k * 3, j3 = j * 3;
            pPos[k3] = pPos[j3]; pPos[k3 + 1] = pPos[j3 + 1]; pPos[k3 + 2] = pPos[j3 + 2];
            pv[k3] = pv[j3]; pv[k3 + 1] = pv[j3 + 1]; pv[k3 + 2] = pv[j3 + 2];
            pCol[k3] = pCol[j3]; pCol[k3 + 1] = pCol[j3 + 1]; pCol[k3 + 2] = pCol[j3 + 2];
            plife[k] = plife[j]; pmax[k] = pmax[j]; ps0[k] = ps0[j]; ps1[k] = ps1[j]; pgrav[k] = pgrav[j]; pdrag[k] = pdrag[j]; pShape[k] = pShape[j]; pRot[k] = pRot[j]; pspin[k] = pspin[j]; pa0[k] = pa0[j];
          }
          k--; continue;
        }
        var k3b = k * 3, f = pdrag[k] === 1.6 ? defDrag : Math.exp(-pdrag[k] * dt);
        pv[k3b] *= f; pv[k3b + 2] *= f; pv[k3b + 1] = pv[k3b + 1] * f - pgrav[k] * dt;
        pPos[k3b] += pv[k3b] * dt; pPos[k3b + 1] += pv[k3b + 1] * dt; pPos[k3b + 2] += pv[k3b + 2] * dt;
        if (pPos[k3b + 1] < 0.05 && pgrav[k] > 0) { pPos[k3b + 1] = 0.05; pv[k3b + 1] *= -0.35; }
        var t = 1 - plife[k] / pmax[k];
        pSize[k] = ps0[k] + (ps1[k] - ps0[k]) * t * t;
        pAlpha[k] = pa0[k] * (t < 0.12 ? t / 0.12 : 1 - Math.max(0, t - 0.55) / 0.45);
        pRot[k] += pspin[k] * dt;
      }
      pGeo.setDrawRange(0, pCount);
      if (pCount > 0) {
        setRange(pPosAttr, pCount * 3); setRange(pColAttr, pCount * 3);
        setRange(pSizeAttr, pCount); setRange(pAlphaAttr, pCount);
        setRange(pShapeAttr, pCount); setRange(pRotAttr, pCount);
      }
      prevPCount = pCount;
    }

    // ------------------------------------------------------------ 着色器网格的小池子
    function meshPool(n, make) {
      var P = { list: [], free: [] };
      for (var i = 0; i < n; i++) { var m = make(i); m.visible = false; m.frustumCulled = false; track(m); scene.add(m); P.list.push(m); P.free.push(m); }
      P.get = function () { var m = P.free.pop(); if (!m) { m = P.list[0]; for (var k = 0; k < P.list.length; k++) if (P.list[k].userData.t > m.userData.t) m = P.list[k]; } m.visible = true; m.userData.t = 0; return m; };
      P.put = function (m) { if (m.visible) { m.visible = false; P.free.push(m); } };
      return P;
    }
    var flat = function (g) { g.rotateX(-Math.PI / 2); return geo(g); };

    // 冲击环
    var ringGeo = flat(new T.RingGeometry(0.82, 1, 48));
    var ringMat0 = mat(new T.ShaderMaterial({
      uniforms: { uColor: { value: new T.Color(1, 1, 1) }, uA: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uColor; uniform float uA; varying vec2 vUv; void main(){ float e=smoothstep(0.0,0.35,vUv.y)*smoothstep(1.0,0.6,vUv.y); vec3 c=mix(uColor, vec3(1.0,0.953,0.886), 0.45*e); gl_FragColor=vec4(c, uA*(0.3+0.6*e)); }',
      transparent: true, depthWrite: false, blending: T.NormalBlending
    }));
    var rings = meshPool(low ? 10 : 18, function () { var m = new T.Mesh(ringGeo, mat(ringMat0.clone())); m.renderOrder = 12; return m; });
    var ringsOn = [];
    function ring(x, z, r, color, life, y) {
      var m = rings.get(); m.position.set(x, y || 0.08, z); m.scale.setScalar(0.2);
      m.material.uniforms.uColor.value.setHex(sf(color || 0xffffff));
      m.userData.r = r; m.userData.life = life || 0.45;
      if (ringsOn.indexOf(m) < 0) ringsOn.push(m);
    }

    // 预警圈：uShape 0 圆 / 1 长条 / 2 扇形；uP 进度 0→1（快出手时更亮、边缘跳动）
    var telMat0 = mat(new T.ShaderMaterial({
      uniforms: { uColor: { value: new T.Color(1, 0.8, 0.2) }, uP: { value: 0 }, uShape: { value: 0 }, uArc: { value: 1 }, uTime: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uColor; uniform float uP; uniform float uShape; uniform float uArc; uniform float uTime; varying vec2 vUv;' +
        'void main(){ vec2 q=vUv*2.0-1.0; float a=0.0;' +
        ' if(uShape<0.5){ float d=length(q); if(d>1.0) discard; float edge=smoothstep(0.86,0.97,d)*(1.0-smoothstep(0.97,1.0,d)); float fill=step(d,uP)*0.32; a=edge*0.95+fill+0.08; }' +
        ' else if(uShape<1.5){ float edge=max(smoothstep(0.9,1.0,abs(q.x)),smoothstep(0.96,1.0,abs(q.y))); float fill=step(vUv.y,uP)*0.32; a=edge*0.95+fill+0.08; }' +
        ' else { float d=length(q); float ang=abs(atan(q.x,q.y)); if(d>1.0||ang>uArc) discard; float edge=max(smoothstep(0.9,1.0,d),smoothstep(uArc-0.06,uArc,ang)); float fill=step(d,uP)*0.32; a=edge*0.95+fill+0.08; }' +
        ' float pulse=0.75+0.25*sin(uTime*(10.0+uP*18.0)); gl_FragColor=vec4(mix(uColor,vec3(1.0),0.15*pulse), a*pulse); }',
      transparent: true, depthWrite: false
    }));
    var telGeo = flat(new T.PlaneGeometry(2, 2));
    var tels = meshPool(24, function () { var m = new T.Mesh(telGeo, mat(telMat0.clone())); m.renderOrder = 8; return m; });
    // tel(kind, color, x, z, {r, len, w, ang, arc}) → 句柄；之后 telSet(h, p) / telFree(h)
    function tel(kind, red, x, z, o) {
      var m = tels.get(), u = m.material.uniforms;
      u.uColor.value.setHex(PAL ? PAL.tel(red) : red ? 0xff4d5e : 0xffc928); u.uP.value = 0;
      u.uShape.value = kind === 'circle' ? 0 : kind === 'line' ? 1 : 2; u.uArc.value = o.arc || 1;
      m.position.set(x, 0.05 + Math.random() * 0.01, z); m.rotation.set(0, 0, 0);
      if (kind === 'circle') m.scale.set(o.r, 1, o.r);
      else if (kind === 'line') { m.scale.set(o.w / 2, 1, o.len / 2); m.rotation.y = o.ang || 0; m.position.x += Math.sin(o.ang || 0) * o.len / 2; m.position.z += Math.cos(o.ang || 0) * o.len / 2; }
      else { m.scale.set(o.r, 1, o.r); m.rotation.y = (o.ang || 0) + Math.PI; }
      return m;
    }
    function telSet(m, p) { m.material.uniforms.uP.value = p; }
    function telFree(m) { if (m) tels.put(m); }

    // 月牙刀光：环形扇区，外沿亮、内沿透明
    function crescentGeo() {
      var g = new T.RingGeometry(0.55, 1, 28, 1, -1.15, 2.3); g.rotateX(-Math.PI / 2); return geo(g);
    }
    var crGeo = crescentGeo();
    var crMat0 = mat(new T.ShaderMaterial({
      uniforms: { uColor: { value: new T.Color(1, 0.9, 0.5) }, uCore: { value: new T.Color(1, 1, 1) }, uA: { value: 1 } },
      vertexShader: 'varying vec2 vUv; varying vec3 vP; void main(){ vUv=uv; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uColor; uniform vec3 uCore; uniform float uA; varying vec2 vUv; varying vec3 vP;' +
        'void main(){ float r=length(vP.xz); float ang=atan(vP.x,-vP.z); float tip=1.0-smoothstep(0.75,1.15,abs(ang)); float edge=smoothstep(0.55,0.97,r)*(1.0-smoothstep(0.97,1.0,r));' +
        ' vec3 c=mix(uColor,uCore,smoothstep(0.78,0.97,r)); gl_FragColor=vec4(c, min(0.92, uA*edge*tip*1.15)); }',
      transparent: true, depthWrite: false, blending: T.NormalBlending, side: T.DoubleSide
    }));
    var crescents = meshPool(low ? 18 : 30, function () { var m = new T.Mesh(crGeo, mat(crMat0.clone())); m.renderOrder = 14; return m; });
    function crescent(color, core) { var m = crescents.get(); m.material.uniforms.uColor.value.setHex(sf(color || 0xffd76a)); m.material.uniforms.uCore.value.setHex(!core || core === 0xffffff ? CREAM : sf(core)); m.material.uniforms.uA.value = 1; return m; }

    // 锯齿闪电：每条一根平铺在地面上方的带子（最多 48 个点），亮芯 + 外发光两层
    var BOLT_PTS = 48, boltPath = new Float32Array(BOLT_PTS * 3);
    var boltMat0 = mat(new T.ShaderMaterial({
      uniforms: { uColor: { value: new T.Color(1, 0.95, 0.4) }, uA: { value: 1 } },
      vertexShader: 'attribute float aSide; varying float vSide; void main(){ vSide=aSide; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uColor; uniform float uA; varying float vSide; void main(){ float c=1.0-abs(vSide); float core=smoothstep(0.55,0.9,c); gl_FragColor=vec4(mix(uColor,vec3(1.0,0.96,0.9),core), min(0.95, uA*(c*c*0.75+core))); }',
      transparent: true, depthWrite: false, blending: T.NormalBlending, side: T.DoubleSide
    }));
    var bolts = meshPool(low ? 8 : 14, function () {
      var g = geo(new T.BufferGeometry()), pos = new Float32Array(BOLT_PTS * 2 * 3), side = new Float32Array(BOLT_PTS * 2), idx = [];
      for (var i = 0; i < BOLT_PTS; i++) { side[i * 2] = -1; side[i * 2 + 1] = 1; if (i < BOLT_PTS - 1) { var a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
      g.setAttribute('position', new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('aSide', new T.BufferAttribute(side, 1)); g.setIndex(idx);
      var m = new T.Mesh(g, mat(boltMat0.clone())); m.renderOrder = 16; return m;
    });
    var boltsOn = [];
    // pts = [[x,y,z],…]；jag 抖动幅度；w 宽度；vertical=true 时带子竖着（天上落雷）
    function bolt(pts, color, w, life, jag, vertical) {
      var m = bolts.get(), g = m.geometry, posAttr = g.attributes.position, pos = posAttr.array, pn = 0;
      jag = jag == null ? 0.45 : jag;
      for (var i = 0; i < pts.length - 1; i++) {
        var a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.sqrt(dx * dx + dy * dy + dz * dz), n = Math.max(2, Math.min(12, Math.round(L / 0.7)));
        for (var s = 0; s < n; s++) {
          var t = s / n, off = (s === 0 ? 0 : (Math.random() - 0.5) * jag * 2);
          var nx = vertical ? off : -dz / (L || 1) * off, nz = vertical ? 0 : dx / (L || 1) * off;
          var p3 = pn * 3;
          boltPath[p3] = a[0] + dx * t + nx; boltPath[p3 + 1] = a[1] + dy * t; boltPath[p3 + 2] = a[2] + dz * t + nz;
          pn++;
          if (pn >= BOLT_PTS - 1) break;
        }
        if (pn >= BOLT_PTS - 1) break;
      }
      var last = pts[pts.length - 1], l3 = pn * 3;
      boltPath[l3] = last[0]; boltPath[l3 + 1] = last[1]; boltPath[l3 + 2] = last[2]; pn++;
      var n2 = Math.min(pn, BOLT_PTS);
      for (i = 0; i < n2; i++) {
        var ci = i * 3, qi = Math.min(i + 1, n2 - 1) * 3, pri = Math.max(0, i - 1) * 3;
        var tx = boltPath[qi] - boltPath[pri], ty = boltPath[qi + 1] - boltPath[pri + 1], tz = boltPath[qi + 2] - boltPath[pri + 2];
        var tl = Math.sqrt(tx * tx + (vertical ? ty * ty : tz * tz)) || 1;
        var ox = vertical ? w : -tz / tl * w, oz = vertical ? 0 : tx / tl * w;
        var i6 = i * 6;
        pos[i6] = boltPath[ci] + ox; pos[i6 + 1] = boltPath[ci + 1]; pos[i6 + 2] = boltPath[ci + 2] + oz;
        pos[i6 + 3] = boltPath[ci] - ox; pos[i6 + 4] = boltPath[ci + 1]; pos[i6 + 5] = boltPath[ci + 2] - oz;
      }
      setRange(posAttr, n2 * 6); g.setDrawRange(0, (n2 - 1) * 6);
      m.material.uniforms.uColor.value.setHex(sf(color || 0xfff27a)); m.material.uniforms.uA.value = 1;
      m.userData.life = life || 0.22; m.userData.max = m.userData.life;
      if (boltsOn.indexOf(m) < 0) boltsOn.push(m);
      return m;
    }

    // 星云漩涡（引力流派）：极坐标螺旋，三色渐变
    var nebMat0 = mat(new T.ShaderMaterial({
      uniforms: { uA: { value: 1 }, uTime: { value: 0 }, uC1: { value: new T.Color(0xb48cff) }, uC2: { value: new T.Color(0x7ad7ff) }, uC3: { value: new T.Color(0xffb3e6) }, uDark: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform float uA; uniform float uTime; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3; uniform float uDark; varying vec2 vUv;' +
        'void main(){ vec2 q=vUv*2.0-1.0; float r=length(q); if(r>1.0) discard; float a=atan(q.y,q.x);' +
        ' float sw=sin(a*3.0+r*9.0-uTime*5.0)*0.5+0.5; float sw2=sin(a*5.0-r*14.0-uTime*7.0)*0.5+0.5;' +
        ' vec3 c=mix(mix(uC1,uC2,sw),uC3,sw2*0.6); float fall=(1.0-smoothstep(0.55,1.0,r)); float core=1.0-smoothstep(0.0,0.25,r);' +
        ' float k=fall*(0.35+0.65*sw*sw2+0.4*core); vec3 col=mix(c, vec3(0.32,0.26,0.24), uDark*core*1.4);' +
        ' gl_FragColor=vec4(col, uA*k); }',
      transparent: true, depthWrite: false, blending: T.NormalBlending
    }));
    var nebGeo = flat(new T.PlaneGeometry(2, 2));
    var nebulas = meshPool(6, function () { var m = new T.Mesh(nebGeo, mat(nebMat0.clone())); m.renderOrder = 9; return m; });
    function nebula(palette) {
      var m = nebulas.get(), u = m.material.uniforms;
      palette = palette || [0xb48cff, 0x7ad7ff, 0xffb3e6];
      u.uC1.value.setHex(sf(palette[0])); u.uC2.value.setHex(sf(palette[1])); u.uC3.value.setHex(sf(palette[2])); u.uDark.value = 0; u.uA.value = 1;
      return m;
    }

    // ------------------------------------------------------------ 0.10.208 黑洞：吸积盘（贴地）+ 视界球（竖着朝镜头）+ 螺旋吸入的星尘
    // 视界中心是深靛蓝（不是死黑），光子环和吸积带是奶油金；旋臂用传入的三色（默认 薰衣草 / 冰蓝 / 樱粉）。普通混合，不过曝。
    var vxDiskMat0 = mat(new T.ShaderMaterial({
      uniforms: { uA: { value: 1 }, uTime: { value: 0 }, uC1: { value: new T.Color(0xb9a6ef) }, uC2: { value: new T.Color(0x8fd3f2) }, uC3: { value: new T.Color(0xf3b8d8) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform float uA; uniform float uTime; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3; varying vec2 vUv;' +
        'void main(){ vec2 q=vUv*2.0-1.0; float r=length(q); if(r>1.0) discard; float a=atan(q.y,q.x); float lr=log(r+0.04);' +
        ' float arm=sin(a*2.0+lr*7.5+uTime*4.2)*0.5+0.5; float arm2=sin(a*5.0+lr*12.0+uTime*6.5)*0.5+0.5;' +
        ' float band=smoothstep(0.17,0.3,r)*(1.0-smoothstep(0.5,1.0,r));' +
        ' vec3 c=mix(uC1,uC2,arm); c=mix(c,uC3,arm2*0.55); c=mix(c,vec3(1.0,0.97,0.9),pow(arm*arm2,3.0)*0.7);' +
        ' float rim=exp(-pow((r-0.25)/0.045,2.0)); c=mix(c,vec3(1.0,0.93,0.76),rim*0.92);' +
        ' float hor=1.0-smoothstep(0.17,0.215,r); c=mix(c,vec3(0.15,0.12,0.24),hor);' +
        ' float al=band*(0.38+0.62*pow(arm,1.4))+rim+hor;' +
        ' al+=smoothstep(0.5,0.85,r)*(1.0-smoothstep(0.85,1.0,r))*0.16*(0.5+0.5*sin(r*38.0-uTime*7.0));' +
        ' gl_FragColor=vec4(c, clamp(al,0.0,1.0)*uA); }',
      transparent: true, depthWrite: false, blending: T.NormalBlending
    }));
    var vxCoreMat0 = mat(new T.ShaderMaterial({
      uniforms: { uA: { value: 1 }, uTime: { value: 0 }, uC1: { value: new T.Color(0xb9a6ef) }, uC2: { value: new T.Color(0x8fd3f2) }, uC3: { value: new T.Color(0xf3b8d8) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform float uA; uniform float uTime; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3; varying vec2 vUv;' +
        'void main(){ vec2 q=vUv*2.0-1.0; float r=length(q); if(r>1.0) discard;' +
        ' float hor=1.0-smoothstep(0.3,0.325,r);' +
        ' float ring=exp(-pow((r-0.345)/0.03,2.0));' +
        ' float halo=exp(-pow((r-0.36)/0.2,2.0))*0.42*(1.0-hor)*(1.0-smoothstep(0.7,1.0,r));' +
        ' float arc=exp(-pow((length(vec2(q.x,q.y*1.3))-0.43)/0.035,2.0))*smoothstep(-0.02,0.12,q.y)*0.85;' +
        ' float by=abs(q.y+0.03*sin(q.x*3.0+uTime));' +
        ' float bnd=exp(-pow(by/0.045,2.0))*(1.0-smoothstep(0.55,0.95,abs(q.x)));' +
        ' float flow=0.55+0.45*sin(q.x*16.0-uTime*9.0);' +
        ' vec3 hot=mix(uC2,vec3(1.0,0.95,0.82),0.62);' +
        ' vec3 col=vec3(0.13,0.1,0.2); float a=hor;' +
        ' float lit=clamp(ring+arc,0.0,1.0); col=mix(col,hot,lit); a=max(a,lit);' +
        ' col=mix(col,mix(uC1,vec3(1.0,0.96,0.86),flow*0.7),bnd); a=max(a,bnd*0.95);' +
        ' col=mix(col,mix(uC3,uC1,0.5+0.5*sin(atan(q.y,q.x)*3.0+uTime*2.0)),halo*(1.0-lit)); a=max(a,halo);' +
        ' gl_FragColor=vec4(col, clamp(a,0.0,1.0)*uA); }',
      transparent: true, depthWrite: false, blending: T.NormalBlending, side: T.DoubleSide
    }));
    var vxDiskGeo = flat(new T.PlaneGeometry(2, 2)), vxCoreGeo = geo(new T.PlaneGeometry(2, 2));
    var vxPool = { list: [], free: [] }, vxOn = [];
    for (var vi = 0; vi < 3; vi++) {
      var vg = new T.Group(), vd = new T.Mesh(vxDiskGeo, mat(vxDiskMat0.clone())), vc = new T.Mesh(vxCoreGeo, mat(vxCoreMat0.clone()));
      vd.renderOrder = 9; vc.renderOrder = 18; vd.frustumCulled = vc.frustumCulled = false; vg.add(vd); vg.add(vc);
      vg.visible = false; track(vg); scene.add(vg); vxPool.list.push(vg); vxPool.free.push(vg);
    }
    var VX_PAL = [0xb9a6ef, 0x8fd3f2, 0xf3b8d8];
    function vortex(x, z, r, o) {
      o = o || {};
      var V = vxPool.free.pop() || vxOn.shift(); if (!V) return null;
      var pal = o.pal || VX_PAL;
      V.children.forEach(function (m) { var u = m.material.uniforms; u.uC1.value.setHex(sf(pal[0])); u.uC2.value.setHex(sf(pal[1])); u.uC3.value.setHex(sf(pal[2])); u.uA.value = 1; });
      V.userData = { x: x, z: z, r: r, k: 0, a: 1, h: o.h || 1.4, core: o.core || 1, pal: pal, emit: 0 };
      V.visible = true; vxOn.push(V); placeVx(V); return V;
    }
    function placeVx(V) {
      var d = V.userData, disk = V.children[0], core = V.children[1], k = Math.max(0.001, d.k);
      disk.position.set(d.x, 0.09, d.z); disk.scale.set(d.r * k, 1, d.r * k);
      var cs = d.r * 0.42 * d.core * k;
      core.position.set(d.x, d.h * Math.min(1, 0.4 + k * 0.6), d.z); core.scale.set(cs, cs, cs);
      if (F.cam) core.quaternion.copy(F.cam.quaternion); else core.rotation.set(-0.7, 0, 0);
      disk.material.uniforms.uA.value = core.material.uniforms.uA.value = d.a;
    }
    function vortexSet(V, o) { if (!V) return; var d = V.userData; for (var key in o) if (o[key] != null) d[key] = o[key]; placeVx(V); }
    function vortexFree(V) { if (!V) return; var i = vxOn.indexOf(V); if (i >= 0) vxOn.splice(i, 1); if (V.visible) { V.visible = false; vxPool.free.push(V); } }
    function stepVortex(dt) {
      for (var i = 0; i < vxOn.length; i++) {
        var V = vxOn[i], d = V.userData;
        V.children[0].material.uniforms.uTime.value = time; V.children[1].material.uniforms.uTime.value = time;
        if (F.cam) V.children[1].quaternion.copy(F.cam.quaternion);
        if (d.k < 0.3 || d.a < 0.3) continue;
        d.emit += dt * (low ? 22 : 42) * d.k;
        while (d.emit >= 1) {
          d.emit -= 1;
          var a = Math.random() * 6.283, R = d.r * d.k * (0.85 + Math.random() * 0.5), life = 0.45 + Math.random() * 0.3;
          var ix = -Math.cos(a), iz = -Math.sin(a), tx = -iz, tz = ix, sp = R / life * 1.15;
          burst(d.x + Math.cos(a) * R, 0.25 + Math.random() * 1.1, d.z + Math.sin(a) * R, { n: 1, colors: d.pal.concat([0xfff3e2]), shape: Math.random() < 0.35 ? 'star' : Math.random() < 0.5 ? 'spark' : 'dot',
            dir: [ix * 0.8 + tx * 0.75, iz * 0.8 + tz * 0.75], speed: sp, up: 0, grav: 0, drag: 0, size: 0.22 + Math.random() * 0.25, life: life, spin: 12 });
        }
      }
    }
    function vortexBoom(x, z, r, pal) {
      pal = pal || VX_PAL;
      ring(x, z, r * 1.35, 0xfff3e2, 0.55, 0.12); ring(x, z, r * 0.95, pal[0], 0.45, 0.1); ring(x, z, r * 0.55, pal[1], 0.35, 0.14);
      burst(x, 1.2, z, { n: low ? 26 : 46, colors: pal.concat([0xfff3e2, 0xffe08a]), shapes: ['star', 'spark', 'dot'], speed: r * 3.4, up: 4, grav: 3, size: 0.55, life: 0.9 });
      burst(x, 1.4, z, { n: low ? 6 : 10, color: 0xfff6e8, shape: 'dot', speed: 1, up: 0.5, grav: 0, size: 2.2, life: 0.35, alpha: 0.8 });
      shardBurst(x, 1.2, z, low ? 10 : 16, pal[0], r * 1.6);
    }

    // ------------------------------------------------------------ InstancedMesh 池（一种一次绘制）
    function inst(geometry, material, n, order) {
      var m = new T.InstancedMesh(geometry, material, n);
      m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.renderOrder = order || 0;
      track(m); scene.add(m); return m;
    }
    // 冰块：低多边形冰晶，带一点自发光
    var iceGeo = geo(new T.IcosahedronGeometry(1, 0));
    var iceMat = mat(new T.MeshLambertMaterial({ color: 0xd8ebef, emissive: 0x9cc3cf, emissiveIntensity: 0.18, transparent: true, opacity: 0.72, flatShading: true, depthWrite: false }));
    var iceBlocks = inst(iceGeo, iceMat, 90, 11);
    // 冰片 / 糖果碎屑（会掉落的小四面体）
    var shardGeo = geo(new T.TetrahedronGeometry(0.22, 0));
    var shardMat = mat(new T.MeshLambertMaterial({ color: 0xffffff, emissive: 0xb3ccd6, emissiveIntensity: 0.14 }));
    var SHN = low ? 120 : 220, shards = inst(shardGeo, shardMat, SHN, 6);
    shards.instanceColor = new T.InstancedBufferAttribute(new Float32Array(SHN * 3), 3).setUsage(T.DynamicDrawUsage);
    var shp = new Float32Array(SHN * 3), shv = new Float32Array(SHN * 3), shr = new Float32Array(SHN * 3), shl = new Float32Array(SHN), shs = new Float32Array(SHN), shCount = 0, prevShCount = 0;
    function shardBurst(x, y, z, n, color, speed) {
      var rc = rgbOf(color || 0xbfeaff);
      for (var i = 0; i < n && shCount < SHN; i++) {
        var k = shCount++, k3 = k * 3, a = Math.random() * 6.283, sp = (speed || 5) * (0.4 + Math.random() * 0.8);
        shp[k3] = x; shp[k3 + 1] = y + Math.random() * 0.6; shp[k3 + 2] = z;
        shv[k3] = Math.cos(a) * sp; shv[k3 + 1] = 3 + Math.random() * 5; shv[k3 + 2] = Math.sin(a) * sp;
        shr[k3] = Math.random() * 6; shr[k3 + 1] = Math.random() * 6; shr[k3 + 2] = Math.random() * 6;
        shl[k] = 0.7 + Math.random() * 0.5; shs[k] = 0.6 + Math.random() * 0.9;
        shards.instanceColor.setXYZ(k, rc[0], rc[1], rc[2]);
      }
    }
    function stepShards(dt) {
      if (shCount === 0 && prevShCount === 0) return;
      for (var k = 0; k < shCount; k++) {
        shl[k] -= dt;
        if (shl[k] <= 0) {
          var j = --shCount;
          if (k !== j) {
            var k3 = k * 3, j3 = j * 3;
            shp[k3] = shp[j3]; shp[k3 + 1] = shp[j3 + 1]; shp[k3 + 2] = shp[j3 + 2];
            shv[k3] = shv[j3]; shv[k3 + 1] = shv[j3 + 1]; shv[k3 + 2] = shv[j3 + 2];
            shr[k3] = shr[j3]; shr[k3 + 1] = shr[j3 + 1]; shr[k3 + 2] = shr[j3 + 2];
            shl[k] = shl[j]; shs[k] = shs[j];
            shards.instanceColor.setXYZ(k, shards.instanceColor.getX(j), shards.instanceColor.getY(j), shards.instanceColor.getZ(j));
          }
          k--; continue;
        }
        var k3b = k * 3;
        shv[k3b + 1] -= 16 * dt;
        shp[k3b] += shv[k3b] * dt; shp[k3b + 1] += shv[k3b + 1] * dt; shp[k3b + 2] += shv[k3b + 2] * dt;
        if (shp[k3b + 1] < 0.1) { shp[k3b + 1] = 0.1; shv[k3b + 1] *= -0.3; shv[k3b] *= 0.6; shv[k3b + 2] *= 0.6; }
        shr[k3b] += dt * 9; shr[k3b + 1] += dt * 7;
        tmpE.set(shr[k3b], shr[k3b + 1], shr[k3b + 2]); tmpQ.setFromEuler(tmpE);
        var s = shs[k] * Math.min(1, shl[k] * 3);
        tmpM.compose(tmpP.set(shp[k3b], shp[k3b + 1], shp[k3b + 2]), tmpQ, tmpS.set(s, s, s));
        shards.setMatrixAt(k, tmpM);
      }
      shards.count = shCount;
      if (shCount > 0) {
        setRange(shards.instanceMatrix, shCount * 16);
        if (shards.instanceColor) setRange(shards.instanceColor, shCount * 3);
      }
      prevShCount = shCount;
    }

    // 冰柱（冰雪城堡超武 · 0.10.208 六棱水晶）
    var spikeGeo = geo(new T.LatheGeometry([new T.Vector2(0, 0), new T.Vector2(0.42, 0.06), new T.Vector2(0.56, 0.5), new T.Vector2(0.5, 2.15), new T.Vector2(0.22, 2.85), new T.Vector2(0, 3.25)], 6));
    var spikes = inst(spikeGeo, iceMat, 48, 11);

    // 花瓣（花瓣风刃）：扁扁的水滴
    var petalGeo = geo(new T.SphereGeometry(0.5, 10, 6)); petalGeo.scale(0.55, 0.14, 1);
    var petalMat = mat(new T.MeshLambertMaterial({ color: 0xeec6d0, emissive: 0xd9a6b3, emissiveIntensity: 0.16 }));
    var petals = inst(petalGeo, petalMat, 140, 13);

    // 0.10.208 星弹改成有倒角的立体五角星（面朝上烘好，放的时候绕自身转、再朝镜头歪一点）
    var starSh = new T.Shape(); for (var si = 0; si < 10; si++) { var sa = si * Math.PI / 5 - Math.PI / 2, sr = si % 2 ? 0.19 : 0.44; if (si) starSh.lineTo(Math.cos(sa) * sr, Math.sin(sa) * sr); else starSh.moveTo(Math.cos(sa) * sr, Math.sin(sa) * sr); }
    var boltBallGeo = geo(new T.ExtrudeGeometry(starSh, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.07, bevelSegments: 2, curveSegments: 4 })); boltBallGeo.center(); boltBallGeo.rotateX(-Math.PI / 2);
    var ballMat = mat(new T.MeshLambertMaterial({ color: 0xffffff, emissive: 0xfff3e2, emissiveIntensity: 0.55 }));
    var balls = inst(boltBallGeo, ballMat, 90, 15);
    balls.instanceColor = new T.InstancedBufferAttribute(new Float32Array(90 * 3), 3).setUsage(T.DynamicDrawUsage);

    // 糖星（经验）：小八面体，按颜色区分大小糖
    var gemGeo = geo(new T.OctahedronGeometry(0.26, 0)); gemGeo.scale(1, 1.3, 1);
    var gemMat = mat(new T.MeshLambertMaterial({ color: 0xffffff, emissive: 0xfff3e2, emissiveIntensity: 0.22 }));
    var gems = inst(gemGeo, gemMat, 420, 5);
    gems.instanceColor = new T.InstancedBufferAttribute(new Float32Array(420 * 3), 3).setUsage(T.DynamicDrawUsage);

    // 回血爱心 / 金饼干（拾取物，少量）
    var heartShape = new T.Shape(); heartShape.moveTo(0, -0.35); heartShape.bezierCurveTo(-0.6, 0.05, -0.3, 0.5, 0, 0.22); heartShape.bezierCurveTo(0.3, 0.5, 0.6, 0.05, 0, -0.35);
    var heartGeo = geo(new T.ExtrudeGeometry(heartShape, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2, curveSegments: 8 })); heartGeo.center();
    var hearts = inst(heartGeo, mat(new T.MeshLambertMaterial({ color: 0xeaa1ae, emissive: 0xd98a99, emissiveIntensity: 0.18 })), 24, 5);

    // 影子（敌人、奶蛙、交互物共用）
    var shadowTexC = document.createElement('canvas'); shadowTexC.width = shadowTexC.height = 64;
    (function (g) { var gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(98,74,56,.34)'); gr.addColorStop(0.6, 'rgba(98,74,56,.17)'); gr.addColorStop(1, 'rgba(98,74,56,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); })(shadowTexC.getContext('2d'));
    var shTex = new T.CanvasTexture(shadowTexC); F.texs.push(shTex);
    var shadowGeo = flat(new T.PlaneGeometry(2, 2));
    var shadows = inst(shadowGeo, mat(new T.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false })), 160, 1);

    // ------------------------------------------------------------ 每帧
    var time = 0;
    function update(dt) {
      time += dt;
      stepParticles(dt);
      stepShards(dt);
      for (var i = ringsOn.length - 1; i >= 0; i--) {
        var m = ringsOn[i]; m.userData.t += dt;
        var k = m.userData.t / m.userData.life;
        if (k >= 1) { rings.put(m); ringsOn.splice(i, 1); continue; }
        var e = 1 - Math.pow(1 - k, 3);
        m.scale.setScalar(0.2 + (m.userData.r - 0.2) * e); m.material.uniforms.uA.value = 1 - k;
      }
      for (i = boltsOn.length - 1; i >= 0; i--) {
        var b = boltsOn[i]; b.userData.life -= dt;
        if (b.userData.life <= 0) { bolts.put(b); boltsOn.splice(i, 1); continue; }
        b.material.uniforms.uA.value = Math.min(1, b.userData.life / b.userData.max * 1.6);
      }
      for (i = 0; i < tels.list.length; i++) if (tels.list[i].visible) tels.list[i].material.uniforms.uTime.value = time;
      for (i = 0; i < nebulas.list.length; i++) if (nebulas.list[i].visible) nebulas.list[i].material.uniforms.uTime.value = time;
      stepVortex(dt);
    }
    function setScale(h, fov) { pMat.uniforms.uScale.value = h * 0.5 / Math.tan(fov * Math.PI / 360); }
    function dispose() {
      F.objs.forEach(function (o) { if (o.parent) o.parent.remove(o); if (o.dispose && o.isInstancedMesh) o.dispose(); });
      F.geos.forEach(function (g) { g.dispose(); }); F.mats.forEach(function (m) { m.dispose(); }); F.texs.forEach(function (t) { t.dispose(); });
      F.objs = []; F.geos = []; F.mats = []; F.texs = [];
    }
    // 给外面用的矩阵小工具：支持标量 (sx, rx, sy, sz) 零分配快路径，也兼容旧数组 [sx,sy,sz]
    function put(im, i, x, y, z, ry, s, rx, sy, sz) {
      var sx;
      if (typeof s === 'number') { sx = s; sy = sy != null ? sy : s; sz = sz != null ? sz : s; }
      else { sx = s[0]; sy = s[1]; sz = s[2]; }
      if (!rx) {
        var arr = im.instanceMatrix.array, o = i * 16;
        if (!ry) {
          arr[o] = sx; arr[o + 1] = 0; arr[o + 2] = 0; arr[o + 3] = 0;
          arr[o + 4] = 0; arr[o + 5] = sy; arr[o + 6] = 0; arr[o + 7] = 0;
          arr[o + 8] = 0; arr[o + 9] = 0; arr[o + 10] = sz; arr[o + 11] = 0;
        } else {
          var c = Math.cos(ry), sn = Math.sin(ry);
          arr[o] = c * sx; arr[o + 1] = 0; arr[o + 2] = -sn * sx; arr[o + 3] = 0;
          arr[o + 4] = 0; arr[o + 5] = sy; arr[o + 6] = 0; arr[o + 7] = 0;
          arr[o + 8] = sn * sz; arr[o + 9] = 0; arr[o + 10] = c * sz; arr[o + 11] = 0;
        }
        arr[o + 12] = x; arr[o + 13] = y; arr[o + 14] = z; arr[o + 15] = 1;
        return;
      }
      tmpE.set(rx, ry || 0, 0); tmpQ.setFromEuler(tmpE);
      tmpS.set(sx, sy, sz); tmpM.compose(tmpP.set(x, y, z), tmpQ, tmpS); im.setMatrixAt(i, tmpM);
    }
    function tint(im, i, hex) { var rc = rgbOf(hex); im.instanceColor.setXYZ(i, rc[0], rc[1], rc[2]); }

    F.burst = burst; F.ring = ring; F.tel = tel; F.telSet = telSet; F.telFree = telFree;
    F.crescent = crescent; F.crescentFree = function (m) { crescents.put(m); };
    F.bolt = bolt; F.nebula = nebula; F.nebulaFree = function (m) { nebulas.put(m); };
    F.shardBurst = shardBurst;
    F.vortex = vortex; F.vortexSet = vortexSet; F.vortexFree = vortexFree; F.vortexBoom = vortexBoom;
    F.inst = { ice: iceBlocks, spikes: spikes, petals: petals, balls: balls, gems: gems, hearts: hearts, shadows: shadows };
    F.put = put; F.tint = tint; F.setRange = setRange; F.update = update; F.setScale = setScale; F.dispose = dispose;
    F.petalMat = petalMat; F.SHAPE = SHAPE;
    F.count = function () { return { particles: pCount, shards: shCount, rings: ringsOn.length, bolts: boltsOn.length, vortex: vxOn.length }; };
    return F;
  }

  window.NaiwaExpFx = { version: '0.3.0', create: create };
})();
