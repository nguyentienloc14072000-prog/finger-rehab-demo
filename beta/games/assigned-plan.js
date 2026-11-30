import {api} from '../api.js';
import {exampleProtocol} from '/finger-rehab-demo/beta/shared/protocol.js';

export async function assignedGame(startLabel,againLabel){
  const query=new URLSearchParams(location.search),patientId=query.get('patient'),planId=query.get('plan');
  const practice=true;
  if(!practice && (!patientId || !planId))return null;
  const path='/patients/'+encodeURIComponent(patientId);
  const [person,plans,fragment]=await Promise.all([practice?{name:'Chơi thử'}:api(path),practice?[]:api(path+'/plans'),fetch('/finger-rehab-demo/beta/games/controls.html')]);
  const plan=practice?{practice:true,active:true,hand:'right',finger:'index',protocol:{...exampleProtocol,name:'Lượt chơi thử',tauMs:0}}:plans.find(p=>p.active && p.id===planId);
  if(!plan)throw new Error('Bài đã thay đổi. Chọn lại kế hoạch đang được giao cho ngón.');
  if(!fragment.ok)throw new Error('Chưa tải được bảng điều khiển buổi tập.');
  const host=document.getElementById('session-panel');
  host.innerHTML=await fragment.text();
  host.querySelector('#start').textContent=startLabel;host.querySelector('#again').textContent=againLabel;
  return {plan,person};
}
