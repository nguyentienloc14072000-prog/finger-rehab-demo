import * as T from '/finger-rehab-demo/beta/vendor/three.module.js';

export function material(color,options={}){
  return new T.MeshStandardMaterial({color,roughness:.86,...options});
}
export function mesh(geometry,mat,x=0,y=0,z=0){
  const item=new T.Mesh(geometry,mat);item.position.set(x,y,z);return item;
}
export function rod(start,end,radius,mat,sides=9){
  const a=new T.Vector3(...start),b=new T.Vector3(...end),delta=b.clone().sub(a);
  const item=mesh(new T.CylinderGeometry(radius,radius,delta.length(),sides),mat);
  item.position.addVectors(a,b).multiplyScalar(.5);item.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());
  return item;
}
export function rodBatch(segments,mat){
  const mesh=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,8),mat,segments.length);
  const transform=new T.Object3D(),up=new T.Vector3(0,1,0),a=new T.Vector3(),b=new T.Vector3(),delta=new T.Vector3();
  segments.forEach(([start,end,radius],i)=>{
    a.fromArray(start);b.fromArray(end);delta.subVectors(b,a);
    transform.position.addVectors(a,b).multiplyScalar(.5);transform.scale.set(radius,delta.length(),radius);
    transform.quaternion.setFromUnitVectors(up,delta.normalize());transform.updateMatrix();mesh.setMatrixAt(i,transform.matrix);
  });
  return mesh;
}
export function curve(points,radius,mat,segments=24){
  return mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),segments,radius,7,false),mat);
}
export function turned(profile,mat,segments=48){
  return mesh(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),segments),mat);
}
export function instances(geometry,parts,options={}){
  const layer=new T.InstancedMesh(geometry,material('#ffffff',options),parts.length);
  const transform=new T.Object3D();
  parts.forEach(([x,y,z,sx,sy,sz,rx,ry,rz,color],index)=>{
    transform.position.set(x,y,z);transform.scale.set(sx,sy,sz);transform.rotation.set(rx,ry,rz);
    transform.updateMatrix();layer.setMatrixAt(index,transform.matrix);layer.setColorAt(index,new T.Color(color));
  });
  return layer;
}
export function seeded(seed){
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
}
