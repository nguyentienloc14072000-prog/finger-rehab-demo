import * as T from '../../vendor/three.module.js';
import {exampleProtocol} from '../../shared/protocol.js';
import {motionPreference} from '../motion.js';
import {gardenGrowth} from './state.js';
import {gardenPanel} from './ui.js';
import {createGardenWorld} from './world.js';
import {irisPlant,savedBorder,wateringCan} from './character.js';
import {gardenCamera} from './cameras.js';
import {configureSoftwareRenderer} from '../software-renderer.js';
import {sceneryBackdrop} from '../scenery-backdrop.js';
import {rawGameRequested,usbGamePanel} from '../demo-input.js';

const canvas=document.getElementById('view'),stage=document.getElementById('stage'),error=document.getElementById('view-error');
const quiet=motionPreference(document.getElementById('motion')),panel=gardenPanel(),view=gardenCamera();
const scene=createGardenWorld(),iris=irisPlant(),border=savedBorder(),can=wateringCan(),preview=gardenGrowth(exampleProtocol);
scene.add(iris.root,border.root,can.root,can.water);
for(const model of [iris.root,border.root,can.root])model.traverse(part=>{
  if(part.isMesh){part.castShadow=true;part.receiveShadow=true;}
});
let previous=null,previewTime=1,ready=false,dirty=true,lastKey=null,budget=1300000;
let journey=null;
const usb=rawGameRequested()?usbGamePanel():null;
function resize(renderer){
  const {width,height}=stage.getBoundingClientRect();if(width<1 || height<1)return;
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.45,Math.sqrt(budget/(width*height))));
  renderer.setSize(width,height,false);view.resize(width,height);dirty=true;
}
function previewFrame(dt,reducedMotion){
  if(!panel.paused && !reducedMotion)previewTime+=dt;
  const phase=previewTime%7,watering=phase>=1 && phase<4.8;
  const frame=preview.step(panel.paused?0:dt,null,{reducedMotion});
  return {...frame,watering,shoot:watering?(phase-1)/3.8:0};
}
try{
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  const gl=renderer.getContext(),software=configureSoftwareRenderer(renderer,scene);
  const bake=software && renderer.extensions.has('EXT_color_buffer_float')?
    sceneryBackdrop(renderer,scene,[iris.root,border.root,can.root,can.water]):null;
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
    if(raw){
      if(raw.active && !quiet())previewTime+=dt;
      frame={time:previewTime,blooms:Math.min(raw.count,12),shoot:raw.fraction,goal:12,
        watering:raw.active && raw.phase==='hold',growth:Math.min(raw.count/12,1),reducedMotion:quiet()};
    }else frame=journey?.reading?journey.step(dt,{reducedMotion:quiet()}):previewFrame(dt,quiet());
    const key=[frame.time,frame.watering,frame.shoot,frame.growth,frame.reducedMotion].join('|');
    if(!dirty && key===lastKey)return;
    if(!bake && (dirty || (!software && lastWater!==frame.watering) || lastBlooms!==frame.blooms))renderer.shadowMap.needsUpdate=true;
    lastBlooms=frame.blooms;lastWater=frame.watering;lastKey=key;
    iris.update(frame);can.update(frame,raw && !quiet()?dt:undefined);view.follow(frame,Boolean(bake));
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
