import * as T from '../../vendor/three.module.js';

export function skyCamera(){
  const camera=new T.PerspectiveCamera(44,1,.1,245);
  let aspect=1;
  function resize(width,height){
    aspect=width/Math.max(1,height);camera.aspect=aspect;camera.fov=aspect<.85?50:40;camera.updateProjectionMatrix();
  }
  function follow(state,quiet=false){
    const narrow=aspect<.85,visibleHeight=state.height+3.1;
    const focalY=quiet?10:visibleHeight*.72+2.5;
    camera.position.set(narrow?-.3:3.1,focalY+(narrow?2.6:3.3),quiet?32:narrow?19.5:21);
    camera.lookAt(narrow?-2.3:1.2,focalY,-3.5);
  }
  return {camera,resize,follow};
}
