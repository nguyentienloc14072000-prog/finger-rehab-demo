import {canReplayGame} from '../replay-input.js';
import {startGameSession} from './game-session.js';

export function gameJourney(activity,model,plan,{onUpdate=()=>{},onFrame=()=>{}}={}){
  let motion=model(plan.protocol),run=null,reading=null,transport=null,checking=false;
  let opening=false,request=null,completed=null;
  function update(state,recorder,sourceCheck){
    reading=state;transport=recorder;checking=sourceCheck;
    motion.observe?.(state);
    onUpdate({reading,transport,checking});
  }
  return {
    canReplay:canReplayGame(activity),
    get reading(){return reading;},get result(){return completed;},get controls(){return run?.controls;},
    resetPreview(){
      if(opening || (run && !completed))return;
      motion=model(plan.protocol);reading=null;run=null;completed=null;transport=null;checking=false;
    },
    step(seconds,options){return motion.step(seconds,reading,options);},
    async start({hand,finger,source,recordingId,device,scenario='normal',sampleHz=20}){
      if(opening || (run && !completed))throw new Error('Một buổi đang mở.');
      opening=true;
      const key=JSON.stringify([hand,finger,source,source==='esp32'?device:source==='replay'?recordingId:null,sampleHz,scenario]);
      if(!request || request.closed || request.key!==key)request={key,id:crypto.randomUUID()};
      try{
        const next=await startGameSession({id:request.id,attempt:request,activity,plan,hand,finger,source,recordingId,device,scenario,sampleHz},
          {onFrame,onState:update});
        motion=model(next.session.protocol);completed=null;run=next;request=null;
        next.controls.finished.then(result=>{
          completed=result;
          update({...reading,status:'ended',reason:result.reason,validCount:result.metrics.valid,
            settled:true,forceN:null,inZone:false,completed:result.status==='completed'},
            {...transport,status:result.status,result},false);
        },error=>{
          run=null;
          update({...reading,status:'ended',reason:'recording-error',forceN:null,inZone:false,
            completed:false,validCount:0,settled:true},{...transport,status:'error',error:error.message},false);
        });
        return next;
      }finally{opening=false;}
    }
  };
}
