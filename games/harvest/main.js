import * as T from '../../vendor/three.module.js';
import {motionPreference} from '../motion.js';
import {configureSoftwareRenderer} from '../software-renderer.js';
import {sceneryBackdrop} from '../scenery-backdrop.js';
import {orchardCamera} from './cameras.js';
import {harvestPreview} from './ui.js';
import {orchardWorld} from './world.js';
import {gardener} from './character.js';
import {harvestBasket} from './fruit.js';

import {harvestOrchard} from './state.js';
import {rawGameRequested,usbGamePanel} from '../demo-input.js';

let journey=null;
const usb=rawGameRequested()?usbGamePanel():null;
const usbOrchard=usb?harvestOrchard({sets:1,repsPerSet:2000,releaseN:.25,highN:1}):null;
const canvas=document.getElementById('view'),stage=document.getElementById('stage'),error=document.getElementById('view-error');
const quiet=motionPreference(document.getElementById('motion')),preview=harvestPreview(),view=orchardCamera();
const scene=orchardWorld(),person=gardener(),fruit=harvestBasket();scene.add(person.root,fruit.root);
for(const root of [person.root,fruit.root])root.traverse(part=>{if(part.isMesh){part.castShadow=true;part.receiveShadow=true;}});
let ready=false,previous=null,dirty=true,lastKey=null;
try{
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  const software=configureSoftwareRenderer(renderer,scene),gl=renderer.getContext();
  const bake=software && renderer.extensions.has('EXT_color_buffer_float')?sceneryBackdrop(renderer,scene,[person.root,fruit.root]):null;
  const pixels=software?(bake?230000:150000):1300000;
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.03;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.autoUpdate=false;
  let fence=null,lastPose=null,width=0,height=0;
  if(software)person.root.getObjectByName('shoulder').traverse(part=>{part.castShadow=false;});
  let resizePending=true;
  const requestResize=()=>{resizePending=true;};
  new ResizeObserver(requestResize).observe(stage);ready=true;
  renderer.setAnimationLoop(now=>{
    if(!ready || (previous!==null && now-previous<15))return;
    if(fence){if(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)return;gl.deleteSync(fence);fence=null;canvas.dataset.ready='true';}
    if(resizePending){
      resizePending=false;
      const bounds=stage.getBoundingClientRect(),w=Math.round(bounds.width),h=Math.round(bounds.height);
      if(w>0 && h>0 && (width!==w || height!==h)){
        // The HUD changes height between hold, release and pause. Reuse the
        // backing store across those changes and update the camera projection.
        if(w!==width || !height || Math.abs(h-height)>innerHeight*.38){
          renderer.setDrawingBufferSize(w,h,Math.min(devicePixelRatio,1.5,Math.sqrt(pixels/(w*h))));
        }
        width=w;height=h;
        view.resize(w,h);dirty=true;
      }
    }
    const dt=previous===null?0:(now-previous)/1000;previous=now;
    const raw=usb?.state;
    const frame=raw?usbOrchard.step(dt,{status:raw.active?'running':'paused',forceN:raw.level,
      validCount:raw.count,armed:raw.phase==='ready',phase:raw.phase==='release'?'RELEASE':'HOLD',
      inZone:raw.level>=1,holdFraction:raw.fraction},{reducedMotion:quiet()}):
      journey?.reading?journey.step(dt,{reducedMotion:quiet()}):preview(dt,quiet());
    const key=[frame.time,frame.grip,frame.count,frame.transfer,frame.reducedMotion].join('|');
    if(!dirty && key===lastKey)return;
    const pose=software?frame.basket:frame.basket+'-'+Math.round(frame.grip*3);
    if(!bake && lastPose!==pose)renderer.shadowMap.needsUpdate=true;
    lastPose=pose;lastKey=key;
    person.update(frame,raw && !quiet()?dt:undefined);fruit.update(frame);view.follow(frame,bake!==null);
    if(bake && dirty)bake(view.camera);
    dirty=false;
    renderer.render(scene,view.camera);
    if(!software)canvas.dataset.ready='true';
    if(software){fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();}
  });
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();ready=false;fence=null;usb?.pause();journey?.controls?.pause();canvas.dataset.ready='false';
    error.hidden=false;error.textContent='Cảnh vườn táo tạm dừng vì mất kết nối đồ họa.';});
  canvas.addEventListener('webglcontextrestored',()=>{ready=true;previous=null;dirty=true;width=0;lastPose=null;requestResize();error.hidden=true;});
  document.addEventListener('visibilitychange',()=>{previous=null;});
}catch{error.hidden=false;error.textContent='Trình duyệt chưa khởi tạo được cảnh vườn táo. Kiểm tra hỗ trợ WebGL 2.';}

