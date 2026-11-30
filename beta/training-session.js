import {rehabSession} from '/finger-rehab-demo/beta/shared/rehab.js';
import {manualSource,simulator} from '/finger-rehab-demo/beta/shared/inputs.js';
import {browserRecorder} from './session-recorder.js';

// The generator needs a measurable release and a rest sample even when the
// prescribed interval is zero. Only the generated waveform is padded.
export function browserInput(protocol,kind,hz,scenario='normal',timing){
  if(kind==='manual')return manualSource(protocol.limitN,hz,timing);
  if(kind!=='simulator')throw new RangeError('Nguồn tín hiệu chưa kết nối.');
  const period=1000/hz;
  return simulator({...protocol,restMs:Math.max(800,protocol.restMs+3*period,protocol.setRestMs+3*period),
    rampMs:Math.max(period,protocol.rampMs),holdMs:Math.max(period,protocol.holdMs)+period,
    releaseMs:Math.max(period,protocol.releaseMs)},scenario,hz,timing);
}

export function trainingSession(session,input,{onFrame=()=>{},onState=()=>{}}={},recorder=browserRecorder(session)){
  const engine=rehabSession(session.protocol,session.metadata,{calibration:session.calibration});

  let outcome=null,closing=false,off=null,timer;
  function publish(){
    const state=engine.state;
    outcome=engine.latestRep??outcome;
    onState({...state,outcome},recorder.state,state.checkingSource);
  }
  function cleanup(){clearInterval(timer);off?.();off=null;input.release?.();}
  function end(reason,ms){
    if(closing)return;
    closing=true;cleanup();recorder.finish(reason,ms,engine.state);publish();
  }
  function update(ms){
    const state=engine.tick(ms);
    if(state.status==='ended'){end(state.reason,ms);return;}
    if(recorder.state.transportStale && state.status==='running'){
      recorder.control('pause',ms);engine.pause(ms,'upload-stale');input.release?.();
    }
    publish();
  }
  function subscribe(){
    off=input.subscribe(point=>{
      if(closing)return;
      const ms=recorder.elapsed(),epoch=engine.state.epoch;
      if(!recorder.sample(point,epoch,ms))return;
      const frame=engine.push(point,ms,epoch);
      if(frame)onFrame(frame);
      if(frame && (!frame.valid || frame.gap)){input.release?.();}
      update(ms);
    });
  }
  subscribe();publish();timer=setInterval(()=>{if(!closing)update(recorder.elapsed());},100);
  recorder.finished.then(cleanup,cleanup);
  return {get state(){return engine.state;},finished:recorder.finished,
    demand(n){if(!closing && engine.state.status==='running')input.setForce?.(n);},
    release(){input.release?.();},
    pause(){
      if(closing || engine.state.status!=='running')return;
      const ms=recorder.elapsed();input.release?.();recorder.control('pause',ms);engine.pause(ms);update(ms);
    },
    check(){
      if(closing || engine.state.status!=='paused' || recorder.state.transportStale)return;
      const ms=recorder.elapsed(),epoch=engine.state.epoch+1;
      off?.();input.release?.();engine.beginEpoch(ms,epoch,input.meta);
      recorder.control('epoch',ms,{epoch,bootId:input.meta.bootId});subscribe();
    },
    confirm(){
      const ms=recorder.elapsed();
      if(closing || recorder.state.transportStale || !engine.confirm(ms))return;
      recorder.control('resume',ms);publish();
    },
    stop(reason='user-stop'){
      if(closing)return;
      const ms=recorder.elapsed();engine.stop(ms,reason);end(engine.state.reason,ms);
    }
  };
}

export function bindPress(button,press,release){
  button.addEventListener('pointerdown',event=>{
    if(event.button!==0)return;
    button.setPointerCapture(event.pointerId);press();
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture','blur'])button.addEventListener(event,release);
  button.addEventListener('keydown',event=>{
    if([' ','Enter'].includes(event.key)){event.preventDefault();press();}
  });
  button.addEventListener('keyup',event=>{
    if([' ','Enter'].includes(event.key)){event.preventDefault();release();}
  });
  window.addEventListener('blur',release);
}
