import {repetitionSettings} from './repetitions.js';
import {processingSettings} from './signal.js';

export const PROTOCOL_VERSION='finger-press-v1';
export const modes=Object.freeze({press:'Ấn và thả',sustain:'Duy trì lực',tracking:'Bám lực thay đổi',release:'Thả có kiểm soát'});
const milliseconds=(x,min=1)=>Number.isSafeInteger(x) && x>=min && x<=86400000;
const label=(text,limit)=>typeof text==='string' && text.trim().length>0 && text.trim().length<=limit;
// Plans store decimal Newton settings. Align the finite JSON decimals once at validation.
function alignedDecimals(values){
  const terms=values.map(value=>{
    const [mantissa,power='0']=String(value).toLowerCase().split('e');
    const [whole,fraction='']=mantissa.split('.');
    return {digits:BigInt(whole+fraction),power:Number(power)-fraction.length};
  });
  const least=Math.min(...terms.map(t=>t.power));
  return {least,integers:terms.map(t=>t.digits*10n**BigInt(t.power-least))};
}
function compareSum(a,b,limit){
  const {integers:[x,y,z]}=alignedDecimals([a,b,limit]);
  return x+y-z;
}
export function shiftedSetting(n,shift){
  const {least,integers:[a,b]}=alignedDecimals([n,shift]);
  return Number(String(a+b)+'e'+least);
}
function trackingFits(p,excursion){
  return compareSum(p.pressN,excursion,p.lowN)<0n && compareSum(p.highN,excursion,p.limitN)<=0n;
}

export function exerciseProtocol(value){
  if(!value || (value.version!==undefined && value.version!==PROTOCOL_VERSION) ||
    typeof value.mode!=='string' || !Object.hasOwn(modes,value.mode))
    throw new RangeError('Chọn chế độ tập và phiên bản giao thức hợp lệ.');
  if(!label(value.name,100) || !label(value.posture,350))throw new RangeError('Cần tên kế hoạch và mô tả tư thế.');
  const cycle=repetitionSettings(value),filter=processingSettings({limitN:cycle.limitN,tauMs:value.tauMs});
  const setRestMs=value.setRestMs ?? value.restMs;
  if(!milliseconds(cycle.rampMs)||!milliseconds(cycle.holdMs)||!milliseconds(value.releaseMs)||
    !milliseconds(value.restMs,0)||!milliseconds(setRestMs,0)||!milliseconds(value.timeLimitMs))
    throw new RangeError('Thời gian cần là số mili giây nguyên trong phạm vi của một ngày.');
  if(value.timeLimitMs<cycle.rampMs+cycle.holdMs+value.releaseMs)
    throw new RangeError('Hạn buổi ngắn hơn một chu kỳ ấn, giữ và thả theo kế hoạch.');
  if(![value.repsPerSet,value.sets].every(x=>Number.isSafeInteger(x)&&x>0) ||
    value.repsPerSet*value.sets>10000)throw new RangeError('Số lần và số hiệp phải dương, tối đa 10.000 lần mỗi buổi.');
  const excursionN=value.excursionN ?? 0;
  if(!Number.isFinite(excursionN) || (value.mode==='tracking' ?
    !(excursionN>0 && trackingFits(cycle,excursionN)) : excursionN!==0))
    throw new RangeError('Biên độ bám lực phải giữ toàn bộ dải bên trong ngưỡng đã chọn.');
  return Object.freeze({...cycle,version:PROTOCOL_VERSION,mode:value.mode,name:value.name.trim(),posture:value.posture.trim(),
    releaseMs:value.releaseMs,restMs:value.restMs,setRestMs,timeLimitMs:value.timeLimitMs,
    repsPerSet:value.repsPerSet,sets:value.sets,excursionN,tauMs:filter.tauMs});
}

export const exampleProtocol=exerciseProtocol({mode:'sustain',name:'Giữ lực trong dải · Ví dụ',posture:'Bàn tay tựa trên mặt bàn, một ngón đặt lên nút.',
  releaseN:.25,pressN:.75,lowN:4,targetN:5,highN:6,limitN:12,rampMs:750,holdMs:1000,releaseMs:650,restMs:900,
  setRestMs:1500,repsPerSet:3,sets:1,timeLimitMs:60000,excursionN:0,tauMs:35});
