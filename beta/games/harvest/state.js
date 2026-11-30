const TRANSFER_MS=760;
const clamp=x=>Math.max(0,Math.min(1,x));
export const basketCapacity=15;
export function basketNumber(credited){return Math.max(1,Math.ceil(credited/basketCapacity));}

export function harvestOrchard(protocol,{clock=()=>performance.now()}={}){
  const goal=protocol.sets*protocol.repsPerSet;
  let count=0,transferMs=TRANSFER_MS,previous=clock(),status='preview',time=0;
  function observe(reading){
    const now=clock();
    if(status==='running' || status==='ended')transferMs=Math.min(TRANSFER_MS,transferMs+Math.max(0,now-previous));
    previous=now;status=reading?.status??'preview';
    const credit=Math.min(goal,reading?.validCount??0);
    if(credit>count)transferMs=0;
    if(credit<count)transferMs=TRANSFER_MS;
    count=credit;
  }
  function step(seconds,reading=null,{reducedMotion=false}={}){
    if(!Number.isFinite(seconds) || seconds<0)throw new RangeError('Thời gian trong vườn quả phải hữu hạn và không âm.');
    observe(reading);
    const preview=reading===null,running=status==='running',measured=running && Number.isFinite(reading.forceN);
    if(!reducedMotion && (preview || running))time+=seconds;
    const holding=measured && !reading.resting && reading.phase==='HOLD' && reading.inZone;
    const release=measured && !reading.resting && reading.phase==='RELEASE';
    const ready=release && reading.holdFraction>=1;
    const grip=holding?.40+.60*clamp(reading.holdFraction):ready?1:0;
    const unarmed=measured && reading.phase==='REST' && !reading.armed && reading.forceN>protocol.releaseN;
    const low=reading?.zone?.lowN??protocol.lowN??protocol.highN;
    const reach=measured && !reading.resting && !unarmed?
      (ready || holding?1:clamp(reading.forceN/(low||1))):0;
    const cue=preview?'preview':status==='ended'?'ended':!running?'paused':!measured?'waiting':reading.resting?'rest':
      release||unarmed?'release':holding?'hold':reading.forceN>(reading.zone?.highN??protocol.highN)?'decrease':'increase';
    if(reducedMotion)transferMs=TRANSFER_MS;
    const transfer=transferMs/TRANSFER_MS;
    const carrying=count>0 && transfer<1;
    const resting=Boolean(reading?.resting),ended=status==='ended';
    return {time,cue,count,goal,grip,reach,ready,transfer,carrying,basket:count-Number(carrying),reducedMotion,
      resting,ended,paused:status==='paused',markTarget:!carrying && !resting && !ended && count<goal,
      phase:carrying?'placing':ended?'finished':resting?'rest':ready?'release':holding?'grasp':'reach'};
  }
  return {observe,step};
}
