export function bindSound(button,chime,onError){
  button.hidden=false;
  const volume=document.createElement('label'),slider=document.createElement('input');
  slider.type='range';slider.min='0';slider.max='100';slider.step='5';slider.value='40';
  slider.setAttribute('aria-label','Âm lượng trò chơi');
  volume.className='sound-level';volume.hidden=true;volume.append('Âm lượng',slider);
  button.after(volume);
  slider.oninput=()=>chime.setVolume(Number(slider.value)/100);
  button.onclick=async()=>{
    button.disabled=true;
    try{
      const enabled=await chime.toggle();
      button.setAttribute('aria-pressed',String(enabled));
      button.textContent=enabled?'Âm thanh bật':'Âm thanh tắt';
      volume.hidden=!enabled;
    }catch{onError('Trình duyệt chưa phát được âm thanh.');}
    finally{button.disabled=false;}
  };
}

export function cycleChime(){
  let context=null,volume=null,enabled=false,lastCount=0,loudness=.4;
  function applyVolume(){
    if(volume && enabled)volume.gain.setTargetAtTime(.175*loudness,context.currentTime,.015);
  }
  function mute(){
    enabled=false;
    if(volume){volume.gain.cancelScheduledValues(context.currentTime);volume.gain.setValueAtTime(0,context.currentTime);}
  }
  return {get enabled(){return enabled;},setVolume(value){
    if(!Number.isFinite(value))return;
    loudness=Math.min(1,Math.max(0,value));applyVolume();
  },reset(){lastCount=0;},async toggle(){
    if(enabled){mute();return false;}
    context??=new AudioContext();
    if(!volume){volume=context.createGain();volume.connect(context.destination);}
    await context.resume();volume.gain.setValueAtTime(0,context.currentTime);enabled=true;applyVolume();return true;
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
