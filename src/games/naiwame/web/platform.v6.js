/* Browser implementation of the platform services used by the original game. */
(() => {
  'use strict';
  // v5：老浏览器没有 replaceChildren（清空并换成新的子节点），补上
  try { if (!Element.prototype.replaceChildren) Element.prototype.replaceChildren = function () { while (this.lastChild) this.removeChild(this.lastChild); if (arguments.length) this.append.apply(this, arguments); }; } catch (e) {}
  // ---------- 静态资源（图片 / 音频）走外挂服务器：按权重选主源，失败自动换下一台，最后回退主站 ----------
  (() => {
    const PREFIX = 'subpackages/game-assets/';
    let hosts = [
      // v3：weights.json 2.5 秒内没拿到时用这份默认值。原来是 mox2 85%（mox2 直连国内不通，每张图要等 25 秒才换线路）
      { u: 'https://mox5.gyping.com/game-assets/', w: 0.55 },
      { u: 'https://mox3.gyping.com/game-assets/', w: 0.4 },
      { u: 'https://mox1.gyping.com/game-assets/', w: 0.05 },
      { u: 'https://mox2.gyping.com/game-assets/', w: 0 },
    ];
    const order = (list) => list.filter((h) => h.w > 0).map((h) => ({ u: h.u, k: Math.pow(Math.random(), 1 / h.w) })).sort((a, b) => b.k - a.k).map((h) => h.u)
      .concat(list.filter((h) => !(h.w > 0)).map((h) => h.u));
    let ranked = order(hosts);
    // 取实时分流权重（和模型共用 weights.json），拿到后用于之后的请求
    try {
      const ctl = typeof AbortController === 'function' ? new AbortController() : null;
      const tm = setTimeout(() => { try { ctl && ctl.abort(); } catch {} }, 2500);
      fetch('weights.json?t=' + Date.now(), { cache: 'no-store', signal: ctl ? ctl.signal : undefined })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          clearTimeout(tm);
          const list = j && Array.isArray(j.hosts) ? j.hosts.filter((x) => x && typeof x.u === 'string' && typeof x.w === 'number' && !/\/\/mox\.gyping\.com\//.test(x.u)).map((x) => ({ u: x.u.replace(/models\/$/, 'game-assets/'), w: x.w })) : [];
          if (list.length) ranked = order(list);
        }).catch(() => {});
    } catch {}
    // 只改相对路径 subpackages/game-assets/... ；模型（models/）由游戏自己处理，game.js 不动
    const candidates = (src) => {
      if (typeof src !== 'string' || src.indexOf(PREFIX) !== 0) return null;
      const rest = src.slice(PREFIX.length);
      if (/^(models\/|game\.js)/.test(rest)) return null;
      return ranked.map((h) => h + rest).concat([src]);
    };
    window.__nwAsset = (src) => { const c = candidates(src); return c ? c[0] : src; };
    // 失败自动换下一个来源
    const TRY_MS = 25000; // 图片单个来源超过这个时间还没加载完，就换下一个来源（最后一个不设超时）
    const withRetry = (el, list, setter, timed) => {
      clearTimeout(el.__nwTimer);
      const st = { list, i: 0, setter, timed };
      el.__nwState = st;
      const arm = () => {
        clearTimeout(el.__nwTimer);
        if (st.timed && st.i < list.length - 1) {
          el.__nwTimer = setTimeout(() => { if (el.__nwState === st && !(el.complete && el.naturalWidth > 0)) next(); }, TRY_MS);
        }
      };
      const next = () => {
        if (el.__nwState !== st) return;
        st.i += 1;
        if (st.i < list.length) { console.warn('asset mirror failed, trying next', list[st.i - 1]); st.setter(list[st.i]); arm(); }
      };
      st.next = next;
      if (!el.__nwBound) {
        el.__nwBound = true;
        el.addEventListener('error', () => { const s = el.__nwState; if (s && s.next) s.next(); });
        el.addEventListener('load', () => clearTimeout(el.__nwTimer));
      }
      setter(list[0]);
      arm();
    };
    const imgDesc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    if (imgDesc && imgDesc.set) {
      Object.defineProperty(HTMLImageElement.prototype, 'src', {
        configurable: true, enumerable: imgDesc.enumerable,
        get() { return imgDesc.get.call(this); },
        set(v) {
          const c = candidates(v);
          if (!c) { this.__nwState = null; imgDesc.set.call(this, v); return; }
          this.crossOrigin = 'anonymous'; // 画布 / WebGL 取这些图需要跨域许可
          withRetry(this, c, (u) => { if (u === v) this.removeAttribute('crossorigin'); imgDesc.set.call(this, u); }, true);
        },
      });
    }
    const audDesc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'src');
    if (audDesc && audDesc.set) {
      Object.defineProperty(HTMLMediaElement.prototype, 'src', {
        configurable: true, enumerable: audDesc.enumerable,
        get() { return audDesc.get.call(this); },
        set(v) {
          const c = candidates(v);
          if (!c) { this.__nwState = null; audDesc.set.call(this, v); return; }
          withRetry(this, c, (u) => audDesc.set.call(this, u), false);
        },
      });
    }
  })();
  const stage = document.getElementById('stage');
  // 全屏：逻辑分辨率跟随真实视口
  let logicalWidth = Math.max(1, window.innerWidth || 390);
  let logicalHeight = Math.max(1, window.innerHeight || 780);
  function fit() {
    logicalWidth = Math.max(1, window.innerWidth || logicalWidth);
    logicalHeight = Math.max(1, window.innerHeight || logicalHeight);
    stage.style.width = '100%';
    stage.style.height = '100%';
  }
  fit();
  addEventListener('resize', fit);
  addEventListener('orientationchange', () => setTimeout(fit, 50));
  window.GameGlobal = window;
  window.BrowserPlatform = class {
    getGlobals() { return {window, document, atob:window.atob.bind(window), Blob, XMLHttpRequest, HTMLCanvasElement, OffscreenCanvas:window.OffscreenCanvas, createImageBitmap:undefined}; }
    dispose() {}
  };
  let mainCanvas, timer;
  const handlers={start:[],move:[],end:[],cancel:[]};
  const pointers = new Map();
  const memory = new Map();
  const audios = new Set();
  function notify(title){const el=document.getElementById('toast');el.textContent=title;el.hidden=false;clearTimeout(timer);timer=setTimeout(()=>el.hidden=true,2400);}
  function touch(e){
    const rect=stage.getBoundingClientRect();
    const w=rect.width||logicalWidth, h=rect.height||logicalHeight;
    return {
      identifier:e.pointerId,
      clientX:(e.clientX-rect.left)*logicalWidth/w,
      clientY:(e.clientY-rect.top)*logicalHeight/h,
      get pageX(){return this.clientX},
      get pageY(){return this.clientY}
    };
  }
  for(const [dom,kind] of [['pointerdown','start'],['pointermove','move'],['pointerup','end'],['pointercancel','cancel']]){
    stage.addEventListener(dom,e=>{if(kind!=='start'&&!pointers.has(e.pointerId))return;e.preventDefault();const point=touch(e);if(kind==='start'){try{stage.setPointerCapture(e.pointerId);}catch(x){}pointers.set(e.pointerId,point);}else if(kind==='move')pointers.set(e.pointerId,point);else pointers.delete(e.pointerId);const event={changedTouches:[point],touches:[...pointers.values()],timeStamp:e.timeStamp};handlers[kind].forEach(fn=>fn(event));});
  }
  const info=()=>({windowWidth:logicalWidth,windowHeight:logicalHeight,pixelRatio:devicePixelRatio||1,platform:'browser'});
  window.wx={
    getSystemInfoSync:info,getWindowInfo:info,
    createCanvas(){const canvas=document.createElement('canvas');if(!mainCanvas){mainCanvas=canvas;stage.append(canvas);canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();notify('图形上下文丢失，请刷新页面');});}return canvas;},
    createImage:()=>new Image(),
    getStorageSync(key){try{const raw=localStorage.getItem('naiwawy:'+key);return raw===null?'':JSON.parse(raw);}catch{return memory.get(key)??'';}},
    setStorageSync(key,value){memory.set(key,value);try{localStorage.setItem('naiwawy:'+key,JSON.stringify(value));}catch{notify('浏览器未允许保存，进度仅保留到关闭页面');}},
    onTouchStart:fn=>handlers.start.push(fn),onTouchMove:fn=>handlers.move.push(fn),onTouchEnd:fn=>handlers.end.push(fn),onTouchCancel:fn=>handlers.cancel.push(fn),
    onKeyDown(fn){addEventListener('keydown',e=>{const tag=e.target&&e.target.tagName;if(tag==='INPUT'||tag==='TEXTAREA')return;if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].includes(e.code))e.preventDefault();if(!e.repeat)fn(e);});},
    onShow(fn){document.addEventListener('visibilitychange',()=>{if(!document.hidden)fn();});},
    showLoading({title}){const el=document.getElementById('loading');el.textContent=title;el.hidden=false;},
    hideLoading(){document.getElementById('loading').hidden=true;},
    showToast:({title})=>notify(title),
    showModal({title,content}){const el=document.getElementById('loading');el.textContent=(title||'加载失败')+'：'+(content||'请刷新重试');el.hidden=false;},
    createInnerAudioContext(){const audio=new Audio();audio.preload='auto';audios.add(audio);audio.stop=()=>{audio.pause();audio.currentTime=0;};audio.seek=t=>audio.currentTime=t;audio.onError=fn=>audio.addEventListener('error',fn);audio.destroy=()=>{audio.pause();audio.removeAttribute('src');audios.delete(audio);};const play=audio.play.bind(audio);audio.play=()=>{let p;try{p=play();}catch(e){console.warn('Audio playback',e);return Promise.resolve();}return p&&typeof p.catch==='function'?p.catch(e=>{if(e.name!=='NotAllowedError'&&e.name!=='AbortError')console.warn('Audio playback',e);}):Promise.resolve();};return audio;},
    getUserInfo({success}){success?.({userInfo:{nickName:'网页玩家',avatarUrl:''}});},
    getUserProfile(){notify('网页版本使用本地玩家档案');}
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)audios.forEach(a=>a.pause());});
  // v4：报错先上报给服务器（每次打开页面最多 3 条），方便查真实原因。
  // 没有文件名的 "Script error."：浏览器不肯告诉页面是哪段脚本、什么错——本站自己的脚本都是同源的，出错会带文件名和具体内容，
  // 所以这种多半是浏览器 / 插件自己塞进页面的脚本出的错。以前会弹「游戏运行失败」把画面挡住而且关不掉，现在只上报、不弹。
  // 真正的报错仍然弹出来，但可以点一下关掉。
  (()=>{let sent=0;
    const report=o=>{if(sent++>=3)return;try{const g=window.__naiwaGameApi;o.ph=(g&&g.phase&&g.phase())||'';fetch('/mp/api/clienterr',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(o),keepalive:true}).catch(()=>{});}catch(x){}};
    addEventListener('error',e=>{if(!e.message)return;
      const msg=String(e.message);
      report({m:msg,f:String(e.filename||''),l:e.lineno||0,c:e.colno||0,st:String((e.error&&e.error.stack)||'')});
      if(!e.filename&&/^script error\.?$/i.test(msg.trim()))return;
      const el=document.getElementById('loading');if(!el)return;el.hidden=false;el.textContent='游戏运行失败：'+msg+'（点一下关闭）';el.style.pointerEvents='auto';el.onclick=()=>{el.hidden=true;};});
  })();
  if(location.protocol==='file:'){document.getElementById('loading').textContent='请使用 start-web.cmd 启动游戏，模型需要通过 HTTP 加载。';}
})();
