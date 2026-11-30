const format=new Intl.NumberFormat('vi-VN',{maximumFractionDigits:2});
export function forceScale(host,unit){
  const shell=document.createElement('div'),rail=document.createElement('span'),zone=document.createElement('i'),pin=document.createElement('i'),value=document.createElement('span');
  shell.className='live-scale';rail.className='scale-track';zone.className='scale-zone';pin.className='scale-pin';
  rail.setAttribute('aria-hidden','true');rail.append(zone,pin);shell.append(rail,value);host.append(shell);
  let previous='';
  return (force,low,high,cap)=>{
    const current=[force,low,high,cap].join('/');
    if(current===previous)return;previous=current;
    zone.style.left=100*low/cap+'%';zone.style.width=100*(high-low)/cap+'%';
    pin.hidden=!Number.isFinite(force);if(!pin.hidden)pin.style.left=100*Math.min(1,Math.max(0,force/cap))+'%';
    value.textContent=(pin.hidden?'—':format.format(force))+' '+unit;
    shell.title='Vùng mục tiêu '+format.format(low)+'–'+format.format(high)+' '+unit;
  };
}
export const missReasons={'short-hold':'Thả tay trước khi giữ đủ thời gian.','outside-zone':'Lực chưa duy trì trong dải mục tiêu.',
  'late-release':'Thả tay sau khoảng thời gian được giao.','release-control':'Lực chưa theo dải giảm trong pha thả.',
  'tracking-coverage':'Chưa đủ mẫu trong dải lực thay đổi.',gap:'Thiếu mẫu lực liên tục.',manual:'Lần ấn bị ngắt khi tạm dừng.',
  'under-band':'Chưa tới dải mục tiêu.','over-band':'Lực đã vượt dải mục tiêu.'};
