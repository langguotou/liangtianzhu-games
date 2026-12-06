/* 奶蛙复制体 NaiwaExpClone 0.1（0.10.186，从 exp.js 抽出来给探险、好友幻影、公会营地共用）
 *
 * 规则（省显存）：
 *   - 几何体、贴图、材质都和小窝那只奶蛙共用（Object3D.clone 默认就是共用），不重复解析 GLB；
 *   - 只有骨骼是每只各一套（各自摆动作必须这样）；
 *   - 星月礼装 Astral* 不复制（每帧用 NaiwaCouture.yardFrame 搬到需要的那一只身上）；藏着的典藏 / 森灵服、脚下光、地毯不要；
 *   - 幽灵 / 公会成员这类“只换颜色”的：tint() 换成共用的少量材质，按颜色缓存，不每只新建一套。
 */
(function () {
  'use strict';
  if (window.NaiwaExpClone) return;

  // 缓存角色原始包围盒（避免每次克隆都在 CPU 蒙皮遍历 16 万三角）
  var BOX_CACHE = {};

  // A = 运行包资源（H.char().runnerAssets()）；opt.height 目标身高（默认 2.5）；opt.keepOutfit=false 时去掉衣橱外观（只留奶蛙本体）
  function make(T, A, opt) {
    opt = opt || {};
    var src = A.model, clone = src.clone(true), map = new Map();
    (function walk(a, b) { map.set(a, b); for (var i = 0; i < a.children.length && i < b.children.length; i++) walk(a.children[i], b.children[i]); })(src, clone);
    var inv = new Map(); map.forEach(function (b, a) { inv.set(b, a); });
    clone.traverse(function (node) {
      if (!node.isSkinnedMesh) return;
      var s = inv.get(node); if (!s || !s.skeleton) return;
      node.bind(new T.Skeleton(s.skeleton.bones.map(function (b) { return map.get(b) || b; }), s.skeleton.boneInverses.map(function (m) { return m.clone(); })), s.bindMatrix.clone());
    });
    var drop = [];
    clone.traverse(function (o) {
      if (o === clone) return;
      var n = o.name || '';
      if (/footlight/i.test(n) || /^naiwa/.test(n) || /^nw-char-ink/.test(n) || /^Astral/.test(n) || (/^Keeper/.test(n) && (!o.visible || opt.keepOutfit === false))) drop.push(o);
      else if (!o.visible) drop.push(o);
    });
    drop.forEach(function (o) { if (o.parent) o.parent.remove(o); });
    clone.position.set(0, 0, 0); clone.rotation.set(0, 0, 0); clone.scale.copy(src.scale);
    var bKey = (src.uuid || 'm') + '|' + (opt.keepOutfit === false ? '0' : '1') + '|' + src.scale.y.toFixed(4);
    var cached = BOX_CACHE[bKey];
    if (!cached) {
      clone.updateMatrixWorld(true);
      var box = new T.Box3().setFromObject(clone);
      cached = BOX_CACHE[bKey] = { minY: box.min.y, h: Math.max(0.1, box.max.y - box.min.y) };
    }
    var H = opt.height || 2.5, k = H / cached.h; clone.scale.multiplyScalar(k);
    var pivot = new T.Group(), roller = new T.Group();
    roller.position.y = H * 0.46; clone.position.y = -H * 0.46 - cached.minY * k;
    pivot.add(roller); roller.add(clone);
    var mixer = new T.AnimationMixer(clone), acts = {};
    ['Idle', 'Run', 'Happy', 'Jump', 'Spin', 'Laugh'].forEach(function (n) { var a = A.actions && A.actions[n]; if (a) acts[n] = mixer.clipAction(a.getClip()); });
    var bones = {}, rest = {}, restList = [];
    clone.traverse(function (o) { if (o.isBone && /^(UpperArm_[LR]|Forearm_[LR]|Hand_[LR]|Spine|Head)$/.test(o.name)) { var q = o.quaternion.clone(); bones[o.name] = o; rest[o.name] = q; restList.push([o, q]); } });
    return { pivot: pivot, roller: roller, root: clone, mixer: mixer, acts: acts, cur: '', bones: bones, rest: rest, restList: restList, h: H, rollerY: H * 0.46, tinted: null };
  }
  function play(P, name, fade) {
    if (P.cur === name || !P.acts[name]) return;
    var next = P.acts[name], prev = P.acts[P.cur];
    next.reset(); next.enabled = true; next.setEffectiveWeight(1); next.play();
    if (prev) prev.crossFadeTo(next, fade || 0.15, false);
    P.cur = name;
  }
  // 每帧：先把手臂、头还原成静止姿势，再让动作混合器走一帧（叠加姿势前必须这样，否则会越转越多）
  function pose(P, dt) {
    var rl = P.restList;
    if (rl) { for (var i = 0; i < rl.length; i++) rl[i][0].quaternion.copy(rl[i][1]); }
    else { for (var n in P.rest) P.bones[n].quaternion.copy(P.rest[n]); }
    P.mixer.update(dt);
  }

  // 幽灵 / 公会配色：按 key 缓存的共用材质（同一种颜色只建一次）
  var TINT = {};
  function tint(T, P, key, color, o) {
    o = o || {};
    var list = [];
    P.root.traverse(function (m) {
      if (!m.isMesh || !m.material) return;
      var mats = Array.isArray(m.material) ? m.material : [m.material];
      var out = mats.map(function (src) {
        var ck = key + '|' + src.uuid, c = TINT[ck];
        if (!c) {
          c = src.clone();
          if (o.opacity != null && o.opacity < 1) { c.transparent = true; c.opacity = o.opacity; c.depthWrite = true; }
          if (c.emissive) { c.emissive = new T.Color(color); c.emissiveIntensity = o.glow == null ? 0.35 : o.glow; }
          else if (c.color) c.color = c.color.clone().lerp(new T.Color(color), o.mix == null ? 0.3 : o.mix);
          c.userData.nwTint = key; TINT[ck] = c;
        }
        return c;
      });
      list.push([m, m.material]);
      m.material = Array.isArray(m.material) ? out : out[0];
    });
    P.tinted = list;
    return P;
  }
  function untint(P) { if (P.tinted) P.tinted.forEach(function (x) { x[0].material = x[1]; }); P.tinted = null; }
  // 离开探险 / 营地时清掉缓存的染色材质
  function disposeTints(prefix) { Object.keys(TINT).forEach(function (k) { if (!prefix || k.indexOf(prefix) === 0) { try { TINT[k].dispose(); } catch (e) {} delete TINT[k]; } }); }
  function dispose(P) {
    if (!P) return;
    try { P.mixer.stopAllAction(); P.mixer.uncacheRoot(P.root); } catch (e) {}
    try { P.root.traverse(function (o) { if (o.isSkinnedMesh && o.skeleton && o.skeleton.dispose) o.skeleton.dispose(); }); } catch (e) {}
    if (P.pivot && P.pivot.parent) P.pivot.parent.remove(P.pivot);
  }

  window.NaiwaExpClone = { version: '0.1.0', make: make, play: play, pose: pose, tint: tint, untint: untint, disposeTints: disposeTints, dispose: dispose };
})();
