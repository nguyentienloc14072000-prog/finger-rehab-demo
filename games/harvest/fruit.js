import * as T from '../../vendor/three.module.js';
import {curve,instances,material,mesh,seeded,turned} from '../geometry.js';

export const fruitOnBranch=new T.Vector3(-.27,2.04,.16);
const basketBase=new T.Vector3(.23,.04,.62),tau=2*Math.PI;
function appleSkin(){
  const w=256,h=128,data=new Uint8Array(w*h*4),rand=seeded(211);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const a=tau*x/w,v=y/h,band=.5+.5*Math.sin(19*a+.9*Math.sin(3*a+v*6));
    const gold=.34*(.5+.5*Math.sin(a-.8))+.12*band**3*(.55+.45*Math.sin(2*a+v*3))+.19*Math.abs(2*v-1);
    const freckle=rand()<.017?34:0,i=(y*w+x)*4;
    data.set([164+69*gold+freckle,29+98*gold+freckle,35+35*gold+freckle,255],i);
  }
  const texture=new T.DataTexture(data,w,h);texture.colorSpace=T.SRGBColorSpace;texture.wrapS=T.RepeatWrapping;
  texture.magFilter=T.LinearFilter;texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter;texture.needsUpdate=true;return texture;
}
const appleGeo=new T.SphereGeometry(1,42,30),p=appleGeo.attributes.position;
for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(z,x),rad=1+.12*y+.039*Math.cos(5*a)*y*y;
  const dimple=.19*Math.exp(-17*(1-y))-.11*Math.exp(-22*(1+y));
  p.setXYZ(i,x*rad,y*.96-dimple,z*rad);
}
appleGeo.computeVertexNormals();
const red=material('#ffffff',{map:appleSkin(),roughness:.39}),twig=material('#715439');
const leafGeo=new T.BufferGeometry(),verts=[],indices=[];
for(let j=0;j<=12;j++){
  const v=j/12,w=.22*Math.sin(Math.PI*v)**.72;
  verts.push(-w,.63*v,.14*Math.sin(v*3),0,.64*v,.14*Math.sin(v*3)+w*.32,w,.63*v,.14*Math.sin(v*3));
  if(j<12)for(let k=0;k<2;k++){const n=j*3+k;indices.push(n,n+1,n+3,n+1,n+4,n+3);}
}
leafGeo.setAttribute('position',new T.Float32BufferAttribute(verts,3));leafGeo.setIndex(indices);leafGeo.computeVertexNormals();
const green=material('#648347',{side:T.DoubleSide});
export function apple(size){
  const node=new T.Group();node.scale.setScalar(size);node.add(mesh(appleGeo,red));
  node.add(curve([[0,.74,0],[.03,.97,0],[.10,1.19,.03]],.042,twig,9));
  const leaf=mesh(leafGeo,green,.04,.99,.01);leaf.rotation.set(.36,.18,-.98);node.add(leaf);
  return node;
}
const shown=15;
function wicker(){
  const s=128,pixels=new Uint8Array(s*s*4),rand=seeded(361);
  for(let y=0;y<s;y++)for(let x=0;x<s;x++){
    const row=Math.floor(y/16),col=Math.floor(x/16),u=(x%16)/16,v=(y%16)/16;
    const over=(row+col)%2===0;
    const reed=over?Math.sin(Math.PI*v):Math.sin(Math.PI*u);
    const fibers=Math.sin((over?y:x)*Math.PI*.5)*3+rand()*5;
    const shade=reed*40+fibers;pixels.set([139+shade,94+shade,57+shade*.77,255],4*(y*s+x));
  }
  const tex=new T.DataTexture(pixels,s,s);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.repeat.set(6,2);tex.magFilter=T.LinearFilter;tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.needsUpdate=true;return tex;
}
function basketSlot(index){
  const layer=Math.floor(index/6),a=(index%6)*tau/6+.42*layer;
  const r=layer===2?.235:.37;
  return basketBase.clone().add(new T.Vector3(r*Math.cos(a),.34+layer*.19,r*Math.sin(a)));
}
export function harvestBasket(){
  const root=new T.Group(),body=new T.Group();body.position.copy(basketBase);root.add(body);
  const cane=material('#ffffff',{side:T.DoubleSide,map:wicker()}),rim=material('#936137',{roughness:.68});
  body.add(turned([[.03,.06],[.43,.06],[.52,.13],[.63,.46],[.66,.54],[.625,.55],[.59,.48],[.48,.17],[.04,.16]],cane,48));
  const reeds=[],rings=[];
  for(let i=0;i<38;i++){
    const a=i*tau/38,r=.558;
    reeds.push([r*Math.cos(a),.29,r*Math.sin(a),.013,.50,.013,.27*Math.sin(a),0,-.27*Math.cos(a),i%2?'#d3aa71':'#9e744b']);
  }
  for(let i=0;i<12;i++){
    const y=.09+i*.040,r=.483+i*.015;
    rings.push([0,y,0,r,r,r,-Math.PI/2,0,0,i%2?'#c29764':'#b18552']);
  }
  body.add(instances(new T.CylinderGeometry(1,1,1,6),reeds),instances(new T.TorusGeometry(1,.017,6,56),rings));
  const lip=mesh(new T.TorusGeometry(.65,.032,8,60),rim,0,.55,0);lip.rotation.x=Math.PI/2;body.add(lip);
  body.add(curve([[-.65,.49,0],[-.63,.93,-.13],[-.33,1.18,-.21],[0,1.25,-.24],[.43,1.08,-.19],[.65,.49,0]],.033,rim));
  const stored=new T.InstancedMesh(appleGeo,red,shown),transform=new T.Object3D();
  for(let i=0;i<shown;i++){
    transform.position.copy(basketSlot(i));transform.scale.setScalar(.19+(i%3)*.009);
    transform.rotation.set(i*.19,i*2.4,.13*Math.sin(i));transform.updateMatrix();stored.setMatrixAt(i,transform.matrix);
  }
  stored.computeBoundingSphere();root.add(stored);
  const target=apple(.209),dropped=apple(.209);target.position.copy(fruitOnBranch);root.add(target,dropped);
  return {root,target,dropped,update(frame){
    stored.count=Math.min(shown,frame.basket);target.visible=!frame.carrying;
    target.rotation.z=frame.reducedMotion?0:.025*Math.sin(frame.time*.88)+.05*frame.grip;
    dropped.visible=frame.carrying;
    if(frame.carrying){
      const t=frame.transfer,end=basketSlot(Math.min(shown-1,Math.max(0,frame.count-1)));
      dropped.position.lerpVectors(fruitOnBranch,end,t);
      // Constant downward acceleration and endpoints fixed by the branch and the receiving slot.
      dropped.position.y=fruitOnBranch.y+(end.y-fruitOnBranch.y)*t*t+.20*t*(1-t);
      dropped.rotation.set(.32*t,1.8*t,.4*t);dropped.scale.setScalar(.209-.014*t);
    }
  }};
}
