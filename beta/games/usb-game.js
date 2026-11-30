import {forceScale,missReasons} from './force-scale.js';
import {readUsb} from '../usb-source.js';
import {cycleChime,bindSound} from './chime.js';

const maxCounts=8388607;
const bounded=(n,min,max)=>Number.isSafeInteger(n) && n>=min && n<=max;
const clamp=n=>Math.min(1,Math.max(0,n));

export function rawDose(threshold=12000,{cap=Math.min(maxCounts,threshold*3),goal=4,seconds=180,rest=0,holdMs=800}={}){
  if(!bounded(threshold,100,maxCounts) || !bounded(cap,threshold,maxCounts) ||
    !bounded(goal,1,100) || !bounded(seconds,1,1800) || !bounded(rest,0,60) || !bounded(holdMs,100,60000))
    throw new RangeError('Kiểm tra ngưỡng, giới hạn trên, số lượt và thời gian tại trang Cảm biến USB.');
  return Object.freeze({threshold,cap,goal,seconds,rest,holdMs,high:Math.min(cap,Math.floor(threshold*2.5)),release:threshold*.25});
}

function sampleFault(point,zero,staleMs,previous){
  if(!Number.isSafeInteger(point.seq) || point.seq<0 || !Number.isFinite(point.ms) ||
    !Number.isFinite(staleMs) || staleMs<=0)return 'clock';
  if(point.raw===maxCounts || point.raw===-8388608)return 'saturation';
  if(point.valid!==true || !bounded(point.raw,-8388607,maxCounts-1) || !Number.isFinite(zero))return 'invalid';
  if(previous && point.seq!==previous.seq+1)return 'gap';
  if(previous && point.ms<=previous.ms)return 'clock';
  if(previous && point.ms-previous.ms>staleMs)return 'gap';
  return null;
}

// Host acquisition times alone advance the hold and between-repetition rest.
// Reading state or drawing another frame cannot complete either interval.
export function rawGame(threshold,options={}){
  const dose=rawDose(threshold,options);
  let count=0,phase='release',reason=null,finished=false,active=false;
  let low=0,holdStart=null,qualified=false,resting=false,restFrom=null,last=null;
  let attempted=false,miss=null,outcome=null;
  let ratio=0,level=0,fraction=0,inZone=false;
  function disarm(){
    attempted=false;miss=null;low=0;holdStart=null;qualified=false;fraction=0;inZone=false;
    ratio=0;level=0;restFrom=null;last=null;active=false;
    phase=finished?'finished':resting?'rest':'release';
  }
  function pause(cause){
    if(finished)return;
    reason=cause;disarm();
  }
  function resume(){if(!finished){reason=null;disarm();}}
  function stop(cause){if(!finished){finished=true;resting=false;reason=cause;disarm();}}
  function observe(point,zero,staleMs){
    if(finished || reason)return;
    const fault=sampleFault(point,zero,staleMs,last),delta=point.raw-zero;
    if(fault || delta>dose.cap || delta < -dose.threshold){pause(fault??'range');return;}
    last=point;active=true;level=clamp(delta/dose.threshold);ratio=clamp(delta/dose.cap);
    const released=delta<=dose.release;
    if(resting){
      if(!released)restFrom=null;
      else restFrom??=point.ms;
      if(restFrom===null || point.ms-restFrom<dose.rest*1000)return;
      resting=false;low=1;
    }
    if(released){
      if(attempted)outcome=qualified?'complete':miss??(holdStart===null?'under-band':'short-hold');
      attempted=false;miss=null;
      if(qualified){
        count++;
        if(count===dose.goal){stop('dose');return;}
        resting=dose.rest>0;restFrom=point.ms;low=0;
      }
      qualified=false;holdStart=null;fraction=0;inZone=false;
      low=Math.min(2,low+1);phase=resting?'rest':low===2?'ready':'release';
      return;
    }
    if(low<2){low=0;phase='release';return;}
    attempted=true;
    inZone=delta>=dose.threshold && delta<=dose.high;
    if(delta>dose.high){
      miss='over-band';qualified=false;holdStart=null;fraction=0;phase='decrease';
    }else if(qualified){
      phase='release';
    }else if(inZone){
      holdStart??=point.ms;fraction=clamp((point.ms-holdStart)/dose.holdMs);
      qualified=fraction===1;phase=qualified?'release':'hold';
    }else{
      if(holdStart!==null)miss='short-hold';
      holdStart=null;fraction=0;phase='press';
    }
  }
  return {observe,disarm,pause,resume,stop,get state(){
    return {goal:dose.goal,count,outcome,phase,active,level,inZone,fraction,ratio,resting,finished,reason};
  }};
}

// One admission boundary for ring snapshots, local controls and browser timers.
// The recorder uses the signed sample and its epoch's zero even for rejected rows.
export function rawRun(dose,startedAt,course){
  const game=rawGame(dose.threshold,dose),deadline=startedAt+1000*dose.seconds,journal=[];
  let epoch=null,zero=null,cursor=null,previous=null,boundary=startedAt,expires=-Infinity;
  let connected=false,lowChecks=0,firstCheck=null,delta=null,endedAt=null,lastTick=startedAt;
  function finish(reason,at){
    if(game.state.finished)return;
    game.stop(reason);endedAt=at;course?.pause(at);
  }
  function pause(reason,now,courseCutoff=now){
    if(game.state.finished)return;
    course?.pause(courseCutoff);
    game.pause(reason);boundary=now;lowChecks=0;firstCheck=null;
  }
  function tick(now){
    if(game.state.finished)return;
    if(now>=deadline){finish('time-limit',deadline);return;}
    if(now<lastTick){pause('clock',lastTick);connected=false;}
    lastTick=Math.max(lastTick,now);
    if(connected && now>expires){
      connected=false;delta=null;pause('stale',now,expires);
    }
  }
  function canResume(now){
    if(game.state.finished || !game.state.reason || !connected || now>expires)return false;
    return lowChecks>=2 && now<=firstCheck;
  }
  function resume(now){
    tick(now);
    if(!canResume(now))return false;
    boundary=now;game.resume();lowChecks=0;firstCheck=null;course?.resume(now);
    return true;
  }
  function packet({packet:p,zero:z},now){
    tick(now);
    if(game.state.finished){course?.packet(p,z,now);return;}
    const tail=p.samples.at(-1);
    const changed=epoch!==null && p.epoch!=null && epoch!==p.epoch;
    if(changed){
      pause('source',now,previous?.ms??now);cursor=null;previous=null;zero=null;
    }
    if(p.epoch!=null)epoch=p.epoch;
    const known=z && Number.isFinite(z.raw) && z.epoch===epoch;
    if(known){
      if(zero && (zero.last!==z.last || zero.raw!==z.raw))pause('source',now);
      zero=z;
    }
    const offline=p.status!=='receiving';
    connected=!!(known && !offline && tail?.valid===true && tail.ms<=now && now<=tail.ms+p.staleMs);
    delta=connected?tail.raw-zero.raw:null;
    expires=connected?tail.ms+p.staleMs:-Infinity;
    let packetFault=null;
    if(offline)packetFault=p.status==='saturation'?'saturation':p.status==='stale'?'stale':'disconnect';
    else if(!connected)packetFault=!known?'zero':tail?.ms>now?'clock':'stale';
    if(packetFault)pause(packetFault,now,previous?.ms??now);

    // A snapshot may include samples from before the game opened. Keep
    // their sequence cursor, but archive only the rows inside the session.
    for(const point of p.samples){
      if(cursor!==null && point.seq<=cursor)continue;
      const prior=previous;
      previous=point;cursor=point.seq;
      if(point.ms<startedAt)continue;
      const rawZero=zero?.raw,value=rawZero==null?null:point.raw-rawZero;
      const fault=sampleFault(point,rawZero,p.staleMs,prior);
      const outside=value!==null && (value>dose.cap || value < -dose.threshold);
      let disposition=packetFault;
      if(!disposition && point.ms<=boundary)disposition='boundary';
      if(!disposition){
        const invalid=fault??(point.ms>now?'clock':now-point.ms>p.staleMs?'stale':outside?'range':null);
        if(invalid){
          disposition=invalid;pause(invalid,now,prior?.ms??now);
        }else if(game.state.reason){
          disposition=game.state.reason;
          if(value<=dose.release){
            if(lowChecks>0 && now<=firstCheck && prior){
              lowChecks=2;firstCheck=prior.ms+p.staleMs;
            }else{lowChecks=1;firstCheck=point.ms+p.staleMs;}
          }else{lowChecks=0;firstCheck=null;}
        }else{
          game.observe(point,rawZero,p.staleMs);
          disposition='sample';
          if(game.state.finished){endedAt=point.ms;course?.pause(point.ms);}
        }
      }
      journal.push([point.seq,point.ms,point.raw,rawZero,value,Number(disposition!=='sample'),game.state.count,
        Number(point.valid===true),disposition,epoch]);
      if(journal.length>=150000)finish('journal-limit',now);
      if(game.state.finished)break;
    }
    course?.packet(p,z,now);
  }
  function csv(){
    const columns='seq,host_received_ms,raw_counts,zero_counts,delta_counts,paused,press_release_count,source_valid,sample_status,source_epoch,'+
      'goal,threshold_counts,band_high_counts,cap_counts,hold_ms,rest_s,time_limit_s,start_ms,end_ms,end_reason,final_count';
    const suffix=[dose.goal,dose.threshold,dose.high,dose.cap,dose.holdMs,dose.rest,dose.seconds,startedAt,endedAt,game.state.reason,game.state.count];
    const escape=value=>'"'+String(value).replaceAll('"','""')+'"';
    return [columns,...journal.map(row=>[...row,...suffix].map(v=>typeof v==='string' && /[",\r\n]/.test(v)?escape(v):v).join(','))].join('\r\n')+'\r\n';
  }
  return {packet,tick,canResume,resume,csv,pause(now){tick(now);if(!game.state.reason)pause('manual',now);},
    stop(now,reason='user-stop'){tick(now);finish(reason,now);},
    get state(){return game.state;},get connected(){return connected;},get delta(){return delta;},
    get wakeAt(){return Math.min(deadline,connected?expires+1:Infinity);},get endedAt(){return endedAt;},get rows(){return journal.length;}};
}

export const rawGameRequested=()=>false;
const format=n=>n.toLocaleString('vi-VN',{maximumFractionDigits:1});
const labels={ready:'Ấn nhẹ',press:'Ấn nhẹ',hold:'Giữ trong dải',release:'Thả tay',rest:'Nghỉ',decrease:'Giảm lực'};
const reasons={dose:'Đủ số lượt','time-limit':'Hết thời gian','user-stop':'Đã dừng lượt USB',pain:'Dừng do đau hoặc mệt',
  'journal-limit':'Đã đầy nhật ký',source:'Nguồn hoặc mốc đã đổi',range:'Ngoài giới hạn counts',gap:'Thiếu mẫu',
  stale:'Chờ tín hiệu',disconnect:'Chờ tín hiệu',zero:'Chờ mốc 0',saturation:'Cảm biến bão hòa',
  invalid:'Mẫu không hợp lệ',clock:'Thời gian mẫu không hợp lệ'};

export function usbGamePanel({makeCourse}={}){
  const query=new URLSearchParams(location.search),$=id=>document.getElementById(id);
  const element=(tag,content)=>{const el=document.createElement(tag);if(content)el.textContent=content;return el;};
  const panel=$('session-panel'),back=$('back');
  $('identity').textContent='Bàn thử USB · RAW';
  back.href='/usb';back.textContent='Cảm biến USB';$('preview').hidden=true;
  let dose;
  try{
    const value=key=>query.has(key)?Number(query.get(key)):undefined;
    dose=rawDose(value('span'),{cap:value('cap'),goal:value('goal'),seconds:value('seconds'),rest:value('rest'),holdMs:value('holdMs')});
  }catch(error){
    $('notice').textContent=error.message;
    // Keep all renderer entry points usable when a bookmarked setup is invalid.
    return {state:{...rawGame(12000).state,finished:true},course:makeCourse?.(12000),pause(){}};
  }
  const course=makeCourse?.(dose.threshold,dose.high),run=rawRun(dose,Date.now(),course),chime=cycleChime();
  const cue=element('strong'),band=element('span'),count=element('strong'),bar=element('progress');
  cue.id='cue';cue.setAttribute('role','status');count.id='count';bar.max=dose.goal;
  bar.setAttribute('aria-label','Tiến độ lượt thử');band.className='force-zone';
  const hud=element('div');hud.className='dose-hud';hud.append(cue,band,count,bar);
  const scale=forceScale(hud,'counts');
  const tech=element('details'),score=element('span'),reading=element('span'),settings=element('span');
  count.append(score,document.createTextNode(' / '+dose.goal));
  tech.className='dose-tech';tech.append(element('summary','Chi tiết bàn thử'),reading,settings);
  settings.textContent='Dải '+format(dose.threshold)+'–'+format(dose.high)+' counts · Giới hạn '+format(dose.cap)+
    ' counts · Giữ '+format(dose.holdMs/1000)+' s · Nghỉ '+dose.rest+' s · Hạn '+dose.seconds+' s';
  const actions=element('div');actions.className='dose-actions';
  function button(label,fn){const b=element('button',label);b.type='button';b.onclick=fn;actions.append(b);return b;}
  let timer,closed=false,source=null,capturing=false,needsZero=false;
  const pause=()=>{run.pause(Date.now());update();};
  const toggle=button('Tạm dừng',()=>{if(run.state.reason){run.resume(Date.now());update();}else pause();});
  const tare=button('Thả tay · Lấy lại mốc 0',()=>source?.tare());
  const end=button('Dừng lượt USB',()=>stop('user-stop')),pain=button('Đau/mệt · Dừng ngay',()=>stop('pain'));
  pain.className='pain';
  const download=button('Tải mẫu RAW',()=>{
    const url=URL.createObjectURL(new Blob([run.csv()],{type:'text/csv;charset=utf-8'}));
    const a=element('a');a.href=url;a.download='finger-rehab-raw.csv';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  panel.replaceChildren(hud,actions,tech);
  bindSound($('sound'),chime,message=>{$('notice').textContent=message;});
  function stop(reason){run.stop(Date.now(),reason);update();}
  function close(){closed=true;clearTimeout(timer);source?.stop();}
  function update(){
    const now=Date.now();run.tick(now);
    const s=run.state,paused=!!s.reason && !s.finished;
    cue.textContent=s.finished?reasons[s.reason]:paused?'Tạm dừng · '+(reasons[s.reason]??'Thả tay'):labels[s.phase];
    cue.dataset.direction=s.finished?'finished':paused?'paused':s.phase;
    bar.value=s.count;scale(s.active&&!paused&&!s.finished?run.delta:null,dose.threshold,dose.high,dose.cap);
    $('earned').textContent=s.outcome==='complete'?'Đã tính lượt ấn–giữ–thả.':s.outcome?'Lượt chưa tính. '+missReasons[s.outcome]:'';
    band.textContent=s.finished?'Kết thúc':!run.connected?'Chờ RAW':paused?'Đang dừng':s.resting?'Đang nghỉ':
      s.inZone?'Trong dải':run.delta>dose.high?'Trên dải':'Dưới dải';
    score.textContent=s.count+' lần ấn–thả';
    reading.textContent=run.delta===null?'Chưa có mẫu mới':format(run.delta)+' counts';
    $('notice').textContent=s.reason==='manual'?'Đã tạm dừng. Thả tay trước khi tiếp tục.':
      paused?capturing?'Đang lấy mốc 0 · giữ tay thả.':needsZero?'Thả tay rồi lấy lại mốc 0.':'Thả tay và xác nhận tiếp tục.':'';
    toggle.textContent=paused?'Tiếp tục':'Tạm dừng';toggle.disabled=s.finished || (paused && !run.canResume(now));
    tare.hidden=!needsZero || s.finished;tare.disabled=capturing;
    end.disabled=pain.disabled=s.finished;download.hidden=!s.finished || !run.rows;
    chime.observe({validCount:s.count,status:paused?'paused':s.finished?'ended':'running',reason:s.reason});
    clearTimeout(timer);
    if(!closed && !s.finished)timer=setTimeout(update,Math.max(1,run.wakeAt-now));
    if(s.finished && !course)close();
  }
  source=readUsb(state=>{
    if(closed)return;
    run.packet(state,Date.now());capturing=state.capturing;needsZero=!state.zero && state.packet.status==='receiving';
    update();
    if(run.state.finished && (!course || !Number.isFinite(state.packet.now) || state.packet.now>=run.endedAt))close();
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  window.addEventListener('pagehide',close,{once:true});
  if(document.hidden)pause();else update();
  return {get state(){
    const state=run.state;
    if(!state.finished && Date.now()>=run.wakeAt){update();return run.state;}
    return state;
  },dose,course,pause};
}
