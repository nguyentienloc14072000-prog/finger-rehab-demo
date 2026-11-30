import * as T from '/finger-rehab-demo/beta/vendor/three.module.js';

// Keep all meshes and textures when fragment shading runs on the CPU.
export function configureSoftwareRenderer(renderer,scene){
  const gl=renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info');
  if(!info || !/swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)))return false;
  const diffuse=new Map();
  scene.traverse(node=>{
    if(node.isDirectionalLight && node.castShadow)node.shadow.mapSize.set(512,512);
    const m=node.material;if(!m?.isMeshStandardMaterial)return;
    if(!diffuse.has(m))diffuse.set(m,new T.MeshLambertMaterial({color:m.color,map:m.map,side:m.side,
      vertexColors:m.vertexColors,transparent:m.transparent,opacity:m.opacity,depthWrite:m.depthWrite}));
    node.material=diffuse.get(m);
  });
  return true;
}
