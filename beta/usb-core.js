const key='finger-rehab.usb.zero.v1';
const count=16;
export function readUsb(onUpdate,{storage=sessionStorage,request=fetch}={}) {
  let saved=null,last=null,start=null,markedAt=null,closed=false,timer,requestController=null;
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
      if(typeof location!=='undefined' && new URLSearchParams(location.search).has('case'))headers['X-USB-Archive']='1';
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
      const cursor=previous?.seq??saved?.seen??saved?.last??start;
      if(cursor!=null && (next.samples[0]?.seq>cursor+1 ||
        next.samples.some(s=>s.seq>cursor && !s.valid)))clear();
      if(start!==null){
        const window=next.samples.filter(s=>s.seq>start && s.ms>markedAt).slice(0,count);
        if(window.some((s,i)=>!s.valid || (i>0 && s.seq!==window[i-1].seq+1)))clear();
        else if(window.length===count){
          const raw=window.map(s=>s.raw);
          saved={epoch:next.epoch,raw:median(raw),spread:Math.max(...raw)-Math.min(...raw),first:window[0].seq,last:window.at(-1).seq};
          try{storage.setItem(key,JSON.stringify(saved));}catch{}
          start=null;
        }
      }
      if(saved && tail && saved.seen!==tail.seq){saved.seen=tail.seq;try{storage.setItem(key,JSON.stringify(saved));}catch{}}
    }catch{
      if(closed)return;
      clear();last={status:'offline',samples:[]};
    }finally{clearTimeout(timeout);requestController=null;}
    onUpdate(snapshot());
    if(!closed)timer=setTimeout(poll,retryMs);
  }
  poll();
  return {tare(at=Date.now()){
    if(last?.status!=='receiving')return;
    clear();markedAt=at;start=last.samples.at(-1).seq;onUpdate(snapshot());
  },stop(){closed=true;clearTimeout(timer);requestController?.abort();}};
}

// The operator marks a posture only after reaching it. Store every measured
// row with its host time; a cue or an unmarked interval is never a hand label.
export const setupKey='finger-rehab.usb.control.v1';
export const holdSamples=4;
const median=values=>{
  const a=[...values].sort((x,y)=>x-y),m=Math.floor(a.length/2);
  return (a[m]+a[Math.floor((a.length-1)/2)])/2;
};
export const sameZero=(a,b)=>!!a && !!b && a.epoch===b.epoch && a.last===b.last && a.raw===b.raw;

export function checkWindow(rows,label,markedAt,staleMs){
  if(!Array.isArray(rows)||!rows.length || !Number.isFinite(markedAt))throw Error('Thiếu mẫu được đánh dấu.');
  for(const [i,r] of rows.entries()){
    if(!r.valid || !Number.isInteger(r.raw)||r.raw<=-8388608||r.raw>=8388607)throw Error('Mẫu RAW lỗi hoặc bão hòa.');
    if(!Number.isSafeInteger(r.seq)||!Number.isFinite(r.ms)||r.ms<=markedAt ||
       (i && (r.seq!==rows[i-1].seq+1||r.ms<=rows[i-1].ms||r.ms-rows[i-1].ms>staleMs)))throw Error('Thời gian hoặc thứ tự mẫu bị gián đoạn.');
  }
  return {label,markedAt,rows:rows.map(({seq,ms,raw,offset,valid})=>({seq,ms,raw,offset,valid}))};
}

export function trialDifference(held,released){
  return median(held.rows.map(r=>r.raw))-median(released.rows.map(r=>r.raw));
}

export function assessControl({port,epoch,zero,windows,staleMs,version=1}){
  if(!port || !epoch || !zero || zero.epoch!==epoch || !Number.isFinite(zero.raw) ||
     !Number.isFinite(staleMs)||staleMs<=0||windows.length!==7)throw Error('Thiếu cửa sổ lấy mốc hoặc ba lần ấn–thả.');
  let prev=null;
  for(const [i,w] of windows.entries()){
    const label=i===0?'unloaded':i%2?'held':'released';
    checkWindow(w.rows,label,w.markedAt,staleMs);
    if(w.label!==label || w.rows.length!==(i===0?16:holdSamples) || (prev && (w.markedAt<prev.ms || w.rows[0].seq<=prev.seq)))
      throw Error('Các động tác chưa được đánh dấu đúng thứ tự.');
    prev=w.rows.at(-1);
  }
  const base=windows[0].rows.map(r=>r.raw),noise=Math.max(...base)-Math.min(...base);
  if(median(base)!==zero.raw || zero.last!==windows[0].rows.at(-1).seq)throw Error('Mốc đã đổi, hãy lấy lại mốc.');
  if(version===2){
    const rests=[2,4,6].map(i=>median(windows[i].rows.map(r=>r.raw)));
    const deltas=rests.map((_,i)=>trialDifference(windows[i*2+1],windows[i*2+2]));
    const typical=median(deltas);
    const polarity=Math.sign(typical) || Math.sign(deltas.find(v=>v!==0)??1);
    const amplitude=median(deltas.map(Math.abs));
    const threshold=Math.min(8388606,Math.max(100,Math.floor(amplitude*.58)));
    const cap=Math.min(8388607,Math.max(threshold+1,Math.ceil(amplitude*1.65)));
    return {port,epoch,zero:{raw:zero.raw,last:zero.last,epoch},restRaw:rests[2],polarity,amplitude,noise,threshold,cap,
      baselineTolerance:Math.min(threshold*.24,Math.max(4,noise*1.5,amplitude*.1)),confirmedAt:null,unit:'counts',deltas};
  }
  if(version!==1)throw Error('Phiên bản lấy mẫu chưa được hỗ trợ.');
  const holds=windows.filter(w=>w.label==='held').map(w=>w.rows.map(r=>r.raw-zero.raw));
  const deltas=holds.map(median),polarity=Math.sign(deltas[0]),amplitude=median(deltas)*polarity;
  if(!polarity || deltas.some(d=>Math.sign(d)!==polarity))throw Error('Chiều ấn chưa nhất quán. Kiểm tra bộ gá rồi thử lại.');
  const baselineTolerance=Math.max(4,noise*1.5,amplitude*.10);
  for(const w of windows.filter(w=>w.label==='released')){
    if(w.rows.some(r=>Math.abs(r.raw-zero.raw)>baselineTolerance))throw Error('Khi thả, tín hiệu chưa trở về mốc. Để thiết bị ổn định rồi lấy lại mốc.');
  }
  if(amplitude<Math.max(200,noise*6) || holds.some(h=>h.some(v=>polarity*v<amplitude*.5||polarity*v>amplitude*1.6)))
    throw Error('Ba lần giữ chưa tách rõ khỏi nhiễu hoặc chưa lặp lại ổn định. Kiểm tra cách đặt tay và thử lại.');
  const threshold=Math.max(100,Math.floor(amplitude*.58));
  const cap=Math.min(8388607,Math.ceil(amplitude*1.65));
  if(cap<=threshold || amplitude>cap)throw Error('Khoảng điều khiển vượt giới hạn RAW.');
  return {port,epoch,zero:{raw:zero.raw,last:zero.last,epoch},polarity,amplitude,noise,threshold,cap,
    baselineTolerance:Math.min(threshold*.24,baselineTolerance),confirmedAt:null,unit:'counts',deltas};
}
export function readControl(storage=sessionStorage){
  try{
    const p=JSON.parse(storage.getItem(setupKey));
    if(p && [1,-1].includes(p.polarity) && Number.isFinite(p.confirmedAt) && p.unit==='counts' &&
       p.zero?.epoch===p.epoch && p.threshold>=100 && p.cap>=p.threshold &&
       p.baselineTolerance>=0 && p.baselineTolerance<p.threshold*.25)return p;
  }catch{}
  return null;
}
