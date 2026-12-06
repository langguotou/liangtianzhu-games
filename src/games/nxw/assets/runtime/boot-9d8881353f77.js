(function(){
 var base=new URL('./',document.baseURI).href;window.__NAIWA_BASE__=base;
 document.documentElement.className+=' h5-portable';
 function viewport(){document.documentElement.style.setProperty('--app-height',window.innerHeight+'px');document.documentElement.style.setProperty('--app-width',window.innerWidth+'px');}
 window.addEventListener('resize',viewport);window.addEventListener('orientationchange',viewport);viewport();

 // One shared download/decode for home, outfit previews and optional scenes.
 var modelStart=performance.now(),modelProgress={loaded:0,total:9734944},modelListeners=new Set();
 window.__NAIWA_ASSET_METRICS__={rawBytes:9734944,compressedBytes:4874266,mode:'compressed'};
 function progressModel(loaded,total){modelProgress={loaded:loaded,total:total};try{window.NaiwaBoot&&window.NaiwaBoot.model(loaded,total);}catch(e){}modelListeners.forEach(function(fn){try{fn(modelProgress);}catch(e){}});}
 function rawModel(){window.__NAIWA_ASSET_METRICS__.mode='original-fallback';return fetch(new URL('./assets/character-e153dcde2894.glb.bin',base)).then(function(r){if(!r.ok)throw Error('character download '+r.status);return r.arrayBuffer();});}
 var modelData=(function(){
  if(typeof Worker==='undefined'||typeof DecompressionStream==='undefined'||!window.isSecureContext)return rawModel();
  return new Promise(function(resolve,reject){
   var worker=new Worker(new URL('./assets/runtime/character-worker-31c8a455a598.js',base)),timer;
   function finish(error,buffer){clearTimeout(timer);worker.terminate();error?reject(error):resolve(buffer);}
   timer=setTimeout(function(){finish(Error('character worker timeout'));},90000);
   worker.onmessage=function(e){var row=e.data;if(row.error)finish(Error(row.error));else if(row.buffer)finish(null,row.buffer);else progressModel(row.progress,row.total);};
   worker.onerror=function(){finish(Error('character worker unavailable'));};
   worker.postMessage({url:new URL('./assets/character-324d0f0a45b5.glbgz.bin',base).href,bytes:4874266,rawBytes:9734944,sha256:'e153dcde2894dcf2987fced6983da86a6a0567046f294dbfc1b49f2371028c5c'});
  }).catch(rawModel);
 })().then(function(buffer){if(buffer.byteLength!==9734944)throw Error('character data incomplete');window.__NAIWA_ASSET_METRICS__.readyMs=Math.round(performance.now()-modelStart);progressModel(9734944,9734944);return buffer;});
 // A slow script download must not create an unhandled promise rejection.
 modelData.catch(function(){});
 window.__NAIWA_MODEL_LOADER__=function(loader){
  var original=loader.load.bind(loader);
  loader.load=function(url,ready,progress,failed){
   if(!/character(?:-[a-f0-9]+)?\.glb(?:\.bin)?(?:[?#]|$)/.test(url))return original(url,ready,progress,failed);
   if(progress){modelListeners.add(progress);progress(modelProgress);}
   var work=modelData.then(function(buffer){return new Promise(function(resolve,reject){loader.parse(buffer,new URL('./assets/',base).href,resolve,reject);});});
   work.then(function(gltf){if(progress)modelListeners.delete(progress);ready&&ready(gltf);},function(error){if(progress)modelListeners.delete(progress);failed&&failed(error);});
   return loader;
  };
  return loader;
 };

 var probe=document.getElementById('scene'),gl2,gl;var contextOptions={antialias:true,alpha:false,powerPreference:'high-performance'};var safeOptions={antialias:false,alpha:false};
 try{gl2=probe.getContext('webgl2',contextOptions)||probe.getContext('webgl2',safeOptions);gl=gl2||probe.getContext('webgl',contextOptions)||probe.getContext('webgl',safeOptions)||probe.getContext('experimental-webgl',safeOptions);}catch(e){}
 function failed(text,detail){var node=document.getElementById('loader');if(node){node.hidden=false;var extra=detail?'<small style="font-size:10px;opacity:.6;max-width:86%;word-break:break-all;text-align:center">'+String(detail).replace(/[&<>"]/g,'')+'</small>':'';node.innerHTML='<b>暂时无法启动游戏</b><span>'+text+'</span><button class="button primary" type="button">重新加载</button>'+extra;node.querySelector('button').onclick=function(){location.reload();};}window.__NAIWA_BOOT_ERROR__=text+(detail?' ['+detail+']':'');}
 if(!gl){failed('当前浏览器未提供 WebGL。请使用支持 3D 图形的系统浏览器打开。');return;}
 var low=!gl2;window.__NAIWA_GL_CONTEXT__=gl;probe=null;gl=null;
 window.__NAIWA_WEBGL1__=low;
 var script=document.createElement('script');script.src=new URL('./assets/runtime/'+(low?'game-webgl1-dbc0da9dd184.js?v=010208':'game-312c25cb3fe6.js?v=010208'),base).href;
 var timeout=setTimeout(function(){if(!window.__NAIWA_READY__)failed('资源加载时间较长，请检查网络后重试。');},90000);
 script.onerror=function(){clearTimeout(timeout);failed('游戏程序未下载完整，请检查网络后重新加载。');};
 window.addEventListener('error',function(e){if(window.__NAIWA_READY__)return;var fn=String((e&&e.filename)||'');var msg=String((e&&e.error&&e.error.message)||(e&&e.message)||'');var nm=String((e&&e.error&&e.error.name)||'');var fatal=/assets\/runtime\/(game-|boot-|compat-)/.test(fn)||nm==='SyntaxError'||/WebGL/i.test(msg);if(!fatal)return;clearTimeout(timeout);failed('当前浏览器启动失败，请重试或换用系统浏览器。',(nm||'Error')+': '+msg.slice(0,90));});
 document.body.appendChild(script);
})();
