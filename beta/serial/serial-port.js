import {createUsbBuffer} from './usb-buffer.js';
import {serialLines} from './serial-lines.js';

export function serialConnection(serial,onChange){
  const buffer=createUsbBuffer('USB');
  let session=null,choosing=false,connection='unselected',note='';
  function signal(state,message=''){
    connection=state;note=message;onChange({connection,note});
  }
  function badFormat(){
    if(connection!=='format'){buffer.reset();signal('format');}
  }
  async function read(owner){
    try{
      owner.reader=owner.port.readable.getReader();
      const parse=serialLines(line=>{
        if(owner.ending)return;
        buffer.accept(line);
        if(connection!=='open')signal('open');
      },badFormat);
      while(!owner.ending){
        const {value,done}=await owner.reader.read();
        if(done || owner.ending)break;
        parse(value);
      }
    }catch{ /* A physical disconnect may reject a pending read. */ }
    finally{
      buffer.reset();
      signal('closing');
      owner.reader?.releaseLock();
      try{await owner.port.close();}catch{}
      session=null;
      signal('unselected',owner.ending?'Đã ngắt USB.':'Đã mất kết nối với bo. Cắm lại và chọn Kết nối USB.');
    }
  }
  async function connect(){
    if(choosing || session)return;
    choosing=true;let port=null;
    try{
      signal('choosing');
      port=await serial.requestPort();
      await port.open({baudRate:115200,dataBits:8,stopBits:1,parity:'none',flowControl:'none'});
      buffer.reset();
      const owner={port,reader:null,ending:false,task:null};
      session=owner;signal('open');owner.task=read(owner);
    }catch(e){
      const message=e.name==='NotFoundError'?'Chưa chọn cổng. Bấm Kết nối USB để chọn lại.':
        e.name==='SecurityError'?'Trình duyệt chưa cho trang truy cập cổng. Mở link trực tiếp trong Chrome hoặc Edge trên máy tính.':
        'Chưa mở được cổng. Đóng Serial Monitor, trang hoặc ứng dụng đang dùng bo rồi thử lại.';
      signal('unselected',message);
    }finally{choosing=false;}
  }
  async function disconnect(){
    const owner=session;
    if(!owner || owner.ending)return;
    owner.ending=true;signal('closing');buffer.reset();
    try{await owner.reader?.cancel();}catch{}
    await owner.task;
  }
  serial?.addEventListener('disconnect',event=>{
    if(event.target===session?.port || event.port===session?.port)void disconnect();
  });
  async function wait(cursor,signal){
    const p=await buffer.wait(cursor,signal);
    return {...p,connection,waitSupported:true};
  }
  return {connect,disconnect,wait};
}
