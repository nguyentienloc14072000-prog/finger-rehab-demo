import {beds} from './nursery.js';
import * as T from '/finger-rehab-demo/beta/vendor/three.module.js';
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
  const foliage=new T.Group(),shoot=new T.Group(),grain=new T.Group(),seedLeaves=new T.Group();
  root.add(foliage,shoot,grain,seedLeaves);
  const blades=[];
  for(let i=0;i<9;i++){
    const a=i*2.4,blade=mesh(leaf,painted);
    blade.position.set(.12*Math.cos(a),0,.12*Math.sin(a));
    blade.rotation.set(.10+(i%4)*.12,a,(i%3-1)*.11);
    blade.scale.setScalar(.64+.075*(i%6));foliage.add(blade);blades.push(blade);
  }
  const pip=mesh(new T.SphereGeometry(1,18,12),material('#bd8457'),0,.09,0);
  pip.scale.set(.22,.13,.31);pip.rotation.z=-.24;grain.add(pip);
  grain.add(curve([[-.08,.20,.18],[0,.229,.02],[.065,.186,-.17]],.013,material('#eac793')));
  for(const side of [-1,1]){
    const blade=mesh(new T.SphereGeometry(1,16,10),material(side<0?'#90bb76':'#7ba765'),side*.14,.23,.01);
    blade.scale.set(.20,.057,.11);blade.rotation.z=side*.45;seedLeaves.add(blade);
  }
  seedLeaves.add(curve([[0,0,0],[-.025,.10,0],[0,.22,0]],.027,stem));
  const tip=new T.Vector3(.09,1.76,-.06);
  shoot.add(curve([[0,0,0],[-.07,.72,.02],[.02,1.44,-.03],tip.toArray()],.036,stem,18));
  const bud=new T.Group();bud.position.copy(tip);shoot.add(bud);
  for(let i=0;i<3;i++){
    const a=tau*i/3,bract=mesh(leaf,painted);
    bract.scale.set(.58,.32,.29);bract.rotation.set(.28,a,0);bud.add(bract);
    const lobe=mesh(new T.SphereGeometry(1,15,12),material(i===1?'#9471a6':'#80608e'),
      .045*Math.cos(a),.23,.045*Math.sin(a));
    lobe.scale.set(.13,.34,.16);lobe.rotation.set(.18*Math.sin(a),a,.18*Math.cos(a));bud.add(lobe);
  }
  const flower=flowerHead(1.05);flower.position.copy(tip);shoot.add(flower);
  const damp=mesh(new T.CircleGeometry(1,32),new T.MeshBasicMaterial({
    color:'#44362c',transparent:true,opacity:0,depthWrite:false}),-.31,.010,.22);
  damp.rotation.x=-Math.PI/2;root.add(damp);
  const ring=mesh(new T.TorusGeometry(.16,.012,4,28),new T.MeshBasicMaterial({
    color:'#bad7bc',transparent:true,opacity:.55,depthWrite:false}),-.31,.028,.22);
  ring.rotation.x=Math.PI/2;root.add(ring);
  const smooth=T.MathUtils.smoothstep;
  let lastGrowth=null,display=0,wetness=0,settling=false;
  return {root,get settling(){return settling;},update(frame,seconds=0){
    const target=frame.growth;
    if(lastGrowth===null || target<lastGrowth || frame.reducedMotion)display=target;
    else if(frame.cue!=='paused')display=Math.min(target,display+Math.min(.12,seconds)*.9);
    lastGrowth=target;
    const wetTarget=frame.watering?(.55+.45*(frame.flow??1)):0;
    if(frame.reducedMotion)wetness=wetTarget;
    else if(frame.cue!=='paused')wetness+=(wetTarget-wetness)*-Math.expm1(-seconds/(wetTarget>.01?.12:1.4));
    if(Math.abs(wetness-wetTarget)<.002)wetness=wetTarget;
    settling=frame.cue!=='paused' && (display!==target || wetness!==wetTarget);
    const wind=frame.reducedMotion?0:Math.sin(frame.time*.94)*.018;
    grain.visible=display<.36;grain.scale.setScalar(1-.65*smooth(display,.03,.35));
    seedLeaves.visible=display>.008 && display<.54;
    seedLeaves.scale.setScalar((.08+1.6*smooth(display,0,.24))*(1-.88*smooth(display,.30,.55)));
    const leafGrowth=smooth(display,.23,.55);
    foliage.visible=leafGrowth>.002;
    foliage.scale.set(.14+.86*leafGrowth,.10+.90*leafGrowth,.17+.83*leafGrowth);
    for(let i=0;i<blades.length;i++)blades[i].rotation.x=.10+(i%4)*.12+wind*Math.sin(i+.9);
    const stalk=smooth(display,.48,.76);
    shoot.visible=stalk>.002;shoot.scale.set(1,.03+.97*stalk,1);shoot.rotation.z=wind;
    const bloom=smooth(display,.78,1);
    bud.visible=bloom<.94;bud.scale.setScalar((.44+.56*stalk)*(1-.56*bloom));
    flower.visible=bloom>.005;flower.scale.set(.08+1.05*bloom,.38+.70*bloom,.08+1.05*bloom);
    flower.rotation.z=wind*.8;
    damp.visible=wetness>.005;damp.scale.set(.16+.30*wetness,.13+.23*wetness,1);damp.material.opacity=.62*wetness;
    ring.visible=frame.watering;
    if(ring.visible){const wave=frame.reducedMotion?.6:frame.time*1.6%1;
      ring.scale.setScalar(.50+1.25*wave);ring.material.opacity=.56-.37*wave;}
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
  let settling=false;
  return {root,water,get settling(){return settling;},update(frame,seconds){
    const flow=frame.watering?(frame.flow??1):0;
    const [x,y,z]=beds[frame.bed??0],blend=seconds===undefined?1:-Math.expm1(-seconds/.27);
    root.position.x+=(x-1.68-root.position.x)*blend;root.position.z+=(z+.17-root.position.z)*blend;
    root.position.y+=(y+1.235-root.position.y)*blend;landing.set(x,y,z);
    const tilt=frame.watering?-.38-.31*flow:frame.cue==='increase'?.03:.15;
    body.rotation.z+=(tilt-body.rotation.z)*(seconds===undefined?1:-Math.expm1(-seconds/.12));
    settling=Math.abs(tilt-body.rotation.z)>.001;
    if(!settling)body.rotation.z=tilt;
    water.visible=frame.watering;
    water.count=frame.watering?Math.round(12+22*flow):0;
    if(!water.visible)return;
    rose.getWorldPosition(launch);
    const gravity=8.5,vy=-.32,flight=(vy+Math.sqrt(vy*vy+2*gravity*Math.max(0,launch.y-landing.y)))/gravity;
    for(let i=0;i<water.count;i++){
      const u=(((i*.61803398875)%1)+(frame.reducedMotion?0:frame.time/flight))%1,t=flight*u,a=i*2.4;
      transform.position.lerpVectors(launch,landing,u);
      const spread=.038+.092*u;
      transform.position.x+=spread*Math.cos(a);transform.position.z+=spread*Math.sin(a);
      transform.position.y=launch.y+vy*t-.5*gravity*t*t;
      transform.scale.set(.019+.011*u,.061+.051*flow,.020+.010*u);
      transform.rotation.z=Math.atan2(landing.x-launch.x,Math.max(.01,(gravity*t-vy)*flight));transform.updateMatrix();
      water.setMatrixAt(i,transform.matrix);
    }
    water.instanceMatrix.needsUpdate=true;
  }};
}
