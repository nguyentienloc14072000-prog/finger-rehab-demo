import {api} from '../api.js';
export function deviceControls(session,{onState}){
 const route='/sessions/'+encodeURIComponent(session.id)+'/device-control';
 const completion=Promise.withResolvers();
 let timer,done=false,serial=Promise.resolve(),last,stopping=null;
 function publish(reply){
  if(done)return;
  if(reply.status==='completed' || reply.status==='interrupted'){
    done=true;clearTimeout(timer);completion.resolve(reply);return;
  }
  last=reply.state;
  onState?.(last,{transportStale:false},Boolean(last.checkingSource));
 }
 async function request(action){
  if(done)return;
  try{publish(await api(route,action?'POST':'GET',action?{action}:undefined,AbortSignal.timeout(1200)));}
  catch(e){
    if(last)onState?.({...last,status:'paused',reason:'disconnect',forceN:null,inZone:false},{transportStale:!e.status},false);
    if(e.status===401 || e.status===403 || e.status===404){done=true;completion.reject(e);}
  }
 }
 function enqueue(action){
  serial=serial.then(()=>request(stopping??action));return serial;
 }
 async function poll(){
  await enqueue();if(!done)timer=setTimeout(poll,85);
 }
 timer=setTimeout(poll,0);
 return {finished:completion.promise,pause:()=>enqueue('pause'),check:()=>enqueue('rearm'),confirm:()=>enqueue('confirm'),
   stop:reason=>{stopping=reason==='pain'?'pain':'stop';return enqueue(stopping);}};
}
export function trainingDeviceChooser(plan){
 const source=document.getElementById('source'),wrap=document.getElementById('network-choice'),select=document.getElementById('network-device'),hint=document.getElementById('network-status');
 const devices=new Map();
 async function refresh(){
  const rows=await api('/patients/'+encodeURIComponent(plan.patientId)+'/training-devices');
  const previous=select.value;select.replaceChildren();devices.clear();
  for(const d of rows){
   const ready=d.status==='ready' && d.maxN>=plan.protocol.limitN;
   const state=d.status==='offline'?'Mất tín hiệu':d.status==='uncalibrated'?'Chưa hiệu chuẩn':!ready?'Ngoài miền hiệu chuẩn':'Sẵn sàng';
   const option=new Option(d.name+' · '+state,d.deviceId);option.disabled=!ready;select.add(option);
   if(ready)devices.set(d.deviceId,d);
  }
  select.value=devices.has(previous)?previous:devices.keys().next().value??'';
  hint.textContent=devices.size?'Thả tải trước khi bắt đầu.':'Bật bo đã ghép và kiểm tra hiệu chuẩn trong Thiết bị đo.';
 }
 if(!plan.practice){
  source.add(new Option('Thiết bị Wi-Fi đã ghép','esp32'));
  const show=()=>{wrap.hidden=source.value!=='esp32';select.required=!wrap.hidden;
    if(!wrap.hidden)refresh().catch(e=>{devices.clear();select.replaceChildren();hint.textContent=e.message;});};
  source.addEventListener('change',show);document.getElementById('network-refresh').onclick=show;
 }
 return ()=>devices.get(select.value);
}
