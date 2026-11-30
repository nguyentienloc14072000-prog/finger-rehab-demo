import * as T from '/finger-rehab-demo/beta/vendor/three.module.js';
import {exampleProtocol} from '/finger-rehab-demo/beta/shared/protocol.js';
import {motionPreference} from '../motion.js';
import {gardenGrowth,growthStage,stageNames} from './state.js';
import {gardenPanel} from './ui.js';
import {createGardenWorld} from './world.js';
import {irisPlant,savedBorder,wateringCan} from './character.js';
import {nursery} from './nursery.js';
import {gardenCamera} from './cameras.js';
import {gameJourney} from '../journey.js';
import {assignedGame} from '../assigned-plan.js';
import {exerciseControls} from '../exercise-controls.js';
import {cycleChime} from '../chime.js';
import {configureSoftwareRenderer} from '../software-renderer.js';
import {sceneryBackdrop} from '../scenery-backdrop.js';
import {rawGameRequested,usbGamePanel} from '../usb-game.js';

const canvas=document.getElementById('view'),stage=document.getElementById('stage'),error=document.getElementById('view-error');
const quiet=motionPreference(document.getElementById('motion')),panel=gardenPanel(),view=gardenCamera();
const scene=createGardenWorld(),iris=irisPlant(),border=savedBorder(),can=wateringCan(),preview=gardenGrowth(exampleProtocol);
const tray=nursery();scene.add(iris.root,border.root,can.root,can.water,tray.root);
for(const model of [iris.root,border.root,can.root])model.traverse(part=>{
  if(part.isMesh){part.castShadow=true;part.receiveShadow=true;}
});
let previous=null,previewTime=1,ready=false,dirty=true,lastKey=null;
let journey=null;
const usb=rawGameRequested()?usbGamePanel():null;
// RAW play prioritises the frame in which the can responds to a new sample.
// Keep the DOM controls at native resolution and limit only the 3D surface.
let budget=usb?320000:1300000;
const plantLabel=document.getElementById('plant-stage');
const bench=usb?.dose;
const benchGrowth=bench?gardenGrowth({sets:1,repsPerSet:bench.goal,lowN:bench.threshold,
  highN:bench.high,releaseN:bench.release}):null;
function resize(renderer){
  const {width,height}=stage.getBoundingClientRect();if(width<1 || height<1)return;
  renderer.setDrawingBufferSize(width,height,Math.min(devicePixelRatio,1.45,Math.sqrt(budget/(width*height))));
  view.resize(width,height);dirty=true;
}
function previewFrame(dt,reducedMotion){
  if(!panel.paused && !reducedMotion)previewTime+=dt;
  const phase=previewTime%7,watering=phase>=1 && phase<4.8;
  const frame=preview.step(panel.paused?0:dt,null,{reducedMotion});
  return {...frame,time:previewTime,watering,flow:watering?.72:0,shoot:watering?(phase-1)/3.8:0,growth:1};
}
try{
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  const gl=renderer.getContext(),software=configureSoftwareRenderer(renderer,scene);
  const bake=renderer.extensions.has('EXT_color_buffer_float')?
    sceneryBackdrop(renderer,scene,[iris.root,border.root,can.root,can.water,tray.root]):null;
  if(software){
    budget=bake?300000:170000;
    // Cache baked shadows on the software rasterizer. Irrigation alone
    // should not redraw the entire shadow pass for every pressure change.
    can.root.traverse(part=>{part.castShadow=false;});
  }
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.02;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.autoUpdate=false;
  let lastWater=null,lastBlooms=null,pendingFrame=null;
  new ResizeObserver(()=>resize(renderer)).observe(stage);resize(renderer);ready=true;
  renderer.setAnimationLoop(now=>{
    if(!ready || (previous!==null && now-previous<15))return;
    if(pendingFrame){
      if(gl.clientWaitSync(pendingFrame,0,0)===gl.TIMEOUT_EXPIRED)return;
      gl.deleteSync(pendingFrame);pendingFrame=null;
    }
    const dt=previous===null?0:(now-previous)/1000;previous=now;
    const raw=usb?.state;
    let frame;
    if(raw && benchGrowth){
      frame=benchGrowth.step(dt,{status:raw.finished?'ended':raw.active?'running':'paused',
        forceN:raw.ratio*bench.cap,phase:raw.phase==='hold'?'HOLD':raw.phase==='release'?'RELEASE':'REST',
        inZone:raw.inZone,armed:raw.phase==='ready',resting:raw.resting,validCount:raw.count,
        holdFraction:raw.fraction},{reducedMotion:quiet()});
    }else frame=journey?.reading?journey.step(dt,{reducedMotion:quiet()}):previewFrame(dt,quiet());
    const bed=Math.min(2,Math.floor(frame.growth*3));frame.bed=bed;
    const stageIndex=growthStage(frame.growth);
    plantLabel.hidden=!raw && !journey?.reading;
    if(!plantLabel.hidden && plantLabel.dataset.stage!==String(stageIndex)){
      plantLabel.dataset.stage=stageIndex;plantLabel.textContent=stageNames[stageIndex]+' · Chậu '+(bed+1)+'/3';
    }
    const key=[frame.time,frame.watering,frame.flow,frame.shoot,frame.growth,frame.reducedMotion].join('|');
    if(!dirty && key===lastKey && !iris.settling && !can.settling)return;
    if(!bake && (dirty || (!software && lastWater!==frame.watering) || lastBlooms!==frame.blooms))renderer.shadowMap.needsUpdate=true;
    lastBlooms=frame.blooms;lastWater=frame.watering;lastKey=key;
    const growing=iris.settling;
    tray.update(frame,dt);iris.update({...frame,watering:frame.watering&&!bed},dt);can.update(frame,quiet()?undefined:dt);view.follow(frame,Boolean(bake));
    if(growing && !iris.settling){dirty=true;renderer.shadowMap.needsUpdate=true;}
    if(bake && dirty)bake(view.camera);
    dirty=false;
    renderer.render(scene,view.camera);canvas.dataset.ready='true';
    if(software){pendingFrame=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();}
  });
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();ready=false;pendingFrame=null;usb?.pause();journey?.controls?.pause();canvas.dataset.ready='false';
    error.hidden=false;error.textContent='Cảnh vườn tạm dừng vì mất kết nối đồ họa.';
  });
  canvas.addEventListener('webglcontextrestored',()=>{ready=true;previous=null;dirty=true;error.hidden=true;resize(renderer);});
  document.addEventListener('visibilitychange',()=>{previous=null;});
}catch{
  error.hidden=false;error.textContent='Trình duyệt chưa khởi tạo được cảnh vườn. Kiểm tra hỗ trợ WebGL 2.';
}
function notifyError(e){
  document.getElementById('notice').textContent=e.status===404?e.message+' Vào Hồ sơ, chọn tên rồi mở Khu vườn đã lưu.':e.message;
}
async function refresh(){
  await panel.refresh(border);dirty=true;
  const summary=document.getElementById('summary');
  if(summary && !summary.hidden)document.getElementById('notice').textContent=document.getElementById('progress').textContent;
}
async function load(){
  if(usb)return;
  const [assignment]=await Promise.all([assignedGame('Bắt đầu chăm cây','Trở lại kế hoạch chăm cây'),refresh()]);
  if(!assignment)return;
  const {plan,person}=assignment,chime=cycleChime();let update=()=>{};
  const savedGarden=document.createElement('a');savedGarden.className='quiet';savedGarden.textContent='Xem khu vườn đã lưu';
  if(!plan.practice){savedGarden.href='/garden?'+new URLSearchParams({patient:person.id});document.getElementById('summary').append(savedGarden);}
  journey=gameJourney('garden',gardenGrowth,plan,{onUpdate:s=>{update(s);chime.observe(s.reading);}});
  update=exerciseControls(plan,person,journey,()=>ready,chime,{
    saved:'Đã lưu buổi chăm cây',interrupted:'Đã lưu buổi chăm cây gián đoạn',
    cues:{hold:'Giữ lực trong dải để tưới cây.',release:'Thả lực về mức nghỉ để kết thúc lượt tưới.',
      increase:'Tăng lực nhẹ vào dải để tưới.',decrease:'Giảm lực nhẹ để tiếp tục tưới.'},
    onSaved:()=>refresh().catch(notifyError)
  });
}
load().catch(notifyError);
