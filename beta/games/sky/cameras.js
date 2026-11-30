import * as T from '/finger-rehab-demo/beta/vendor/three.module.js';

export function skyCamera(){
  const camera=new T.PerspectiveCamera(40,1,.15,240);
  let aspect=1;
  function resize(width,height){
    aspect=width/Math.max(1,height);
    camera.aspect=aspect;
    camera.fov=aspect<.85?47:39;
    camera.updateProjectionMatrix();
  }
  function follow(frame,quiet=false){
    const portrait=aspect<.85;
    const travel=frame.forwardOffset??0;
    const focusX=(portrait?-.75:1.25)+travel*.73;
    // Keep the horizon level. Let a rise within the target band move the
    // basket visibly on screen while retaining the whole envelope at the top.
    const y=quiet?8.8:6.2+((frame.height??2.2)-2.2)*.54;
    const distance=quiet?27:portrait?23:21;
    camera.position.set(focusX+.65,y+2.3,distance);
    camera.lookAt(focusX,y,0);
  }
  return {camera,resize,follow};
}
