// Decode and verify off the game's main thread. One transfer, original GLB bytes.
self.onmessage=async({data:job})=>{
 try{
  if(typeof DecompressionStream==='undefined')throw Error('native decompression unavailable');
  const response=await fetch(job.url,{priority:'high'});if(!response.ok)throw Error('character download '+response.status);
  let loaded=0,last=0;
  const meter=new TransformStream({transform(chunk,controller){loaded+=chunk.byteLength;const now=performance.now();if(now-last>80){last=now;self.postMessage({progress:loaded,total:job.bytes});}controller.enqueue(chunk);}});
  const buffer=await new Response(response.body.pipeThrough(meter).pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  if(buffer.byteLength!==job.rawBytes)throw Error('character size mismatch');
  const hash=await crypto.subtle.digest('SHA-256',buffer);
  if([...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('')!==job.sha256)throw Error('character checksum mismatch');
  self.postMessage({buffer,loaded},[buffer]);
 }catch(error){self.postMessage({error:error.message||'character preparation failed'});}
};
