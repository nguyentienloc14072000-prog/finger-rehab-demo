export const REP_VERSION='press-hold-release-v1';

export function repetitionSettings(p) {
  const fields=['releaseN','pressN','lowN','targetN','highN','limitN','rampMs','holdMs'];
  if(!p || !fields.every(k=>Number.isFinite(p[k])) ||
    !(0<=p.releaseN && p.releaseN<p.pressN && p.pressN<p.lowN &&
      p.lowN<=p.targetN && p.targetN<=p.highN && p.lowN<p.highN && p.highN<=p.limitN &&
      p.rampMs>0 && p.holdMs>0))throw new RangeError('Kiểm tra ngưỡng thả, mở lần, vùng mục tiêu và thời gian.');
  return Object.freeze(Object.fromEntries(fields.map(k=>[k,p[k]])));
}

function inside(n,zone){
  return !above(zone.lowN,n) && !above(n,zone.highN);
}
function above(a,b) {
  return a-b>4*Number.EPSILON*Math.max(Math.abs(a),Math.abs(b));
}
function reached(now,start,duration){
  const due=start+duration;
  return due>start ? now>=due : now-start>=duration;
}

export function repetitionDetector(settings) {
  const config=repetitionSettings(settings);
  let phase='REST',armed=false,restSince=null,latest=null,attempt=null,index=0,outsideHoldMs=0;
  let holdReached=false,missedZone=false;
  function finish(reason,endMs,valid=false){
    if(!attempt)return null;
    const holdEndMs=attempt.holdEndMs ?? (attempt.holdStartMs!==null?endMs:null);
    const result={...attempt,holdEndMs,endMs,reason,valid};
    attempt=null;phase='REST';armed=false;restSince=null;
    return result;
  }
  function interrupt(reason='interrupted'){
    const completed=finish(reason==='complete'?'interrupted':reason,latest?.tMs ?? null);
    latest=null;phase='REST';armed=false;restSince=null;
    return completed;
  }
  function observe(frame,zone=config,{intervalCovered=true,allowPointTarget=false}={}){
    if(!frame)return null; // A discarded duplicate or reordered reading.
    const {tMs,filteredN:n}=frame;
    if(!frame.valid || !Number.isFinite(n) || !Number.isFinite(tMs) || tMs<0)
      return interrupt(frame.reason || 'invalid');
    if(!Number.isFinite(zone?.lowN) || !Number.isFinite(zone?.highN) ||
      zone.lowN<=config.pressN || zone.lowN>zone.highN || (zone.lowN===zone.highN && !allowPointTarget) || zone.highN>config.limitN)
      return interrupt(frame.gap || !frame.continuous?'gap':'invalid-zone');
    if(latest && tMs<=latest.tMs)return interrupt('clock');
    const discontinuity=frame.gap || !frame.continuous;
    const interrupted=discontinuity?interrupt('gap'):null;
    const inZone=inside(n,zone);
    const released=!above(n,config.releaseN);
    if(!attempt){
      if(released){armed=true;restSince??=tMs;}
      if(released || !armed || above(config.pressN,n)){
        latest={tMs,inZone};return interrupted;
      }
      attempt={index:++index,startMs:tMs,restMs:restSince===null?null:tMs-restSince,
        holdStartMs:null,holdEndMs:null,releaseStartMs:null,zoneMs:0,observedHoldMs:0,enteredZone:false};
      phase='PRESS';armed=false;restSince=null;outsideHoldMs=0;holdReached=false;missedZone=false;
    }
    if(inZone)attempt.enteredZone=true;
    if(phase==='PRESS' && !released && (inZone || reached(tMs,attempt.startMs,config.rampMs))){
      phase='HOLD';attempt.holdStartMs=tMs;
    }
    if(phase==='HOLD'){
      const elapsed=tMs-attempt.holdStartMs;
      const reachedDeadline=reached(tMs,attempt.holdStartMs,config.holdMs);
      const observed=reachedDeadline?config.holdMs:Math.min(config.holdMs,elapsed);
      const dt=observed-attempt.observedHoldMs;
      if(!latest?.inZone || !inZone || !intervalCovered){
        outsideHoldMs+=dt;
        if(latest && latest.tMs<attempt.holdStartMs+config.holdMs && tMs>attempt.holdStartMs)missedZone=true;
      }
      attempt.observedHoldMs=observed;
      attempt.zoneMs=Math.max(0,observed-outsideHoldMs);
      if(reachedDeadline || released){
        holdReached=reachedDeadline;
        attempt.holdEndMs=Math.min(tMs,attempt.holdStartMs+observed);
        phase='RELEASE';attempt.releaseStartMs=tMs;
      }
    }
    let completed=interrupted;
    if(released){
      let reason='complete';
      if(!attempt.enteredZone)reason='outside-zone';
      else if(!holdReached)reason='short-hold';
      else if(missedZone)reason='outside-zone';
      completed=finish(reason,tMs,reason==='complete');
      armed=true;restSince=tMs;
    }
    latest={tMs,inZone};
    return completed;
  }
  return {config,observe,interrupt,
    get state(){return {phase,armed,attempt:attempt && {...attempt},attempts:index};},
    stop(reason){
      return interrupt(reason ?? (phase==='RELEASE'?'unreleased':'incomplete'));
    }
  };
}
