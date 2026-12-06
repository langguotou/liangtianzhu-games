(function(){
 var root=document.documentElement,probe=document.createElement('div'),area={top:0,right:0,bottom:0,left:0},frame=0;
 probe.setAttribute('aria-hidden','true');probe.style.cssText='position:fixed;visibility:hidden;pointer-events:none;width:0;height:0;padding-top:constant(safe-area-inset-top);padding-top:env(safe-area-inset-top,0px);padding-right:constant(safe-area-inset-right);padding-right:env(safe-area-inset-right,0px);padding-bottom:constant(safe-area-inset-bottom);padding-bottom:env(safe-area-inset-bottom,0px);padding-left:constant(safe-area-inset-left);padding-left:env(safe-area-inset-left,0px)';document.body.appendChild(probe);
 function update(){frame=0;var style=getComputedStyle(probe),ua=navigator.userAgent,iphone=/iPhone|iPod/.test(ua),portrait=innerHeight>=innerWidth,sw=Math.min(screen.width,screen.height),sh=Math.max(screen.width,screen.height),notched=iphone&&sh/sw>1.95,host=window.NAIWA_SAFE_AREA;
  ['top','right','bottom','left'].forEach(function(side){var key='padding'+side.charAt(0).toUpperCase()+side.slice(1),value=parseFloat(style[key])||0;
   if(host&&typeof host[side]==='number'&&isFinite(host[side])&&host[side]>=0)value=host[side];
   else if(!value&&iphone){if(portrait){if(side==='top')value=notched?60:20;if(side==='bottom'&&notched)value=34;}else if(notched){if(side==='left'||side==='right')value=60;if(side==='bottom')value=21;}}
   area[side]=Math.min(100,Math.max(0,value));root.style.setProperty('--platform-safe-'+side,area[side]+'px');
  });
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(update);}
 window.NAIWA_PLATFORM={getSafeArea:function(){return {top:area.top,right:area.right,bottom:area.bottom,left:area.left};},refreshSafeArea:schedule};
 window.addEventListener('resize',schedule);window.addEventListener('orientationchange',schedule);window.addEventListener('pageshow',schedule);window.addEventListener('naiwa-safe-area-change',schedule);if(window.visualViewport)window.visualViewport.addEventListener('resize',schedule);update();
})();
