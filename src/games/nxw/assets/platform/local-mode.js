/* Local economy. Legacy receipt identity is retained for saved progress compatibility. */
var _NW_G=(typeof globalThis!=='undefined'?globalThis:window);
_NW_G.NaiwaLocal={
 create(options){
 const h5=options.eventDefinition,ig=options.catalog.filter(n=>n.source==='draw');
 const l0=Object.assign,z0=Object.assign;
 const f9=n=>new Date(Number(n)+8*3600000).toISOString().slice(0,10);
 const Jm=n=>Date.parse(f9(n)+'T00:00:00+08:00')+86400000;
 const xn=n=>Math.min(100,30+Math.floor(n/10)*10);
 const Ne=(n,e)=>Array.from({length:e},(_,i)=>xn(n+i)).reduce((a,b)=>a+b,0);
 const Mn=()=>({version:1,balance:0,buyDay:'',bought:0,freeDay:'',operations:0});
 const vn=()=>({version:1,draws:0,obtained:false});
 function ir(n){var e,t,i,s;(e=n.outfitOwned)!=null||(n.outfitOwned=[]),(t=n.cosmeticOwned)!=null||(n.cosmeticOwned=[]),(i=n.cosmeticEquipped)!=null||(n.cosmeticEquipped={hat:null,trail:null}),(s=n.equipped)!=null||(n.equipped={hat:null,rug:null,decorations:[]}),n.outfitOwned.includes(h5.outfit)||n.outfitOwned.push(h5.outfit);for(let r of[h5.hat,h5.trail])n.cosmeticOwned.includes(r)||n.cosmeticOwned.push(r);n.outfitEquipped=h5.outfit,n.cosmeticEquipped.hat=h5.hat,n.cosmeticEquipped.trail=h5.trail,n.equipped.hat=null}
  function rg({readProgress:n,save:e,now:t=()=>Date.now()}){let s=()=>{let o=n(),l=o.drawTickets||Mn(),c=t(),d=l.buyDay===f9(c)?l.bought:0;return z0(l0({},o.starRiver||vn()),{local:!0,isLocalEdition:!0,open:!1,opensAt:0,serverTime:c,tickets:l.balance,boughtToday:d,nextPrice:xn(d),buyTenCost:Ne(d,10),freeAvailable:!1,nextDayAt:Jm(c),operations:l.operations})};function closedErr(){throw Error("星河巡礼已升级为流星祈福，请前往「祈福」参与。")}return{get status(){return{state:"local",authenticated:!0,hasSave:!0,user_id:"233-local",onlineFresh:!0,serverTime:t()}},start:async()=>{},noteLocalSave(){},flush:async()=>{},checkLocalIntegrity:async()=>{},starRiverStatus:async()=>s(),buyDrawTickets:async()=>{closedErr()},drawStarRiver:async()=>{closedErr()}}}
 const service=rg(options);
 return service;
 },
 cleanHTML(html){
  const t=document.createElement('template');t.innerHTML=html;
  t.content.querySelectorAll('[data-action="online-open"],[data-action="account-open"],[data-action="mail-open"],[data-action="contact"],[data-action="support-open"],a[href^="http"],.new-release-card,.cloud-account-overlay,.mail-overlay').forEach(n=>n.remove());
  const opening=t.content.querySelector('.star-river-opening');
  if(opening)opening.innerHTML='<strong>星河巡礼已升级为流星祈福</strong><p>请前往主界面「祈福」参与</p>';
  const info=t.content.querySelector('[data-game-screen="settings"] .game-menu-details');
  if(info){const m=document.createElement('div');m.id='nwAliyunSettingsMount';info.parentNode.insertBefore(m,info);info.innerHTML='<summary>云存档与游玩说明</summary><p>奶蛙小窝网页版已接入正式云服务器，原有本机与旧版云存档均完整保留，并支持与 233 乐园账号跨端互通。</p><p>看广告、充值与付费至臻奖池仅在 233 乐园开放（搜索「233奶蛙小窝」）。</p>';}
  t.content.querySelectorAll('.settings-links').forEach(n=>{if(!n.children.length)n.remove()});
  return t.innerHTML;
 }
};
if(typeof document!=='undefined'&&!_NW_G.__NW_STAR_RIVER_GUARD__){
 _NW_G.__NW_STAR_RIVER_GUARD__=!0;
 document.addEventListener('click',function(ev){
  var el=ev.target&&ev.target.closest?ev.target.closest('#starRiverEntry,[data-action="star-river-open"]'):null;
  if(!el)return;
  ev.preventDefault();ev.stopImmediatePropagation();
  if(_NW_G.NaiwaWish&&typeof _NW_G.NaiwaWish.open==='function')_NW_G.NaiwaWish.open();
  else if(_NW_G.NaiwaHost&&_NW_G.NaiwaHost.toast)_NW_G.NaiwaHost.toast('星河巡礼已升级为流星祈福，请前往「祈福」参与');
 },true);
}
