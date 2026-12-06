import '../treehole/home-menu.mjs?v=0.10.117-local';
let wallScheduled=false;
const wallTimer=setInterval(()=>{
 if(!window.__NAIWA_READY__||wallScheduled||document.hidden)return;
 wallScheduled=true;clearInterval(wallTimer);
 const load=()=>import('../treehole/wall-art.mjs?v=0.10.117-local').catch(()=>{});
 if(window.requestIdleCallback)requestIdleCallback(load,{timeout:5000});else setTimeout(load,1500);
},900);

// Shown only for a longer first load. Same tiny game, no extra image downloads.
setTimeout(async()=>{
 const loader=document.getElementById('loader');
 if(window.__NAIWA_READY__||!loader||loader.hidden)return;
 const {WaitGame}=await import('../treehole/wait-game.mjs?v=0.10.117-local');
 if(window.__NAIWA_READY__||loader.hidden)return;
 const panel=document.createElement('div');panel.className='nw-startup-wait';
 panel.innerHTML='<canvas tabindex="0" role="button" aria-label="等待时点击，让奶娃跳过小木箱"></canvas><small>等小窝准备时，可以点这里陪奶娃跳一跳</small>';
 loader.append(panel);const game=new WaitGame(panel);game.show();
 const cleanup=()=>{game.dispose();panel.remove();observer.disconnect();clearInterval(watch);};
 const observer=new MutationObserver(()=>{if(loader.hidden||loader.style.display==='none')cleanup();});
 observer.observe(loader,{attributes:true,attributeFilter:['hidden','style']});
 const watch=setInterval(()=>{if(window.__NAIWA_READY__||!loader.isConnected)cleanup();},300);
},1300);
