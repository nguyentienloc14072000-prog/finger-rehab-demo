export function rawGame(threshold) {
  let last=null,low=0,holdStart=null,qualified=false,count=0,fraction=0,phase='release',level=0;
  function disarm(){low=0;holdStart=null;qualified=false;fraction=0;phase='release';level=0;last=null;}
  function observe(point,zero,staleMs){
    if(!point.valid || (last && (point.seq!==last.seq+1 || point.ms<last.ms || point.ms-last.ms>staleMs)))disarm();
    if(!point.valid)return;
    last=point;
    const delta=point.raw-zero;
    level=Math.max(0,Math.min(1,delta/threshold));
    if(delta<=threshold*.25){
      if(qualified)count++;
      qualified=false;holdStart=null;fraction=0;low=Math.min(2,low+1);phase=low===2?'ready':'release';
    }else if(low===2){
      if(delta>=threshold && !qualified){
        holdStart??=point.ms;
        fraction=Math.min(1,(point.ms-holdStart)/800);
        qualified=fraction===1;
      }else if(!qualified){holdStart=null;fraction=0;}
      phase=qualified?'release':holdStart!==null?'hold':'press';
    }
  }
  return {observe,disarm,get state(){return {phase,level,fraction,count};}};
}

