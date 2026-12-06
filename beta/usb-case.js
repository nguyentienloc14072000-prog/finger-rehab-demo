import {api,element,handNames,fingerNames} from './api.js';
import {position,activities,stamp} from './record-labels.js';
export async function setupCase(){
  const query=new URLSearchParams(location.search),id=query.get('case');
  if(query.has('training')){
    const people=await api('/patients'),select=document.getElementById('training-patient');
    for(const person of people)select.add(new Option(person.name,person.id));
    select.value=id??'';document.getElementById('patient-choice').hidden=false;
    select.onchange=()=>{
      const next=new URLSearchParams({training:''});
      if(select.value)next.set('case',select.value);
      location.replace('/usb?'+next+location.hash);
    };
  }
  if(!id)return;
  const form=document.querySelector('#game-form'),section=document.querySelector('#usb-position');
  section.hidden=false;
  const path='/patients/'+encodeURIComponent(id),person=await api(path);
  const hidden=element('input');hidden.type='hidden';hidden.name='case';hidden.value=id;form.append(hidden);
  document.querySelector('#case-name').textContent=person.name+' · Bản ghi USB';
  for(const [name,names] of [['hand',handNames],['finger',fingerNames]]){
    const select=form.elements[name];select.add(new Option('Chọn',''));
    for(const [v,label] of Object.entries(names))select.add(new Option(label,v));
    select.value=query.get(name)??person[name]??'';select.disabled=false;select.required=true;
  }
  const profile=element('a','Mở hồ sơ và kết quả RAW');profile.href='/profile?patient='+encodeURIComponent(id)+'#rehab';section.append(element('p'));section.append(profile);
}
export async function caseHistory(person,user,hand,finger){
  const host=document.getElementById('usb-history');
  if(!host || !['127.0.0.1','localhost'].includes(location.hostname)||user.role==='demo')return;
  const path='/patients/'+encodeURIComponent(person.id)+'/usb-results';
  let results;try{results=await api(path);}catch{return;}
  if(hand!==document.getElementById('view-hand').value || finger!==document.getElementById('view-finger').value)return;
  host.replaceChildren(element('h3','Buổi USB · counts'));
  if(user.role==='clinician'){
    const a=element('a','Thiết lập cảm biến và chơi');a.href='/usb?'+new URLSearchParams({case:person.id,hand,finger});host.append(a);
  }
  for(const r of results.filter(r=>r.hand===hand && r.finger===finger)){
    const detail=element('details'),summary=element('summary',activities[r.activity]+' · '+stamp(r.started)+' · '+r.count+' lần');
    detail.append(summary);host.append(detail);
    detail.ontoggle=async()=>{
      if(!detail.open || detail.childElementCount>1)return;
      try{
        const v=await api(path+'/'+r.id);
        detail.append(element('p',position(v.hand,v.finger)+' · '+v.port+' · '+v.unit+' · '+(v.durationMs/1000).toFixed(1)+' s · '+v.reason));
        const download=element('button','Tải lại RAW');download.onclick=()=>{
          const url=URL.createObjectURL(new Blob([v.csv],{type:'text/csv'})),a=element('a');a.href=url;a.download=v.id+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
        };detail.append(download);
      }catch(e){detail.append(element('p',e.message));}
    };
  }
}
