import {assessControl,checkWindow,holdSamples,sameZero,setupKey,trialDifference} from './usb-source.js';

function setupPanel($){
  let evidence=null,active=null,previous=null,point=null,candidate=null,moving=null,message='';
  const caseId=new URLSearchParams(location.search).get('case');
  const form=$('game-form'),choices=[...$('usb-games').querySelectorAll('[data-game]')];
  const trials=[...document.querySelectorAll('.trial-list output')];
  let selected=null;
  function view(focus){
    const choice=choices.find(link=>link.hash===location.hash);
    if(selected!==choice){reset();evidence=null;selected=choice;}
    $('chooser').hidden=!!choice;$('sampling').hidden=!choice;
    if(choice){
      form.action=choice.dataset.action;
      $('sample-title').textContent='Lấy mẫu · '+choice.querySelector('strong').textContent;
    }
    if(window.parent!==window && document.referrer && new URL(document.referrer).origin===location.origin)window.parent.fingerUsb?.showConnection(!!choice);
    if(point)update(point);
    if(focus){(choice?$('sample-title'):$('game-title')).focus();window.scrollTo(0,0);}
  }
  window.addEventListener('hashchange',()=>view(true));
  function scope(){
    if(!caseId)return '';
    const fields=$('game-form').elements;
    return fields.case?.value===caseId && fields.hand.value && fields.finger.value?[caseId,fields.hand.value,fields.finger.value].join('/') : null;
  }
  const actions=['held','released','held','released','held','released'];
  function reset(note=''){
    sessionStorage.removeItem(setupKey);sessionStorage.removeItem('usb.setup.windows');candidate=null;active=null;moving=null;message=note;
    if(evidence && !evidence.finishedAt){evidence.finishedAt=Date.now();evidence.result=note || 'restart';}
  }
  function begin(sample,at){
    reset();sessionStorage.removeItem('usb.setup.lastExport');evidence={version:2,source:'local-serial',port:sample.packet.port,epoch:sample.packet.epoch,
      scope:scope(),staleMs:sample.packet.staleMs,startedAt:at,windows:[],actions:[],observations:[],errors:[]};
    previous=sample.packet.samples.at(-1);mark('unloaded',evidence.startedAt);
  }
  function mark(label,at=Date.now()){
    evidence.actions.push({label,at});moving=null;active={label,markedAt:at,rows:[]};
    evidence.windows.push(active);message='';
  }
  function fail(msg){evidence?.errors.push({at:Date.now(),message:msg});reset(msg);}
  function update(state){
    point=state;const {packet,zero,capturing}=state,tail=packet.samples.at(-1);
    const selection=scope();
    if(caseId && !selection)$('tare').disabled=true;
    if(evidence && !evidence.finishedAt && selection!==evidence.scope)reset('Tay, ngón hoặc hồ sơ đã đổi. Hãy lấy lại mốc.');
    if(evidence && !evidence.finishedAt){
      try{
        if(packet.epoch!==evidence.epoch || packet.status!=='receiving' || (!capturing && !zero) ||
           (evidence.zero&&!sameZero(evidence.zero,zero)))throw Error('Mất mẫu hoặc đổi mốc trong khi thiết lập.');
        for(const r of candidate?[]:packet.samples){
          if(r.seq<=previous.seq)continue;
          if(r.seq!==previous.seq+1 || r.ms<=previous.ms || r.ms-previous.ms>packet.staleMs || !r.valid)throw Error('Mẫu lỗi hoặc bị ngắt.');
          previous=r;
          const label=active && r.ms>active.markedAt?active.label:moving && r.ms>moving.at?moving.label:null;
          evidence.observations.push({...r,label});
          if(evidence.observations.length>3000)throw Error('Thiết lập quá lâu. Hãy lấy lại mốc.');
          if(active && label===active.label)active.rows.push(r);
          if(active && active.rows.length===(active.label==='unloaded'?16:holdSamples)){
            checkWindow(active.rows,active.label,active.markedAt,packet.staleMs);active=null;
          }
        }
        if(zero)evidence.zero=zero;
        if(!active && evidence.windows.length===7 && !candidate)candidate=assessControl(evidence);
      }catch(e){fail(e.message);}
    }
    const p=candidate,n=evidence?.windows.length??0;
    const directed=p && zero && tail?.valid?p.polarity*(tail.raw-(p.restRaw??zero.raw)):null;
    $('control-bar').max=p?.amplitude??1;$('control-bar').value=Math.max(0,directed??0);
    $('control-reading').textContent=p && directed!==null?Math.round(directed)+' / '+Math.round(p.amplitude)+' counts':'';
    const next=actions[n-1],running=evidence&&!evidence.finishedAt;
    $('mark').hidden=!!active||!next||!running||!zero;
    $('transition').hidden=$('mark').hidden || !!moving;
    $('transition').textContent=next==='held'?'Đánh dấu lúc bắt đầu ấn':'Đánh dấu lúc bắt đầu thả';
    $('mark').textContent=next==='held'?'Đang ấn và giữ':'Đã thả hoàn toàn';
    const fresh=tail?.valid && Date.now()-tail.ms<=packet.staleMs;
    $('confirm-control').disabled=!(selected && candidate && running && fresh && packet.status==='receiving' && selection===evidence.scope && sameZero(zero,evidence.zero));
    $('tare').hidden=!!running && !candidate;
    $('tare').textContent=running?'Lấy mẫu lại':'Lấy mốc khi thả';
    const finished=running?Math.floor((n-1-(active?1:0))/2):0;
    trials.forEach((output,i)=>{
      const pair=evidence?.windows.slice(1+i*2,3+i*2);
      if(i>=finished || pair?.length!==2){if(output.textContent!=='—')output.textContent='—';return;}
      const value=fmt(trialDifference(pair[0],pair[1]))+' counts';
      if(output.textContent!==value)output.textContent=value;
    });
    const guide=message || (candidate?'Đã ghi đủ 3/3 lượt. Bấm Bắt đầu để vào trò.':
      active?(active.label==='held'?'Giữ nguyên mức ấn':'Tiếp tục thả tay')+' · '+active.rows.length+'/'+(active.label==='unloaded'?16:holdSamples)+' mẫu':
      running?('Lượt '+Math.ceil(n/2)+'/3 · '+(next==='held'?'Ấn nhẹ và giữ, rồi bấm “Đang ấn và giữ”.':'Thả tay, rồi bấm “Đã thả hoàn toàn”.')):
      'Thả tay rồi bấm Lấy mốc khi thả.');
    if($('setup-info').textContent!==guide)$('setup-info').textContent=guide;
    $('setup-export').hidden=!evidence;
    return p;
  }
  $('transition').onclick=()=>{
    if(!active && !moving && evidence && !evidence.finishedAt){
      moving={label:actions[evidence.windows.length-1]==='held'?'pressing':'releasing',at:Date.now()};
      evidence.actions.push(moving);update(point);
    }
  };
  $('mark').onclick=()=>{if(!active && evidence && !evidence.finishedAt){mark(actions[evidence.windows.length-1]);update(point);}};
  form.addEventListener('submit',event=>{
    if(point)update(point);
    if($('confirm-control').disabled || !form.reportValidity()){event.preventDefault();return;}
    const profile={...candidate,scope:scope(),confirmedAt:Date.now()};
    evidence.control=profile;evidence.finishedAt=profile.confirmedAt;evidence.result='confirmed';
    const {version,port,epoch,zero,windows,staleMs}=evidence;
    sessionStorage.setItem('usb.setup.windows',JSON.stringify({version,scope:profile.scope,port,epoch,zero,windows,staleMs,confirmedAt:profile.confirmedAt}));
    sessionStorage.setItem(setupKey,JSON.stringify(profile));
    try{sessionStorage.setItem('usb.setup.lastExport',JSON.stringify(evidence));}catch{}
  });
  $('setup-export').onclick=()=>{
    const record=evidence??JSON.parse(sessionStorage.getItem('usb.setup.lastExport'));
    if(!record)return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='usb-setup-'+record.startedAt+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  view(false);return {begin,update};
}

import {readUsb} from './usb-source.js';
const $=id=>document.getElementById(id),fmt=n=>n.toLocaleString('vi-VN',{maximumFractionDigits:1});
const ns='http://www.w3.org/2000/svg';
function axis(x,y,text,anchor='start'){
  const label=document.createElementNS(ns,'text');label.setAttribute('x',x);label.setAttribute('y',y);
  label.setAttribute('text-anchor',anchor);label.textContent=text;return label;
}
function draw(rows,zero){
  $('trace').setAttribute('d','');$('grid').replaceChildren();
  if(!zero || !rows.length)return;
  const end=rows.at(-1).ms,begin=end-30000,points=rows.filter(p=>p.ms>=begin && p.seq>=zero.last);
  const lo=Math.min(-1000,...points.map(s=>s.raw-zero.raw)),hi=Math.max(1000,...points.map(s=>s.raw-zero.raw));
  const x=t=>80+565*(t-begin)/30000,y=v=>15+154*(hi-v)/(hi-lo);
  for(const v of [lo,0,hi]){
    const line=document.createElementNS(ns,'line');line.setAttribute('x1',80);line.setAttribute('x2',645);
    line.setAttribute('y1',y(v));line.setAttribute('y2',y(v));line.setAttribute('stroke','#d2dfda');
    $('grid').append(line,axis(75,y(v)+4,fmt(v),'end'));
  }
  for(const [v,label] of [[0,'−30 s'],[15,'−15 s'],[30,'Hiện tại']])$('grid').append(axis(x(begin+1000*v),196,label,v===30?'end':'start'));
  let move=true;
  const path=[];
  for(const p of points){
    if(!p.valid){move=true;continue;}
    path.push((move?'M':'L')+x(p.ms).toFixed(1)+' '+y(p.raw-zero.raw).toFixed(1));move=false;
  }
  $('trace').setAttribute('d',path.join(' '));
}
const states={waiting:'Chờ bo gửi dòng RAW. Kiểm tra cáp và đóng Serial Monitor nếu đang mở.',
  stale:'Đã mất mẫu mới. Khi tín hiệu trở lại, thả tay và lấy lại mốc.',saturation:'Cảm biến bão hòa. Thả tải rồi lấy lại mốc.',
  offline:'Nguồn USB trên laptop chưa sẵn sàng. Mở bằng địa chỉ của máy chủ USB.'};
function connectionHint(packet){
  const port=packet.port;
  const hints={
    unselected:'Bấm Kết nối USB và chọn cổng của bo.',
    choosing:'Chọn cổng của bo trong hộp thoại của trình duyệt.',
    choose:'Có cổng nối tiếp nhưng chưa xác định được bo. Đóng cửa sổ chạy Finger Rehab, mở CHON-CONG-USB.cmd và chọn đúng cổng của bo.',
    missing:'Windows chưa thấy '+port+'. Cắm bo bằng cáp USB truyền dữ liệu. Trang sẽ tự nối lại khi cổng xuất hiện.',
    access:'Windows từ chối mở '+port+'. Đóng Serial Monitor hoặc ứng dụng đang dùng cổng, rồi chờ trang tự nối lại.',
    open:'Đã mở '+port+' ở 115200 baud. Đang chờ bo gửi dòng RAW đầu tiên.',
    format:'Có dữ liệu trên '+port+' nhưng chưa đọc được dòng RAW và OFFSET. Kiểm tra định dạng và tốc độ nối tiếp.',
    unavailable:'Chưa mở được '+port+'. Kiểm tra cổng của bo trong Trình quản lý thiết bị Windows.'
  };
  return hints[packet.connection]??states.waiting;
}
import {diagnosticPanel} from './usb-diagnostic.js';
const diagnose=diagnosticPanel($('diagnostic'));
const setup=setupPanel($);let latest=null,drawn='';
const source=readUsb(({packet,zero,delta,capturing,taken})=>{
  latest={packet,zero,capturing,taken};
  diagnose({packet,zero});
  const rows=packet.samples,last=rows.at(-1),live=packet.status==='receiving';
  $('port').textContent=packet.port?packet.port+' · '+packet.baud+' baud':'USB';
  $('tare').disabled=!live || capturing;
  $('delta').textContent=delta===null?'—':fmt(delta);$('raw').textContent=live?fmt(last.raw):'—';
  $('zero').textContent=zero?fmt(zero.raw):'—';
  const profile=setup.update(latest);
  const window=rows.slice(-16),dt=window.at(-1)?.ms-window[0]?.ms;
  $('rate').textContent=live && dt>0?fmt(1000*(window.length-1)/dt)+' dòng/s':'—';
  const state=packet.status==='waiting'?connectionHint(packet):!live?states[packet.status]:capturing?'Đang lấy mốc · '+taken+'/16 mẫu':zero?'Đang nhận tín hiệu so với mốc đã lấy.':'Đã kết nối cảm biến.';
  if($('state').textContent!==state)$('state').textContent=state;
  $('spread').textContent=zero?'Biên độ không tải '+fmt(zero.spread)+' counts.':'';
  $('bench-band').textContent=profile?'Dải giữ '+fmt(profile.threshold)+'–'+fmt(Math.min(profile.cap,Math.floor(profile.threshold*2.5)))+' counts.':'';
  const key=[packet.epoch,last?.seq,zero?.last,packet.status].join('/');
  if(key!==drawn){drawn=key;draw(rows,live?zero:null);}
});
$('tare').onclick=()=>{if(latest){const at=Date.now();setup.begin(latest,at);source.tare(at);}};
window.addEventListener('pagehide',()=>source.stop(),{once:true});

if(['case','training'].some(key=>new URLSearchParams(location.search).has(key)))import('./usb-case.js').then(m=>m.setupCase()).catch(e=>{document.getElementById('case-name').textContent='Chưa liên kết hồ sơ · '+e.message;});
