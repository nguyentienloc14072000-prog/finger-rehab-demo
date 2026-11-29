import * as T from '../../vendor/three.module.js';

export function orchardCamera(){
  const camera=new T.PerspectiveCamera(38,1,.08,100);
  return {camera,resize(w,h){camera.aspect=w/h;camera.fov=camera.aspect<.9?44:36;camera.updateProjectionMatrix();},
    follow(frame,stationary=false){
      const narrow=camera.aspect<.9,pan=stationary || frame.reducedMotion?0:.07*Math.sin(frame.time*.18);
      camera.position.set(.58+pan,2.12,narrow?Math.max(5.70,3.75/camera.aspect):5.52);
      camera.lookAt(narrow?.22:-.15,1.33,-.10);
    }};
}
