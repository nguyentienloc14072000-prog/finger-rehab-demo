import * as T from '/finger-rehab-demo/beta/vendor/three.module.js';
import {assignedGame} from '../assigned-plan.js';
import {exampleProtocol} from '/finger-rehab-demo/beta/shared/protocol.js';
import {skyFlight,birdCourse} from './state.js';
import {createSwallow} from './bird.js';
import {skyJourney} from './journey.js';
import {createIllustratedWorld} from './illustrated.js';
import {journeyAtlas} from './atlas.js';
import {createBalloon} from './character.js';
import {skyCamera} from './cameras.js';
import {flightControls,showPreview,flightRoute} from './ui.js';
import {altitudeGuide,cycleChime} from './feedback.js';
import {motionPreference} from '../motion.js';
import {rawGameRequested,usbGamePanel} from '../usb-game.js';

const stage=document.getElementById('stage'),canvas=document.getElementById('view');
const errorBox=document.getElementById('view-error'),reduced=motionPreference(document.getElementById('motion'));
let renderer=null,ready=false,journey=null,previous=null,drawCount=0,pixelBudget=800000,framePeriod=1000/60,lastDisplay=null;
let nextFrame=0,software=false,pendingFrame=null,slowFrames=0;
const preview=skyFlight(exampleProtocol);
const route=flightRoute();
const usb=rawGameRequested()?usbGamePanel({makeCourse:birdCourse}):null;
// Dimensionless scene input. No force in newtons is inferred from ADC counts.
const band=usb?.dose;
// The scene consumes fractions of the configured ADC cap on this path.
// The same monotonic height mapping is applied to the basket and both rims.
const usbFlight=usb?skyFlight(band?{targetN:(band.threshold+band.high)/(2*band.cap),
  limitN:1,lowN:band.threshold/band.cap,highN:band.high/band.cap,releaseN:band.release/band.cap}:
  {targetN:1,limitN:1,lowN:1,highN:1,releaseN:.25}):null;
const art=new URLSearchParams(location.search).get('art');
const makeWorld=art==='paper'?createIllustratedWorld:art==='karst'?(await import('./karst.js')).createKarstWorld:art==='miniature'?(await import('./miniature.js')).createMiniatureWorld:()=>createIllustratedWorld(journeyAtlas);
const world=makeWorld(),balloon=createBalloon(),view=skyCamera(),guide=altitudeGuide(),chime=cycleChime();
const swallow=usb?createSwallow():null;
const courseReadout=document.getElementById('course-readout');
let birds=new URLSearchParams(location.search).get('birds')==='1';
if(usb){
  courseReadout.hidden=false;document.getElementById('bird-controls').hidden=false;world.scene.add(swallow.root);
  const toggle=document.getElementById('bird-toggle');
  function showBirdChoice(){toggle.setAttribute('aria-pressed',String(birds));toggle.textContent=birds?'Tắt chim':'Bật thử thách né chim';courseReadout.hidden=!birds;}
  showBirdChoice();toggle.onclick=()=>{birds=!birds;usb.course.setEnabled(birds&&!usb.state.resting,Date.now());
    showBirdChoice();};
}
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
  const gl=renderer.getContext();
  if(pendingFrame){
    if(gl.clientWaitSync(pendingFrame,0,0)===gl.TIMEOUT_EXPIRED)return;
    gl.deleteSync(pendingFrame);pendingFrame=null;
  }
  nextFrame=now+framePeriod-Math.max(0,now-nextFrame)%framePeriod;
  const dt=previous===null?0:(now-previous)/1000;previous=now;
  if(drawCount>10 && dt>.041)slowFrames++;else slowFrames=Math.max(0,slowFrames-1);
  if(slowFrames>=7 && pixelBudget>150000){pixelBudget=Math.max(150000,Math.round(pixelBudget*.81));slowFrames=0;resize();}
  const quiet=reduced(),options={reducedMotion:quiet};
  const raw=usb?.state;
  // Steady forward travel leaves room to read the next gate. Completion of
  // a measured release, separately, advances the actual journey.
  if(raw)options.travelInput=raw.resting?.12:.34+.35*Math.min(1,raw.level);
  const reading=raw?{status:raw.finished?'ended':raw.active?'running':'paused',forceN:raw.ratio,validCount:raw.count,
    goal:raw.goal??6,resting:raw.resting,armed:raw.phase==='ready',
    phase:raw.phase==='release'?'RELEASE':raw.phase==='hold'?'HOLD':'REST',inZone:raw.inZone??raw.level>=1,holdFraction:raw.fraction}:journey?.reading;
  const frame=usbFlight?usbFlight.step(Math.min(dt,.20),reading,options):journey?journey.step(dt,options):preview.step(dt,null,options);
  route(frame,reading);
  if(usb)usb.course.setEnabled(birds && !raw.resting && !raw.finished,Date.now());
  const encounter=usb?.course.frame(Date.now());
  if(encounter){
    swallow.update(encounter,frame,raw.level>=1,quiet);
    const message=!birds?'Chim đã tắt':!encounter.active?'Đường bay đang chờ':encounter.outcome==='hit'?'Va chạm với chim':
      encounter.outcome==='adjust'?'Chim bay qua · Giảm lực':encounter.outcome==='rest'?'Chim bay qua · Thả tay để mở lượt mới':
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
      quiet?0:frame.celebration,Math.round(frame.legFraction*300),encounter?.active?Math.round(encounter.elapsed*15):null];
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
  if(software){pendingFrame=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();}
}
function failure(message){errorBox.hidden=false;errorBox.textContent=message;ready=false;canvas.dataset.ready='false';}
try{
  renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  const gl=renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info');
  if(info && /swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))){
    software=true;pixelBudget=198000;
  }
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;
  if(renderer.getContext().isContextLost())throw new Error('Mất ngữ cảnh WebGL.');
  resize();new ResizeObserver(resize).observe(stage);ready=true;renderer.setAnimationLoop(draw);
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();pendingFrame=null;usb?.pause();journey?.controls?.pause();failure('Cảnh bay đã tạm dừng vì mất kết nối đồ họa.');
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    errorBox.hidden=true;ready=true;drawCount=0;previous=null;resize();
  });
  document.addEventListener('visibilitychange',()=>{previous=null;});
}catch{failure('Trình duyệt chưa khởi tạo được cảnh WebGL 2. Kiểm tra tăng tốc đồ họa hoặc mở bằng trình duyệt hỗ trợ WebGL 2.');}

async function load(){
  if(usb)return;
  const assignment=await assignedGame('Bắt đầu bay','Trở lại kế hoạch bay');
  if(!assignment){showPreview();return;}
  const {plan,person}=assignment;
  let update=()=>{};
  journey=skyJourney(plan,{onUpdate:state=>{update(state);chime.observe(state.reading);}});
  update=flightControls(plan,person,journey,()=>ready,chime);
}
load().catch(error=>showPreview(error.message));
