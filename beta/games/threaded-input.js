// Rendering can delay the window's timers on software WebGL. Acquisition has
// its own monotonic clock. Receipt and freshness checks stay on the main thread.
export async function threadedInput(protocol,source,hz,scenario){
  const worker=new Worker('/finger-rehab-demo/beta/games/source-worker.js',{type:'module'}),ready=Promise.withResolvers();
  let token=0,emit=null,closed=false;
  worker.onmessage=({data})=>{
    if(data.kind==='ready')ready.resolve(data.meta);
    if(data.kind==='sample' && data.token===token)emit?.(data.point);
  };
  worker.onerror=event=>ready.reject(new Error(event.message||'Không mở được nguồn lực.'));
  worker.postMessage({kind:'init',protocol,source,hz,scenario});
  const timeout=setTimeout(()=>ready.reject(new Error('Nguồn lực chưa sẵn sàng.')),8000);
  let meta;
  try{meta=await ready.promise;}catch(error){worker.terminate();throw error;}finally{clearTimeout(timeout);}
  return {meta,subscribe(listener){
    if(closed)throw new Error('Nguồn đã đóng.');
    emit=listener;worker.postMessage({kind:'subscribe',token:++token});
    return ()=>{if(!closed){emit=null;token++;worker.postMessage({kind:'unsubscribe'});}};
  },setForce(n){if(!closed)worker.postMessage({kind:'demand',n});},
    release(){if(!closed)worker.postMessage({kind:'demand',n:0});},
    close(){closed=true;emit=null;worker.terminate();}};
}
