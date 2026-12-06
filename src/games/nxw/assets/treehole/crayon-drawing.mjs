// Drawing engine ported from the user-owned campus/crayon.js.
  const KEY='naiwaCrayonWallV1', palette=['#dfb94d','#d67c77','#7c9b74','#6f98b0','#a88db3','#c4946b','#63544b','#f4e7c3'];
  const names=['奶油黄','草莓红','鼠尾草绿','天空蓝','薰衣草紫','焦糖棕','可可黑','米白'];
  const W=1024,H=640;
  function rng(seed){let n=seed>>>0;return()=>{n=(1664525*n+1013904223)>>>0;return n/4294967296;};}
  // Grain is deterministic, so the saved mural and the editor use the same wax marks.
  function segment(ctx,a,b,color,size,seed){const random=rng(seed),dx=(b[0]-a[0])*W,dy=(b[1]-a[1])*H,dist=Math.hypot(dx,dy),steps=Math.max(1,Math.ceil(dist/1.8));ctx.fillStyle=color;
    for(let j=0;j<=steps;j++){const x=a[0]*W+dx*j/steps,y=a[1]*H+dy*j/steps;for(let k=0;k<12;k++){const angle=random()*Math.PI*2,r=Math.sqrt(random())*size*.5;ctx.globalAlpha=.13+random()*.37;ctx.fillRect(x+Math.cos(angle)*r,y+Math.sin(angle)*r,.65+random()*1.5,.65+random()*1.5);}}ctx.globalAlpha=1;}
  function stroke(ctx,s){const pts=s.points;for(let i=0;i<pts.length;i++)segment(ctx,pts[Math.max(0,i-1)],pts[i],palette[s.color]||palette[0],s.size,(s.seed||1)+i*7919);}
  function defaultArt(){const result=[];let seed=12;const path=(pts,color=6,size=7)=>result.push({color,size,seed:seed++,points:pts.map(([x,y])=>[x/W,y/H])});
    const oval=(x,y,rx,ry,color,size=7)=>path(Array.from({length:90},(_,i)=>{const a=i/89*Math.PI*2;return[x+Math.cos(a)*rx,y+Math.sin(a)*ry];}),color,size);
    // A sleepy, round Naiwa drawn with loose crayon outlines and hatch shading.
    for(let y=240;y<487;y+=9){const u=(y-362)/132,half=112*Math.sqrt(Math.max(0,1-u*u));path([[397-half,y],[397+half,y+2]],0,10);}
    oval(350,235,44,41,0,19);oval(443,235,44,41,0,19);oval(397,368,120,144,5,6);
    oval(350,237,43,40,5,5);oval(443,237,43,40,5,5);
    for(let y=365;y<476;y+=7){const half=66*Math.sqrt(Math.max(0,1-((y-417)/64)**2));path([[397-half,y],[397+half,y+1]],7,10);}
    oval(355,269,12,15,6,13);oval(440,269,12,15,6,13);
    path([[376,302],[386,308],[407,309],[418,303]],6,5);
    path([[291,347],[275,367],[284,390],[304,382]],5,9);path([[502,347],[520,366],[512,389],[493,382]],5,9);
    oval(338,506,34,11,5,14);oval(457,506,34,11,5,14);
    oval(329,300,18,7,1,10);oval(465,300,18,7,1,10);
    // Cloud, flower and a little star comic panel around the character.
    path([[162,175],[144,164],[143,148],[159,137],[180,139],[188,120],[211,117],[233,132],[237,147],[260,151],[268,168],[255,180],[162,175]],3,6);
    path([[585,132],[658,117],[702,136],[707,181],[655,195],[618,190],[602,216],[602,183],[577,170],[585,132]],4,6);
    path([[615,150],[626,155],[634,145],[642,155],[654,148]],4,6);
    for(const [x,y] of [[703,436],[772,491],[203,457]]){path([[x,y],[x-5,y+69]],2,6);path([[x-4,y+36],[x-25,y+20],[x-27,y+34],[x-4,y+48]],2,5);for(let j=0;j<5;j++){const a=j/5*Math.PI*2;oval(x+Math.cos(a)*14,y+Math.sin(a)*14,12,10,1,7);}oval(x,y,6,6,0,8);}
    for(const [x,y] of [[773,243],[559,279],[169,340]]){path([[x,y-17],[x+5,y-4],[x+20,y],[x+5,y+6],[x,y+20],[x-5,y+6],[x-18,y],[x-5,y-4],[x,y-17]],0,7);}
    path([[233,551],[330,557],[421,551],[531,557],[634,550]],2,6);
    return result;
  }
  function valid(s){return s&&Number.isInteger(s.color)&&s.color>=0&&s.color<8&&Number.isFinite(s.size)&&s.size>=1&&s.size<=24&&Array.isArray(s.points)&&s.points.length<=5000&&s.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>Number.isFinite(n)&&n>=0&&n<=1));}

export {KEY,palette,names,W,H,segment,stroke,defaultArt,valid};
