import {serialConnection} from './serial-port.js';
const $=id=>document.getElementById(id);
const serial=navigator.serial;
const port=serialConnection(serial,({connection,note})=>{
  const open=connection==='open'||connection==='format';
  $('connect').hidden=open || connection==='closing';
  $('connect').disabled=connection==='choosing';
  $('disconnect').hidden=!open;
  $('connection').textContent=note || ({
    choosing:'Chọn cổng của bo trong hộp thoại trình duyệt.',
    open:'Cổng USB đã mở · 115200 baud',
    format:'Đang chờ đúng định dạng Luc an: … kg | RAW: … | OFFSET: …',
    closing:'Đang đóng cổng…'
  }[connection]??'');
  if(open && !$('workspace').hasAttribute('src')){
    $('instructions').hidden=true;document.body.classList.add('connected');
    $('workspace').hidden=false;$('workspace').src='setup.html';
  }
});
window.fingerUsb=Object.freeze({wait:port.wait});
if(serial && window.isSecureContext){
  $('connect').disabled=false;
  $('connect').onclick=()=>port.connect();
  $('disconnect').onclick=()=>port.disconnect();
}else{
  $('connection').textContent='Trình duyệt này chưa hỗ trợ kết nối USB. Hãy mở link bằng Chrome hoặc Edge trên máy tính.';
}
window.addEventListener('pagehide',()=>{void port.disconnect();});
