import { ADC_MIN, ADC_MAX } from './acquisition.js';

export const CALIBRATION_VERSION='linear-two-point-check-v1';

// Only account for arithmetic rounding in comparisons stated as inclusive.
function exceeds(value,limit,scale=Math.max(value,limit)) {
  return !Number.isFinite(value) || value-limit>8*Number.EPSILON*scale;
}

function describeWindow(readings) {
  if (!Array.isArray(readings) || readings.length<5 || readings.length>512 ||
      !Array.from(readings).every(x=>Number.isSafeInteger(x) && x>ADC_MIN && x<ADC_MAX)) {
    throw new RangeError('Mỗi lượt cần 5–512 số đếm nguyên, liên tiếp, chưa bão hòa.');
  }
  const sum=readings.reduce((total,x)=>total+x,0);
  return {
    sum,count:readings.length,mean:sum/readings.length,
    spread: Math.max(...readings)-Math.min(...readings)
  };
}

// Products are exact integers within the signed 24-bit and 512-reading input limits.
function differenceOfMeans(window,zero) {
  return (window.sum*zero.count-zero.sum*window.count)/(window.count*zero.count);
}

export function fitCalibration({zeroCounts,loadedCounts,checkCounts,referenceN,checkN,toleranceN}={}) {
  const zero=describeWindow(zeroCounts);
  const loaded=describeWindow(loadedCounts);
  const check=describeWindow(checkCounts);
  if (![referenceN,checkN,toleranceN].every(Number.isFinite) ||
      !(0<checkN && checkN<referenceN && 0<toleranceN && toleranceN<Math.min(checkN,referenceN-checkN))) {
    throw new RangeError('Cần hai tải chuẩn khác nhau bằng N và dung sai nhỏ hơn khoảng cách giữa các mốc.');
  }
  const span=differenceOfMeans(loaded,zero);
  const scaleNPerCount=referenceN/span;
  if (!Number.isFinite(scaleNPerCount) || scaleNPerCount===0 || exceeds(Math.abs(scaleNPerCount),toleranceN)) {
    throw new RangeError('Độ phân giải của hai mốc chưa đủ cho dung sai đã chọn.');
  }
  if (exceeds(Math.max(zero.spread,loaded.spread,check.spread)*Math.abs(scaleNPerCount),toleranceN)) {
    throw new RangeError('Tải chưa ổn định trong cửa sổ lấy mẫu.');
  }
  const measuredCheckN=differenceOfMeans(check,zero)*scaleNPerCount;
  const errorN=measuredCheckN-checkN;
  if (!Number.isFinite(errorN) || exceeds(Math.abs(errorN),toleranceN,Math.max(checkN,Math.abs(measuredCheckN),toleranceN)))
    throw new RangeError('Sai số ở tải kiểm tra vượt dung sai. Lặp lại hiệu chuẩn.');
  return Object.freeze({
    version:CALIBRATION_VERSION,unit:'N',zeroRaw:zero.mean,loadedRaw:loaded.mean,checkRaw:check.mean,
    referenceN,checkN,toleranceN,scaleNPerCount,direction:Math.sign(span),minN:0,maxN:referenceN,
    zeroSum:zero.sum,zeroCount:zero.count,measuredCheckN,errorN
  });
}

// Keep the signed estimate for diagnostics, including readings outside the calibrated interval.
export function calibratedReading(calibration,raw) {
  if (!calibration || calibration.version!==CALIBRATION_VERSION ||
      !Number.isFinite(calibration.scaleNPerCount) || calibration.scaleNPerCount===0 ||
      !Number.isFinite(calibration.zeroRaw) || !Number.isFinite(calibration.loadedRaw) ||
      !Number.isFinite(calibration.maxN) || calibration.maxN<=0)
    throw new RangeError('Thiếu hiệu chuẩn hợp lệ.');
  if (!Number.isSafeInteger(raw) || raw<ADC_MIN || raw>ADC_MAX)
    return {forceN:null,inRange:false,error:'invalid'};
  if (raw===ADC_MIN || raw===ADC_MAX) return {forceN:null,inRange:false,error:'saturation'};
  const {zeroRaw,loadedRaw,maxN}=calibration;
  if(raw===zeroRaw)return {forceN:0,inRange:true,error:null};
  if(raw===loadedRaw)return {forceN:maxN,inRange:true,error:null};
  const forceN=(raw*calibration.zeroCount-calibration.zeroSum)/calibration.zeroCount*calibration.scaleNPerCount;
  if (!Number.isFinite(forceN)) return {forceN:null,inRange:false,error:'invalid'};
  const inRange=raw>=Math.min(zeroRaw,loadedRaw) && raw<=Math.max(zeroRaw,loadedRaw);
  return {forceN,inRange,error:null};
}
