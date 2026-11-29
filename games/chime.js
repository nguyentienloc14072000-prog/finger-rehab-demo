export function cycleChime(){
  let context=null,volume=null,enabled=false,lastCount=0;
  function mute(){
    enabled=false;
    if(volume){volume.gain.cancelScheduledValues(context.currentTime);volume.gain.setValueAtTime(0,context.currentTime);}
  }
  return {get enabled(){return enabled;},reset(){lastCount=0;},async toggle(){
    if(enabled){mute();return false;}
    context??=new AudioContext();
    if(!volume){volume=context.createGain();volume.connect(context.destination);}
    await context.resume();enabled=true;volume.gain.setValueAtTime(.11,context.currentTime);return true;
  },observe(reading){
    const count=reading?.validCount??0,increased=count>lastCount;lastCount=count;
    if(!enabled || !increased || reading.status==='paused' || reading.reason==='recording-error')return;
    for(const [frequency,delay] of [[523.25,0],[659.25,.12]]){
      const tone=context.createOscillator(),gain=context.createGain(),start=context.currentTime+delay;
      tone.type='sine';tone.frequency.value=frequency;gain.gain.setValueAtTime(.001,start);
      gain.gain.exponentialRampToValueAtTime(.33,start+.025);gain.gain.exponentialRampToValueAtTime(.001,start+.28);
      tone.connect(gain);gain.connect(volume);tone.start(start);tone.stop(start+.30);
      tone.onended=()=>{tone.disconnect();gain.disconnect();};
    }
  }};
}
