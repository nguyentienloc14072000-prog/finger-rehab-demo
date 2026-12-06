function intervals(rows){
 const dt=[];
 for(let i=1;i<rows.length;i++){
   const a=rows[i-1],b=rows[i];
   if(a.epoch===b.epoch && b.seq===a.seq+1 && b.ms>=a.ms)dt.push(b.ms-a.ms);
 }
 const total=dt.reduce((a,b)=>a+b,0);dt.sort((a,b)=>a-b);
 const n=dt.length;
 return {intervalCount:n,hostHz:total>0?1000*n/total:null,
   medianMs:n?(dt[(n-1)>>1]+dt[n>>1])/2:null,p95Ms:n?dt[Math.ceil(.95*n)-1]:null};
}
export function diagnosticCapture(clock=Date.now){
 let latest=null,record=null,tail=null,active=false;
 function start(){
   if(active || latest?.packet.status!=='receiving')return false;
   const {packet,zero}=latest;tail={epoch:packet.epoch,seq:packet.samples.at(-1)?.seq??-1};
   record={format:'finger-rehab.host-raw.v1',startedMs:clock(),endedMs:null,port:packet.port,baud:packet.baud,
     timeoutMs:packet.staleMs,initialZero:zero,deviceHz:null,adcHz:null,deviceMissing:null,deviceDuplicates:null,
     hostRowsMissed:0,events:[],rows:[]};active=true;return true;
 }
 function accept(next){
   latest=next;if(!active)return;
   const {packet,zero}=next,receivedMs=clock();
   const previous=record.events.at(-1);
   if(previous?.epoch!==packet.epoch || previous?.status!==packet.status || previous?.connection!==packet.connection){
     record.events.push({receivedMs,epoch:packet.epoch,status:packet.status,connection:packet.connection});
   }
   if(!packet.epoch)return;
   if(tail.epoch!==packet.epoch)tail={epoch:packet.epoch,seq:-1};
   for(const p of packet.samples){
     if(p.seq<=tail.seq)continue;
     record.hostRowsMissed+=p.seq-tail.seq-1;tail.seq=p.seq;
     const applies=zero?.epoch===packet.epoch && p.seq>=zero.last;
     record.rows.push({...p,epoch:packet.epoch,receivedMs,baseline:applies?zero.raw:null,
       delta:applies&&p.valid?p.raw-zero.raw:null});
   }
 }
 function stop(){if(active){active=false;record.endedMs=clock();}}
 function snapshot(){return record?{...record,durationMs:(record.endedMs??clock())-record.startedMs,...intervals(record.rows)}:null;}
 function progress(){return record?{durationMs:(record.endedMs??clock())-record.startedMs,rows:record.rows}:null;}
 return {accept,start,stop,snapshot,progress,get active(){return active;}};
}
export function diagnosticPanel(root){
 const capture=diagnosticCapture(),find=id=>root.querySelector('#'+id),button=find('capture-raw'),save=find('export-raw');
 const format=n=>n==null?'—':n.toLocaleString('vi-VN',{maximumFractionDigits:2});
 let latest;
 function render(){
   if(!latest)return;
   const {packet}=latest;
   button.disabled=!capture.active&&packet.status!=='receiving';button.textContent=capture.active?'Dừng ghi':'Bắt đầu bản ghi';
   const stats=intervals(packet.samples),record=capture.progress();
   find('timing').textContent='Nhịp tại máy '+format(stats.hostHz)+' dòng/s · trung vị '+format(stats.medianMs)+' ms · p95 '+format(stats.p95Ms)+' ms';
   find('timeout').textContent='Trạng thái '+({receiving:'đang nhận',waiting:'đang chờ',stale:'hết hạn',saturation:'bão hòa',offline:'ngoại tuyến'}[packet.status]??'—')+' · hạn mẫu '+format(packet.staleMs)+' ms';
   find('capture-summary').textContent=record?(capture.active?'Đang ghi':'Đã dừng')+' · '+format(record.durationMs/1000)+' s · '+record.rows.length+' dòng mới':'Chưa có bản ghi';
   save.disabled=!record||capture.active;
 }
 button.onclick=()=>{if(capture.active)capture.stop();else capture.start();render();};
 save.onclick=()=>{
   const record=capture.snapshot();if(!record||capture.active)return;
   const url=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'})),link=document.createElement('a');
   link.href=url;link.download='finger-rehab-raw-'+record.startedMs+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 root.addEventListener('toggle',render);
 return next=>{latest=next;capture.accept(next);if(root.open)render();};
}