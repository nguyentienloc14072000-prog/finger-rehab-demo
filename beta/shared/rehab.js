import {exerciseProtocol,shiftedSetting} from './protocol.js';
import {signalPipeline} from './signal.js';
import {repetitionDetector} from './repetitions.js';

export const ENGINE_VERSION='finger-training-v1';
const clamp=x=>Math.min(1,Math.max(0,x));
const tolerance=(a,b)=>4*Number.EPSILON*Math.max(Math.abs(a),Math.abs(b));
const below=(a,b)=>a<=b+tolerance(a,b);
const inZone=(f,z)=>below(z.lowN,f)&&below(f,z.highN);
const finiteTime=t=>Number.isFinite(t)&&t>=0;
function trackingBounds(p,sign){
  const shift=sign*p.excursionN;
  let lowN=shiftedSetting(p.lowN,shift);
  // Exact decimal validation guarantees a strict inequality. Round inward if
  // the nearest binary64 value at the trough coincides with the onset.
  if(lowN===p.pressN){
    const bits=new DataView(new ArrayBuffer(8));
    bits.setFloat64(0,p.pressN);
    bits.setBigUint64(0,bits.getBigUint64(0)+1n);
    lowN=bits.getFloat64(0);
  }
  const highN=Math.max(lowN,shiftedSetting(p.highN,shift));
  return {targetN:Math.min(highN,Math.max(lowN,shiftedSetting(p.targetN,shift))),lowN,highN};
}
function trackingZone(p,fraction,bounds){
  const amplitude=Math.sin(2*Math.PI*fraction);
  const edge=bounds?.[amplitude<0?0:1] ?? trackingBounds(p,amplitude<0?-1:1);
  const w=Math.abs(amplitude);
  const mix=(a,b)=>w===1?b:Math.max(Math.min(a,b),Math.min(Math.max(a,b),a+(b-a)*w));
  return {targetN:mix(p.targetN,edge.targetN),lowN:mix(p.lowN,edge.lowN),highN:mix(p.highN,edge.highN)};
}

// A line between samples can miss a curved band even when both samples fit.
// Its margin to either band edge is extremal at an endpoint or at equal slopes.
function followsTracking(p,holdStart,left,right,bounds){
  const width=(right.tMs-left.tMs)/p.holdMs;
  if(width>.25+tolerance(right.tMs,left.tMs)/p.holdMs)return false;
  const start=(left.tMs-holdStart)/p.holdMs,end=Math.min(1,start+width);
  const delta=right.filteredN-left.filteredN;
  function fits(fraction){
    const force=left.filteredN+delta*clamp((fraction-start)/width);
    return inZone(force,trackingZone(p,fraction,bounds));
  }
  if(!fits(start)||!fits(end))return false;
  for(const [index,a,b] of [[1,0,.5],[0,.5,1]]){
    const from=Math.max(start,a),to=Math.min(end,b);
    if(from>=to)continue;
    if(!fits(from)||!fits(to))return false;
    for(const key of ['lowN','highN']){
      const amplitude=Math.abs(bounds[index][key]-p[key]);
      const slopeRatio=delta/width/(2*Math.PI)/amplitude;
      if(!(Math.abs(slopeRatio)<=1))continue;
      const angle=Math.acos(slopeRatio)/(2*Math.PI);
      for(const point of [angle,1-angle])if(point>from && point<to && !fits(point))return false;
    }
  }
  return true;
}
export function cueZone(p,state,tMs,bounds=null){
  if(p.mode==='tracking' && state.phase==='HOLD'){
    const fraction=clamp((tMs-state.attempt.holdStartMs)/p.holdMs);
    return trackingZone(p,fraction,bounds);
  }
  if(p.mode==='release' && state.phase==='RELEASE'){
    const fraction=clamp((tMs-state.attempt.releaseStartMs)/p.releaseMs);
    const target=p.targetN*(1-fraction);
    return {targetN:target,lowN:Math.max(0,target-(p.targetN-p.lowN)),highN:target+(p.highN-p.targetN)};
  }
  return {targetN:p.targetN,lowN:p.lowN,highN:p.highN};
}

export function rehabSession(settings,metadata,{startMs=0,calibration=null}={}){
  if(!finiteTime(startMs))throw new RangeError('Mốc bắt đầu không hợp lệ.');
  const p=exerciseProtocol(settings),detector=repetitionDetector(p);
  const filter={limitN:p.limitN,tauMs:p.tauMs};
  let pipe=signalPipeline(metadata,filter,calibration);
  const identity=pipe.meta,goal=p.repsPerSet*p.sets,reps=[],events=[];
  const tracking=p.mode==='tracking'?[trackingBounds(p,-1),trackingBounds(p,1)]:null;
  let epoch=0,status='running',reason=null,validCount=0,lastNow=startMs,epochStart=null,epochOffset=0;
  let lastFrame=null,lastReceipt=startMs,handshake=false,lowTimes=[],rest=null,releaseOk=true,releaseInterior=false;
  let current=null,lastRep=null,rawReleaseAt=null,rawReleaseStartN=null,trackingCovered=true;
  let resumedAt=null;
  function note(type,now,details={}){events.push({kind:type,atMs:now-startMs,epoch,...details});}
  function keep(rep){
    if(!rep)return;
    const row={...rep,epoch,set:Math.min(p.sets,1+Math.floor(validCount/p.repsPerSet))};
    if(row.valid && ['press','release'].includes(p.mode) &&
      (p.mode==='release'?(rawReleaseAt??row.endMs):row.endMs)>row.releaseStartMs+p.releaseMs+1000/identity.sampleHz){
      row.valid=false;row.reason='late-release';
    }
    if(row.valid && p.mode==='release' && (!releaseOk||!releaseInterior)){
      row.valid=false;row.reason='release-control';
    }
    if(p.mode==='tracking' && !trackingCovered && (row.valid || row.reason==='outside-zone')){
      row.valid=false;row.reason='tracking-coverage';
    }
    reps.push(Object.freeze(row));lastRep=row;
    if(row.valid)validCount++;
  }
  function end(cause,now,completed){
    if(status==='ended')return;
    keep(detector.stop(cause));status='ended';reason=cause;current=null;lastNow=now;
    note('end',now,{reason:cause,completed});
  }
  function pause(cause,now){
    if(status==='ended')return;
    if(status!=='paused')keep(detector.interrupt(cause));
    if(status!=='paused' || cause!==reason || handshake)note('pause',now,{reason:cause});
    status='paused';reason=cause;current=null;handshake=false;lowTimes=[];
    if(rest)rest.from=null;
    pipe.reset();
  }
  function time(now){
    if(status==='ended')return;
    if(!finiteTime(now)||now<lastNow)throw new RangeError('Đồng hồ phiên phải tăng.');
    lastNow=now;
    if(now>=startMs+p.timeLimitMs){
      const deadline=startMs+p.timeLimitMs;
      end('time-limit',deadline,status==='running' && deadline-lastReceipt<=pipe.stream.staleMs && !!lastFrame?.valid);
    }else if(status==='running' && now-lastReceipt>pipe.stream.staleMs)pause('stale',now);
    else if(status==='paused' && handshake && now-lastReceipt>pipe.stream.staleMs)pause('stale',now);
  }
  function snapshot(){
    const state=detector.state;
    return {status,reason,epoch,checkingSource:status==='paused' && handshake,validCount,attempts:reps.length+(state.attempt?1:0),goal,
      set:Math.min(p.sets,1+Math.floor(validCount/p.repsPerSet)),phase:status==='running'?(rest?'REST':state.phase):null,
      armed:state.armed,remainingMs:Math.max(0,p.timeLimitMs-(lastNow-startMs)),canResume:status==='paused'&&handshake&&lowTimes.length===2&&lastNow-lowTimes[0].acquired<=pipe.stream.staleMs,
      forceN:status==='running'?current?.filteredN??null:null,zone:current?.zone??null,
      inZone:status==='running' && !rest && !!current?.inZone,
      holdFraction:state.attempt?clamp(state.attempt.zoneMs/p.holdMs):0,
      resting:!!rest,completed:status==='ended' && events.at(-1)?.completed===true};
  }
  function push(sample,now,inputEpoch,{archived=false}={}){
    lastRep=null;
    if(inputEpoch!==epoch || status==='ended')return null;
    time(now);
    if(status==='ended' || (status==='paused' && !handshake))return null;
    const projected=finiteTime(sample?.tMs) && epochStart!==null?epochOffset+(sample.tMs-epochStart):null;
    const receiptElapsed=now-startMs;
    const archiveOnly=resumedAt!==null && projected!==null && (projected<=resumedAt ||
      (receiptElapsed===resumedAt && projected-receiptElapsed<=1000/identity.sampleHz));
    const raw=pipe.push(sample,now,{archiveOnly:archiveOnly||archived});
    if(!raw || raw.archived)return null;
    const frame={...raw,sourceMs:raw.tMs,epoch,zone:null,phase:null,inZone:false};
    if(finiteTime(raw.tMs)){
      if(epochStart===null)epochStart=raw.tMs;
      frame.tMs=epochOffset+(raw.tMs-epochStart);
    }
    if(frame.valid && (frame.tMs-receiptElapsed>1000/identity.sampleHz || receiptElapsed-frame.tMs>pipe.stream.staleMs)){
      frame.valid=false;frame.reason='clock';frame.filteredN=null;
    }
    if(frame.valid)frame.tMs=Math.min(frame.tMs,receiptElapsed);
    if(frame.valid && lastFrame?.epoch===epoch && frame.tMs<=lastFrame.tMs && status==='running'){
      frame.valid=false;frame.reason='clock';frame.filteredN=null;
    }
    lastReceipt=frame.valid?Math.min(now,startMs+frame.tMs):now;lastFrame=frame;
    if(!frame.valid || frame.gap){pause(frame.reason || 'gap',now);return Object.freeze(frame);}
    if(status==='paused'){
      const low=below(frame.unfilteredN,p.releaseN) && below(frame.filteredN,p.releaseN);
      if(!low || !frame.continuous)lowTimes=[];
      const acquired=startMs+frame.tMs,previous=lowTimes.at(-1);
      if(low && (!previous || (previous.receipt<now && previous.acquired<acquired)))
        lowTimes=[...lowTimes.slice(-1),{receipt:now,acquired}];
      return Object.freeze(frame);
    }
    resumedAt=null;
    const prior=detector.state;
    const zone=cueZone(p,prior,frame.tMs,tracking);
    frame.zone=Object.freeze(zone);frame.inZone=inZone(frame.filteredN,zone);
    if(rest){
      if(below(frame.filteredN,p.releaseN) && below(frame.unfilteredN,p.releaseN)){
        rest.from??=frame.tMs;
        if(frame.tMs>=rest.from+rest.duration)rest=null;
      }else rest.from=null;
      if(rest){frame.phase='REST';current=frame;return Object.freeze(frame);}
    }
    if(p.mode==='release' && prior.phase==='RELEASE'){
      const dt=frame.tMs-prior.attempt.releaseStartMs;
      if(dt>0 && dt<p.releaseMs && frame.unfilteredN>p.releaseN && frame.unfilteredN<rawReleaseStartN)releaseInterior=true;
      if(below(frame.unfilteredN,p.releaseN))rawReleaseAt??=frame.tMs;
      if(!inZone(frame.unfilteredN,zone))releaseOk=false;
    }
    const intervalCovered=!tracking || prior.phase!=='HOLD' || !current ||
      followsTracking(p,prior.attempt.holdStartMs,current,frame,tracking);
    if(!intervalCovered)trackingCovered=false;
    const rep=detector.observe(frame,p.mode==='release'&&prior.phase==='RELEASE'?p:zone,
      {intervalCovered,allowPointTarget:!!tracking});
    if(prior.phase==='HOLD' && detector.state.phase==='RELEASE')rawReleaseStartN=frame.unfilteredN;
    if(prior.phase==='REST' && detector.state.attempt){releaseOk=true;releaseInterior=false;rawReleaseAt=null;trackingCovered=true;}
    if(rep){
      keep(rep);
      if(validCount>=goal)end('dose',now,true);
      else{
        const setDone=lastRep.valid && validCount%p.repsPerSet===0;
        const duration=setDone?p.setRestMs:p.restMs;
        if(duration>0){rest={from:frame.tMs,duration};detector.interrupt('rest');}
      }
    }
    frame.phase=detector.state.phase;frame.attemptIndex=rep?.index ?? detector.state.attempt?.index ?? null;
    current=status==='running'?frame:null;
    return Object.freeze(frame);
  }
  return {protocol:p,version:ENGINE_VERSION,push,tick(now){time(now);return snapshot();},
    get state(){return snapshot();},get latestRep(){return lastRep;},
    get repetitions(){return reps.slice();},get events(){return events.map(e=>({...e}));},
    pause(now,cause='manual'){time(now);pause(cause==='upload-stale'?cause:'manual',now);},
    stop(now,cause='user-stop'){time(now);end(cause==='pain'?'pain':'user-stop',now,false);},
    beginEpoch(now,nextEpoch,nextMeta=identity){
      time(now);
      if(status!=='paused' || nextEpoch!==epoch+1 || nextMeta.source!==identity.source ||
        nextMeta.deviceId!==identity.deviceId || nextMeta.calibrationId!==identity.calibrationId ||
        nextMeta.sampleHz!==identity.sampleHz)throw new RangeError('Cần epoch kế tiếp và cùng cấu hình nguồn.');
      const next=signalPipeline(nextMeta,filter,calibration);
      if(JSON.stringify(next.meta.recorded)!==JSON.stringify(identity.recorded))
        throw new RangeError('Nguồn gốc của bản ghi phát lại đã thay đổi.');
      pipe=next;epoch=nextEpoch;epochStart=null;epochOffset=now-startMs;lastFrame=null;lastReceipt=now;handshake=true;lowTimes=[];resumedAt=null;
      note('epoch',now,{bootId:pipe.meta.bootId});return epoch;
    },
    confirm(now){
      time(now);
      if(!snapshot().canResume || pipe.stream.stale(now))return false;
      status='running';reason=null;handshake=false;current=null;
      resumedAt=now-startMs;
      detector.observe({...lastFrame,tMs:resumedAt},p);note('resume',now);return true;
    }
  };
}
