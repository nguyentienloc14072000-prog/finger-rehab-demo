import * as T from '../../vendor/three.module.js';

export function gardenCamera(){
  const camera=new T.PerspectiveCamera(39,1,.08,110);
  let narrow=false;
  return {camera,resize(w,h){
    camera.aspect=w/h;narrow=camera.aspect<.9;
    camera.fov=narrow?43:37;camera.updateProjectionMatrix();
  },follow(frame,stationary=false){
    const sway=stationary || frame.reducedMotion?0:.095*Math.sin(frame.time*.17);
    const span=Math.max(1,1/camera.aspect);
    camera.position.set((narrow?2.7:3.5)+sway,narrow?3.7:3.35,narrow?5.8*span:6.15);
    camera.lookAt(narrow?-.52:-.30,1.76,-.16);
  }};
}
