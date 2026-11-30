import * as T from '/finger-rehab-demo/beta/vendor/three.module.js';

// Four canvas sails on a common axle above the lakeside mill door.
export function lakesideMill(){
 const root=new T.Group(),rotor=new T.Group(),unit=new T.BoxGeometry(1,1,1);
 const wood=new T.MeshLambertMaterial({color:0x775440}),plaster=new T.MeshLambertMaterial({color:0xf0d5a8});
 function box(parent,x,y,z,w,h,d,material){
   const part=new T.Mesh(unit,material);part.position.set(x,y,z);part.scale.set(w,h,d);parent.add(part);
 }
 const tower=new T.Mesh(new T.CylinderGeometry(1.0,1.45,4.6,12),plaster);
 tower.position.y=2.3;root.add(tower);
 const roof=new T.Mesh(new T.ConeGeometry(1.46,1.5,12),new T.MeshLambertMaterial({color:0x824536}));
 roof.position.y=5.23;root.add(roof);box(root,0,.78,1.39,.67,1.55,.10,wood);
 rotor.position.set(0,4.04,1.3);root.add(rotor);
 const vertices=new Float32Array([.06,.7,0,.70,.96,0,.06,3.2,0,.70,.96,0,.78,3.05,0,.06,3.2,0]);
 const fabric=new T.BufferGeometry();fabric.setAttribute('position',new T.BufferAttribute(vertices,3));fabric.computeVertexNormals();
 const canvas=new T.MeshLambertMaterial({color:0xffe5a7,side:T.DoubleSide});
 for(let i=0;i<4;i++){const sail=new T.Group();sail.rotation.z=i*Math.PI/2;rotor.add(sail);
   box(sail,0,1.62,0,.1,3.28,.09,wood);sail.add(new T.Mesh(fabric,canvas));}
 return {root,rotor};
}
