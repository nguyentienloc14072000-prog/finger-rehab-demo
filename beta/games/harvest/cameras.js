import * as T from '/finger-rehab-demo/beta/vendor/three.module.js';

// Each composition includes the branch, palm and basket in the calibrated
// workspace. An explicit mode is also used by the comparison harness.
export function orchardCamera(composition='hand'){
  const side=composition==='side',first=composition==='hand';
  const camera=side?new T.OrthographicCamera(-1,1,1,-1,.06,100):new T.PerspectiveCamera(35,1,.06,100);
  let aspect=1;
  function resize(w,h){
    aspect=w/Math.max(1,h);
    if(side){
      const height=Math.max(2.78,2.30/aspect);
      camera.top=height/2;camera.bottom=-height/2;camera.left=-height*aspect/2;camera.right=height*aspect/2;
    }else{
      camera.aspect=aspect;
      camera.fov=first?(aspect<.9?53:41):36;
    }
    camera.updateProjectionMatrix();
  }
  function follow(){
    const narrow=aspect<.9;
    if(side){
      camera.position.set(-2.1,1.84,8);camera.lookAt(.10,1.27,0);
    }else if(first){
      // Eye-height camera just behind the raised glove, looking down the
      // forearm. The prototype hides the rest of the body for this view.
      const distance=Math.max(1,.90/aspect);
      camera.position.set(.98*distance,2.22+.19*distance,2.30*distance);camera.lookAt(.04,1.65,.06);
    }else{
      const d=Math.max(4.13,3.12/aspect);
      camera.position.set(-.12-d*.14,1.80+d*.082,d);camera.lookAt(narrow?.05:.02,1.26,.06);
    }
  }
  return {camera,resize,follow};
}
