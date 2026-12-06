/* 墓地逃亡：屏幕层怪兽——一直蹲在画面下沿追你（红眼、犄角、呼吸起伏） */
(function () {
  'use strict';
  if (window.__LTZ_MONSTER__) return;
  window.__LTZ_MONSTER__ = true;

  var cv, ctx, W = 0, H = 0, DPR = Math.min(2, window.devicePixelRatio || 1);
  var t = 0, last = 0;

  function ensureCanvas() {
    if (cv) return;
    cv = document.createElement('canvas');
    cv.id = 'ltz-monster-2d';
    cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:5;';
    document.body.appendChild(cv);
    ctx = cv.getContext('2d');
    resize();
  }

  function resize() {
    if (!cv) return;
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
  }

  function running() {
    if (window.__LTZ_MONSTER_OFF__) return false;
    var P = window.GEMIOLI && GEMIOLI.Play;
    if (!P) return false;
    return (P.distance || 0) > 0 && !(P.player && P.player.dead);
  }

  function draw(now) {
    requestAnimationFrame(draw);
    if (!ctx) return;
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    t += dt;

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!running()) return;

    var bob = Math.sin(t * 3.4) * 10 + Math.sin(t * 1.7) * 6;
    var breathe = 1 + Math.sin(t * 2.1) * 0.025;
    var cx = W / 2;
    var baseY = H + 34 + bob;
    var s = Math.min(W * 0.95, H * 0.62) * 0.5 * breathe;

    ctx.save();
    ctx.translate(cx, baseY);

    // 身体
    var bodyGrad = ctx.createRadialGradient(0, -s * 0.28, s * 0.05, 0, -s * 0.2, s * 0.8);
    bodyGrad.addColorStop(0, '#242c3c');
    bodyGrad.addColorStop(0.55, '#141a26');
    bodyGrad.addColorStop(1, '#070a10');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.2, s * 0.5, s * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();

    // 肩膀
    ctx.beginPath();
    ctx.ellipse(-s * 0.44, -s * 0.03, s * 0.25, s * 0.3, -0.3, 0, Math.PI * 2);
    ctx.ellipse(s * 0.44, -s * 0.03, s * 0.25, s * 0.3, 0.3, 0, Math.PI * 2);
    ctx.fill();

    // 犄角
    ctx.fillStyle = '#d8d0bd';
    [-1, 1].forEach(function (dir) {
      ctx.beginPath();
      ctx.moveTo(dir * s * 0.19, -s * 0.6);
      ctx.lineTo(dir * s * 0.33, -s * 0.57);
      ctx.lineTo(dir * s * 0.25, -s * 0.88);
      ctx.closePath();
      ctx.fill();
    });

    // 眼睛
    var blink = (Math.sin(t * 2.6) > 0.985) ? 0.15 : 1;
    [-1, 1].forEach(function (dir) {
      var ex = dir * s * 0.165, ey = -s * 0.47;
      var g = ctx.createRadialGradient(ex, ey, 1, ex, ey, s * 0.16);
      g.addColorStop(0, 'rgba(255,240,210,' + (0.95 * blink) + ')');
      g.addColorStop(0.18, 'rgba(255,90,40,' + (0.95 * blink) + ')');
      g.addColorStop(0.55, 'rgba(200,20,20,' + (0.45 * blink) + ')');
      g.addColorStop(1, 'rgba(120,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(ex, ey, s * 0.16, s * 0.13 * blink, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    // 嘴与牙
    ctx.fillStyle = '#3a0d10';
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.29, s * 0.2, s * 0.07, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2ead8';
    for (var i = -2; i <= 2; i++) {
      var tx = i * s * 0.055;
      ctx.beginPath();
      ctx.moveTo(tx - s * 0.018, -s * 0.32);
      ctx.lineTo(tx + s * 0.018, -s * 0.32);
      ctx.lineTo(tx, -s * 0.255);
      ctx.closePath();
      ctx.fill();
    }

    // 和画面下沿过渡
    var fade = ctx.createLinearGradient(0, -s * 0.1, 0, s * 0.02);
    fade.addColorStop(0, 'rgba(0,0,0,0)');
    fade.addColorStop(1, 'rgba(0,0,0,0.4)');
    ctx.fillStyle = fade;
    ctx.fillRect(-s * 0.62, -s * 0.1, s * 1.24, s * 0.12);

    ctx.restore();
  }

  window.addEventListener('resize', resize);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { ensureCanvas(); requestAnimationFrame(draw); });
  } else {
    ensureCanvas();
    requestAnimationFrame(draw);
  }

  window.__LTZ_MONSTER_API__ = {
    on: function () { window.__LTZ_MONSTER_OFF__ = false; },
    off: function () { window.__LTZ_MONSTER_OFF__ = true; }
  };
})();
