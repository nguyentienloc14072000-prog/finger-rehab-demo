import * as T from '../../vendor/three.module.js';
import {curve,instances,material,mesh,turned} from './geometry.js';

const tau=2*Math.PI;
function surface(rows,cols,sample){
  const positions=[],colors=[],indices=[];
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const [x,y,z,c]=sample(i/cols,j/rows);
    positions.push(x,y,z);colors.push(c.r,c.g,c.b);
    if(i<cols && j<rows){
      const p=j*(cols+1)+i;
      indices.push(p,p+1,p+cols+1,p+cols+1,p+1,p+cols+2);
    }
  }
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.setIndex(indices);
  geometry.computeVertexNormals();return geometry;
}
const painted=material('#ffffff',{vertexColors:true,side:T.DoubleSide});
const leaf=surface(16,4,(u,v)=>{
  const edge=2*u-1,width=(.018+.155*Math.pow(Math.sin(Math.PI*v),.72))*(1-v*.2);
  const c=new T.Color('#456f55').lerp(new T.Color('#a0b779'),.18+.54*(1-Math.abs(edge))+.2*v);
  return [edge*width,v*1.58,.51*v*v+.062*(1-edge*edge)*Math.sin(Math.PI*v),c];
});
function petal(u,v,upright){
  const edge=2*u-1,envelope=Math.pow(Math.max(0,Math.sin(Math.PI*(.06+.94*v))),.66);
  const width=envelope*(upright?.32:.41)*(.65+.57*v);
  const ripple=(.012+.038*v)*Math.sin(15*v+edge*4)*edge*edge;
  const y=upright?.73*v+.054*Math.sin(Math.PI*v):.28*Math.sin(Math.PI*v)-.16*v*v;
  const z=upright?.33*Math.sin(Math.PI*v)+.14*v:.76*v;
  const c=new T.Color(upright?'#6945a7':'#4e367f').lerp(new T.Color(upright?'#dcb7ed':'#a287c8'),
    .14+.41*v+.35*Math.abs(edge));
  if(!upright){
    const beard=Math.exp(-64*edge*edge)*Math.exp(-12*(v-.34)**2);
    c.lerp(new T.Color('#e8af58'),beard*.98);
    const vein=.5+.5*Math.sin((Math.abs(edge)+.20*Math.sin(v*4))*20);
    c.multiplyScalar(1-.12*vein*(1-v));
  }
  return [edge*width,y+ripple,z+.038*(1-edge*edge)*envelope,c];
}
const fall=surface(20,12,(u,v)=>petal(u,v,false)),standard=surface(20,12,(u,v)=>petal(u,v,true));
function flowerHead(size){
  const head=new T.Group();
  for(let i=0;i<3;i++){
    const down=mesh(fall,painted),up=mesh(standard,painted);
    down.rotation.y=i*tau/3;up.rotation.y=(i+.48)*tau/3;head.add(down,up);
  }
  const center=mesh(new T.SphereGeometry(.073,12,8),material('#d1ae69'));center.scale.y=1.5;head.add(center);
  head.scale.setScalar(size);return head;
}
export function irisPlant(){
  const root=new T.Group(),stem=material('#69875d');
  root.position.y=1.065;
  for(let i=0;i<14;i++){
    const blade=mesh(leaf,painted),a=i*2.4;
    blade.position.set(.17*Math.cos(a),0,.17*Math.sin(a));
    blade.rotation.set(.06+(i%4)*.095,a,(i%3-1)*.13);blade.scale.setScalar(.58+.07*(i%7));root.add(blade);
  }
  const sprigs=[[.13,1.94,-.12,.92],[-.38,1.43,.06,.69],[.45,1.12,.20,.52]];
  const heads=sprigs.map(([x,y,z,s],i)=>{
    root.add(curve([[x*.22,0,z*.16],[x*.6,y*.48,z*.4],[x-.065,y*.85,z],[x,y,z]],.026,stem,14));
    const bract=mesh(leaf,painted,x*.6,y*.44,z*.4);
    bract.scale.set(.37,.37,.48);bract.rotation.set(.4,i*2,.18);root.add(bract);
    const head=flowerHead(s);head.position.set(x,y,z);head.rotation.y=i*.83;root.add(head);return head;
  });
  const stalks=[],petals=[],pollen=[];
  for(let i=0;i<12;i++){
    const a=.58+i*2.4,r=.52+(i%4)*.065,x=Math.sin(a)*r,z=Math.cos(a)*r,h=.42+.08*(i%4);
    stalks.push([x,h/2,z,.014,h,.014,0,0,0,'#6c8051']);
    for(let j=0;j<7;j++){
      const turn=j*tau/7+i;
      petals.push([x+.065*Math.sin(turn),h,z+.065*Math.cos(turn),.044,.027,.079,.10,turn,0,'#f1ddaf']);
    }
    pollen.push([x,h+.014,z,.048,.036,.048,0,0,0,'#dfae52']);
  }
  const globe=new T.SphereGeometry(1,8,6),stems=instances(new T.CylinderGeometry(1,1,1,6),stalks),
    rays=instances(globe,petals),discs=instances(globe,pollen);
  for(const part of [stems,rays,discs]){part.computeBoundingSphere();root.add(part);}
  return {root,update(frame){
    discs.count=stems.count=Math.min(12,frame.blooms);rays.count=7*stems.count;
    const wind=frame.reducedMotion?0:Math.sin(frame.time*.84)*.016;
    heads.forEach((head,i)=>{
      const base=sprigs[i][3],opened=i===0?.86+.14*frame.shoot:.69+.31*Math.min(1,frame.growth*2);
      head.scale.set(base*opened,base,base*opened);head.rotation.z=wind*(1+i*.12);
    });
  }};
}
export function savedBorder(){
  const stems=[],petals=[],centers=[];
  for(let i=0;i<12;i++){
    const x=1.20+(i%4)*.39,z=-.96-Math.floor(i/4)*.28,y=.70+(i%3)*.09;
    stems.push([x,y/2,z,.026,y,.026,0,i,0,'#5e7956']);
    for(let j=0;j<5;j++){
      const a=j*tau/5+i;
      petals.push([x+Math.cos(a)*.112,y,z+Math.sin(a)*.112,.125,.063,.094,.05,a,0,i%2?'#be95c2':'#c5a9d1']);
    }
    centers.push([x,y+.027,z,.067,.057,.067,0,0,0,'#dbad5c']);
  }
  const root=new T.Group(),sphere=new T.SphereGeometry(1,9,6),stalks=instances(new T.CylinderGeometry(1,1,1,6),stems),
    corollas=instances(sphere,petals),hearts=instances(sphere,centers);
  root.add(stalks,corollas,hearts);
  for(const part of root.children)part.computeBoundingSphere();
  const box=new T.BoxGeometry(1,1,1);
  root.add(instances(box,[[1.78,.13,-1.24,1.72,.25,.93,0,0,0,'#685644'],
    ...[-.49,.49].map(z=>[1.78,.16,-1.24+z,1.84,.31,.07,0,0,0,'#976f52']),
    ...[-.9,.9].map(x=>[1.78+x,.16,-1.24,.07,.31,1.05,0,0,0,'#98765a'])]));
  const show=n=>{stalks.count=hearts.count=Math.min(12,n);corollas.count=stalks.count*5;};
  show(0);return {root,show};
}
export function wateringCan(){
  const root=new T.Group(),body=new T.Group(),enamel=material('#568979',{metalness:.32,roughness:.42}),
    rolled=material('#d0b788',{metalness:.56,roughness:.38}),inside=material('#304f4a');
  root.position.set(-1.99,2.30,.39);root.add(body);
  const shell=turned([[0,0],[.37,0],[.41,.04],[.445,.61],[.41,.67],[.33,.68],[.32,.64]],enamel,40);
  body.add(shell,mesh(new T.CylinderGeometry(.326,.32,.01,40),inside,0,.637,0));
  for(const [y,r] of [[.035,.403],[.61,.442],[.675,.362]]){
    const rim=mesh(new T.TorusGeometry(r,.013,6,40),rolled,0,y,0);rim.rotation.x=Math.PI/2;body.add(rim);
  }
  const handle=curve([[-.31,.15,0],[-.68,.17,0],[-.79,.5,0],[-.61,.77,0],[-.29,.61,0]],.045,enamel);
  body.add(handle,curve([[-.28,.65,0],[-.19,1.05,0],[.12,1.09,0],[.32,.63,0]],.033,rolled));
  const from=new T.Vector3(.30,.14,0),to=new T.Vector3(1.05,.82,0),v=to.clone().sub(from);
  const nozzle=mesh(new T.CylinderGeometry(.066,.13,v.length(),20),enamel);
  nozzle.position.addVectors(from,to).multiplyScalar(.5);nozzle.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());body.add(nozzle);
  const rose=new T.Group();rose.position.copy(to);rose.rotation.z=-1.18;
  rose.add(mesh(new T.ConeGeometry(.16,.14,24),rolled,0,-.055,0));
  const disc=mesh(new T.CylinderGeometry(.16,.145,.043,24),rolled);rose.add(disc);
  const holes=[];
  for(let i=0;i<26;i++){
    const a=i*2.4,r=.136*Math.sqrt((i+.5)/26);
    holes.push([Math.cos(a)*r,.023,Math.sin(a)*r,.010,.006,.010,0,0,0,'#6c6e60']);
  }
  rose.add(instances(new T.SphereGeometry(1,6,4),holes));body.add(rose);
  const water=instances(new T.SphereGeometry(1,8,6),Array.from({length:34},()=>[0,0,0,.02,.04,.02,0,0,0,'#9cdce4']),
    {roughness:.24,metalness:.18});
  const transform=new T.Object3D(),launch=new T.Vector3(),landing=new T.Vector3(-.31,1.065,.22);
  body.rotation.z=.15;
  return {root,water,update(frame,seconds){
    const tilt=frame.watering?-.55:.15;
    body.rotation.z+=(tilt-body.rotation.z)*(seconds===undefined?1:-Math.expm1(-seconds/.12));
    water.visible=frame.watering;
    if(!water.visible)return;
    rose.getWorldPosition(launch);
    const gravity=8.5,vy=-.32,flight=(vy+Math.sqrt(vy*vy+2*gravity*Math.max(0,launch.y-landing.y)))/gravity;
    for(let i=0;i<water.count;i++){
      const u=(i/34+(frame.reducedMotion?0:frame.time/flight))%1,t=flight*u,a=i*2.4;
      transform.position.lerpVectors(launch,landing,u);
      transform.position.x+=.085*Math.cos(a)*u;transform.position.z+=.11*Math.sin(a)*u;
      transform.position.y=launch.y+vy*t-.5*gravity*t*t;
      transform.scale.set(.018+.012*u,.035+.030*u,.019);transform.rotation.z=-.22*(1-u);transform.updateMatrix();
      water.setMatrixAt(i,transform.matrix);
    }
    water.instanceMatrix.needsUpdate=true;
  }};
}
