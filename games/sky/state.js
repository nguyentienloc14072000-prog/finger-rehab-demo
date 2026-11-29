const REST_HEIGHT=2.2;
const HEIGHT_SPAN=14;
const HORIZONTAL_SPEED=1.8;
const RESPONSE_SECONDS=.14;
const PERIOD_MS=6000, CROSSING_MS=4000;

// Both the USB bridge and browser run on this laptop. Use the host's epoch
// milliseconds for acquisition, keyboard controls and the crossing schedule.
export function birdCourse(threshold){
  let current=null,pending=[],source=null,expires=-Infinity,paused=false;
  let passed=0,hits=0;
  function close(time){
    if(current)current.end=Math.min(time,expires);
    current=null;
  }
  function open(time){
    if(paused || current || time>expires)return;
    current={start:time,end:Infinity,next:time+CROSSING_MS,last:null};
    pending.push(current);
  }
  function pause(time){close(time);paused=true;}
  function resume(time){paused=false;open(time);}
  function packet(p,zero,received){
    const last=p.samples.at(-1);
    const same=source && source.epoch===p.epoch && (!zero || source.zero.last===zero.last);
    if(!same){pending=[];current=null;source=null;}
    if(received>expires || !zero || p.status!=='receiving')close(received);
    if(same){
      // A snapshot stamped after a crossing includes all host samples up to
      // that instant, also when delivery, rendering or the pause UI ran late.
      for(const run of pending){
        const through=Math.min(p.now,run.end);
        while(run.next<=through){
          const sample=p.samples.findLast(s=>s.ms<=run.next);
          const fresh=sample?.valid && run.next-sample.ms<=p.staleMs;
          const outcome=!fresh?'unknown':sample.raw-source.zero.raw>=threshold?'passed':'hit';
          if(outcome==='passed')passed++;
          if(outcome==='hit')hits++;
          run.last={crossing:run.next,outcome,received};
          run.next+=PERIOD_MS;
        }
      }
      pending=pending.filter(run=>run.end===Infinity || run.next<=run.end);
    }
    expires=p.status==='receiving' && zero && last?.valid?last.ms+p.staleMs:-Infinity;
    if(zero)source={epoch:p.epoch,zero};
    open(received);
  }
  function frame(time){
    const active=!!current && time<=expires;
    let elapsed=0,outcome=null,checking=false;
    if(active){
      const age=Math.max(0,time-current.start),phase=age%PERIOD_MS;
      elapsed=phase/1000;
      if(phase>=CROSSING_MS){
        const crossing=time-phase+CROSSING_MS,decision=current.last;
        if(decision?.crossing===crossing){
          outcome=decision.outcome;
          elapsed=(CROSSING_MS+Math.min(phase-CROSSING_MS,Math.max(0,time-decision.received)))/1000;
        }else{checking=true;elapsed=CROSSING_MS/1000;}
      }
    }
    return {active,elapsed,untilCrossing:CROSSING_MS/1000-elapsed,outcome,checking,passed,hits};
  }
  return {packet,pause,resume,frame};
}

// Half the available height corresponds to the individual target. Dividing by
// the larger operand keeps the normalized force finite for small or large N.
export function flightHeight(forceN,protocol){
  if(!Number.isFinite(forceN) || forceN<=0)return REST_HEIGHT;
  const force=Math.min(forceN,protocol.limitN),target=protocol.targetN;
  const fraction=force>=target?1/(1+target/force):(force/target)/(1+force/target);
  return REST_HEIGHT+HEIGHT_SPAN*fraction;
}

export function skyFlight(protocol){
  let distance=0,height=REST_HEIGHT,verticalSpeed=0,windSeconds=0;
  let cycles=0,celebration=0,tilt=0,zone=protocol,forwardOffset=0;
  function step(seconds,reading=null,{reducedMotion=false,travelInput}={}){
    if(!Number.isFinite(seconds) || seconds<0)throw new RangeError('Bước thời gian bay phải hữu hạn và không âm.');
    const dt=seconds;
    const active=reading===null || reading.status==='running';
    const validForce=Number.isFinite(reading?.forceN);
    const resting=reading?.resting===true;
    const demand=active && validForce && !resting?flightHeight(reading.forceN,protocol):REST_HEIGHT;
    if(active){
      zone=reading?.zone??protocol;
      // In USB play, pressure drives travel. The camera catches up smoothly
      // while the balloon holds its ground position after release.
      const speed=travelInput===undefined?HORIZONTAL_SPEED:6*Math.min(1,Math.max(0,travelInput));
      distance+=speed*dt;
      const lead=travelInput===undefined || reducedMotion?0:speed*.5;
      forwardOffset+=(lead-forwardOffset)*-Math.expm1(-dt/.5);
      windSeconds+=dt;
      // Exact first-order response for a constant input over the render step.
      height+=(demand-height)*-Math.expm1(-dt/RESPONSE_SECONDS);
      verticalSpeed=(demand-height)/RESPONSE_SECONDS;
      tilt=reducedMotion?0:.075*Math.tanh(verticalSpeed/6);
    }else{verticalSpeed=0;}
    const count=reading?.validCount??0;
    if(reading?.settled && count<cycles){cycles=count;celebration=0;}
    else if(count>cycles){cycles=count;celebration=1;}
    else if(active || reading?.status==='ended')celebration=Math.max(0,celebration-dt/.9);
    const cue=!reading?'preview':reading.status==='ended'?'ended':!active?'paused':
      !validForce?'waiting':resting?'rest':reading.phase==='RELEASE' ||
      (reading.phase==='REST' && reading.armed!==true && reading.forceN>protocol.releaseN)?'release':
      reading.inZone?'hold':reading.forceN<zone.lowN?'increase':'decrease';
    return {distance,height,verticalSpeed,tilt,windSeconds,cycles,celebration,cue,
      forwardOffset:reducedMotion?0:forwardOffset,
      targetHeight:flightHeight(zone.targetN,protocol),lowHeight:flightHeight(zone.lowN,protocol),
      highHeight:flightHeight(zone.highN,protocol),inZone:active && reading?.inZone===true && !resting};
  }
  return {step};
}
