// The engine owns force validity, observed hold duration and completed cycles.
// The garden owns only its decorative clock and the shape of the current shoot.
export function gardenGrowth(protocol){
  let time=0;
  const goal=protocol.sets*protocol.repsPerSet;
  function step(seconds,reading=null,{reducedMotion=false}={}){
    if(!Number.isFinite(seconds) || seconds<0)throw new RangeError('Thời gian trong vườn phải hữu hạn và không âm.');
    const running=reading?.status==='running',preview=reading===null;
    if(!reducedMotion && (running || preview))time+=seconds;
    const blooms=Math.min(goal,reading?.validCount??0);
    const measured=running && Number.isFinite(reading.forceN);
    const eligible=measured && !reading.resting && reading.inZone;
    const watering=Boolean(eligible && reading.phase==='HOLD');
    const release=reading?.phase==='RELEASE' || (measured && reading.phase==='REST' &&
      !reading.armed && reading.forceN>protocol.releaseN);
    const holding=measured && !reading.resting && ['HOLD','RELEASE'].includes(reading.phase);
    const shoot=holding?Math.min(1,Math.max(0,reading.holdFraction)):0;
    const cue=preview?'preview':reading.status==='ended'?'ended':!running?'paused':!measured?'waiting':
      reading.resting?'rest':release?'release':watering?'hold':
      reading.forceN>(reading.zone?.highN??protocol.highN)?'decrease':'increase';
    // Water stays gentle throughout the assigned band. Pressing harder never
    // increases the reward or the number of flowers.
    return {time,blooms,shoot,goal,watering,cue,reducedMotion,
      growth:blooms/goal};
  }
  return {step};
}
