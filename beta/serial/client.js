import {readUsb as readCore} from '../usb-core.js';

// The top-level page owns the port through setup and all game navigations.
export function readUsb(onUpdate,options={}){
  const bridge=window.parent===window?null:window.parent.fingerUsb;
  if(!bridge){
    onUpdate({packet:{status:'offline',samples:[]},zero:null,delta:null,capturing:false,taken:0});
    return {tare(){},stop(){}};
  }
  return readCore(onUpdate,{...options,request:async(_url,{headers,signal})=>{
    const packet=await bridge.wait(headers['X-USB-After'],signal);
    return {ok:true,json:async()=>packet};
  }});
}
