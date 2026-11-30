import * as T from '/finger-rehab-demo/beta/vendor/three.module.js';

// A fixed camera can reuse the color and depth of the static scenery.
export function sceneryBackdrop(renderer,scene,actors){
  const scenery=scene.children.filter(node=>!node.isLight && !actors.includes(node));
  const materials=new Map();
  const original=scene.background,target=new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType,minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true,
    depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)
  });
  // Restore the static depth before drawing actors, so the pot rim or a
  // branch in front of an actor continues to occlude it as in the full scene.
  const depthPass=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{savedDepth:{value:target.depthTexture}},colorWrite:false,
    depthWrite:true,depthTest:true,depthFunc:T.AlwaysDepth,
    vertexShader:'varying vec2 screenUV;void main(){screenUV=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:'uniform sampler2D savedDepth;varying vec2 screenUV;void main(){gl_FragDepth=texture2D(savedDepth,screenUV).r;gl_FragColor=vec4(0.);}'
  }));
  depthPass.frustumCulled=false;depthPass.renderOrder=-1e9;scene.add(depthPass);
  const size=new T.Vector2();
  return camera=>{
    renderer.getDrawingBufferSize(size);
    target.setSize(size.x,size.y);
    depthPass.visible=false;
    scene.background=original;
    for(const group of scenery)group.visible=true;
    // The actors still cast shadows onto the orchard path during the bake.
    materials.clear();
    for(const actor of actors)actor.traverseVisible(node=>{
      if(!node.isMesh)return;
      for(const mat of Array.isArray(node.material)?node.material:[node.material]){
        if(materials.has(mat))continue;
        materials.set(mat,[mat.colorWrite,mat.depthWrite]);mat.colorWrite=false;mat.depthWrite=false;
      }
    });
    renderer.shadowMap.needsUpdate=true;
    renderer.setRenderTarget(target);
    try{renderer.render(scene,camera);}
    finally{
      renderer.setRenderTarget(null);
      for(const [mat,[color,depth]] of materials){mat.colorWrite=color;mat.depthWrite=depth;}
    }
    for(const group of scenery)group.visible=false;
    depthPass.visible=true;
    scene.background=target.texture;
  };
}
