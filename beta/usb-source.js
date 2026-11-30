const key='finger-rehab.usb.zero.v1';
const count=16;
const median=values=>{
  const sorted=[...values].sort((a,b)=>a-b);
  return (sorted[7]+sorted[8])/2;
};

export function readUsb(onUpdate,{storage=sessionStorage,request=fetch}={}) {
  let saved=null,last=null,start=null,closed=false,timer,requestController=null;
  try {saved=JSON.parse(storage.getItem(key));}catch{}
  function clear() {
    saved=null;start=null;
    try{storage.removeItem(key);}catch{}
  }
  function snapshot(){
    const point=last?.samples?.at(-1);
    const delta=last?.status==='receiving' && point?.valid && saved?point.raw-saved.raw:null;
    return {packet:last,zero:saved,delta,capturing:start!==null,
      taken:start===null?0:Math.min(count,last.samples.filter(s=>s.seq>start).length)};
  }
  async function poll(){
    requestController=new AbortController();
    const timeout=setTimeout(()=>requestController?.abort(),3500);
    let retryMs=240;
    try{
      const headers={};
      if(last?.waitSupported)headers['X-USB-After']=last.epoch+':'+(last.samples.at(-1)?.seq??-1)+':'+last.status;
      const res=await request('/api/local-usb',{cache:'no-store',headers,signal:requestController.signal});
      if(!res.ok)throw Error('unavailable');
      const next=await res.json();
      if(closed)return;
      const previous=last?.epoch===next.epoch?last.samples.at(-1):null;
      const tail=next.samples.at(-1);
      const changed=!last || last.epoch!==next.epoch || last.status!==next.status || previous?.seq!==tail?.seq;
      retryMs=next.waitSupported && changed?0:240;
      if((saved && saved.epoch!==next.epoch) || (last?.epoch && last.epoch!==next.epoch))clear();
      last=next;
      if(next.status!=='receiving'){clear();}
      const cursor=previous?.seq??saved?.last??start;
      if(cursor!=null && (next.samples[0]?.seq>cursor+1 ||
        next.samples.some(s=>s.seq>cursor && !s.valid)))clear();
      if(start!==null){
        const window=next.samples.filter(s=>s.seq>start).slice(0,count);
        if(window.some((s,i)=>!s.valid || s.seq!==start+i+1))clear();
        else if(window.length===count){
          const raw=window.map(s=>s.raw);
          saved={epoch:next.epoch,raw:median(raw),spread:Math.max(...raw)-Math.min(...raw),first:window[0].seq,last:window.at(-1).seq};
          try{storage.setItem(key,JSON.stringify(saved));}catch{}
          start=null;
        }
      }
    }catch{
      if(closed)return;
      clear();last={status:'offline',samples:[]};
    }finally{clearTimeout(timeout);requestController=null;}
    onUpdate(snapshot());
    if(!closed)timer=setTimeout(poll,retryMs);
  }
  poll();
  return {tare(){
    if(last?.status!=='receiving')return;
    clear();start=last.samples.at(-1).seq;onUpdate(snapshot());
  },stop(){closed=true;clearTimeout(timer);requestController?.abort();}};
}
