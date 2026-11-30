const MAX_BATCH_BYTES=24000;
const MAX_BATCH_SAMPLES=128;
const FLUSH_MS=250;
const encoder=new TextEncoder();
const terminal=r=>r && ['completed','interrupted'].includes(r.status);

async function request(id,route,body,keepalive=false){
  const res=await fetch('/api/sessions/'+encodeURIComponent(id)+'/'+route,{
    method:body?'POST':'GET',credentials:'same-origin',keepalive,
    headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,
    signal:AbortSignal.timeout(5000)
  });
  if(!res.ok){const error=new Error('Không thể đồng bộ buổi tập ('+res.status+').');error.status=res.status;throw error;}
  return res.json();
}

// One instance belongs to one already-opened browser-source session. All control
// and sample times use the same elapsed clock as the live engine.
export function browserRecorder(session,{clock=()=>performance.now(),post=request,notify=()=>{},onAck=()=>{},
  schedule=setInterval,cancel=clearInterval,lifecycle=globalThis.window}={}){
  if(!session?.id || session.status!=='active' || !['manual','simulator','replay'].includes(session.source))
    throw new RangeError('Cần một buổi trình duyệt đang mở.');
  const id=session.id,start=clock(),queue=new Map();
  let tail=[],tailBytes=0,actions=[],count=0,nextChunk=0,last=null,marker=null,work=null;
  let result=null,error=null,halted=false,misses=0,nextAttempt=0,lastMs=0,lastAck=start,transportStale=false;
  let conflictError=null,sendingIndex=-1,firstSent=start;
  const done=Promise.withResolvers();
  // An automatic close can settle before a view subscribes to the final result.
  done.promise.catch(()=>{});
  const elapsed=()=>Math.max(0,clock()-start);
  const state=()=>({status:result?.status??(halted?'error':marker?'closing':'active'),
    queued:queue.size,buffered:tail.length,acquired:count,transportStale,error:error?.message??null,result});
  const publish=()=>notify(state());
  function cleanup(){cancel(timer);lifecycle?.removeEventListener('pagehide',hide);lifecycle?.removeEventListener('online',online);}
  function fail(cause){halted=true;error=cause;cleanup();done.reject(cause);publish();}
  function settle(value){
    if(!terminal(value)||value.id!==id)throw new Error('Phản hồi kết thúc chưa xác nhận buổi này.');
    result=value;error=null;transportStale=false;cleanup();done.resolve(value);publish();
  }
  function seal(){
    if(!tail.length)return;
    const packet={index:nextChunk++,first:count-tail.length,samples:tail};
    queue.set(packet.index,packet);tail=[];tailBytes=0;
  }
  function freeze(reason,ms){
    if(marker)return;
    seal();
    marker={lastChunk:nextChunk-1,lastAcquired:count-1,epoch:last?.epoch??null,seq:last?.seq??null,ms,reason,after:actions};
    actions=[];publish();
  }
  function ordered(ms){
    if(!Number.isFinite(ms)||ms<lastMs||ms<0)throw new RangeError('Thời gian ghi buổi phải tăng.');
    lastMs=ms;return ms;
  }
  async function sync(){
    if(conflictError){await resolveConflict();return;}
    while(queue.size){
      const packet=queue.values().next().value;
      if(sendingIndex!==packet.index){sendingIndex=packet.index;firstSent=clock();}
      const ack=await post(id,'chunks',packet);
      if(ack?.index!==packet.index||ack.first!==packet.first||ack.last!==packet.first+packet.samples.length-1||
        !/^[0-9a-f]{64}$/.test(ack.digest??''))throw new Error('Chưa nhận đúng xác nhận lô.');
      queue.delete(packet.index);error=null;misses=0;lastAck=firstSent;transportStale=clock()-lastAck>2000;
      onAck(packet,firstSent);publish();
    }
    if(marker){
      const reply=await post(id,'finish',marker);
      if(terminal(reply))settle(reply);
      else if(reply.status==='closing'){
        const current=await post(id,'result');
        if(terminal(current))settle(current);
        else throw new Error('Máy chủ đang chờ lô còn thiếu.');
      }else throw new Error('Máy chủ chưa xác nhận kết thúc.');
    }
  }
  async function resolveConflict(){
    const current=await post(id,'result');
    if(terminal(current))settle(current);
    else fail(conflictError);
  }
  function pump(){
    if(work||result||halted||clock()<nextAttempt)return;
    work=sync().catch(async cause=>{
      if(cause.status===409 && !conflictError){
        conflictError=cause;
        try{
          await resolveConflict();return;
        }catch(lookupError){cause=lookupError;}
      }
      if([400,401,403,404,409,413,415].includes(cause.status)){fail(cause);return;}
      error=cause;nextAttempt=clock()+Math.min(2000,250*2**Math.min(3,misses++));publish();
    }).finally(()=>{work=null;});
  }
  function hide(){
    if(result||halted)return;
    freeze('interrupted',Math.max(lastMs,elapsed()));
    // The keepalive quota is shared across requests. Keep one marker slot and
    // send only the earliest remaining packets that fit. The server retains the prefix.
    let bytes=encoder.encode(JSON.stringify(marker)).length;
    for(const q of queue.values()){
      bytes+=encoder.encode(JSON.stringify(q)).length;
      if(bytes>55000)break;
      post(id,'chunks',q,true).catch(()=>{});
    }
    post(id,'finish',marker,true).catch(()=>{});
  }
  function online(){nextAttempt=0;pump();}
  const timer=schedule(()=>{
    seal();
    if(!transportStale && clock()-lastAck>2000){transportStale=true;publish();}
    pump();
  },FLUSH_MS);
  lifecycle?.addEventListener('pagehide',hide);lifecycle?.addEventListener('online',online);
  return {elapsed,get state(){return state();},get finished(){return done.promise;},
    control(kind,ms=elapsed(),data={},origin='local'){
      if(marker||halted||result)return false;
      if(!['local','recorded'].includes(origin) || (origin==='recorded' && session.source!=='replay') ||
        !['pause','resume','epoch'].includes(kind) || actions.length>=8)throw new RangeError('Thao tác ghi không hợp lệ.');
      if(kind==='epoch' && (!Number.isSafeInteger(data.epoch)||data.epoch<1||typeof data.bootId!=='string'||
        !data.bootId.trim()||data.bootId.length>100))throw new RangeError('Cần epoch và phiên nguồn mới.');
      actions.push({kind,ms:ordered(ms),...(kind==='epoch'?{epoch:data.epoch,bootId:data.bootId}:{}),...(origin==='local'?{local:true}:{})});
      return true;
    },
    sample(point,epoch,ms=elapsed()){
      if(marker||halted||result)return false;
      if(!Number.isSafeInteger(epoch)||epoch<0||!Number.isSafeInteger(point?.seq)||point.seq<0)
        throw new RangeError('Thiếu epoch hoặc sequence của mẫu.');
      const item={ms:ordered(ms),epoch,before:actions,point:{seq:point.seq,tMs:point.tMs,raw:point.raw??null,
        forceN:point.forceN??null,valid:point.valid===true,error:point.error??null}};
      const bytes=encoder.encode(JSON.stringify(item)).length+1;
      if(tail.length && tailBytes+bytes>MAX_BATCH_BYTES)seal();
      actions=[];tail.push(item);tailBytes+=bytes;count++;last={epoch,seq:point.seq};
      if(tail.length===MAX_BATCH_SAMPLES){seal();pump();}
      return true;
    },
    finish(reason,ms=elapsed()){
      if(!marker && !halted && !result){
        if(!['dose','time-limit','pain','user-stop','interrupted'].includes(reason))throw new RangeError('Lý do kết thúc không hợp lệ.');
        freeze(reason,ordered(ms));pump();
      }
      return done.promise;
    }
  };
}
