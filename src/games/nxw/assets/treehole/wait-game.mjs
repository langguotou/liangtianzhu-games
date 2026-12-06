// Tiny Canvas2D game for local-model startup. No network, audio, game rewards,
// second 3D renderer or external assets. One capped RAF, fixed-step physics.
const W=600,H=220,FLOOR=174,PLAYER_X=90,GRAVITY=1500,JUMP=550;
const BEST_KEY='naiwa-treehole-wait-best-v1';
export class WaitGame{
 constructor(container){
  this.root=container;this.canvas=container.querySelector('canvas');this.ctx=this.canvas.getContext('2d');this.active=false;this.best=0;
  try{this.best=Math.max(0,Math.min(1e7,Number(localStorage.getItem(BEST_KEY))||0));}catch(_e){}
  this.canvas.onpointerdown=e=>{if(!e.isPrimary||e.button>0)return;e.preventDefault();this.jump();};
  this.canvas.onkeydown=e=>{if([' ','ArrowUp','Enter'].includes(e.key)){e.preventDefault();if(!e.repeat)this.jump();}};
  this.onVisibility=()=>{this.last=0;this.acc=0;};document.addEventListener('visibilitychange',this.onVisibility);
  this.reset();
 }
 reset(){this.running=false;this.dead=false;this.y=0;this.vy=0;this.time=0;this.distance=0;this.next=1.7;this.obstacles=[];this.acc=0;this.last=0;this.deadAt=0;this.tick=0;this.root.dataset.gameState='idle';}
 show(){if(this.active)return;this.active=true;this.reset();this.frame=requestAnimationFrame(t=>this.loop(t));}
 hide(){this.active=false;cancelAnimationFrame(this.frame);this.saveBest();this.last=0;}
 dispose(){this.hide();document.removeEventListener('visibilitychange',this.onVisibility);this.canvas.onpointerdown=null;this.canvas.onkeydown=null;}
 jump(){
  if(!this.active||document.hidden)return;
  if(this.dead){if(performance.now()-this.deadAt<280)return;this.saveBest();this.reset();}
  if(!this.running){this.running=true;this.root.dataset.gameState='running';}
  if(this.y<=.01){this.vy=JUMP;this.y=.01;}
 }
 saveBest(){const score=Math.floor(this.distance/10);if(score>this.best){this.best=score;try{localStorage.setItem(BEST_KEY,String(score));}catch(_e){}}}
 step(dt){
  if(!this.running||this.dead)return;
  this.time+=dt;const speed=230+Math.min(60,this.time*1.8);this.distance+=speed*dt;this.vy-=GRAVITY*dt;this.y=Math.max(0,this.y+this.vy*dt);if(!this.y)this.vy=0;
  this.next-=dt;if(this.next<=0){this.obstacles.push({x:W+36,w:22+Math.random()*8,h:28+Math.random()*12});this.next=1.55+Math.random()*.65;}
  for(const ob of this.obstacles){const old=ob.x;ob.x-=speed*dt;
   // Use swept X bounds and a forgiving body box; jump feet must clear top.
   if(ob.x<PLAYER_X+18&&old+ob.w>PLAYER_X-15&&this.y+6<ob.h){this.dead=true;this.running=false;this.deadAt=performance.now();this.root.dataset.gameState='over';this.saveBest();break;}
  }
  this.obstacles=this.obstacles.filter(o=>o.x+o.w>-30);
 }
 loop(now){
  if(!this.active)return;this.frame=requestAnimationFrame(t=>this.loop(t));
  if(document.hidden||this.root.hidden){this.last=0;return;}
  if(this.last&&now-this.last<1000/30)return;
  const elapsed=this.last?Math.min(.08,(now-this.last)/1000):0;this.last=now;
  this.acc+=elapsed;while(this.acc>=1/60){this.step(1/60);this.acc-=1/60;}
  this.draw();
 }
 draw(){
  const c=this.ctx,dpr=Math.min(devicePixelRatio||1,1.5),width=Math.max(1,this.canvas.clientWidth),height=width*H/W;
  if(this.canvas.width!==Math.round(width*dpr)){this.canvas.width=Math.round(width*dpr);this.canvas.height=Math.round(height*dpr);}
  c.setTransform(this.canvas.width/W,0,0,this.canvas.height/H,0,0);c.clearRect(0,0,W,H);
  c.fillStyle='#eef2e5';c.fillRect(0,0,W,H);c.fillStyle='#fafcf4';
  for(let i=0;i<3;i++){const x=(i*235+85-this.distance*.1)%(W+100);c.beginPath();c.ellipse(x< -50?x+W+100:x,55+i%2*22,31,9,0,0,Math.PI*2);c.fill();}
  c.fillStyle='#dce7cb';c.beginPath();c.moveTo(0,FLOOR);for(let x=0;x<=W;x+=20)c.lineTo(x,FLOOR-12-10*Math.sin((x+this.distance*.12)*.016));c.lineTo(W,FLOOR);c.fill();
  c.fillStyle='#e4dac1';c.fillRect(0,FLOOR,W,H-FLOOR);c.strokeStyle='#afbd99';c.lineWidth=2;c.beginPath();c.moveTo(0,FLOOR);c.lineTo(W,FLOOR);c.stroke();
  c.strokeStyle='#cec2a4';for(let i=0;i<15;i++){const x=(i*47-this.distance)%(W+47);c.beginPath();c.moveTo(x<0?x+W+47:x,FLOOR+18);c.lineTo((x<0?x+W+47:x)+13,FLOOR+18);c.stroke();}
  for(const ob of this.obstacles){c.fillStyle='#bca780';this.round(ob.x,FLOOR-ob.h,ob.w,ob.h,5);c.fillStyle='#e4c89c';this.round(ob.x+3,FLOOR-ob.h+3,ob.w-6,7,2);c.strokeStyle='#9b855f';c.lineWidth=2;c.beginPath();c.moveTo(ob.x+5,FLOOR-ob.h+13);c.lineTo(ob.x+ob.w-5,FLOOR-5);c.stroke();}
  c.fillStyle='#62735520';c.beginPath();c.ellipse(PLAYER_X,FLOOR+2,22-this.y*.09,4,0,0,Math.PI*2);c.fill();
  this.naiwa(PLAYER_X,FLOOR-this.y,this.running&&this.y===0?Math.sin(this.time*20):0);
  c.textAlign='right';c.font='600 15px system-ui';c.fillStyle='#617556';c.fillText(String(Math.floor(this.distance/10)).padStart(4,'0'),W-18,26);c.font='12px system-ui';c.fillStyle='#8b967d';c.fillText('最好 '+this.best,W-18,44);
  if(!this.running){c.textAlign='center';c.fillStyle='#f8faefef';this.round(180,77,290,54,16);c.fillStyle='#516d50';c.font='600 17px system-ui';c.fillText(this.dead?'碰到啦，再跳一次':'点击画面，奶娃起跳',325,101);c.font='12px system-ui';c.fillStyle='#829075';c.fillText(this.dead?'再点一下重新开始':'也可以按空格 · 等待时轻松玩',325,120);}
 }
 round(x,y,w,h,r){const c=this.ctx;c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();c.fill();}
 naiwa(x,y,stride){
  const c=this.ctx;c.save();c.translate(x,y);
  c.fillStyle='#826d43';this.round(-19+stride*3,-6,18,7,4);this.round(4-stride*3,-6,18,7,4);
  c.fillStyle='#ebc657';c.strokeStyle='#cca94a';c.lineWidth=1.1;c.beginPath();c.moveTo(-13,-63);c.bezierCurveTo(-13,-81,15,-81,16,-62);c.bezierCurveTo(17,-48,33,-35,27,-18);c.bezierCurveTo(24,-3,-25,-3,-28,-20);c.bezierCurveTo(-32,-35,-15,-48,-13,-63);c.fill();c.stroke();
  c.fillStyle='#f5e7ad';c.beginPath();c.ellipse(1,-26,18,16,0,0,Math.PI*2);c.fill();
  for(const a of [-7,9]){c.fillStyle='#98b960';c.beginPath();c.ellipse(a,-62,7,8,0,0,Math.PI*2);c.fill();c.fillStyle='#243820';c.beginPath();c.ellipse(a+2,-62,3.4,4.8,0,0,Math.PI*2);c.fill();}
  c.strokeStyle='#80683c';c.lineWidth=1.7;c.beginPath();c.moveTo(-4,-50);c.quadraticCurveTo(3,-46,11,-50);c.stroke();
  c.strokeStyle='#d4ae45';c.lineWidth=8;c.lineCap='round';c.beginPath();c.moveTo(-19,-34);c.lineTo(-27,-20+stride*4);c.moveTo(21,-34);c.lineTo(29,-24-stride*4);c.stroke();c.fillStyle='#826d43';c.beginPath();c.ellipse(-27,-19+stride*4,4,5,-.3,0,Math.PI*2);c.ellipse(29,-23-stride*4,4,5,.3,0,Math.PI*2);c.fill();c.restore();
 }
}
