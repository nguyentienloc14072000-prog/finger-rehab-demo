import {api} from '../../api.js';

export function gardenPanel(){
  const toggle=document.getElementById('preview-toggle'),params=new URLSearchParams(location.search);
  const patient=params.get('patient');
  let paused=false;
  toggle.onclick=()=>{paused=!paused;toggle.textContent=paused?'Tiếp tục xem trước':'Tạm dừng xem trước';};
  async function refresh(border){
    if(!patient){border.show(0);return;}
    const path='/patients/'+encodeURIComponent(patient);
    const [person,record]=await Promise.all([api(path),api(path+'/garden')]);
    if(!params.has('plan'))document.getElementById('identity').textContent=person.name+' · Khu vườn';
    document.getElementById('progress').textContent=record.tended+' buổi chăm vườn đã lưu';
    document.getElementById('description').textContent='Luống cạnh chậu có '+record.flowers+' hoa từ các buổi đã hoàn thành.';
    border.show(record.flowers);
  }
  return {get paused(){return paused;},refresh};
}
