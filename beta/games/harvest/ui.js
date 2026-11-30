import {basketCapacity,basketNumber} from './state.js';

export function harvestPreview(){
  let paused=false,elapsed=1.4;
  const toggle=document.getElementById('preview-toggle');
  toggle.onclick=()=>{paused=!paused;toggle.textContent=paused?'Tiếp tục xem trước':'Tạm dừng xem trước';};
  return (dt,reducedMotion)=>{
    if(!paused && !reducedMotion)elapsed+=dt;
    const period=4.8,phase=elapsed%period,cycle=Math.floor(elapsed/period)%5;
    const grip=phase<1?0:phase<1.5?(phase-1)*2:phase<3?1:0;
    const carrying=phase>=3 && phase<3.68,transfer=carrying?(phase-3)/.68:1;
    return {time:elapsed,count:cycle+Number(phase>=3),basket:cycle+Number(phase>=3.68),grip,carrying,transfer,reducedMotion};
  };
}

export function harvestStage(){
  const element=document.getElementById('harvest-stage');
  const stages={reach:'Chạm quả',grasp:'Nắm quả',release:'Thả ngón tay',placing:'Đặt vào giỏ',rest:'Nghỉ',finished:'Đã kết thúc'};
  return (frame,playing)=>{
    element.hidden=!playing;
    if(!playing)return;
    const phase=frame.paused?'Tạm dừng':stages[frame.phase]??'Chạm quả';
    const number=basketNumber(frame.count),packed=(number-1)*basketCapacity;
    const label=frame.goal<=basketCapacity?phase+' · Giỏ '+frame.basket+'/'+frame.goal:
      phase+' · Giỏ '+number+' · '+(frame.basket-packed)+'/'+Math.min(basketCapacity,frame.goal-packed)+' quả';
    if(element.textContent!==label)element.textContent=label;
  };
}
