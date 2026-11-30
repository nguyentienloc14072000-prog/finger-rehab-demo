import * as T from '/finger-rehab-demo/beta/vendor/three.module.js';
import {instances,seeded} from '../geometry.js';
import {lakesideMill} from './windmill.js';

const box=new T.BoxGeometry(),sphere=new T.SphereGeometry(1,14,10);
const part=(x,y,z,sx,sy,sz,color,ry=0,rz=0)=>[x,y,z,sx,sy,sz,0,ry,rz,color];
// One gabled roof solid with two eaves, two slopes and a continuous ridge.
function roof(){
 const s=new T.Shape();s.moveTo(-1,0);s.lineTo(0,.86);s.lineTo(1,0);s.closePath();
 return new T.ExtrudeGeometry(s,{depth:1,bevelEnabled:false}).translate(0,0,-.5);
}
function viaduct(){
 const s=new T.Shape();s.moveTo(-4.5,2.4);s.lineTo(-4.5,0);
 for(let i=0;i<3;i++){const x=-3+i*3;s.lineTo(x-1.12,0);s.lineTo(x-1.12,.5);s.absarc(x,.5,1.12,Math.PI,0,true);s.lineTo(x+1.12,0);}
 s.lineTo(4.5,0);s.lineTo(4.5,2.4);s.closePath();
 return new T.ExtrudeGeometry(s,{depth:1.15,bevelEnabled:false,curveSegments:10});
}
function village(){
 const root=new T.Group(),blocks=[],roofs=[],foliage=[],soil=[],trunks=[],arches=[],rand=seeded(601);
 function island(x,z,w,d,h){
   for(const [y,radius,thick,tint] of [[h-1.08,.82,1.08,'#a07451'],[h-.60,.96,.84,'#c39464'],[h-.15,1,.48,'#8ca559']])
     soil.push(part(x,y,z,w*radius,thick,d*radius,tint));
 }
 for(let n=-2;n<=2;n++){
   const x=n*35,z=-13+Math.sin(n*3)*2;island(x,z,10,5.5,1.5);island(x+15,z-2,4.6,3.2,.95);
   arches.push(part(x+8,0,z,1,1,1,'#d09a73'));blocks.push(part(x+8,2.43,z+.5,9.4,.19,1.6,'#e6c99b'));
   for(let k=0;k<6;k++){
     const hx=x-5.8+k%3*3.5+(k>2?1.2:0),hz=z+(k<3?1.4:-1.8),base=1.52,h=1.6+.7*rand(),wall=['#f4dfae','#eed29e','#d2dfc3'][k%3];
     blocks.push(part(hx,base+h/2,hz,2.25,h,1.86,wall),part(hx+.65,base+h+.8,hz-.42,.3,1,.34,'#a8684d'),
       part(hx+.24,base+.53,hz+.95,.47,1.06,.04,'#526b69'));
     for(const dx of [-.72,.78])blocks.push(part(hx+dx,base+h*.64,hz+.95,.36,.46,.05,'#527b7b'));
     roofs.push(part(hx,base+h,hz,1.38,1.42,2.34,k%3?'#bc654c':'#965543'));
   }
   for(let k=0;k<20;k++){
     const a=k*2.4,xx=x+Math.cos(a)*(6+rand()*3),zz=z+Math.sin(a)*3.9,h=.8+rand()*.95;
     trunks.push(part(xx,2.15,zz,.13,1.6,.13,'#805f43'));foliage.push(part(xx,2.75+h*.4,zz,h*.73,h,h*.74,k%2?'#688b57':'#93ab69'));
   }
 }
 for(const [g,parts] of [[new T.CylinderGeometry(1,.9,1,32),soil],[viaduct(),arches],[box,blocks],[box,trunks],[roof(),roofs],[sphere,foliage]])root.add(instances(g,parts));
 return root;
}
export function createMiniatureWorld(){
 const scene=new T.Scene();scene.background=new T.Color('#f8dcaf');scene.fog=new T.FogExp2('#f6dfbe',.012);
 const key=new T.DirectionalLight('#ffebbf',2.3);key.position.set(-12,19,10);scene.add(key,new T.HemisphereLight('#fff1d7','#8c9294',1.6));
 const town=village();scene.add(town);
 const mill=lakesideMill();town.add(mill.root);mill.root.position.set(14,.95,-14.8);mill.root.scale.setScalar(.87);
 const rand=seeded(320),hills=[],clouds=[],ripples=[];
 for(let i=0;i<30;i++){const z=i%2?-39:-66;hills.push(part((i-15)*7,0,z,9+rand()*8,3+rand()*8,8,i%2?'#a0b591':'#bdc3aa'));}
 for(let i=0;i<54;i++){const group=Math.floor(i/6);clouds.push(part((group-4)*20+i%6*1.75,16+Math.sin(group*2)*2+Math.sin(i%6*.65),-47,2.6,1.2,2,'#fff3d6'));}
 for(let i=0;i<180;i++)ripples.push(part((rand()-.5)*150,-.53,-34+rand()*48,.28+rand()*2.6,.022,.13,'#bcd7c7'));
 const back=instances(sphere,hills),sky=instances(sphere,clouds),ripple=instances(sphere,ripples);
 const water=new T.Mesh(new T.PlaneGeometry(300,200),new T.MeshStandardMaterial({color:'#76aca4',roughness:.72}));
 water.rotation.x=-Math.PI/2;water.position.set(0,-.6,-38);scene.add(water,back,sky,ripple);
 return {scene,update(f,quiet){
   const d=quiet?0:f.distance;town.position.x=-12*Math.sin(d*.027);back.position.x=town.position.x*.26;
   sky.position.x=quiet?0:Math.sin(f.windSeconds*.03)*2;ripple.position.x=quiet?0:Math.sin(f.windSeconds*.18)*.4;
   mill.rotor.rotation.z=quiet?.22:f.windSeconds*.39;
 }};
}