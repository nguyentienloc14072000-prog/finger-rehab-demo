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
