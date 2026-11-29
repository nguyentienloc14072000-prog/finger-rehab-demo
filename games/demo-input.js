import {rawGame} from './raw-game.js';

export function usbGamePanel({makeCourse}={}) {
  const threshold=12000;
  const game=rawGame(threshold),course=makeCourse?.(threshold);
  const panel=document.getElementById('session-panel'),notice=document.getElementById('notice');
  document.getElementById('identity').textContent='Chơi thử · Lực mô phỏng';
  document.getElementById('preview').hidden=true;
  const hold=document.createElement('button'),toggle=document.createElement('button');
  hold.type=toggle.type='button';hold.className='primary';hold.id='press';
  hold.textContent='Giữ để ấn';toggle.textContent='Tạm dừng';
  const stats=document.createElement('output');stats.id='demo-reading';
  panel.classList.add('demo-controls');panel.append(hold,toggle,stats);
  const samples=[],zero={last:0,raw:0};let seq=0,pointer=null,keyHeld=false,paused=false;
  const gameId=document.body.dataset.game;
  const rest=gameId==='sky'?'Giữ nút hoặc phím cách khi chim bay ngang để né.':
    gameId==='garden'?'Giữ nút hoặc phím cách để tưới cây. Khi tưới đủ, thả để hoa nở.':
    'Giữ nút hoặc phím cách để nắm quả. Khi nắm chắc, thả để hái táo.';
  function sample(){
    const now=Date.now(),raw=!paused && (pointer!==null || keyHeld)?threshold:0;
    const point={seq:seq++,ms:now,raw,valid:true};
    samples.push(point);if(samples.length>96)samples.shift();
    if(!paused)game.observe(point,zero.raw,1600);
    course?.packet({now,epoch:'manual',staleMs:1600,status:'receiving',samples},zero,now);
    stats.textContent=raw.toLocaleString('vi-VN')+' RAW mô phỏng · '+game.state.count+' lần ấn–thả';
    notice.textContent=paused?'Đã tạm dừng.':raw && game.state.phase==='release' && gameId!=='sky'?'Đã giữ đủ. Thả để hoàn thành lượt.':rest;
    hold.setAttribute('aria-pressed',String(raw>0));
  }
  function release(){pointer=null;keyHeld=false;sample();}
  function pause(){
    course?.pause(Date.now());paused=true;game.disarm();release();
    hold.disabled=true;toggle.textContent='Tiếp tục';
  }
  toggle.addEventListener('click',()=>{
    if(!paused){pause();return;}
    paused=false;hold.disabled=false;toggle.textContent='Tạm dừng';course?.resume(Date.now());sample();
  });
  hold.addEventListener('pointerdown',e=>{
    if(paused || pointer!==null || e.button!==0)return;
    pointer=e.pointerId;hold.setPointerCapture(pointer);sample();
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture'])hold.addEventListener(name,e=>{
    if(e.pointerId===pointer){pointer=null;sample();}
  });
  window.addEventListener('keydown',e=>{
    if(e.code!=='Space' || paused || (e.target.closest?.('button,a,input,select') && e.target!==hold))return;
    e.preventDefault();if(!e.repeat){keyHeld=true;sample();}
  });
  window.addEventListener('keyup',e=>{if(e.code==='Space' && keyHeld){keyHeld=false;sample();}});
  window.addEventListener('blur',release);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  let timer=setInterval(sample,50);
  window.addEventListener('pagehide',()=>{clearInterval(timer);timer=null;});
  window.addEventListener('pageshow',()=>{if(timer===null)timer=setInterval(sample,50);});
  sample();
  return {get state(){return {active:!paused,...game.state};},course,pause};
}
export const rawGameRequested=()=>true;

