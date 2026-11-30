import {rehabSession} from '/finger-rehab-demo/beta/shared/rehab.js';
import {api} from './api.js';
import {browserRecorder} from './session-recorder.js';

const fetchPage=(id,cursor)=>api('/sessions/'+encodeURIComponent(id)+'/replay-input'+
  (cursor?'?'+new URLSearchParams({cursor}):''));

export async function openReplayInput(id,read=fetchPage){
  function validate(page,first){
    if(page.id!==id || !Array.isArray(page.items) || page.items.length>64 ||
      (page.next!==null && (typeof page.next!=='string' || !page.items.length)) ||
      page.items.some((e,i)=>e.index!==first+i || !['blocked','inert','neverDelivered'].every(k=>typeof e[k]==='boolean') ||
        !Array.isArray(e.sample?.before) || !Array.isArray(e.timelyBefore) || e.timelyBefore.length!==e.sample.before.length))
      throw new Error('Trang dữ liệu phát lại không liên tục.');
    return page;
  }
  let page=validate(await read(id,null),0),ahead=null,at=0,error=null,closed=false;
  function prefetch(){
    if(!page.next || closed)return;
    const first=page.items.at(-1).index+1;
    read(id,page.next).then(p=>{if(!closed)ahead=validate(p,first);}).catch(e=>{error=e;});
  }
  prefetch();
  return {id,hasSamples:!!page.items.length,
    peek(n=0){
      if(error)throw error;
      if(at===page.items.length && ahead){page=ahead;ahead=null;at=0;prefetch();}
      return page.items[at+n]??ahead?.items[at+n-page.items.length];
    },
    shift(){at++;},
    get done(){return at===page.items.length && page.next===null;},
    get ending(){return page.ending;},
    close(){closed=true;}
  };
}

export const canReplayGame=activity=>['sky','garden'].includes(activity);

export function replayAssessment(session,input,...options){
  if(session.activity!=='assessment')throw new RangeError('Nguồn phát lại chưa khớp buổi đánh giá.');
  return replaySession(session,input,...options);
}

export function replaySession(session,input,{onFrame=()=>{},onState=()=>{}}={},
  {makeRecorder=browserRecorder,clock=()=>performance.now(),schedule=setInterval,cancel=clearInterval}={}){
  if((session.activity!=='assessment' && !canReplayGame(session.activity)) || session.source!=='replay' || input.id!==session.recordingId)
    throw new RangeError('Nguồn phát lại chưa khớp buổi tập.');
  const engine=rehabSession(session.protocol,session.metadata,{calibration:session.calibration});
  const period=1000/session.metadata.sampleHz,lateMs=Math.min(100,Math.max(12,period));
  const limit=session.protocol.timeLimitMs,frames=new Map(),deferredBoots=new Map();
  const openedAfter=input.requestAt??clock();
  let previousReceipt=openedAfter,closed=false,timer=null,lastTime=0,controlIndex=0;
  let exitReason=null,availability=null,extraEpochs=0,manualHold=false,lastAccepted=null,confirmedCount=0,shown=null,generation=0;
  const recorder=makeRecorder(session,{onAck(packet,firstSent){
    const now=clock(),first=packet.samples[0],earliest=first.before[0]?.ms??first.ms;
    // Bound server receipt using the opening request, previous send and current ACK.
    if(now-previousReceipt>=2000 || now-openedAfter-earliest>=2000){
      frames.clear();invalidate();finish('interrupted',lastTime,'late');return;
    }
    previousReceipt=firstSent;
    for(let i=packet.first;i<packet.first+packet.samples.length;i++){
      const item=frames.get(i);
      if(!item)continue;
      frames.delete(i);confirmedCount=item.count;onFrame(item.frame);
      if(item.generation===generation)shown=item.state;
    }
    publish();
  }});
  function invalidate(){shown=null;lastAccepted=null;generation++;}
  function publish(){
    const s=engine.state,display=s.status==='running'?shown:null;
    onState({...s,availability,validCount:confirmedCount,forceN:display?.forceN??null,phase:display?.phase??null,
      inZone:display?.inZone??false,holdFraction:display?.holdFraction??0,
      ...(canReplayGame(session.activity)?{completed:false,settled:false}:{})},recorder.state,s.checkingSource);
  }
  function cleanup(){closed=true;if(timer!==null)cancel(timer);input.close();}
  function finish(reason,ms,detail=null){
    if(closed)return;
    exitReason=detail;cleanup();invalidate();
    if(engine.state.status!=='ended')engine.stop(ms,reason);
    recorder.finish(reason,ms);publish();
  }
  function action(kind,ms,data={},inherited=false){
    if(!recorder.control(kind,ms,data,inherited?'recorded':'local'))throw Error('Buổi ghi đã đóng.');
    lastTime=ms;
  }
  function pauseAt(ms){action('pause',ms);engine.pause(ms);invalidate();}
  function alignEpoch(wanted,ms){
    while(engine.state.epoch<wanted){
      const epoch=engine.state.epoch+1,key=epoch-extraEpochs,bootId=deferredBoots.get(key);
      if(!bootId)throw Error('Thiếu danh tính epoch nguồn.');
      if(engine.state.status==='running')pauseAt(ms);
      action('epoch',ms,{epoch,bootId});engine.beginEpoch(ms,epoch,{...session.metadata,bootId});
      deferredBoots.delete(key);invalidate();
    }
  }
  function recordedControl(c,e){
    const {ms,kind}=c;
    if(e.neverDelivered){
      if(kind==='epoch'){
        if(deferredBoots.size>=8)deferredBoots.delete(deferredBoots.keys().next().value);
        deferredBoots.set(c.epoch,c.bootId);
      }
      action(kind,ms,c,true);return;
    }
    if(kind==='pause'){
      action(kind,ms,c,true);engine.pause(ms);invalidate();
    }else if(kind==='epoch'){
      if(engine.state.status==='running')pauseAt(ms);
      const epoch=c.epoch+extraEpochs;
      alignEpoch(epoch-1,ms);
      engine.beginEpoch(ms,epoch,{...session.metadata,bootId:c.bootId});
      deferredBoots.delete(c.epoch);action(kind,ms,{epoch,bootId:c.bootId},true);invalidate();
    }else if(!manualHold && engine.confirm(ms)){
      action(kind,ms,c,true);invalidate();
    }
  }
  function deliver(e){
    const {sample:s,blocked,inert,neverDelivered}=e,epoch=s.epoch+extraEpochs;
    if(!neverDelivered)alignEpoch(epoch,s.ms);
    if(!neverDelivered && epoch!==engine.state.epoch)throw Error('Epoch phát lại không liên tục.');
    if(!recorder.sample(s.point,epoch,s.ms))throw Error('Buổi ghi đã đóng.');
    lastTime=s.ms;
    if(blocked && !neverDelivered && engine.state.status==='running')engine.pause(s.ms);
    const frame=neverDelivered?null:engine.push(s.point,s.ms,epoch,{archived:inert});
    const accepted=!blocked && !inert && !neverDelivered && frame?.valid && !frame.gap && !!frame.phase;
    availability=neverDelivered?'discarded':blocked?'blocked':inert?'inert':null;
    if(accepted)lastAccepted=e;else invalidate();
    frames.set(e.index,{generation,count:engine.state.validCount,state:accepted?engine.state:null,
      frame:accepted?frame:{tMs:s.ms,valid:false,gap:true,filteredN:null,phase:null}});
    if(engine.state.status==='ended')finish(engine.state.reason,s.ms);
  }
  function coversDeadline(e,ending){
    if(!lastAccepted || engine.state.status!=='running')return false;
    if(ending && ending.reason==='time-limit' && ending.ms===limit && !ending.after?.length)return true;
    if(!e || controlIndex<e.sample.before.length || e.blocked || e.inert || e.neverDelivered)return false;
    const a=lastAccepted.sample,b=e.sample;
    return b.epoch===a.epoch && b.point.valid && b.point.error===null && b.point.seq===a.point.seq+1 &&
      b.ms-a.ms<=1.5*period && b.point.tMs>a.point.tMs && b.point.tMs-a.point.tMs<=1.5*period;
  }
  function step(){
    if(closed)return;
    const now=recorder.elapsed();
    if(recorder.state.transportStale){finish('interrupted',lastTime,'late');return;}
    while(!closed){
      const e=input.peek(),ending=!e && input.done?input.ending:null;
      if(!e && !ending){
        if(input.done || now-lastTime>lateMs)finish('interrupted',lastTime,input.done?'exhausted':'late');
        return;
      }
      const c=e?.sample.before[controlIndex];
      if(c && !e.neverDelivered && !e.timelyBefore[controlIndex]){controlIndex++;continue;}
      const at=c?.ms??e?.sample.ms??ending.ms;
      if(at<lastTime || now-Math.min(at,limit)>lateMs){finish('interrupted',lastTime,'late');return;}
      if(at>=limit && now>=limit){
        if(coversDeadline(e,ending)){
          const state=engine.tick(limit);finish(state.completed?'time-limit':'interrupted',limit);
        }else finish('interrupted',lastTime);
        return;
      }
      if(!e && (at!==limit || ending.after?.length)){finish('interrupted',lastTime,'exhausted');return;}
      if(at>now){
        // Advance only into a known interval. Unread pages and EOF have no clock coverage.
        const was=engine.state.status;
        engine.tick(now);lastTime=now;
        if(was==='running' && engine.state.status==='paused'){action('pause',now);invalidate();}
        publish();return;
      }
      let n=1,next=input.peek(n);
      while(next && next.sample.ms===e.sample.ms)next=input.peek(++n);
      // A serial or worker burst may contain adjacent receipt times inside one nominal period.
      // Preserve both observations if this callback is still within the bounded delivery window.
      if(next && next.sample.ms<=now && (!canReplayGame(session.activity) || next.sample.ms-e.sample.ms>=period)){finish('interrupted',lastTime,'late');return;}
      if(c){lastTime=at;recordedControl(c,e);controlIndex++;continue;}
      deliver(e);input.shift();controlIndex=0;
    }
  }
  function guarded(fn){
    if(closed)return;
    try{fn();}catch{finish('interrupted',lastTime,'invalid');}
  }
  function local(fn){
    guarded(()=>{
      step();if(closed)return;
      if(!input.peek()){finish('interrupted',lastTime);return;}
      fn(lastTime);publish();
    });
  }
  recorder.finished.then(cleanup,cleanup);
  if(clock()-openedAfter>=2000)finish('interrupted',0,'late');else guarded(step);
  if(!closed)timer=schedule(()=>guarded(step),Math.min(10,Math.max(1,period/3)));
  publish();
  return {get state(){return engine.state;},get exitReason(){return exitReason;},finished:recorder.finished,
    pause(){local(ms=>{manualHold=true;if(engine.state.status==='running' || engine.state.checkingSource)pauseAt(ms);});},
    check(){local(ms=>{
      if(engine.state.status!=='paused' || engine.state.checkingSource)return;
      const epoch=engine.state.epoch+1,bootId=session.metadata.bootId;
      engine.beginEpoch(ms,epoch,session.metadata);action('epoch',ms,{epoch,bootId});extraEpochs++;invalidate();
    });},
    confirm(){local(ms=>{if(engine.confirm(ms)){action('resume',ms);manualHold=false;invalidate();}});},
    stop(reason='user-stop'){
      if(closed)return;
      const now=recorder.elapsed();
      finish(reason==='pain'?'pain':'user-stop',now<limit?Math.max(now,lastTime):lastTime);
    }
  };
}
