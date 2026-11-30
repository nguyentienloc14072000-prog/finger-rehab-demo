import {exerciseControls} from '../exercise-controls.js';

export function showPreview(message=''){
  document.getElementById('preview').hidden=false;document.getElementById('notice').textContent=message;
}
export function flightControls(plan,person,journey,canStart,chime){
  const hint=document.createElement('span');hint.textContent='Ấn để nâng giỏ tới hai vòng. Giữ trong dải rồi thả khi có chỉ dẫn.';
  document.querySelector('#launch .launch-details').append(hint);
  document.getElementById('summary').classList.add('flight-arrival');
  return exerciseControls(plan,person,journey,canStart,chime,{saved:'Đã lưu chuyến bay',interrupted:'Đã lưu chuyến bay gián đoạn'});
}

export function flightRoute(){
  const panel=document.getElementById('flight-route'),title=document.getElementById('district-name');
  const meter=document.getElementById('route-progress'),count=document.getElementById('route-caption');
  const places=['Thung lũng thông','Làng ven hồ','Bến đèn chiều'];
  const message=document.createElement('span');message.className='flight-command';panel.append(message);
  const directions={increase:'↑  Ấn nhẹ',hold:'＝  Giữ trong dải',decrease:'↓  Giảm lực',release:'↓  Thả tay',rest:'Nghỉ · Thả lỏng',paused:'Tạm dừng',waiting:'Chờ tín hiệu',ended:'Đã kết thúc'};
  let lastKey='';
  return (frame,reading)=>{
    if(!reading || !Number.isFinite(frame.goal)){panel.hidden=true;lastKey='';return;}
    const key=[frame.district,frame.cycles,frame.goal,frame.cue].join('/');
    if(key===lastKey)return;
    lastKey=key;panel.hidden=false;title.textContent=frame.credit>=1?'Đã tới bến đèn':places[frame.district];
    message.textContent=directions[frame.cue]??'';meter.max=frame.goal;meter.value=frame.cycles;
    count.textContent=frame.cycles+' / '+frame.goal+' chặng';
  };
}
