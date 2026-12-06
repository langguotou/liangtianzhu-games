/* 默认奶蛙换装（网页版）—— 和小程序 js/modules/outfits.js（8 部位自由混搭衣柜）同一套规则，界面用页面元素画
   - 衣服列表：GET /mp/api/chars 的 outfits；自己的衣服：GET /mp/api/save 的 save.outfits（owned / slots）
   - 买：outfitbuy {id}；穿：outfituse {slots}；脱一个部位 / 全脱：outfituse {id:'', slot} / {id:''}
   - 商店选中经典奶蛙：「出战」右边出「换装」；展开后神力升级整块换成混搭衣柜（左边分类、右边可滚动卡片），
     「出战」按钮换成「购买 / 保存混搭 / 脱下」
   - 套装与其他部位互斥，连体与内搭 / 外套 / 裤子互斥；「微信登录送」的衣服网页拿不到（没拥有就不显示） */
(() => {
  'use strict';
  const H = () => window.__nwCharsHook || null;
  const A = () => window.__naiwaAccount || null;
  let OUT = [];
  const SLOT_ORDER = ['suit_full', 'suit_body', 'head', 'face', 'inner', 'outer', 'pants', 'shoes', 'gloves', 'back'];
  const TAB_ORDER = ['suit', 'head', 'face', 'inner', 'outer', 'pants', 'shoes', 'gloves', 'back'];
  const SLOT_META = { all: '全部', suit: '套装', suit_full: '套装', suit_body: '套装', head: '头饰', face: '脸部', inner: '内搭', outer: '外套', pants: '裤子', shoes: '鞋子', gloves: '手饰', back: '背饰' };
  const st = { mine: { owned: {}, worn: '', slots: {} }, mineUser: '', mineLoading: false, previewSlots: null, selId: '', tab: 'all', open: false, busy: false, inShop: false, lastShown: -1, lastCfg: 0 };

  // ---------- 衣服列表 ----------
  function loadList() {
    st.lastCfg = Date.now();
    fetch('/mp/api/chars', { cache: 'no-store' }).then((r) => r.json()).then((d) => { if (d && Array.isArray(d.outfits)) { OUT = d.outfits; lastKey = ''; } if (d && d.rarityStyle) NW_RSTY = d.rarityStyle; tick(); }).catch(() => {});
  }
  loadList();
  setInterval(loadList, 300000);
  const byId = (id) => OUT.find((o) => o.id === id) || null;
  function slotOf(o) {
    if (o && typeof o.slot === 'string' && SLOT_ORDER.includes(o.slot)) return o.slot;
    const id = String((o && o.id) || (typeof o === 'string' ? o : ''));
    for (let i = 0; i < SLOT_ORDER.length; i++) if (id.indexOf(SLOT_ORDER[i] + '_') === 0) return SLOT_ORDER[i];
    return 'outer';
  }
  const tabOf = (o) => { const sl = slotOf(o); return sl === 'suit_full' || sl === 'suit_body' ? 'suit' : sl; };
  const shown = () => OUT.filter((o) => o && o.for === 'classic' && ((!o.off && !o.gift) || st.mine.owned[o.id]));
  const user = () => { const a = A(); const u = a && a.user ? a.user() : null; return u ? u.username : ''; };
  // v3：衣服等级（服务器 v212+ 下发 rarity）
  const NW_RAR = { green: { bd: '#2f9e44', st: '#e2f6e5', nm: '绿色' }, blue: { bd: '#2f80ed', st: '#e3efff', nm: '蓝色' }, purple: { bd: '#8a5cf6', st: '#efe7ff', nm: '紫色' }, red: { bd: '#e53935', st: '#ffe6e4', nm: '红色' } };
  let NW_RSTY = null;   // v4：服务器下发的等级颜色
  function rarOf(k) { const b = NW_RAR[k]; if (!b) return null; const v = NW_RSTY && NW_RSTY[k]; return v ? { bd: v.color || b.bd, st: v.bg || b.st, nm: v.name || b.nm } : b; }
  function discountLabel(o) {
    if (!o || !(o.origPrice > o.price) || o.price < 0) return '';
    if (o.price === 0) return '限免';
    const z = Math.round((o.price / o.origPrice) * 100) / 10;
    if (z >= 10) return '特惠';
    return (z % 1 === 0 ? String(Math.round(z)) : z.toFixed(1)) + '折';
  }
  // 折扣只给微信（后台勾选 discWx）：网页按原价卖，标签显示灰色「微信X折」
  const wxOnlyDisc = (o) => !!(o && o.discWx && o.origPrice > o.price);
  const webPrice = (o) => (wxOnlyDisc(o) ? o.origPrice : o.price);
  const discText = (o) => { const t = discountLabel(o); return t && wxOnlyDisc(o) ? '微信' + t : t; };
  const coversFeet =(o) => !o || (o.coversFeet !== false && o.id !== 'suit_full_dino' && o.id !== 'suit_full_fish');
  const coversHands = (o) => !o || (o.coversHands !== false && o.id !== 'suit_full_dino' && o.id !== 'suit_full_fish');
  function applySlotRule(baseSlots, id) {
    const slots = Object.assign({}, baseSlots || {});
    const o = byId(id), sl = slotOf(o || id);
    if (sl === 'suit_full') {
      const keepFeet = !coversFeet(o), keepHands = !coversHands(o);
      Object.keys(slots).forEach((k) => { if (k === 'face' || (k === 'shoes' && keepFeet) || (k === 'gloves' && keepHands)) return; delete slots[k]; });
      slots.suit_full = id;
    } else if (sl === 'suit_body') { delete slots.suit_full; delete slots.inner; delete slots.outer; delete slots.pants; slots.suit_body = id; }
    else if (sl === 'face') slots.face = id;
    else if (sl === 'shoes') { if (slots.suit_full && coversFeet(byId(slots.suit_full))) delete slots.suit_full; slots.shoes = id; }
    else if (sl === 'gloves') { if (slots.suit_full && coversHands(byId(slots.suit_full))) delete slots.suit_full; slots.gloves = id; }
    else if (sl === 'head' || sl === 'back') { delete slots.suit_full; slots[sl] = id; }
    else { delete slots.suit_full; delete slots.suit_body; slots[sl] = id; }
    return slots;
  }
  const slotsEqual = (a, b) => SLOT_ORDER.every((k) => ((a || {})[k] || '') === ((b || {})[k] || ''));
  function slotIds(slots) { const out = []; SLOT_ORDER.forEach((k) => { const id = (slots || {})[k]; if (id && out.indexOf(id) < 0) out.push(id); }); return out; }
  const activeSlotsFor = (key) => (key === 'classicShop' && st.inShop && st.open && st.previewSlots !== null ? st.previewSlots : st.mine.slots || {});
  window.__nwOutfitSlot = (ch) => !!(ch && ch.id === 'classic' && shown().length > 0);

  // ---------- 自己的衣服 ----------
  function setMine(o) {
    const owned = o && o.owned && typeof o.owned === 'object' ? Object.assign({}, o.owned) : {};
    const slots = {};
    if (o && o.slots && typeof o.slots === 'object') SLOT_ORDER.forEach((sl) => { const id = o.slots[sl]; if (typeof id === 'string' && owned[id]) slots[sl] = id; });
    const worn = o && typeof o.worn === 'string' && owned[o.worn] ? o.worn : '';
    if (!Object.keys(slots).length && worn) slots[slotOf(byId(worn) || worn)] = worn;
    st.mine = { owned, worn: Object.values(slots)[0] || '', slots };
  }
  function ensureMine() {
    const u = user();
    if (!u) { if (st.mineUser) { st.mineUser = ''; setMine(null); } return; }
    if (st.mineUser === u || st.mineLoading) return;
    const a = A(); if (!a || !a.api) return;
    st.mineLoading = true;
    a.api('save').then((d) => { setMine(d && d.save && d.save.outfits); st.mineUser = u; }, () => {}).then(() => { st.mineLoading = false; tick(); });
  }
  function applyResp(d) {
    if (d && d.outfits) setMine(d.outfits);
    if (d && typeof window.__nwSkSync === 'function' && (typeof d.wallet === 'number' || d.skates)) { try { window.__nwSkSync({ wallet: d.wallet, skates: d.skates }); } catch (e) {} }
    tick();
  }

  // ---------- 模型：多件衣服一起绑到奶蛙骨骼上 + 可见卡片预加载 ----------
  const gltfs = {};
  let preActive = 0; const preQueue = [];
  function runPreload() {
    while (preActive < 2 && preQueue.length) {
      const o = preQueue.shift(), url = o && o.model;
      if (!url) continue;
      const e = gltfs[url] || (gltfs[url] = { g: null, p: null, retry: 0 });
      if (e.g || e.p || Date.now() < e.retry) continue;
      const h = H(); if (!h || !h.load) continue;
      preActive += 1;
      e.p = h.load(url).then((g) => { e.g = g; e.p = null; preActive -= 1; tick(); runPreload(); }, () => { e.p = null; e.retry = Date.now() + 15000; preActive -= 1; runPreload(); });
    }
  }
  function preloadItems(list) { list.forEach((o) => { const e = o && o.model && gltfs[o.model]; if (o && o.model && !(e && (e.g || e.p)) && preQueue.indexOf(o) < 0) preQueue.push(o); }); runPreload(); }
  const isLoading = (o) => { const e = o && gltfs[o.model]; return !!(e && e.p && !e.g); };
  function outfitGltf(o) {
    const url = o.model || ''; if (!url) return null;
    const e = gltfs[url] || (gltfs[url] = { g: null, p: null, retry: 0 });
    if (e.g) return e.g;
    const h = H();
    if (!e.p && Date.now() >= e.retry && h && h.load) e.p = h.load(url).then((g) => { e.g = g; e.p = null; lastKey = ''; tick(); }, (err) => { e.p = null; e.retry = Date.now() + 15000; console.warn('[奶蛙] 衣服模型下载失败', o.id, err); });
    return null;
  }
  function baseSkinned(root) { let b = null; root.traverse((x) => { if (!b && x.isSkinnedMesh && x.skeleton && !(x.userData && x.userData.__nwOutfit)) b = x; }); return b; }
  function detach(kit) { (kit.__nwOutfitMeshes || []).forEach((m) => { if (m.parent) m.parent.remove(m); }); kit.__nwOutfitMeshes = []; kit.__nwOutfitKey = ''; kit.__nwOutfitModel = null; }
  function convMat(T, base, mm) {
    if (!mm) return mm;
    const C = base.material && !Array.isArray(base.material) && base.material.constructor;
    let n;
    try { const p = {}; if (mm.map) p.map = mm.map; if (mm.color) p.color = mm.color.clone(); if (mm.vertexColors) p.vertexColors = true; n = C ? new C(p) : mm.clone(); } catch (e) { n = mm.clone(); }
    n.side = T.DoubleSide;
    if (mm.transparent) { n.transparent = true; n.opacity = mm.opacity; }
    if (mm.alphaTest) n.alphaTest = mm.alphaTest;
    if (n.map) { if ('colorSpace' in n.map && T.SRGBColorSpace) n.map.colorSpace = T.SRGBColorSpace; else if ('encoding' in n.map && T.sRGBEncoding !== undefined) n.map.encoding = T.sRGBEncoding; n.map.needsUpdate = true; }
    return n;
  }
  // 衣服文件里骨骼的先后顺序可能和奶蛙不一样（有些新衣服的 Head 排在第 32 根，奶蛙是第 24 根）：
  // 按骨骼名字一一对上，不然跑起来头饰 / 眼镜会跟着胳膊走
  function skeletonFor(T, base, m) {
    const sb = base.skeleton.bones, ob = m.skeleton && m.skeleton.bones;
    if (!ob || !T.Skeleton) return base.skeleton;
    if (ob.length === sb.length && ob.every((b, i) => b.name === sb[i].name)) return base.skeleton;
    const byName = {}; sb.forEach((b, i) => { byName[b.name] = i; });
    const idx = ob.map((b) => byName[b.name]);
    if (idx.some((i) => i === undefined)) { console.warn('[奶蛙] 衣服骨骼名字对不上，按原顺序绑定', m.name); return base.skeleton; }
    return new T.Skeleton(idx.map((i) => sb[i]), idx.map((i) => base.skeleton.boneInverses[i].clone()));
  }
  function attachMany(kit, pairs, keyStr) {
    const h = H(), T = h && h.T, root = kit.model, base = root && baseSkinned(root);
    if (!T || !base || !base.parent) return false;
    detach(kit);
    const list = [];
    pairs.forEach(({ g }) => {
      const src = []; g.scene.traverse((x) => { if (x.isSkinnedMesh) src.push(x); });
      src.forEach((m) => {
        const c = m.clone();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        const conv = mats.map((mm) => convMat(T, base, mm));
        c.material = Array.isArray(m.material) ? conv : conv[0];
        c.frustumCulled = false; c.castShadow = false; c.receiveShadow = false;
        c.userData = Object.assign({}, c.userData, { __nwOutfit: true });
        c.bind(skeletonFor(T, base, m), base.bindMatrix);
        base.parent.add(c);
        list.push(c);
      });
    });
    kit.__nwOutfitMeshes = list; kit.__nwOutfitKey = keyStr; kit.__nwOutfitModel = root;
    return list.length > 0;
  }
  function dress() {
    const h = H(), s = h && h.st && h.st(), ks = s && s.kits;
    if (!ks) return;
    ['classicShop', 'classic'].forEach((k) => {
      const kit = ks[k];
      if (!kit || !kit.model) return;
      const ids = slotIds(activeSlotsFor(k)).filter((id) => !!byId(id));
      if (!ids.length) { if (kit.__nwOutfitKey) { detach(kit); h.redraw(); } return; }
      const ready = [];
      ids.forEach((id) => { const o = byId(id), g = o ? outfitGltf(o) : null; if (o && g) ready.push({ o, g }); });
      if (!ready.length) return;
      const keyStr = ready.map((x) => x.o.id).join(',');
      if (kit.__nwOutfitKey === keyStr && kit.__nwOutfitModel === kit.model) return;
      try { if (attachMany(kit, ready, keyStr)) h.redraw(); } catch (e) { console.warn('[奶蛙] 穿衣失败', keyStr, e); }
    });
  }

  // ---------- 页面元素：换装按钮 / 衣柜 / 替换出战的按钮 ----------
  const css = document.createElement('style');
  css.textContent = [
    '#nwod-btn,#nwod-act{position:fixed;z-index:6;display:none;box-sizing:border-box;font-family:var(--kl,sans-serif);font-size:17px;color:#1d2233;border:3px solid #1d2233;border-radius:999px;box-shadow:3px 4px 0 #1d2233;cursor:pointer;padding:0 8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;-webkit-tap-highlight-color:transparent}',
    '#nwod-btn{background:#9ee0ff}#nwod-btn.on{background:#fff}',
    '#nwod-act{background:#ffd23f;font-size:16px}#nwod-act.green{background:#7be08a}#nwod-act.white{background:#fff}#nwod-act.idle{cursor:default}',
    '#nwod-panel{position:fixed;z-index:5;display:none;box-sizing:border-box;background:linear-gradient(#fffbf0,#fff2d6);border:4px solid #2b3a57;border-bottom:0;border-radius:26px 26px 0 0;padding:10px 12px 18px;flex-direction:column;-webkit-tap-highlight-color:transparent;font-family:system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif}',
    '#nwod-panel .hd{display:flex;align-items:center;gap:6px;height:26px;margin-bottom:8px;flex:none}',
    '#nwod-panel .badge{background:#ffe4a3;border:1.8px solid #e0a83a;border-radius:13px;padding:0 10px;height:26px;line-height:23px;font-size:12px;font-weight:800;color:#6b3e00}',
    '#nwod-panel .cnt{background:#dff7dc;border:1.5px solid #4caf50;border-radius:11px;padding:0 8px;height:22px;line-height:19px;font-size:10.5px;font-weight:800;color:#1f7a32}',
    '#nwod-panel .sp{flex:1}',
    '#nwod-panel .tot{font-size:10.5px;font-weight:800;color:#8a662b}',
    '#nwod-panel .off{background:#fff;border:1.6px solid #d8a552;border-radius:12px;height:24px;padding:0 10px;font-size:11px;font-weight:800;color:#9c4a1a;cursor:pointer}',
    '#nwod-panel .bd{display:flex;gap:8px;flex:1;min-height:0}',
    '#nwod-panel .side{flex:none;background:#f5e6c4;border:1.8px solid #e0c27d;border-radius:14px;padding:5px;display:grid;gap:5px 4px;align-content:center}',
    '#nwod-panel .tab{height:34px;border-radius:10px;border:1.3px solid #e6cf99;background:#fffaf0;font-size:12.5px;font-weight:800;color:#3d2c12;cursor:pointer;position:relative;padding:0}',
    '#nwod-panel .tab.w{background:#dff7dc;border-color:#5cb85c}#nwod-panel .tab.w:after{content:"";position:absolute;right:4px;top:4px;width:5px;height:5px;border-radius:50%;background:#2f9e44}',
    '#nwod-panel .tab.on{background:#ff9f1c;border:2px solid #2b3a57;color:#fff}#nwod-panel .tab.on:after{display:none}',
    '#nwod-panel .grid{flex:1;min-width:0;overflow-y:auto;display:grid;gap:8px;align-content:start;padding:2px 4px 6px 2px}',
    '#nwod-panel .card{position:relative;height:108px;box-sizing:border-box;background:#fff;border:1.8px solid #e5c878;border-radius:15px;box-shadow:0 3px 0 rgba(130,88,24,.14);cursor:pointer;padding:5px;display:flex;flex-direction:column;align-items:center}',
    '#nwod-panel .card.pv{background:#ecfdf0;border:2.6px solid #2f9e44}#nwod-panel .card.sel{border:2.6px solid #ff7a1a}',
    '#nwod-panel .stg{width:100%;height:58%;border-radius:10px;background:#f8f2e4;display:flex;align-items:center;justify-content:center;overflow:hidden}#nwod-panel .card.pv .stg{background:#d7f7dc}',
    '#nwod-panel .rb{position:absolute;left:12px;top:44px;color:#fff;border-radius:7px;font-size:8px;font-weight:800;padding:1px 5px;line-height:11px}',
    '#nwod-panel .stg img{max-width:100%;max-height:100%;object-fit:contain}#nwod-panel .stg span{font-size:11.5px;font-weight:800;color:#a88442}',
    '#nwod-panel .sl{position:absolute;left:7px;top:7px;background:rgba(43,58,87,.78);color:#fff;border-radius:7px;font-size:8px;font-weight:800;padding:1px 4px}',
    '#nwod-panel .dc{position:absolute;right:5px;top:5px;background:#e53935;color:#fff;border:1.2px solid #fff;border-radius:8px;font-size:8.5px;font-weight:800;padding:1px 5px;box-shadow:0 1px 0 rgba(150,18,24,.35)}',
    '#nwod-panel .dc.gray{background:#9e9e9e;box-shadow:0 1px 0 rgba(0,0,0,.25)}',
    '#nwod-panel .ck{position:absolute;right:6px;width:14px;height:14px;border-radius:7px;color:#fff;font-size:9.5px;font-weight:900;line-height:14px;text-align:center;background:#ff9f1c}#nwod-panel .ck.m{background:#2f9e44}',
    '#nwod-panel .nm{margin-top:4px;font-size:11px;font-weight:800;color:#2b3a57;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '#nwod-panel .pill{margin-top:auto;border-radius:7px;padding:0 8px;height:14px;line-height:14px;font-size:9px;font-weight:800;max-width:64px;white-space:nowrap;overflow:hidden}',
    '#nwod-toast{position:fixed;left:50%;bottom:22%;transform:translateX(-50%);z-index:100060;background:#fff4c2;border:3px solid #1d2233;border-radius:16px;box-shadow:3px 4px 0 #1d2233;padding:8px 16px;font-family:var(--kl,sans-serif);font-size:15px;color:#1d2233;display:none;max-width:80vw;text-align:center}',
  ].join('\n');
  document.head.appendChild(css);
  const btn = document.createElement('button'); btn.id = 'nwod-btn'; btn.type = 'button'; btn.textContent = '换装';
  const act = document.createElement('button'); act.id = 'nwod-act'; act.type = 'button';
  const panel = document.createElement('div'); panel.id = 'nwod-panel';
  const toastEl = document.createElement('div'); toastEl.id = 'nwod-toast';
  document.body.append(panel, btn, act, toastEl);
  let toastT = 0;
  function toast(t) { toastEl.textContent = t; toastEl.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => { toastEl.style.display = 'none'; }, 2200); }
  ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup', 'click', 'wheel'].forEach((ev) => [btn, act, panel].forEach((el) => el.addEventListener(ev, (e) => e.stopPropagation(), { passive: true })));
  btn.addEventListener('click', () => {
    st.open = !st.open; st.previewSlots = null; st.selId = ''; lastKey = '';
    if (st.open && Date.now() - st.lastCfg > 30000) loadList();
    tick();
  });
  let actFn = null;
  act.addEventListener('click', () => { if (actFn) actFn(); });

  function confirmBox(text, okText, onOk) {
    const root = document.createElement('div'); root.className = 'mp-root'; root.style.position = 'fixed'; root.style.zIndex = '100002';
    const modal = document.createElement('div'); modal.className = 'mp-modal';
    const card = document.createElement('div'); card.className = 'mp-card';
    const p = document.createElement('p'); p.className = 'mp-sub'; p.textContent = text;
    const ok = document.createElement('button'); ok.className = 'mp-btn mp-primary'; ok.textContent = okText;
    const no = document.createElement('button'); no.className = 'mp-btn mp-ghost'; no.textContent = '再想想';
    const close = () => root.remove();
    ok.onclick = () => { close(); onOk(); };
    no.onclick = close;
    modal.onclick = (e) => { if (e.target === modal) close(); };
    card.append(p, ok, no); modal.append(card); root.append(modal); document.body.append(root);
  }
  function buy(o) {
    const a = A();
    if (!user() || !a) { toast('登录后才能购买衣服'); return; }
    const h = H(), s = h && h.st && h.st();
    const pr = webPrice(o);
    if (s && Number.isFinite(s.wallet) && s.wallet < pr) { toast('金币不够，还差 ' + (pr - s.wallet)); return; }
    confirmBox('花 ' + pr + ' 金币买「' + o.name + '」？买了马上穿上。' + (wxOnlyDisc(o) ? '（' + discText(o) + '只在微信小程序里有）' : ''), '购买', async () => {
      st.busy = true; lastKey = ''; tick();
      try { applyResp(await a.api('outfitbuy', { id: o.id })); st.previewSlots = null; toast('买好了，已经穿上'); }
      catch (e) { toast(e.message || '购买失败，稍后再试'); }
      st.busy = false; lastKey = ''; tick();
    });
  }
  async function useReq(body, msg) {
    const a = A();
    if (!user() || !a) { toast('登录后才能换衣服'); return; }
    st.busy = true; lastKey = ''; tick();
    try { applyResp(await a.api('outfituse', body)); st.previewSlots = null; toast(msg); }
    catch (e) { toast(e.message || '没成功，稍后再试'); }
    st.busy = false; lastKey = ''; tick();
  }
  function onCardClick(o) {
    const cur = st.previewSlots !== null ? st.previewSlots : st.mine.slots;
    st.selId = o.id;
    const sl = slotOf(o), next = Object.assign({}, cur);
    if (next[sl] === o.id) { delete next[sl]; st.previewSlots = next; } else st.previewSlots = applySlotRule(next, o.id);
    lastKey = ''; tick();
  }

  let lastKey = '';
  function drawPanel() {
    const all = shown();
    const known = (sl) => { const o = {}; Object.keys(sl || {}).forEach((k) => { if (byId(sl[k])) o[k] = sl[k]; }); return o; };
    const curSlots = known(st.previewSlots !== null ? st.previewSlots : st.mine.slots);
    const curIds = slotIds(curSlots), mineIds = slotIds(known(st.mine.slots));
    const usedTabs = TAB_ORDER.filter((tk) => all.some((o) => tabOf(o) === tk));
    const tabs = usedTabs.length > 1 ? ['all'].concat(usedTabs) : [];
    if (tabs.length && tabs.indexOf(st.tab) < 0) st.tab = 'all';
    const items = st.tab === 'all' ? all : all.filter((o) => tabOf(o) === st.tab);
    const key = JSON.stringify([all.map((o) => o.id + o.price + o.img + (o.off ? 1 : 0)), curSlots, st.mine, st.selId, st.tab, st.busy, Object.keys(gltfs).map((u) => (gltfs[u].g ? 1 : gltfs[u].p ? 2 : 0)).join(''), panel.clientWidth]);
    if (key !== lastKey) {
      lastKey = key;
      const keepScroll = panel.querySelector('.grid') ? panel.querySelector('.grid').scrollTop : 0;
      panel.replaceChildren();
      const hd = document.createElement('div'); hd.className = 'hd';
      const badge = document.createElement('span'); badge.className = 'badge'; badge.textContent = '奶蛙混搭衣柜'; hd.append(badge);
      if (curIds.length) { const c = document.createElement('span'); c.className = 'cnt'; c.textContent = '穿 ' + curIds.length + ' 件'; hd.append(c); }
      const sp = document.createElement('span'); sp.className = 'sp'; hd.append(sp);
      const tot = document.createElement('span'); tot.className = 'tot'; tot.textContent = '共 ' + items.length + ' 件'; hd.append(tot);
      if (curIds.length || mineIds.length) {
        const off = document.createElement('button'); off.className = 'off'; off.type = 'button'; off.textContent = '全脱';
        off.onclick = () => { if (st.busy) return; if (mineIds.length) useReq({ id: '' }, '已全部脱下'); else { st.previewSlots = {}; st.selId = ''; lastKey = ''; tick(); } };
        hd.append(off);
      }
      const bd = document.createElement('div'); bd.className = 'bd';
      if (tabs.length) {
        const side = document.createElement('div'); side.className = 'side';
        const two = tabs.length > 6;
        side.style.gridTemplateColumns = two ? '1fr 1fr' : '1fr';
        side.style.width = (two ? 98 : 66) + 'px';
        tabs.forEach((tk) => {
          const t = document.createElement('button'); t.type = 'button';
          const hasWorn = tk === 'suit' ? !!(curSlots.suit_full || curSlots.suit_body) : tk !== 'all' && !!curSlots[tk];
          t.className = 'tab' + (st.tab === tk ? ' on' : hasWorn ? ' w' : '');
          t.textContent = SLOT_META[tk] || tk;
          t.onclick = () => { st.tab = tk; lastKey = ''; tick(); const gr = panel.querySelector('.grid'); if (gr) gr.scrollTop = 0; };
          side.append(t);
        });
        bd.append(side);
      }
      const grid = document.createElement('div'); grid.className = 'grid';
      const gw = panel.clientWidth - 24 - (tabs.length ? (tabs.length > 6 ? 98 : 66) + 8 : 0);
      grid.style.gridTemplateColumns = 'repeat(' + (gw >= 250 ? 3 : 2) + ',1fr)';
      items.forEach((o) => {
        const sl = slotOf(o), pv = curSlots[sl] === o.id, mineOn = st.mine.slots[sl] === o.id, owned = !!st.mine.owned[o.id];
        const card = document.createElement('div');
        card.className = 'card' + (pv ? ' pv' : '') + (o.id === st.selId ? ' sel' : '');
        const stg = document.createElement('div'); stg.className = 'stg';
        if (o.img) { const im = document.createElement('img'); im.src = o.img; im.alt = ''; im.loading = 'lazy'; stg.append(im); }
        else { const s2 = document.createElement('span'); s2.textContent = o.name.slice(0, 4); stg.append(s2); }
        card.append(stg);
        const rr = rarOf(o.rarity);
        if (rr) {   // v3：等级底色 + 左下角小标签（试穿中保持原来的绿底）
          if (!pv) stg.style.background = rr.st;
          const rb = document.createElement('i'); rb.className = 'rb'; rb.style.fontStyle = 'normal'; rb.style.background = rr.bd; rb.textContent = rr.nm; card.append(rb);
        }
        if (st.tab === 'all' && usedTabs.length > 1) { const t = document.createElement('i'); t.className = 'sl'; t.style.fontStyle = 'normal'; t.textContent = SLOT_META[sl] || ''; card.append(t); }
        const disc = !owned ? discText(o) : '';
        const grayDisc = !!disc && wxOnlyDisc(o);
        if (disc) { const d = document.createElement('i'); d.className = 'dc' + (grayDisc ? ' gray' : ''); d.style.fontStyle = 'normal'; d.textContent = disc; card.append(d); }
        if (pv) { const k = document.createElement('i'); k.className = 'ck' + (mineOn ? ' m' : ''); k.style.fontStyle = 'normal'; k.style.top = (disc ? 23 : 7) + 'px'; k.textContent = '✓'; card.append(k); }
        const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = o.name; card.append(nm);
        const loading = pv && isLoading(o);
        const chestExcl = !!o.chestOnly && !owned;
        const tag = loading ? '载入中…' : mineOn ? '穿着中' : pv ? (owned ? '试穿中' : chestExcl ? '奶桶限定' : webPrice(o) + ' 金币') : owned ? '已拥有' : chestExcl ? '奶桶限定' : webPrice(o) + ' 金币';
        const pill = document.createElement('div'); pill.className = 'pill'; pill.textContent = tag;
        const redPrice = chestExcl || (disc && !grayDisc);
        pill.style.background = loading ? '#fff0d9' : mineOn ? '#d7f7dc' : owned ? '#eef4ff' : redPrice ? '#ffe6e6' : '#fff4d6';
        pill.style.color = loading ? '#e66a00' : mineOn ? '#1e7e34' : owned ? '#2f65b5' : redPrice ? '#d62828' : '#b36200';
        card.append(pill);
        card.onclick = () => onCardClick(o);
        grid.append(card);
      });
      bd.append(grid);
      panel.append(hd, bd);
      grid.scrollTop = keepScroll;
      grid.onscroll = () => preloadVisible(grid, items);
      preloadVisible(grid, items);
    }
    // 替换「出战」的按钮
    const so = st.selId ? byId(st.selId) : null;
    const unowned = curIds.find((id) => !st.mine.owned[id]);
    const buyT = so && !st.mine.owned[so.id] ? so : unowned ? byId(unowned) : null;
    const changed = st.previewSlots !== null && !slotsEqual(st.previewSlots, st.mine.slots);
    let label = '', fn = null, cls = '';
    if (st.busy) { label = '请稍候…'; cls = 'white'; }
    else if (buyT) { if (buyT.off || buyT.gift) { label = '已下架'; cls = 'white'; } else if (buyT.chestOnly) { label = '仅首页奶桶开出'; cls = 'white'; fn = () => toast('红色限定装扮不可购买，请去首页「奶桶」开箱获取'); } else { const bdc = discText(buyT); label = '购买 · ' + webPrice(buyT) + ' 金币' + (bdc && !wxOnlyDisc(buyT) ? ' (' + bdc + ')' : ''); fn = () => buy(buyT); } }
    else if (changed) { label = curIds.length ? '保存混搭（' + curIds.length + '件）' : '脱下全部'; fn = () => useReq({ slots: curSlots || {} }, curIds.length ? '混搭已穿上' : '已全部脱下'); cls = curIds.length ? 'green' : 'white'; }
    else if (so && st.mine.owned[so.id] && st.mine.slots[slotOf(so)] === so.id) { label = '脱下「' + so.name + '」'; fn = () => useReq({ id: '', slot: slotOf(so) }, '已脱下 ' + so.name); cls = 'white'; }
    else if (mineIds.length) { label = '穿着中（' + mineIds.length + '件）'; cls = 'green'; }
    else { label = '点卡片试穿'; cls = 'white'; }
    act.textContent = label; act.className = cls + (fn ? '' : ' idle'); actFn = fn;
  }
  function preloadVisible(grid, items) {
    const cards = grid.children, top = grid.scrollTop, bottom = top + grid.clientHeight, vis = [];
    for (let i = 0; i < cards.length; i++) { const c = cards[i]; if (c.offsetTop + c.offsetHeight >= top - 120 && c.offsetTop <= bottom + 120) vis.push(items[i]); }
    preloadItems(vis);
  }
  function inClassicShop() {
    const h = H(), s = h && h.st && h.st();
    if (!s || s.phase !== 'shop' || s.shopTab !== h.shopTab0) return false;
    const c = h.L && h.L[s.shopIndex || 0];
    return !!(c && c.id === 'classic') && shown().length > 0;
  }
  function place() {
    const want = inClassicShop();
    if (want !== st.inShop) { st.inShop = want; st.open = false; st.previewSlots = null; st.selId = ''; lastKey = ''; if (want && !st.mineLoading) st.mineUser = ''; }
    let g = null;
    if (want && window.__nwShopGeom) { try { g = window.__nwShopGeom(); } catch (e) { g = null; } }
    const ob = g && g.outfitBtn;
    if (!want || !ob) { btn.style.display = 'none'; act.style.display = 'none'; panel.style.display = 'none'; return; }
    Object.assign(btn.style, { display: 'block', left: ob.x + 'px', top: ob.y + 'px', width: ob.w + 'px', height: ob.h + 'px' });
    btn.textContent = st.open ? '收起' : '换装'; btn.classList.toggle('on', st.open);
    const up = g.upPanel, ac = g.action;
    if (st.open && up && ac) {
      Object.assign(panel.style, { display: 'flex', left: up.x + 'px', top: up.y + 'px', width: up.w + 'px', height: up.h + 'px' });
      Object.assign(act.style, { display: 'block', left: ac.x + 'px', top: ac.y + 'px', width: ac.w + 'px', height: ac.h + 'px' });
      drawPanel();
    } else { panel.style.display = 'none'; act.style.display = 'none'; }
  }
  function tick() {
    try { ensureMine(); } catch (e) {}
    const n = shown().length;
    if (n !== st.lastShown) { st.lastShown = n; try { const h = H(); h && h.redraw && h.redraw(); } catch (e) {} }
    try { dress(); } catch (e) { console.warn('[奶蛙] 衣服', e); }
    try { place(); } catch (e) { console.warn('[奶蛙] 衣柜', e); }
  }
  setInterval(tick, 300);
  window.__nwOutfits = { state: () => st, tick, reload: () => { if (!st.mineLoading) st.mineUser = ''; tick(); } };
})();
