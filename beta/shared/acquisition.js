export const SOURCES=Object.freeze(['esp32','simulator','manual','replay']);
export const SENSOR_ERRORS=Object.freeze(['sensor','saturation','disconnect','invalid']);
export const ADC_MIN=-(2**23), ADC_MAX=2**23-1;
const shortId=value=>typeof value==='string' && value.trim().length>0 && value.length<=100;
const nonnegativeInteger=value=>Number.isSafeInteger(value)&&value>=0;
export function sourceMetadata(value) {
  if (!value || !SOURCES.includes(value.source) || !shortId(value.deviceId) || !shortId(value.bootId) ||
      !shortId(value.calibrationId) || value.unit!=='N' || !Number.isFinite(value.sampleHz) ||
      value.sampleHz<1 || value.sampleHz>200) throw new RangeError('Nguồn lực hoặc metadata không hợp lệ.');
  const meta={source:value.source,deviceId:value.deviceId,bootId:value.bootId,
    calibrationId:value.calibrationId,unit:'N',sampleHz:value.sampleHz};
  if(meta.source==='replay'){
    if(value.recorded?.source==='replay')throw new RangeError('Cần metadata của lần thu gốc.');
    meta.recorded=value.recorded==null?null:sourceMetadata(value.recorded);
    meta.calibrationId=meta.recorded?.calibrationId ?? 'unknown';
  }
  return Object.freeze(meta);
}
export function syntheticMetadata(source='simulator',sampleHz=20) {
  if (source==='esp32') throw new RangeError('Cần metadata của thiết bị.');
  return sourceMetadata({source,deviceId:'virtual-'+source,bootId:'synthetic',
    calibrationId:'virtual-1000-counts-per-N',unit:'N',sampleHz});
}
export function samplePoint(seq,tMs,forceN) {
  return {seq,tMs,raw:Math.round(forceN*1000),forceN,valid:true,error:null};
}
export function normalizeSample(sample) {
  if(!sample || !nonnegativeInteger(sample.seq) || !Number.isFinite(sample.tMs) || sample.tMs<0 || sample.tMs>Number.MAX_SAFE_INTEGER) {
    throw new RangeError('Mẫu thiếu sequence hoặc thời gian hợp lệ.');
  }
  const {seq,tMs,raw,forceN}=sample;
  const rawOk=Number.isSafeInteger(raw)&&raw>=ADC_MIN&&raw<=ADC_MAX;
  const clipped=rawOk&&(raw===ADC_MIN||raw===ADC_MAX);
  const finite=Number.isFinite(forceN);
  const usable=sample.valid===true && sample.error===null && rawOk && !clipped && finite;
  let error=null;
  if(!usable) error=clipped?'saturation':SENSOR_ERRORS.includes(sample.error)?sample.error:'invalid';
  return {seq,tMs,raw:rawOk?raw:null,forceN:finite?forceN:null,valid:usable,error};
}

// One instance per acquisition epoch. Reboots require a new confirmed source.
export function createAcquisition(metadata) {
  const meta=sourceMetadata(metadata);
  const staleMs=Math.max(250,3000/meta.sampleHz);
  let lastSeq=null,lastMs=null,lastArrival=null,lastValidArrival=null;
  const counters={accepted:0,duplicate:0,reordered:0,missing:0,invalid:0,discontinuities:0};
  return {
    meta,staleMs,
    get counts(){return {...counters};},
    stale(nowMs){return !Number.isFinite(nowMs)||lastValidArrival===null||nowMs<lastValidArrival||nowMs-lastValidArrival>staleMs;},
    push(input,arrivalMs){
      let sample;
      try {
        if(!Number.isFinite(arrivalMs)||arrivalMs<0) throw new RangeError();
        sample=normalizeSample(input);
      } catch {
        lastValidArrival=null;
        counters.invalid++;counters.discontinuities++;
        return {kind:'fault',sample:null,error:'invalid',gap:true,missing:0};
      }
      if(lastSeq!==null && sample.seq<=lastSeq) {
        const kind=sample.seq===lastSeq?'duplicate':'reordered';
        counters[kind]++;
        return {kind,sample:null};
      }
      const missing=lastSeq===null?0:sample.seq-lastSeq-1;
      const elapsed=lastMs===null?0:sample.tMs-lastMs;
      const clockFault=lastMs!==null && elapsed<=0;
      const receiptFault=lastArrival!==null && arrivalMs<lastArrival;
      const deliveryGap=lastArrival!==null && arrivalMs-lastArrival>staleMs;
      const gap=missing>0 || elapsed>staleMs || clockFault || receiptFault || deliveryGap;
      counters.missing+=missing;
      if(gap)counters.discontinuities++;
      lastSeq=sample.seq;
      if(!clockFault && !receiptFault) lastMs=sample.tMs;
      if(!receiptFault) lastArrival=arrivalMs;
      if(clockFault || receiptFault){sample.valid=false;sample.error ??= 'invalid';}
      if(sample.valid){counters.accepted++;lastValidArrival=arrivalMs;}
      else{counters.invalid++;lastValidArrival=null;}
      return {kind:sample.valid?'sample':'fault',sample,missing,gap,clockFault,receiptFault,deliveryGap};
    }
  };
}

// A producer emits timestamped readings through the same callback for live, manual and replay inputs.
export function connectInput(source,metadata,onReading,{clock=()=>performance.now()}={}) {
  const stream=createAcquisition(metadata);
  let active=true;
  const unsubscribe=source.subscribe(input=>{
    if(!active)return;
    const arrivalMs=clock();
    const event=stream.push(input,arrivalMs);
    if(event.sample || event.kind==='fault')onReading({...event,arrivalMs,meta:stream.meta});
  });
  return {stream,stop(){if(active){active=false;unsubscribe();}}};
}
