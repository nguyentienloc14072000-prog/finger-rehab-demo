import * as T from '/finger-rehab-demo/beta/vendor/three.module.js';

export function gardenCamera(){
  const camera=new T.PerspectiveCamera(39,1,.08,110);
  let narrow=false;
  return {camera,resize(w,h){
    camera.aspect=w/h;narrow=camera.aspect<.9;
    camera.fov=narrow?43:37;camera.updateProjectionMatrix();
  },follow(frame,stationary=false){
    const sway=stationary || frame.reducedMotion?0:.095*Math.sin(frame.time*.17);
    const span=Math.max(1,.78/camera.aspect);
    camera.position.set((narrow?1.35:2.45)+sway,narrow?3.45:3.55,narrow?5.55*span:5.85);
    camera.lookAt(narrow?-.72:-.43,1.64,-.08);
  }};
}
