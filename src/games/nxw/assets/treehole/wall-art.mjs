import {KEY,palette,names,W,H,segment,stroke,defaultArt,valid} from './crayon-drawing.mjs?v=0.10.106';

// The same strokes/storage format as the timetable's crayon wall. Nothing from
// its task, calendar, account or reward systems is loaded into this game.
const copy=x=>JSON.parse(JSON.stringify(x));
const withinBudget=rows=>Array.isArray(rows)&&rows.length<=500&&rows.every(valid)&&rows.reduce((n,s)=>n+s.points.length,0)<=40000;
let saved=defaultArt(),draftMemory=null,editor=null;
try {const value=JSON.parse(localStorage.getItem(KEY));if(withinBudget(value))saved=value;}catch(e){}
const texture=document.createElement('canvas');texture.width=W;texture.height=H;
let textureReady=false,paintingGeneration=0;
function draw(canvas,rows){const ctx=canvas.getContext('2d');ctx.clearRect(0,0,W,H);for(const row of rows)stroke(ctx,row);}
function updateWall(){paintingGeneration++;if(!textureReady){draw(texture,saved);textureReady=true;}const host=window.__NAIWA_TREEHOLE_HOST__;return host&&host.setWallArt?host.setWallArt(texture):undefined;}
function prepareWallIdle(){
 const generation=++paintingGeneration, rows=copy(saved), canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
 const ctx=canvas.getContext('2d');let index=0;
 const schedule=fn=>window.requestIdleCallback?requestIdleCallback(fn,{timeout:1000}):setTimeout(fn,32);
 function chunk(){
  if(generation!==paintingGeneration)return;
  if(document.hidden){setTimeout(chunk,1000);return;}
  const start=performance.now();while(index<rows.length&&performance.now()-start<4)stroke(ctx,rows[index++]);
  if(index<rows.length){schedule(chunk);return;}
  if(generation!==paintingGeneration)return;
  texture.getContext('2d').clearRect(0,0,W,H);texture.getContext('2d').drawImage(canvas,0,0);textureReady=true;
  const host=window.__NAIWA_TREEHOLE_HOST__;if(host&&host.setWallArt)host.setWallArt(texture);
 }
 schedule(chunk);
}

function preset(kind){
 if(kind==='naiwa')return defaultArt();
 const rows=[];let seed=31;
 const path=(points,color,size=8)=>rows.push({color,size,seed:seed++,points:points.map(([x,y])=>[x/W,y/H])});
 const oval=(x,y,rx,ry,color,size=8)=>path(Array.from({length:65},(_,i)=>{const a=i/64*Math.PI*2;return[x+Math.cos(a)*rx,y+Math.sin(a)*ry];}),color,size);
 if(kind==='stars'){
  path([[308,134],[257,165],[240,220],[265,274],[326,295],[375,275],[332,269],[300,235],[294,187],[308,134]],0,15);
  for(const [x,y,r] of [[506,156,33],[718,263,48],[446,387,42],[228,430,23],[803,140,19],[757,486,24]]){
   path(Array.from({length:11},(_,i)=>{const a=-Math.PI/2+i*Math.PI/5,s=i%2?r*.43:r;return[x+Math.cos(a)*s,y+Math.sin(a)*s];}),0,10);
  }
  path([[180,524],[335,538],[491,520],[650,538],[836,518]],3,7);
  oval(572,295,5,5,4);oval(822,353,5,5,4);oval(187,281,5,5,4);
 }else{
  path([[125,505],[280,516],[459,499],[632,520],[893,504]],2,9);
  for(const [x,y,c]of[[252,280,1],[496,221,4],[737,292,0]]){
   path([[x,y],[x-8,506]],2,10);path([[x-4,y+144],[x-64,y+96],[x-63,y+129],[x-5,y+171]],2,8);
   for(let i=0;i<6;i++){const a=i*Math.PI/3;oval(x+Math.cos(a)*36,y+Math.sin(a)*32,23,28,c,12);}
   oval(x,y,16,16,0,14);
  }
  path([[119,157],[144,136],[165,144],[187,133],[211,154]],3,7);
  path([[772,158],[795,141],[817,154],[836,139],[860,156]],3,7);
 }
 return rows;
}
const icon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 17 1 4 4-1L20 9l-5-5L4 17Zm9-11 5 5M4 17l5 3M15 4l2-2 5 5-2 2"/></svg>';

export function openWallArt(){
 if(editor)return;
 const treehole=document.querySelector('.th-overlay:not([hidden])');
 const host=window.__NAIWA_TREEHOLE_HOST__;
 const ownPause=!treehole;
 if(ownPause&&!(host&&host.open()))return;
 let draft=copy(draftMemory||saved),redo=[],undo=[],color=0,size=9,current=null,last=null;
 const returnFocus=document.activeElement, inertTargets=[document.getElementById('app'),treehole].filter(Boolean).map(node=>({node,before:node.inert}));
 for(const {node}of inertTargets)node.inert=true;
 const overlay=document.createElement('section');editor=overlay;
 overlay.className='nw-crayon';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-labelledby','wallArtTitle');
 overlay.innerHTML=`<div class="nw-crayon-panel"><header><button data-crayon="cancel" aria-label="返回小窝">‹</button><div><h2 id="wallArtTitle">小窝涂鸦墙</h2><p>和奶娃一起，画一点喜欢的东西</p></div><button data-crayon="save" class="nw-crayon-save">贴到墙上</button></header><div class="nw-crayon-workspace"><div class="nw-crayon-paper"><canvas width="${W}" height="${H}" aria-label="蜡笔画布，可用手指或鼠标绘画"></canvas></div><p class="nw-crayon-help">画完贴到小窝墙上 · 树洞聊天时也看得到</p><div class="nw-crayon-palette" aria-label="蜡笔颜色">${palette.map((p,i)=>`<button data-color="${i}" aria-label="${names[i]}" aria-pressed="${i===0}" style="--crayon:${p}"><span></span></button>`).join('')}</div><div class="nw-crayon-options"><span>笔尖</span>${[4,9,16].map((n,i)=>`<button data-size="${n}" aria-pressed="${n===size}">${['细','中','粗'][i]}</button>`).join('')}<span class="nw-crayon-color-name">奶油黄</span></div><div class="nw-crayon-actions"><button data-crayon="undo">撤销</button><button data-crayon="redo">重做</button><button data-crayon="clear">清空画布</button></div><div class="nw-crayon-presets" aria-label="选择涂鸦图案">${[['naiwa','奶娃花园'],['stars','晚安星空'],['flowers','小小花田']].map(([id,label])=>`<button data-preset="${id}" aria-label="选择${label}"><canvas width="${W}" height="${H}" aria-hidden="true"></canvas><span>${label}</span></button>`).join('')}</div><p class="nw-crayon-message" role="status">选择图案会替换画布，可以撤销。只有“贴到墙上”才会保存。</p><small>画作只保存在这个浏览器里，不覆盖游戏存档。</small></div></div>`;
 document.body.append(overlay);
 const canvas=overlay.querySelector('.nw-crayon-paper canvas'),ctx=canvas.getContext('2d'),status=overlay.querySelector('[role=status]');
 const controls=()=>{overlay.querySelector('[data-crayon=undo]').disabled=!undo.length;overlay.querySelector('[data-crayon=redo]').disabled=!redo.length;};
 const repaint=()=>{draw(canvas,draft);controls();};
 const checkpoint=()=>{undo.push(copy(draft));if(undo.length>20)undo.shift();redo=[];};
 const point=e=>{const r=canvas.getBoundingClientRect();return[Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))];};
 canvas.onpointerdown=e=>{
  if(!e.isPrimary||e.button>0)return;e.preventDefault();
  if(draft.length>=500||draft.reduce((n,s)=>n+s.points.length,0)>=35000){status.textContent='这面墙已经很丰富啦，先保存或撤销几笔。';return;}
  checkpoint();canvas.setPointerCapture(e.pointerId);current={color,size,seed:Math.floor(Math.random()*1e8),points:[point(e)]};draft.push(current);last=current.points[0];segment(ctx,last,last,palette[color],size,current.seed);controls();
 };
 canvas.onpointermove=e=>{
  if(!current||!canvas.hasPointerCapture(e.pointerId))return;e.preventDefault();
  const samples=e.getCoalescedEvents?e.getCoalescedEvents():null;
  for(const sample of (samples&&samples.length)?samples:[e]){
   const p=point(sample);if(Math.hypot((p[0]-last[0])*W,(p[1]-last[1])*H)<1.5||current.points.length>=5000)continue;
   current.points.push(p);segment(ctx,last,p,palette[color],size,current.seed+(current.points.length-1)*7919);last=p;
  }
 };
 const finish=()=>{current=null;last=null;controls();};
 canvas.onpointerup=finish;canvas.onpointercancel=finish;canvas.onlostpointercapture=finish;
 overlay.querySelectorAll('[data-color]').forEach(b=>b.onclick=()=>{color=Number(b.dataset.color);overlay.querySelectorAll('[data-color]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));overlay.querySelector('.nw-crayon-color-name').textContent=names[color];});
 overlay.querySelectorAll('[data-size]').forEach(b=>b.onclick=()=>{size=Number(b.dataset.size);overlay.querySelectorAll('[data-size]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));});
 overlay.querySelectorAll('[data-preset]').forEach(b=>{const rows=preset(b.dataset.preset);draw(b.querySelector('canvas'),rows);b.onclick=()=>{checkpoint();draft=copy(rows);repaint();status.textContent='图案已放到画布，可以继续画；满意后再贴到墙上。';};});
 const close=(commit=false)=>{
  draftMemory=commit?null:copy(draft);editor=null;
  if(window.visualViewport){window.visualViewport.removeEventListener('resize',viewport);window.visualViewport.removeEventListener('scroll',viewport);}
  overlay.remove();for(const {node,before}of inertTargets)node.inert=before;
  if(ownPause)host.close();if(returnFocus&&returnFocus.focus)returnFocus.focus({preventScroll:true});
 };
 overlay.querySelectorAll('[data-crayon]').forEach(b=>b.onclick=()=>{
  const a=b.dataset.crayon;if(a==='cancel')return close();
  if(a==='save'){
   finish();try{if(!withinBudget(draft))throw Error();localStorage.setItem(KEY,JSON.stringify(draft));saved=copy(draft);textureReady=false;updateWall();close(true);}catch(err){status.textContent='这次没有保存成功，画作还在。请先不要关闭。';}return;
  }
  finish();if(a==='undo'&&undo.length){redo.push(copy(draft));draft=undo.pop();}
  else if(a==='redo'&&redo.length){undo.push(copy(draft));draft=redo.pop();}
  else if(a==='clear'){checkpoint();draft=[];}repaint();
 });
 overlay.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}
  if(e.key==='Tab'){const bs=[...overlay.querySelectorAll('button:not(:disabled)')];const lastBtn=bs[bs.length-1];if(e.shiftKey&&document.activeElement===bs[0]){e.preventDefault();if(lastBtn)lastBtn.focus();}else if(!e.shiftKey&&document.activeElement===lastBtn){e.preventDefault();if(bs[0])bs[0].focus();}}
 });
 for(const type of ['pointerdown','pointerup','click','touchstart','touchend'])overlay.addEventListener(type,e=>e.stopPropagation(),{passive:true});
 function viewport(){const vv=window.visualViewport;overlay.style.top=`${(vv&&vv.offsetTop)||0}px`;overlay.style.height=`${(vv&&vv.height)||innerHeight}px`;}
 if(window.visualViewport){window.visualViewport.addEventListener('resize',viewport);window.visualViewport.addEventListener('scroll',viewport);}viewport();repaint();overlay.querySelector('button').focus();
 const cPanel=overlay.querySelector('.nw-crayon-panel');if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&cPanel&&cPanel.animate)cPanel.animate([{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'none'}],{duration:220,easing:'cubic-bezier(.2,.8,.2,1)'});
}

// Add a secondary entry in the existing More menu; keep the home sidebar short.
const entry=document.createElement('button');entry.className='round-tool';entry.id='wallArtEntry';entry.type='button';entry.innerHTML=icon+'<span>墙面涂鸦</span>';entry.onclick=openWallArt;
function install(){const grid=document.querySelector('#homeMorePanel .nw-menu-grid');if(grid&&!entry.isConnected)grid.append(entry);if(!window.__NAIWA_READY__)return false;prepareWallIdle();return true;}
let tries=0;const installTimer=setInterval(()=>{if(install()||++tries>=120)clearInterval(installTimer);},500);
window.addEventListener('storage',event=>{if(event.key===KEY&&!editor)try{const rows=JSON.parse(event.newValue);if(withinBudget(rows)){saved=rows;draftMemory=null;textureReady=false;updateWall();}}catch(e){}});
