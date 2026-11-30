import { ADC_MAX, normalizeSample, samplePoint, sourceMetadata, syntheticMetadata } from './acquisition.js';

export const scenarios=Object.freeze({
  normal:'Ấn – giữ – thả',unstable:'Giữ không ổn định',noise:'Nhiễu tín hiệu',drift:'Trôi điểm không',
  decline:'Lực giảm theo lần',overshoot:'Vượt vùng mục tiêu',partial:'Chưa thả hết',
  missing:'Mất mẫu',duplicate:'Trùng mẫu',saturation:'Bão hòa',excess:'Vượt giới hạn',
  disconnect:'Mất và khôi phục kết nối'
});
export const exampleWave=Object.freeze({targetN:5,limitN:12,rampMs:750,holdMs:1000,releaseMs:650,restMs:900});
function checkedWave(plan) {
  if(!plan || !['targetN','limitN','rampMs','holdMs','releaseMs','restMs'].every(k=>Number.isFinite(plan[k])&&plan[k]>0) ||
    plan.limitN<plan.targetN)throw new RangeError('Thông số chu kỳ mô phỏng không hợp lệ.');
  return {...plan};
}
function firstSample(timeMs,period){
  const ratio=timeMs/period;
  const nearest=Math.round(ratio);
  const roundingError=4*Number.EPSILON*Math.max(1,Math.abs(ratio));
  return Math.abs(ratio-nearest)<=roundingError?nearest:Math.ceil(ratio);
}
function makeWave(plan,scenario,hz) {
  const {targetN,limitN,rampMs,holdMs,releaseMs,restMs}=checkedWave(plan);
  if(!Object.hasOwn(scenarios,scenario))throw new RangeError('Kịch bản mô phỏng chưa hỗ trợ.');
  const dt=1000/hz, duration=restMs+rampMs+holdMs+releaseMs;
  if(!Number.isFinite(duration) || Math.min(restMs,rampMs,holdMs,releaseMs)<dt)
    throw new RangeError('Mỗi pha mô phỏng phải dài ít nhất một chu kỳ lấy mẫu.');
  const holdSamples=Math.floor(holdMs/dt);
  const lowCounts=Math.round(targetN*.8*1000), highCounts=Math.round(targetN*1.2*1000);
  if(scenario==='unstable' && (holdSamples<2 || lowCounts===highCounts || highCounts>=ADC_MAX))
    throw new RangeError('Pha giữ dao động cần ít nhất hai mẫu phân biệt được ở độ phân giải mô phỏng.');
  // A discrete triangle reaches both endpoints during even the shortest accepted hold.
  const halfWave=Math.max(1,Math.min(Math.floor(holdSamples/2),Math.round(hz*.2)));
  return (seq,previousSeq=seq-1,observedMs=null,previousMs=null)=>{
    const t=observedMs??seq*dt;
    let rep=Math.floor(t/duration);
    if(observedMs===null && seq>=firstSample((rep+1)*duration,dt))rep++;
    const phase=t-rep*duration;
    const x=phase-restMs;
    const amplitude = scenario==='decline'?targetN*Math.max(.5,1-.05*rep):targetN;
    let f=0;
    if(x>=0 && x<rampMs) f=amplitude*x/rampMs;
    else if(x>=rampMs && x<rampMs+holdMs) f=amplitude;
    else if(x>=rampMs+holdMs) f=amplitude*(1-(x-rampMs-holdMs)/releaseMs);
    const holdStart=rep*duration+restMs+rampMs;
    const firstHoldSeq=firstSample(holdStart,dt);
    const holding=observedMs===null?seq>=firstHoldSeq && seq<firstSample(holdStart+holdMs,dt):t>=holdStart && t<holdStart+holdMs;
    if(scenario==='unstable' && holding){
      const position=(observedMs===null?seq-firstHoldSeq:Math.floor((t-holdStart)/dt))%(2*halfWave);
      const triangle=1-Math.abs(position/halfWave-1);
      f=targetN*(.8+.4*triangle);
    }
    if(scenario==='noise')f+=.08*targetN*Math.sin(seq*1.71)*Math.cos(seq*.37);
    if(scenario==='drift')f+=Math.min(targetN*.2,t*.00002*targetN);
    if(scenario==='overshoot' && holding)f+=targetN*.45*Math.exp(-(x-rampMs)/240);
    if(scenario==='partial' && (rep>0 || x>rampMs))f=Math.max(targetN*.38,f);
    if(scenario==='excess' && holding)f=limitN+Math.max(.2,targetN*.1);
    const point=samplePoint(seq,t,f);
    if(scenario==='disconnect' && rep===1) {
      if((previousMs??previousSeq*dt)<duration)return [{...point,raw:null,forceN:null,valid:false,error:'disconnect'}];
      return [];
    }
    if(scenario==='saturation' && holding)return [{...point,raw:ADC_MAX,forceN:null,valid:false,error:'saturation'}];
    if(scenario==='missing' && seq%17===8)return [];
    if(scenario==='duplicate' && seq%17===8)return [point,{...point}];
    return [point];
  };
}

// The index follows elapsed time, so a sleeping tab emits a gap instead of a burst of old input.
function sampledSource(meta,read,{clock=()=>performance.now(),schedule=setInterval,cancel=clearInterval,measured=false}={}) {
  const period=1000/meta.sampleHz;
  return {meta,subscribe(emit){
    const start=clock();
    let last=-1,lastTime=null,stopped=false;
    const tick=()=>{
      if(stopped)return;
      const now=Math.max(0,clock()-start);
      // In the game worker, time-stamp the actual observation. A 115 ms
      // interval at nominal 10 Hz is one late observation, not a lost packet.
      // Skipping a whole additional period still advances the sequence.
      if(measured && lastTime!==null && now-lastTime<period)return;
      const seq=measured?(lastTime===null?0:last+Math.floor((now-lastTime)/period)):Math.floor(now/period);
      if(seq<=last)return;
      const previous=last,previousMs=lastTime;
      last=seq;lastTime=now;
      for(const point of read(seq,previous,measured?now:null,measured?previousMs:null))emit(point);
    };
    const timer=schedule(tick,Math.max(4,period/(measured?6:2)));
    tick();
    return ()=>{stopped=true;cancel(timer);};
  }};
}
export function simulator(plan=exampleWave,scenario='normal',hz=20,timing) {
  const meta=syntheticMetadata('simulator',hz);
  const at=makeWave(plan,scenario,hz);
  return {...sampledSource(meta,at,timing),at};
}
export function manualSource(limitN,hz=20,timing) {
  if(!Number.isFinite(limitN)||limitN<=0)throw new RangeError('Giới hạn không hợp lệ.');
  const meta=syntheticMetadata('manual',hz);
  let demand=0;
  return {...sampledSource(meta,(seq,previous,observedMs)=>[samplePoint(seq,observedMs??seq*1000/hz,demand)],timing),
    setForce(n){if(!Number.isFinite(n)||n<0||n>limitN*1.5)throw new RangeError('Lực điều khiển ngoài phạm vi.');demand=n;},
    release(){demand=0;}
  };
}
export function replaySource(input,recordingOrRate=20,{clock=()=>performance.now(),schedule=setTimeout,cancel=clearTimeout}={}) {
  if(!Array.isArray(input)||!input.length)throw new RangeError('Chưa có dữ liệu phát lại.');
  const points=input.map(normalizeSample);
  if(points.some((p,i)=>i && p.tMs<points[i-1].tMs))throw new RangeError('Cần chọn một đoạn có thời gian liên tục.');
  const recorded=typeof recordingOrRate==='number'?null:sourceMetadata(recordingOrRate);
  const hz=recorded?.sampleHz ?? recordingOrRate;
  const meta=sourceMetadata({...syntheticMetadata('replay',hz),recorded});
  const first=points[0].tMs;
  return {meta,subscribe(emit){
    let index=0,stopped=false,timer;
    const start=clock();
    function tick(){
      if(stopped)return;
      const elapsed=clock()-start;
      // Coalesce delayed delivery. Equal timestamps can represent an intentional duplicate.
      const cutoff=elapsed-Math.max(250,3000/hz);
      while(index<points.length && points[index].tMs-first<cutoff)index++;
      if(index===points.length)return;
      if(points[index].tMs-first<=elapsed){
        let lastDue=index;
        while(lastDue+1<points.length && points[lastDue+1].tMs-first<=elapsed)lastDue++;
        const latest=points[lastDue].tMs;
        while(points[index].tMs<latest)index++;
        while(index<=lastDue && !stopped){
          const point=points[index++];
          emit({...point,tMs:latest-first});
        }
      }
      if(index<points.length && !stopped)timer=schedule(tick,Math.max(0,start+points[index].tMs-first-clock()));
    }
    tick();
    return ()=>{stopped=true;cancel(timer);};
  }};
}
