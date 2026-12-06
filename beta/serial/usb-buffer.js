import {usbEvents} from './usb-events.js';

export const serialStaleMs = 1600;

export function createUsbBuffer(port,clock=Date.now) {
  let epoch=crypto.randomUUID(), sequence=0, rows=[];
  const events=usbEvents(snapshot);
  function reset() {epoch=crypto.randomUUID();sequence=0;rows=[];events.notify();}
  function accept(line) {
    const match=/^(-?\d{1,8}) (-?\d{1,8})$/.exec(line);
    if(!match)return;
    const raw=Number(match[1]),offset=Number(match[2]),now=clock();
    if([raw,offset].some(n=>n < -8388608 || n > 8388607))return;
    const previous=rows.at(-1);
    if(previous && (now<previous.ms || now-previous.ms>serialStaleMs || previous.offset!==offset))reset();
    rows.push({seq:sequence++,ms:now,raw,offset,valid:raw!==-8388608 && raw!==8388607});
    if(rows.length>96)rows.shift();
    events.notify();
  }
  function snapshot() {
    const now=clock(),last=rows.at(-1),age=last?now-last.ms:null;
    const status=!last?'waiting':age<0 || age>serialStaleMs?'stale':!last.valid?'saturation':'receiving';
    return {port,baud:115200,epoch,now,status,staleMs:serialStaleMs,samples:rows.slice()};
  }
  return {accept,reset,snapshot,wait:events.wait};
}
