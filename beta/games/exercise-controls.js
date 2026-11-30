import {api,fingerNames,handNames} from '../api.js';
import {bindPress} from '../training-session.js';
import {trainingDeviceChooser} from './network-device.js';
import {forceScale,missReasons} from './force-scale.js';
import {bindSound} from './chime.js';

const $=id=>document.getElementById(id);
const fmt=n=>Number.isFinite(n)?n.toLocaleString('vi-VN',{maximumFractionDigits:2}):'—';
const say=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
const sources={manual:'Điều khiển tay mô phỏng',simulator:'Bộ mô phỏng',esp32:'Thiết bị ESP32',replay:'Phát lại bản ghi'};
const activities={sky:'Sky Journey',garden:'Garden',harvest:'Harvest',assessment:'Đánh giá'};
const sessionLink=id=>'/session?'+new URLSearchParams({session:id});
function sourceText(s){
  if(s.source!=='replay')return sources[s.source]??s.source;
  return sources.replay+' · Nguồn gốc: '+(sources[s.metadata?.recorded?.source]??'Chưa rõ')+' · '+s.recordingId.slice(0,8);
}

function recordingChooser(plan,enabled){
  const source=$('source'),select=$('recording'),more=$('more-recordings'),status=$('recording-status');
  let revision=0,before=null;
  async function refresh(append=false){
    const token=++revision,replay=enabled && source.value==='replay';
    $('replay-fields').hidden=!replay;select.disabled=!replay;select.required=replay;
    if(!append){before=null;select.replaceChildren(new Option('Chọn bản ghi',''));}
    more.hidden=true;say(status,'');
    if(!replay)return;
    const q=new URLSearchParams({hand:plan.hand,finger:plan.finger});
    if(before)q.set('before',before);
    say(status,'Đang tải bản ghi…');
    try{
      const page=await api('/patients/'+encodeURIComponent(plan.patientId)+'/history?'+q);
      if(revision!==token)return;
      for(const s of page.items){
        const state=s.status==='completed'?'Hoàn thành':'Gián đoạn';
        const label=[new Date(s.startedMs).toLocaleString('vi-VN'),sources[s.source],activities[s.activity]??s.activity,state,s.id.slice(0,8)];
        select.add(new Option(label.join(' · '),s.id));
      }
      before=page.next;more.hidden=!before;say(status,select.options.length===1?'Chưa có bản ghi đã chốt cho tay và ngón này.':'');
    }catch(error){
      if(revision!==token)return;
      say(status,error.message);more.hidden=false;
    }
  }
  if(enabled){
    source.add(new Option(sources.replay,'replay'));
    source.addEventListener('change',()=>refresh());
    more.onclick=()=>refresh(!!before);
  }
  return {refresh,selected:()=>select.value};
}

const defaultCues={preview:'Xem trước',waiting:'Chờ mẫu lực mới.',hold:'Giữ lực trong dải.',increase:'Tăng lực nhẹ đến dải mục tiêu.',
  decrease:'Giảm lực về dải mục tiêu.',release:'Thả lực về mức nghỉ.',rest:'Nghỉ và thả hết lực.',ended:'Đang lưu kết quả…'};
const reasons={pain:'Dừng do đau','user-stop':'Dừng theo yêu cầu','time-limit':'Hết thời gian',dose:'Đủ số lần',
  abandoned:'Gián đoạn kết nối',incomplete:'Chưa đủ chu kỳ',excess:'Đã vượt giới hạn lực',gap:'Thiếu mẫu lực',stale:'Thiếu mẫu mới',
  saturation:'Cảm biến đã bão hòa',disconnect:'Đã mất kết nối với nguồn lực',invalid:'Mẫu lực không hợp lệ',
  clock:'Mốc thời gian mẫu không hợp lệ',range:'Số đo ngoài phạm vi hiệu chuẩn','upload-stale':'Máy chủ chưa xác nhận mẫu'};
export function exerciseControls(plan,person,journey,canStart,chime,labels){
  const deviceChoice=trainingDeviceChooser(plan);
  const cues={...defaultCues,...labels.cues},chooser=recordingChooser(plan,journey.canReplay && !plan.practice);
  const p=plan.protocol,position=handNames[plan.hand]+' · '+fingerNames[plan.finger];
  $('launch').hidden=false;$('preview').hidden=true;say($('notice'),'');
  say($('identity'),person.name+' · '+position+' · Bài đã giao');$('back').href='/plans?'+new URLSearchParams({patient:person.id,hand:plan.hand,finger:plan.finger});
  say($('back'),'Kế hoạch');say($('plan-name'),p.name);
  say($('prescription'),'Mục tiêu '+fmt(p.targetN)+' N · Dải '+fmt(p.lowN)+'–'+fmt(p.highN)+' N · Giữ '+fmt(p.holdMs/1000)+' s · '+p.repsPerSet*p.sets+' lần');
  say($('posture'),p.posture);say($('confirmation'),'Xác nhận '+position.toLocaleLowerCase('vi'));
  if(plan.practice){
    say($('identity'),'Chơi thử · Lực mô phỏng');$('back').href='/finger-rehab-demo/beta/index.html';say($('back'),'Chọn trò chơi');
    $('source').value='manual';$('confirmed').checked=true;$('confirmed').closest('label').hidden=true;say($('posture'),'Giữ nút ấn bằng chuột, chạm hoặc phím cách. Thả khi có lời nhắc. Chọn Bộ mô phỏng để xem tự chạy.');
  }
  const scale=forceScale($('active').querySelector('.dose-hud'),'N');
  let currentRemaining=p.timeLimitMs,outcome=null,current=null,starting=false,manual=false,replay=false,lastCount=0,pressed=false;
  bindSound($('sound'),chime,message=>say($('notice'),message));
  function setDemand(n){
    $('demand').value=String(n);say($('demand-label'),fmt(n)+' N');say($('press'),'Giữ để ấn '+fmt(n)+' N');
  }
  $('demand').max=String(p.limitN);setDemand(p.targetN);
  $('demand').oninput=()=>{setDemand(Number($('demand').value));if(pressed)journey.controls?.demand?.(Number($('demand').value));};
  bindPress($('press'),()=>{pressed=true;journey.controls?.demand?.(Number($('demand').value));},
    ()=>{pressed=false;journey.controls?.release?.();});
  function result(value){
    const session=current.session;
    $('session-result').href=sessionLink(value.id);
    $('original-result').hidden=session.source!=='replay';
    if(session.source==='replay')$('original-result').href=sessionLink(session.recordingId);
    current=null;$('active').hidden=true;$('summary').hidden=false;
    say($('summary-title'),value.status==='completed'?labels.saved:labels.interrupted);
    const duration=Math.round((value.durationMs??(p.timeLimitMs-currentRemaining))/1000);
    const m=value.metrics;say($('result'),(reasons[value.reason]??'Đã kết thúc')+' · '+m.valid+'/'+m.prescribed+' lần hợp lệ · '+duration+' giây · Trung bình đỉnh '+fmt(m.meanPeakN)+' N · '+sourceText(session));
    if(plan.practice){
      say($('summary-title'),'Kết quả chơi thử');say($('result'),(reasons[value.reason]??'Đã kết thúc')+' · '+m.valid+'/'+m.prescribed+' lần hợp lệ · '+Math.round(value.durationMs/1000)+' giây · Kết quả mô phỏng.');
      $('session-result').href='/finger-rehab-demo/beta/index.html';say($('session-result'),'Chọn trò chơi');$('again').hidden=true;
    }else labels.onSaved?.(value);
    $('summary-title').focus();
  }
  $('launch').onsubmit=async event=>{
    event.preventDefault();if(starting || current)return;
    if(!canStart()){say($('notice'),'Cần khôi phục cảnh 3D trước khi bắt đầu.');return;}
    const source=$('source').value;
    starting=true;outcome=null;currentRemaining=p.timeLimitMs;chime.reset();lastCount=0;say($('earned'),'');$('start').disabled=true;$('launch').inert=true;
    manual=source==='manual';replay=source==='replay';setDemand(p.targetN);
    try{
      current=await journey.start({hand:plan.hand,finger:plan.finger,source,device:source==='esp32'?deviceChoice():undefined,sampleHz:10,recordingId:replay?chooser.selected():undefined});
      $('launch').hidden=true;$('summary').hidden=true;$('active').hidden=false;say($('notice'),'');
      $('manual-force').hidden=!manual;$('press').hidden=!manual;say($('origin'),sourceText(current.session));
      if(canStart() && !document.hidden)(manual?$('press'):$('pause')).focus();
      else current.controls.pause();
      current.controls.finished.then(result).catch(error=>{
        current=null;$('active').hidden=true;$('launch').hidden=false;say($('notice'),error.message);$('start').focus();
      });
    }catch(error){say($('notice'),error.message);}
    finally{starting=false;$('start').disabled=false;$('launch').inert=false;}
  };
  $('again').onclick=()=>{
    journey.resetPreview();say($('earned'),'');say($('notice'),'');$('summary').hidden=true;$('launch').hidden=false;$('confirmed').checked=false;$('confirmed').focus();
    if(journey.canReplay)chooser.refresh();
  };
  $('pause').onclick=()=>{journey.controls?.pause();if(!$('check').hidden)$('check').focus();};
  $('check').onclick=()=>{
    if(!canStart()){say($('notice'),'Cần khôi phục cảnh 3D trước khi kiểm tra nguồn.');return;}
    say($('notice'),'');$('cue').focus();journey.controls?.check();
  };
  $('resume').onclick=()=>{
    if(!canStart()){say($('notice'),'Cần khôi phục cảnh 3D trước khi tiếp tục.');return;}
    journey.controls?.confirm();
    if(journey.reading?.status==='running'){say($('notice'),'');(manual?$('press'):$('pause')).focus();}
  };
  $('pain').onclick=()=>journey.controls?.stop('pain');$('stop').onclick=()=>journey.controls?.stop();
  document.addEventListener('visibilitychange',()=>{if(document.hidden && current)journey.controls?.pause();});
  return ({reading:s,transport,checking})=>{
    if(!s)return;
    const paused=s.status==='paused',ended=s.status==='ended',offline=transport.transportStale;
    const focus=document.activeElement;
    $('pause').hidden=paused||ended;$('check').hidden=!paused || (checking && s.canResume);
    $('check').disabled=offline;$('resume').hidden=!paused || !checking;$('resume').disabled=offline||!s.canResume;
    $('press').disabled=paused||ended;$('demand').disabled=paused||ended;$('pain').disabled=ended;$('stop').disabled=ended;
    if(ended || paused){pressed=false;}
    if(paused && !checking && !offline && [$('press'),$('pause'),$('resume')].includes(focus))$('check').focus();
    if(paused && checking && s.canResume && !offline && [$('cue'),$('check')].includes(focus))$('resume').focus();
    say($('force'),fmt(s.forceN)+' N');const zone=s.zone??p;
    currentRemaining=s.remainingMs;scale(paused||ended?null:s.forceN,zone.lowN,zone.highN,p.limitN);
    if(s.outcome && s.outcome!==outcome){outcome=s.outcome;if(!outcome.valid)say($('earned'),'Lần '+outcome.index+' chưa tính. '+(missReasons[outcome.reason]??reasons[outcome.reason]??'Chu kỳ bị gián đoạn.'));}
    say($('band'),'◇ Mục tiêu '+fmt(zone.targetN)+' N · Dải '+fmt(zone.lowN)+'–'+fmt(zone.highN)+' N');
    say($('count'),s.validCount+'/'+s.goal+' lần');say($('time'),Math.ceil(s.remainingMs/1000)+' s');
    if(s.validCount!==lastCount){
      say($('earned'),s.validCount>0?'Đã hoàn tất '+s.validCount+' lần ấn–giữ–thả.':'');
      lastCount=s.validCount;
    }
    say($('hold'),s.phase==='HOLD'?'Đã giữ '+fmt(s.holdFraction*p.holdMs/1000)+' / '+fmt(p.holdMs/1000)+' s':
      s.phase==='RELEASE'?'Đến pha thả':'');
    const release=s.phase==='RELEASE' || (s.phase==='REST' && !s.armed && s.forceN>p.releaseN);
    const measured=Number.isFinite(s.forceN);
    const cue=ended?'ended':paused?'paused':!measured?'waiting':s.resting?'rest':release?'release':
      s.inZone?'hold':s.forceN>zone.highN?'decrease':'increase';
    $('cue').dataset.direction=cue;
    say($('zone-label'),ended?'Kết thúc':paused?'Đang dừng':!measured?'Chờ mẫu':s.resting?'Đang nghỉ':
      s.inZone?'Trong dải':s.forceN>zone.highN?'Trên dải':'Dưới dải');
    $('dose-progress').max=s.goal;$('dose-progress').value=s.validCount;
    if(replay){
      say($('cue'),ended?cues.ended:offline?'Chờ máy chủ xác nhận lô mẫu.':paused?
        (checking?(s.canResume?'Đã nhận hai mẫu thả từ bản ghi.':'Đang chờ mẫu thả từ bản ghi.'):'Đã tạm dừng phát lại. Kiểm tra nguồn để tiếp tục.'):
        s.availability?'Mẫu lưu trữ không dùng để tính lực.':'Đang phát theo thời gian của bản ghi.');
    }else say($('cue'),paused?(offline?'Chờ máy chủ xác nhận lô mẫu.':checking?(s.canResume?'Đã nhận hai mẫu thả mới.':'Thả hết lực để xác nhận nguồn.'):
      (reasons[s.reason]??'Đã tạm dừng')+'. Kiểm tra nguồn để tiếp tục.'):cues[cue]??'');
  };
}
