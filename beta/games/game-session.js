import {api} from '../api.js';
import {canReplayGame,openReplayInput,replaySession} from '../replay-input.js';
import {browserRecorder} from '../session-recorder.js';
import {browserInput,trainingSession} from '../training-session.js';
import {threadedInput} from './threaded-input.js';
import {deviceControls} from './network-device.js';
import {practiceRecorder} from './demo-session.js';

export async function startGameSession({id,attempt={},activity,plan,hand,finger,source,device,recordingId,
  scenario='normal',sampleHz=20},listeners){
  if(!plan?.active || hand!==plan.hand || finger!==plan.finger)
    throw new Error('Xác nhận đúng tay và ngón của bài được giao.');
  if(plan.practice){
    if(!['manual','simulator'].includes(source))throw Error('Chọn một nguồn mô phỏng.');
    const input=await threadedInput(plan.protocol,source,sampleHz,scenario);
    const session={source,protocol:plan.protocol,metadata:input.meta,activity};
    try{const controls=trainingSession(session,input,listeners,practiceRecorder());controls.finished.then(input.close,input.close);return {session,controls};}
    catch(e){input.close();throw e;}
  }
  if(source==='esp32'){
    if(!device)throw Error('Chọn một thiết bị sẵn sàng.');
    const {deviceId,bootId,calibrationId}=device;
    const session=await api('/patients/'+encodeURIComponent(plan.patientId)+'/sessions','POST',{
      id,activity,planId:plan.id,hand,finger,input:{source,deviceId,bootId,calibrationId}});
    return {session,controls:deviceControls(session,listeners)};
  }
  const replay=source==='replay';
  let selection,input,session;
  if(replay){
    if(!canReplayGame(activity) || !recordingId)throw new Error('Chọn bản ghi cho bài được giao.');
    selection={source,recordingId};
    attempt.openedAfter??=performance.now();
  }else{
    selection=source==='simulator'?{source,sampleHz,scenario}:{source,sampleHz};
    browserInput(plan.protocol,source,sampleHz,scenario);
    input=await threadedInput(plan.protocol,source,sampleHz,scenario);
  }
  try{
    session=await api('/patients/'+encodeURIComponent(plan.patientId)+'/sessions','POST',{
      id,activity,planId:plan.id,hand,finger,input:selection});
    if(session.status!=='active'){
      attempt.closed=true;throw new Error('Buổi này đã đóng. Hãy mở một buổi mới.');
    }
    if(replay){
      input=await openReplayInput(recordingId,(original,cursor)=>{
        const query=new URLSearchParams({destination:session.id});
        if(cursor)query.set('cursor',cursor);
        return api('/sessions/'+encodeURIComponent(original)+'/replay-input?'+query);
      });
      if(!input.hasSamples)throw new Error('Bản ghi không có mẫu đã xác minh.');
      input.requestAt=attempt.openedAfter;
    }else if(JSON.stringify(plan.protocol)!==JSON.stringify(session.protocol)){
      input.close();input=await threadedInput(session.protocol,session.source,session.metadata.sampleHz,session.scenario);
    }
    const controls=(replay?replaySession:trainingSession)(session,input,listeners);
    controls.finished.then(input.close,input.close);
    return {session,controls};
  }catch(error){
    input?.close();
    if(replay && session?.status==='active'){
      const recorder=browserRecorder(session,{});
      recorder.finish('interrupted',0);
      await recorder.finished;attempt.closed=true;
    }
    throw error;
  }
}
