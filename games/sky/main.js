import * as T from '../../vendor/three.module.js';
import {exampleProtocol} from '../../shared/protocol.js';
import {skyFlight,birdCourse} from './state.js';
import {createSwallow} from './bird.js';
import {createSkyWorld} from './world.js';
import {createBalloon} from './character.js';
import {skyCamera} from './cameras.js';
import {altitudeGuide} from './feedback.js';
import {motionPreference} from '../motion.js';
import {rawGameRequested,usbGamePanel} from '../demo-input.js';

const stage=document.getElementById('stage'),canvas=document.getElementById('view');
const errorBox=document.getElementById('view-error'),reduced=motionPreference(document.getElementById('motion'));
let renderer=null,ready=false,journey=null,previous=null,drawCount=0,pixelBudget=500000,framePeriod=1000/40,lastDisplay=null;
let nextFrame=0;
const preview=skyFlight(exampleProtocol);
const usb=rawGameRequested()?usbGamePanel({makeCourse:birdCourse,playCue:level=>level>=1?
  'Đã đạt ngưỡng né chim.':'Ấn để bay lên. Đạt ngưỡng khi chim tới để né.'}):null;
// Dimensionless scene input. No force in newtons is inferred from ADC counts.
const usbFlight=usb?skyFlight({targetN:.65,limitN:1,lowN:.5,highN:1,releaseN:.15}):null;
const world=createSkyWorld(),balloon=createBalloon(),view=skyCamera(),guide=usb?null:altitudeGuide();
const swallow=usb?createSwallow():null;
const courseReadout=document.getElementById('course-readout');
if(usb){courseReadout.hidden=false;world.scene.add(swallow.root);}
world.scene.add(balloon.root);
if(guide)world.scene.add(guide.root);
function resize(){
  const {width,height}=stage.getBoundingClientRect();
  if(width<1 || height<1)return;
  const dpr=Math.min(devicePixelRatio,1.5,Math.sqrt(pixelBudget/(width*height)));
  renderer.setPixelRatio(dpr);renderer.setSize(width,height,false);view.resize(width,height);
  lastDisplay=null;
}
function draw(now){
  if(!ready)return;
  if(previous!==null && now<nextFrame-1)return;
  nextFrame=now+framePeriod-Math.max(0,now-nextFrame)%framePeriod;
  const dt=previous===null?0:(now-previous)/1000;previous=now;
  if(drawCount>0 && drawCount%18===0 && dt>.055 && pixelBudget>190000){pixelBudget=Math.max(190000,pixelBudget*.78);resize();}
  const quiet=reduced(),options={reducedMotion:quiet};
  const raw=usb?.state;
  // Ignore small rest drift. Travel speed reaches its maximum at the selected threshold.
  if(raw)options.travelInput=Math.max(0,(raw.level-.25)/.75);
  const reading=raw?{status:raw.active?'running':'paused',forceN:raw.level,validCount:raw.count,
    phase:raw.phase==='release'?'RELEASE':'HOLD',inZone:raw.level>=.5,holdFraction:raw.fraction}:journey?.reading;
  const frame=usbFlight?usbFlight.step(Math.min(dt,.20),reading,options):journey?journey.step(dt,options):preview.step(dt,null,options);
  const encounter=usb?.course.frame(Date.now());
  if(encounter){
    swallow.update(encounter,frame,raw.level>=1,quiet);
    const message=!encounter.active?'Đường bay đang chờ':encounter.outcome==='hit'?'Va chạm với chim':
      encounter.outcome==='passed'?'Đã né chim!':encounter.outcome==='unknown'?'Thiếu mẫu tại lúc chim tới':
      encounter.checking?'Chim đang bay ngang':'Chim tới sau '+Math.ceil(encounter.untilCrossing)+' giây';
    const progress=message+' · Đã né '+encounter.passed+' · Va chạm '+encounter.hits;
    if(courseReadout.textContent!==progress){
      courseReadout.textContent=progress;
      courseReadout.dataset.outcome=encounter.outcome??'approach';
    }
  }
  world.update(frame,quiet);
  if(quiet || reading?.status==='paused' || reading?.status==='ended'){
    // When only the HTML controls change, a stationary view needs no new GPU work.
    const values=[quiet,reading?.status,Math.round(frame.height*1000),Math.round(frame.lowHeight*1000),
      Math.round(frame.highHeight*1000),Math.round(frame.targetHeight*1000),Math.floor((reading?.holdFraction??0)*4),
      quiet?0:frame.celebration,encounter?.active?Math.round(encounter.elapsed*15):null];
    if(lastDisplay && values.every((value,index)=>value===lastDisplay[index]))return;
    lastDisplay=values;
  }else lastDisplay=null;
  balloon.update(frame,quiet);
  if(encounter?.outcome==='hit' && !quiet){
    const sinceHit=-encounter.untilCrossing;
    balloon.root.rotation.z=.09*Math.sin(sinceHit*16)*Math.exp(-sinceHit*4);
  }else balloon.root.rotation.z=0;
  view.follow(frame,quiet);
  guide?.update(frame,reading,quiet,view.camera.aspect<.85);
  renderer.render(world.scene,view.camera);
  if(++drawCount===1)canvas.dataset.ready='true';
}
function failure(message){errorBox.hidden=false;errorBox.textContent=message;ready=false;canvas.dataset.ready='false';}
try{
  renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  const gl=renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info');
  if(info && /swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))){
    pixelBudget=230000;framePeriod=1000/25;
  }
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;
  if(renderer.getContext().isContextLost())throw new Error('Mất ngữ cảnh WebGL.');
  resize();new ResizeObserver(resize).observe(stage);ready=true;renderer.setAnimationLoop(draw);
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();usb?.pause();journey?.controls?.pause();failure('Cảnh bay đã tạm dừng vì mất kết nối đồ họa.');
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    errorBox.hidden=true;ready=true;drawCount=0;previous=null;resize();
  });
  document.addEventListener('visibilitychange',()=>{previous=null;});
}catch{failure('Trình duyệt chưa khởi tạo được cảnh WebGL 2. Kiểm tra tăng tốc đồ họa hoặc mở bằng trình duyệt hỗ trợ WebGL 2.');}

