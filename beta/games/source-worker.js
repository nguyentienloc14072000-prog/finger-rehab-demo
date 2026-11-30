import {browserInput} from '../training-session.js';

let input,off=null;
self.onmessage=({data})=>{
  if(data.kind==='init'){
    input=browserInput(data.protocol,data.source,data.hz,data.scenario,{measured:true});
    self.postMessage({kind:'ready',meta:input.meta});return;
  }
  if(data.kind==='subscribe'){
    off?.();const token=data.token;
    off=input.subscribe(point=>self.postMessage({kind:'sample',token,point}));return;
  }
  if(data.kind==='unsubscribe'){off?.();off=null;input.release?.();}
  if(data.kind==='demand')input.setForce?.(data.n);
};
