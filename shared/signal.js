import {createAcquisition} from './acquisition.js';
import {calibratedReading} from './calibration.js';

export const SIGNAL_VERSION='timestamp-ema-v1';
export function processingSettings({version=SIGNAL_VERSION,limitN,tauMs=35,slewWarningNPerS=null}={}) {
  if(version!==SIGNAL_VERSION)throw new RangeError('Phiên bản xử lý tín hiệu chưa hỗ trợ.');
  if(!Number.isFinite(limitN) || limitN<=0)throw new RangeError('Chọn giới hạn lực cho buổi.');
  if(!Number.isFinite(tauMs) || tauMs<0 || tauMs>150)throw new RangeError('Hằng số lọc cần nằm trong 0–150 ms.');
  if(slewWarningNPerS!==null && (!Number.isFinite(slewWarningNPerS)||slewWarningNPerS<=0))
    throw new RangeError('Ngưỡng cảnh báo độ dốc không hợp lệ.');
  return Object.freeze({version:SIGNAL_VERSION,limitN,tauMs,slewWarningNPerS});
}

// Construct a fresh pipeline for each source epoch. The recorder and live adapter use the same push().
export function signalPipeline(metadata,settings,physicalCalibration=null) {
  const stream=createAcquisition(metadata), meta=stream.meta;
  const config=processingSettings(settings);
  const origin=meta.source==='replay'?meta.recorded:meta;
  const physical=origin?.source==='esp32';
  const cal=physicalCalibration && Object.freeze({...physicalCalibration});
  if(physical && (cal?.verified!==true || cal.deviceId!==origin.deviceId || cal.id!==origin.calibrationId ||
    !Number.isSafeInteger(cal.zeroCount) || cal.zeroCount<5 || cal.zeroCount>512 || !Number.isSafeInteger(cal.zeroSum) ||
    !Number.isFinite(cal.toleranceN) || cal.toleranceN<=0 ||
    !(config.limitN<=cal.maxN)))throw new RangeError('Kiểm tra thiết bị, hiệu chuẩn và giới hạn buổi.');
  if(physical)calibratedReading(cal,Math.round(cal.zeroRaw));
  let previous=null;
  function reset(){previous=null;}
  return {meta,config,stream,reset,
    push(input,arrivalMs,{archiveOnly=false}={}) {
      let submitted=input, conversion=null;
      if(physical && input && typeof input==='object'){
        conversion=calibratedReading(cal,input.raw);
        submitted={...input,valid:input.valid===true && Number.isFinite(input.forceN),forceN:conversion.forceN};
      }
      const event=stream.push(submitted,arrivalMs);
      if(event.kind==='duplicate' || event.kind==='reordered')return null;
      const sample=event.sample;
      const frame={
        seq:sample?.seq ?? null,tMs:sample?.tMs ?? null,arrivalMs,
        raw:sample?.raw ?? null,unfilteredN:sample?.forceN ?? null,
        reportedN:Number.isFinite(input?.forceN)?input.forceN:null,filteredN:null,
        gap:!!event.gap,missing:event.missing||0,continuous:false,
        inCalibrationRange:conversion?.inRange ?? null,rapidChange:false,
        valid:false,reason:sample?.error ?? event.error ?? null
      };
      if(!sample?.valid){reset();return frame;}
      const n=sample.forceN;
      // Trip on the unfiltered reading before smoothing. Small negative tare noise remains observable.
      const upperRoundoff=physical?4*Number.EPSILON*Math.max(Math.abs(n),config.limitN):0;
      if(n-config.limitN>upperRoundoff)frame.reason='excess';
      else if(physical && !conversion.inRange &&
        -n-cal.toleranceN>4*Number.EPSILON*Math.max(Math.abs(n),cal.toleranceN))frame.reason='range';
      if(frame.reason){reset();return frame;}
      // Always check sensor validity and the unfiltered force limit first.
      // A safe archival sample advances acquisition without touching live EMA.
      if(archiveOnly && !event.gap)return {...frame,archived:true};
      if(frame.gap)reset();
      const dt=previous?sample.tMs-previous.tMs:0;
      const alpha=previous && config.tauMs>0 ? -Math.expm1(-dt/config.tauMs) : 1;
      frame.filteredN=previous ? (1-alpha)*previous.filteredN+alpha*n : n;
      frame.continuous=previous!==null;
      if(previous && config.slewWarningNPerS!==null){
        const allowedChange=config.slewWarningNPerS*dt/1000;
        const change=Math.abs(n-previous.unfilteredN);
        const roundoff=4*Number.EPSILON*Math.max(Math.abs(n),Math.abs(previous.unfilteredN),allowedChange);
        frame.rapidChange=change-allowedChange>roundoff;
      }
      frame.valid=true;
      previous={tMs:sample.tMs,filteredN:frame.filteredN,unfilteredN:n};
      return frame;
    }
  };
}
