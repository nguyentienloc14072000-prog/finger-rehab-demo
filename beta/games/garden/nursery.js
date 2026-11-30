import * as T from '/finger-rehab-demo/beta/vendor/three.module.js';
import {instances,material,turned} from './geometry.js';

// Coordinates are shared by the vessels, foliage and water's landing point.
export const beds=[[-.31,1.065,.22],[1.23,.60,.66],[1.90,.49,.04]];
export function nursery(){
 const root=new T.Group(),flowers=[];
 for(let i=1;i<beds.length;i++){
   const [x,y,z]=beds[i],pot=new T.Group();pot.position.set(x,0,z);
   const glaze=material(i===1?'#247b84':'#cb8945',{roughness:.40}),lip=material('#e6cc94');
   const radius=i===1?.39:.34;
   pot.add(turned([[0,.02],[radius*.68,.02],[radius*.75,.08],[radius,y-.09],[radius*1.02,y+.02],[radius*.9,y+.01]],glaze,32));
   pot.add(turned([[radius*1.01,y-.065],[radius*1.02,y-.035]],lip,32));
   const soil=new T.Mesh(new T.CylinderGeometry(radius*.94,radius*.94,.04,24),material('#513e30'));soil.position.y=y-.019;pot.add(soil);
   root.add(pot);
   const petals=[],stalks=[],leaves=[],cores=[];
   for(let j=0;j<4;j++){
     const a=2.4*j+i,dx=Math.cos(a)*.17,dz=Math.sin(a)*.16,h=.32+.045*j;
     stalks.push([dx,h/2,dz,.015,h,.014,0,0,0,'#547e50']);
     leaves.push([dx+.07,h*.47,dz,.16,.065,.047,0,a,.40,'#589667']);
     for(let k=0;k<8;k++){
       const angle=k*Math.PI/4+j;
       petals.push([dx+.09*Math.cos(angle),h,dz+.09*Math.sin(angle),.115,.037,.058,0,-angle,.08,i===1?'#f9d38d':'#e9969d']);
     }
     cores.push([dx,h+.014,dz,.068,.047,.069,0,0,0,'#c27830']);
   }
   const group=new T.Group(),sphere=new T.SphereGeometry(1,8,5);
   group.add(instances(new T.CylinderGeometry(1,1,1,6),stalks),instances(sphere,[...leaves,...petals,...cores]));
   group.position.set(x,y,z);root.add(group);flowers.push(group);
 }
 let opened=[0,0];
 return {root,update(frame,dt){
   for(let i=0;i<2;i++){
     const target=T.MathUtils.clamp(frame.growth*3-i-1,0,1);
     if(frame.reducedMotion)opened[i]=target;
     else if(frame.cue!=='paused')opened[i]+=(target-opened[i])*-Math.expm1(-dt/.31);
     flowers[i].scale.setScalar(.06+.94*opened[i]);
   }
 }};
}
