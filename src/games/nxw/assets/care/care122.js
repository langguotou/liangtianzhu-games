/* 奶蛙小窝 · 喂食栏 care 2.0（0.10.133 重做）
 * 对外接口与 1.x 相同：NaiwaCare122.install / renderFoods / cards / validRecipe。
 * 交互：所有食物排成一条可左右滑动的食物架；点一下就飞到嘴边喂，往上拖也能喂；锁住的点心点一下打开解锁页。
 * 喂食结算仍走游戏原来的 feed(id)（NT），自制食谱沿用原存储键 naiwa-custom-food-v1。
 */
(function(){
'use strict';
const KEY='naiwa-custom-food-v1', MAX=12;
const extras=[['apple','小苹果','strawberry','apple'],['banana','香蕉片','strawberry','banana'],['pear','雪梨','strawberry','pear'],['berries','蓝莓碗','strawberry','berries'],['toast','牛奶吐司','milk','toast'],['rice','软软饭团','milk','rice'],['cookie','牛奶饼干','milk','cookie'],['donut','甜甜圈','pudding','donut']].map(([id,name,base,art])=>({id,name,base,art}));
const PLATE={strawberry:'#ffe1dd',apple:'#ffe6da',banana:'#fff3c4',pear:'#eef7d6',berries:'#e7e8ff',milk:'#e3f2ff',toast:'#ffefd6',rice:'#eef6e8',cookie:'#f9ead6',pudding:'#fff0c4',donut:'#ffe4ee',watermelon:'#e2f6dc'};
function clean(r){return !!r&&typeof r.id==='string'&&/^custom-[a-z0-9-]+$/.test(r.id)&&typeof r.name==='string'&&r.name.trim().length>0&&r.name.length<=16&&['strawberry','milk','pudding','watermelon'].includes(r.base)&&typeof r.image==='string'&&r.image.length<180000&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(r.image)}
function read(){try{const a=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(a)?a.filter(clean).slice(0,MAX):[]}catch(_e){return[]}}
// 明亮一点的食物插画：暖棕描边 + 饱和但柔和的颜色
function art(k){const stroke='stroke="#5b4330" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"';const shapes={
 strawberry:'<path d="M18 27Q32 17 46 27Q49 41 32 56Q15 41 18 27" fill="#f2665d"/><path d="m21 22 11 6 11-6-9 1-2-9-3 9Z" fill="#79c25a"/><g fill="#ffe9a8" stroke="none"><circle cx="26" cy="35" r="1.6"/><circle cx="38" cy="35" r="1.6"/><circle cx="32" cy="44" r="1.6"/><circle cx="25" cy="44" r="1.3"/><circle cx="39" cy="44" r="1.3"/></g>',
 apple:'<path d="M32 25C10 11 9 54 28 54Q32 51 36 54C54 54 54 11 32 25Z" fill="#ff7b66"/><path d="M32 24v-9m0 5q12-12 16-2-10 5-16 2" fill="#7cc35a"/><path d="M22 30q-3 5-1 10" stroke="#ffd1c4"/>',
 banana:'<path d="M16 18Q20 50 49 25Q50 48 33 53Q11 53 13 20Z" fill="#ffd84f"/><path d="M14 18l2-4" />',
 pear:'<path d="M27 22Q32 15 37 22L40 34Q58 53 32 55Q6 53 24 34Z" fill="#c9df5c"/><path d="M32 20v-9"/><path d="M34 13q6-4 9 0-5 3-9 0" fill="#79c25a"/>',
 berries:'<path d="M12 32h40q-3 23-20 23T12 32" fill="#fff"/><g fill="#7e8ff0"><circle cx="23" cy="28" r="8"/><circle cx="39" cy="29" r="8"/><circle cx="32" cy="21" r="8"/></g>',
 milk:'<path d="m20 18 7-8h17l5 9v36H20Z" fill="#fff"/><path d="M20 19h29M27 10v9m13 0v36"/><path d="M24 29h12v13H24Z" fill="#6fc0f0"/><path d="M27 35q3-3 6 0" stroke="#fff"/>',
 toast:'<path d="M17 28C3 8 60 8 47 28v26H17Z" fill="#e9a55c"/><path d="M23 27C15 17 49 17 41 27v20H23Z" fill="#ffe1a3"/>',
 rice:'<path d="M27 15q5-8 10 0l18 30q5 10-7 10H16q-12 0-7-10Z" fill="#fffdf4"/><path d="M24 36h16v19H24Z" fill="#3e5a44"/>',
 cookie:'<circle cx="32" cy="33" r="23" fill="#e8ae63"/><g fill="#7a4a2a" stroke="none"><circle cx="22" cy="23" r="3.2"/><circle cx="40" cy="24" r="3.2"/><circle cx="29" cy="40" r="3.2"/><circle cx="44" cy="41" r="3.2"/></g>',
 pudding:'<path d="M12 52h40M19 48l4-28h18l5 28Z" fill="#ffd36b"/><path d="M23 20h18l1 7H22Z" fill="#c27a3c"/><circle cx="32" cy="14" r="5" fill="#ef5a5a"/>',
 donut:'<path d="M54 33a22 22 0 1 1-44 0 22 22 0 1 1 44 0M40 33a8 8 0 1 0-16 0 8 8 0 1 0 16 0" fill="#f2b36d" fill-rule="evenodd"/><path d="M14 29a18 18 0 0 1 36 0q-4 6-9 2-5 5-9 0-5 5-9 0-5 4-9-2Z" fill="#ff9ec0" stroke="none"/><path d="m21 22 3 2m17-4 2 3m-14-4 1 3" stroke="#fff"/>',
 watermelon:'<path d="M8 22h48Q32 74 8 22" fill="#6fc25c"/><path d="M14 22h36Q32 61 14 22" fill="#ff7a6e"/><g fill="#3b2a20" stroke="none"><circle cx="26" cy="31" r="1.8"/><circle cx="38" cy="31" r="1.8"/><circle cx="32" cy="40" r="1.8"/></g>'};return '<svg viewBox="0 0 64 64" aria-hidden="true"><g '+stroke+'>'+ (shapes[k]||shapes.apple)+'</g></svg>'}
function button(text,cls){const b=document.createElement('button');b.type='button';b.className=cls||'';b.textContent=text;return b}
let host=null, drag=null, flying=false, suppressClick=0, seq=0, panel=null, galleryPromise;
function all(){return host.catalog.map(r=>({...r,base:r.id,art:r.id})).concat(extras,read())}
function open(){return host&&host.active()&&!panel}
function owned(row){return host.owned().includes(row.base)}
function reduced(){return matchMedia('(prefers-reduced-motion: reduce)').matches}
// 0.10.159：12 种食物换成渲染好的小模型图标（assets/care/food/，由 art/make_food_icons.py 在 Blender 里生成）；图片加载不到时退回上面的 svg 小画
const RENDERED=new Set(['strawberry','apple','banana','pear','berries','milk','toast','rice','cookie','pudding','donut','watermelon']);
const FOOD_BASE=(()=>{try{return new URL('food/',document.currentScript.src).href}catch(_e){return './assets/care/food/'}})();
function imageInto(el,row){el.replaceChildren();if(row.image){const img=document.createElement('img');img.src=row.image;img.alt='';img.draggable=false;el.append(img)}else if(RENDERED.has(row.art)){const img=document.createElement('img');img.className='food-render122';img.alt='';img.draggable=false;img.onerror=()=>{el.innerHTML=art(row.art)};img.src=FOOD_BASE+row.art+'.webp?v=5620d82428ab';el.append(img)}else el.innerHTML=art(row.art)}
function cancel(){if(!drag)return;const p=drag;drag=null;if(p.captured)try{host.list.releasePointerCapture(p.id)}catch(_e){};host.ghost.hidden=true;document.body.classList.remove('food-dragging122')}
function feed(row){if(!open()||!owned(row))return;cancel();window.__naiwaFed={art:row.art||row.base,image:row.image||'',base:row.base,at:Date.now()};host.select(row.base);host.feed(row.base);host.say('啊呜，'+row.name+'好香！')}
function tapFood(row,el){
 if(!open()||flying)return;
 if(!owned(row)){el.classList.remove('k-nope');void el.offsetWidth;el.classList.add('k-nope');host.locked();return}
 host.select(row.base);
 const spot=window.NaiwaTalk&&NaiwaTalk.foodSpot&&NaiwaTalk.foodSpot(),m=spot||host.mouth(),endScale=spot?Math.max(.6,spot.size/56):.45,r=el.querySelector('.k-plate').getBoundingClientRect();
 if(!m||reduced()||!Element.prototype.animate){feed(row);return}
 flying=true;
 const fly=document.createElement('div');fly.className='k-flyer';imageInto(fly,row);
 const sx=r.left+r.width/2,sy=r.top+r.height/2;fly.style.left=sx+'px';fly.style.top=sy+'px';document.body.append(fly);
 const dx=m.x-sx,dy=m.y-sy,lift=Math.min(-60,dy*0.4);
 const a=fly.animate([{transform:'translate(-50%,-50%) scale(1) rotate(0deg)'},{transform:`translate(calc(-50% + ${dx*0.5}px),calc(-50% + ${dy*0.5+lift}px)) scale(1.15) rotate(-12deg)`,offset:.55},{transform:`translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(${endScale}) rotate(0deg)`,opacity:1}],{duration:440,easing:'cubic-bezier(.3,.7,.4,1)'});
 a.onfinish=a.oncancel=()=>{fly.remove();flying=false;feed(row)};
}
function render(){
 if(!host)return;cancel();
 const list=all(),have=list.filter(owned),lock=list.filter(r=>!owned(r));
 host.list.replaceChildren();
 for(const row of have.concat(lock)){
  const ok=owned(row),b=button('','food-item food-card122 k-food');b.dataset.food122=row.id;b.classList.toggle('locked',!ok);
  b.style.setProperty('--plate',row.image?'#f6efe2':(PLATE[row.art]||'#f6efe2'));
  const plate=document.createElement('span');plate.className='k-plate food-symbol';imageInto(plate,row);
  const name=document.createElement('b');name.textContent=row.name;
  const base=host.catalog.find(r=>r.id===row.base);
  const tag=document.createElement('em');
  if(ok){tag.className='k-gain';tag.textContent='饱食 +'+base.food}
  else{tag.className='k-lockhint';tag.textContent=row.base===row.id?'去解锁':'解锁'+base.name}
  b.append(plate,name,tag);
  if(!ok){const lk=document.createElement('i');lk.className='k-lock';lk.setAttribute('aria-hidden','true');b.append(lk)}
  b.setAttribute('aria-label',row.name+'，'+(ok?'点一下喂食，饱食 +'+base.food:'尚未解锁，点一下去解锁'));
  host.list.append(b);
 }
}
function install(options){
 if(host)return;host=options;
 host.list=document.getElementById('foodList');host.tray=document.getElementById('feedTray');host.ghost=document.getElementById('foodGhost');
 document.body.append(host.ghost);host.ghost.classList.add('food-ghost122');
 host.tray.classList.add('k-feed');host.list.classList.add('k-shelf');
 const top=host.tray.querySelector('.tray-top');
 const title=top.querySelector('b');if(title)title.innerHTML='今天吃点什么？<small>点一下就喂 · 往上拖到嘴边也行</small>';
 const add=button('','food-create122');add.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span>自制</span>';add.setAttribute('aria-label','自制食谱');add.onclick=editor;top.append(add);
 host.tray.querySelectorAll(':scope > p').forEach(p=>p.remove());
 host.list.addEventListener('click',e=>{const b=e.target.closest('[data-food122]');if(!b)return;if(Date.now()<suppressClick)return;const row=all().find(r=>r.id===b.dataset.food122);if(row)tapFood(row,b)});
 host.list.addEventListener('pointerdown',e=>{if(!open()||drag||flying||e.isPrimary===false||e.button>0)return;const b=e.target.closest('[data-food122]');if(!b)return;const row=all().find(r=>r.id===b.dataset.food122);if(!row||!owned(row))return;drag={id:e.pointerId,row,el:b,x:e.clientX,y:e.clientY,moved:false,captured:false,offset:e.pointerType==='mouse'?0:30}});
 document.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return;if(!open()){cancel();return}
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.moved){
   // 横向滑动交给食物架滚动；明显往上拖才开始“拿起食物”
   if(Math.abs(dx)>12&&Math.abs(dx)>Math.abs(dy)){drag=null;return}
   if(dy<-10&&Math.abs(dy)>Math.abs(dx)*1.1){drag.moved=true;try{host.list.setPointerCapture(drag.id);drag.captured=true}catch(_e){};imageInto(host.ghost,drag.row);host.select(drag.row.base)}else return;
  }
  e.preventDefault();host.ghost.hidden=false;host.ghost.style.left=e.clientX+'px';host.ghost.style.top=(e.clientY-drag.offset)+'px';document.body.classList.add('food-dragging122');
 },{passive:false});
 document.addEventListener('pointerup',e=>{
  if(!drag||e.pointerId!==drag.id)return;const p=drag;
  if(!p.moved){drag=null;return}
  suppressClick=Date.now()+350;cancel();if(!open())return;
  const m=host.mouth();const radius=Math.min(96,Math.max(60,document.getElementById('scene').clientWidth*.18));
  if(m&&Math.hypot(e.clientX-m.x,e.clientY-p.offset-m.y)<radius)feed(p.row);else host.notice('再靠近嘴边一点，或者直接点一下食物');
 });
 const stop=e=>{if(!e||!drag||e.pointerId===drag.id)cancel()};
 host.list.addEventListener('lostpointercapture',stop);document.addEventListener('pointercancel',stop);window.addEventListener('blur',()=>cancel());
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()});
 new MutationObserver(()=>{if(host.tray.hidden){cancel();closeEditor()}else render()}).observe(host.tray,{attributes:true,attributeFilter:['hidden']});
}
function closeEditor(){if(!panel)return;seq++;panel.remove();panel=null;var btn=host.tray.querySelector('.food-create122');if(btn)btn.focus()}
function editor(){if(!open())return;cancel();const token=++seq;let photo='',busy=false;panel=document.createElement('dialog');panel.className='food-editor122';panel.innerHTML='<form method="dialog"><header><h2>我的小食谱</h2><button type="button" value="cancel" aria-label="关闭">返回</button></header><p>选一张食物图片，取个名字，就能喂给奶蛙。图片只保存在本机。</p><label>食物名称<input name="name" maxlength="16" required placeholder="比如：我的草莓蛋糕"></label><label>选择图片<input name="photo" type="file" accept="image/png,image/jpeg,image/webp"></label><div class="food-photo122"></div><label>营养类别<select name="base" aria-label="营养类别"></select></label><p class="food-editor-note122">沿用所选类别的营养与解锁条件；最多保存12份。</p><p class="food-error122" role="status"></p><button class="food-save122" type="button">保存食谱</button><section class="food-recipes122"></section></form>';document.body.append(panel);const current=panel,form=panel.querySelector('form'),error=panel.querySelector('.food-error122'),save=panel.querySelector('.food-save122');for(const row of host.catalog){const o=document.createElement('option');o.value=row.id;o.textContent=row.name+' · 饱食+'+row.food;form.elements.base.append(o)}
 panel.querySelector('header button').onclick=closeEditor; form.addEventListener('submit',e=>{e.preventDefault();save.click()}); panel.addEventListener('close',closeEditor);panel.addEventListener('cancel',()=>cancel());form.elements.photo.onchange=async()=>{photo='';const file=form.elements.photo.files[0];if(!file)return;if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5*1024*1024){error.textContent='请选择5MB以内的PNG、JPG或WebP图片';return}busy=true;save.disabled=true;error.textContent='正在整理图片…';let url=URL.createObjectURL(file);try{const img=new Image();img.src=url;await img.decode();if(token!==seq||!current.isConnected)return;const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');g.fillStyle='#f8f4e7';g.fillRect(0,0,256,256);const scale=Math.min(240/img.width,240/img.height);g.drawImage(img,(256-img.width*scale)/2,(256-img.height*scale)/2,img.width*scale,img.height*scale);photo=c.toDataURL('image/webp',.78);const view=new Image();view.src=photo;current.querySelector('.food-photo122').replaceChildren(view);error.textContent='图片已就绪'}catch(_e){error.textContent='图片无法读取，请换一张'}finally{URL.revokeObjectURL(url);busy=false;save.disabled=false}};
 save.onclick=()=>{if(busy)return;const rows=read(),name=form.elements.name.value.trim(),base=form.elements.base.value;if(!name||!photo){error.textContent='请填写名称并选择图片';return}if(!window.NaiwaTextGuard){error.textContent='内容安全组件加载失败，请稍后重试';return}const chk=window.NaiwaTextGuard.validate(name,'ugc',true);if(!chk.ok){error.textContent=chk.message||'名称包含不适宜内容，请修改后重试';return}if(rows.length>=MAX){error.textContent='已经有12份食谱，先移除一份再添加';return}const row={id:'custom-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),name,base,image:photo};if(!clean(row)){error.textContent='图片太大，请换一张简单的图片';return}try{localStorage.setItem(KEY,JSON.stringify([...rows,row]))}catch(_e){error.textContent='本机空间不足，食谱未保存';return}closeEditor();render();host.select(base);host.notice('食谱已保存，可在食物架找到')};
 const section=panel.querySelector('.food-recipes122');for(const row of read()){const line=document.createElement('div'),name=document.createElement('span'),del=button('移除');name.textContent=row.name;del.onclick=()=>{try{localStorage.setItem(KEY,JSON.stringify(read().filter(x=>x.id!==row.id)));line.remove();render()}catch(_e){error.textContent='保存失败，食谱仍保留'}};line.append(name,del);section.append(line)}panel.showModal();form.elements.name.focus();
}
async function cards(root){if(!galleryPromise){galleryPromise=fetch('./assets/wardrobe/gallery.json').then(r=>{if(!r.ok)throw Error('gallery');return r.json()}).catch(()=>{galleryPromise=null;return{}})}const gallery=await galleryPromise;if(!root.isConnected)return;for(const card of root.querySelectorAll('.wardrobe-grid [data-studio]')){if(card.dataset.photo122)continue;const id=card.dataset.studio.split(':')[1],record=gallery[id];if(!record)continue;card.dataset.photo122='true';const wrap=document.createElement('div');wrap.className='outfit-card122';card.replaceWith(wrap);wrap.append(card);const old=card.querySelector(':scope > svg,:scope > img');if(old)old.remove();const img=document.createElement('img');img.loading='lazy';img.decoding='async';img.draggable=false;img.className='outfit-photo122';img.src='./assets/wardrobe/gallery/'+record.front;var bEl=card.querySelector('b');img.alt=(bEl?bEl.textContent:'')+' 正面';card.prepend(img);card.setAttribute('aria-pressed',String(card.classList.contains('selected')));let back=false;const flip=button('看背面','outfit-flip122');flip.onclick=e=>{e.stopPropagation();back=!back;img.src='./assets/wardrobe/gallery/'+record[back?'back':'front'];var b2=card.querySelector('b');img.alt=((b2&&b2.textContent)||'服装')+(back?' 背面':' 正面');flip.textContent=back?'看正面':'看背面';if(img.animate)img.animate([{opacity:.35,transform:'scale(.97)'},{opacity:1,transform:'scale(1)'}],{duration:matchMedia('(prefers-reduced-motion:reduce)').matches?0:160})};wrap.append(flip)}}
window.NaiwaCare122={install,renderFoods:render,cards,validRecipe:clean};
})();
