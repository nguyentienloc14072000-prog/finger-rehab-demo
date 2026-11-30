import * as T from '/finger-rehab-demo/beta/vendor/three.module.js';
import {instances,material,mesh,rodBatch,seeded,curve} from '../geometry.js';
import {fruitOnBranch,fruitSites} from './fruit.js';

const tau=2*Math.PI,box=new T.BoxGeometry(1,1,1),canopy=new T.IcosahedronGeometry(1,1);
function fieldTexture(green){
  const size=128,pixels=new Uint8Array(size*size*4),rand=seeded(green?149:997);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const v=(rand()-.5)*24+10*Math.cos(x*tau/size*2)*Math.sin(y*tau/size),p=(y*size+x)*4;
    const c=green?[133,147,99]:[201,170,125];pixels.set([c[0]+v,c[1]+v,c[2]+v*.8,255],p);
  }
  const tex=new T.DataTexture(pixels,size,size);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.repeat.set(green?65:2,green?62:24);tex.magFilter=T.LinearFilter;tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.needsUpdate=true;return tex;
}
function orchardRows(rand){
  const wood=[],foliage=[],shoots=[],apples=[],leafColors=['#63785d','#74865f','#96986b','#778566'];
  for(const side of [-1,1])for(let row=0;row<2;row++)for(let n=0;n<8;n++){
    const x=side*(3.3+row*4.1)+(rand()-.5)*.8,z=-2-n*4.8+(rand()-.5)*.7,h=2.5+rand()*.8;
    wood.push([[x,0,z],[x+.1,h*.60,z],.10]);
    for(let k=0;k<4;k++){
      const a=k*tau/3+row,r=k===3?0:1.03,xx=x+r*Math.cos(a),zz=z+r*Math.sin(a),yy=h*(k===3?1.14:.85);
      wood.push([[x+.06,h*.43,z],[xx,yy,zz],.058]);
      foliage.push([xx,yy,zz,1.15,.84+rand()*.26,1.03,rand()*.45,rand()*tau,.12,leafColors[(n+k+row)%4]]);
      for(let j=0;j<5;j++){
        const q=j*tau/5+k,yOffset=.26*Math.sin(j*1.9);
        shoots.push([xx+.92*Math.cos(q),yy+yOffset,zz+.87*Math.sin(q),.36,.24,.37,.2,q,.34,
          ['#718664','#889361','#aea46c','#859060'][(j+n)%4]]);
      }
      for(let f=0;f<3;f++){
        const th=rand()*tau;apples.push([xx+Math.cos(th)*.97,yy-.34+rand()*.35,zz+Math.sin(th)*.90,
          .105,.11,.105,0,th,0,f%2?'#bd875d':'#d6a164']);
      }
    }
  }
  const group=new T.Group();group.add(rodBatch(wood,material('#716047')),instances(canopy,foliage),
    instances(new T.IcosahedronGeometry(1,0),shoots),instances(new T.IcosahedronGeometry(1,0),apples));return group;
}
function focalTree(rand){
  const root=new T.Group(),bark=material('#65533f'),branches=[],twigs=[],leaves=[],spare=[];
  const trunk=curve([[-2.14,-.08,-.34],[-2.12,.57,-.36],[-1.95,1.25,-.36],[-1.98,1.83,-.48],[-1.66,2.36,-.50]],.188,bark);
  root.add(trunk);
  branches.push([[-1.98,1.48,-.40],[-1.32,2.06,-.28],.125],[[-1.32,2.06,-.28],[-.78,2.48,-.10],.087],
    [[-.78,2.48,-.10],[-.36,2.49,.09],.046],[[-.36,2.49,.09],fruitOnBranch.clone().add(new T.Vector3(.02,.24,0)).toArray(),.022]);
  for(const site of fruitSites.slice(1)){
    const tip=site.clone().add(new T.Vector3(.02,.24,0));
    branches.push([[-.63,2.58,-.12],[tip.x-.08,tip.y+.07,tip.z],.032],[[tip.x-.08,tip.y+.07,tip.z],tip.toArray(),.018]);
    leaves.push([tip.x-.08,tip.y+.07,tip.z,.08,.026,.15,.26,1,.12,'#78934a']);
  }
  for(let i=0;i<13;i++){
    const a=(i*.67)+.4,base=[-1.85+i*.034,1.74+i*.055,-.44],r=.9+rand()*.75,
      x=base[0]+Math.cos(a)*r,y=base[1]+.59+rand()*.85,z=base[2]+Math.sin(a)*r;
    branches.push([base,[x,y,z],.045+rand()*.025]);
    for(let j=0;j<5;j++){
      const th=rand()*tau,tr=.2+rand()*.54,ex=x+tr*Math.cos(th),ey=y+.12+rand()*.38,ez=z+tr*Math.sin(th);
      twigs.push([[x,y,z],[ex,ey,ez],.018]);
      for(let k=0;k<6;k++){
        const u=k/6,angle=th+(k%2?-.8:.8);
        leaves.push([x+(ex-x)*u+.12*Math.cos(angle),y+(ey-y)*u+.08,z+(ez-z)*u+.12*Math.sin(angle),
          .13,.039,.25,.45+rand()*.35,angle,rand()*.4,['#527146','#70904e','#90a45d','#668048'][k%4]]);
      }
      if(j===0 && i%2===0)spare.push([ex,ey-.15,ez,.142,.139,.145,.02,th,.05,'#ba593b']);
    }
  }
  // Leaves beside the target mark its actual attachment to the fruiting spur.
  leaves.push([-.31,2.51,.13,.12,.034,.23,.25,-.62,.3,'#71954d'],[-.59,2.50,-.01,.14,.04,.27,.45,1.1,.1,'#84994d']);
  root.add(rodBatch(branches,bark),rodBatch(twigs,material('#7c694b')),instances(new T.SphereGeometry(1,8,5),leaves),
    instances(new T.SphereGeometry(1,12,9),spare));return root;
}
function barn(){
  const building=new T.Group(),boards=[],trim=[];
  for(let i=0;i<23;i++)boards.push([-2.5+i*.22,1.24,0,.216,2.48,.16,0,0,0,i%3?'#a85e43':'#b56e4a']);
  boards.push([0,1.19,-1.7,5.1,2.39,3.35,0,0,0,'#99573f'],[0,.86,.12,1.35,1.72,.11,0,0,0,'#6c513c']);
  for(const x of [-.71,.71])trim.push([x,.9,.21,.085,1.84,.09,0,0,0,'#ddc5a0']);
  trim.push([0,1.80,.21,1.5,.095,.10,0,0,0,'#ddc5a0']);
  building.add(instances(box,boards),instances(box,trim));
  building.add(rodBatch([[[-.65,.09,.212],[.65,1.65,.212],.042],[[-.65,1.65,.216],[.65,.09,.216],.042]],
    material('#d2ad83')),mesh(new T.BoxGeometry(.62,.43,.064),material('#765141'),0,2.30,.12));
  for(const s of [-1,1]){
    const roof=mesh(box,material('#715c50'),1.35*s,2.94,-1.65);roof.scale.set(3.13,.14,3.85);roof.rotation.z=-s*.405;building.add(roof);
  }
  const gable=new T.BufferGeometry();gable.setAttribute('position',new T.Float32BufferAttribute([-2.55,2.4,.03,2.55,2.4,.03,0,3.51,.03],3));gable.computeVertexNormals();
  building.add(mesh(gable,material('#ad6949',{side:T.DoubleSide})));building.position.set(-2.3,0,-14.2);building.rotation.y=.18;return building;
}
function meadowEdge(rand){
  const stakes=[],rails=[],stems=[],florets=[];
  for(const side of [-1,1]){
    for(let i=0;i<8;i++){
      const x=side*(2.8+i*.36),z=-4.2-i*1.52;
      stakes.push([x,.46,z,.08,.92,.08,0,.15,0,'#a38b64']);
      if(i<7)for(const y of [.32,.66])rails.push([[x,y,z],[x+side*.36,y,z-1.52],.029]);
    }
    for(let i=0;i<38;i++){
      const x=side*(1.70+rand()*.78),z=1.0-rand()*7,h=.19+rand()*.25;
      const tip=[x+(rand()-.5)*.12,h,z+.03];stems.push([[x,.02,z],tip,.008]);
      for(let j=0;j<3;j++)florets.push([tip[0]+.018*Math.cos(j*2),h+j*.019,tip[2],.022,.037,.021,.32,j,0,j===0?'#e0a353':'#eac984']);
    }
  }
  const group=new T.Group();
  group.add(instances(box,stakes),rodBatch(rails,material('#ab946f')),rodBatch(stems,material('#747d50')),instances(new T.IcosahedronGeometry(1,0),florets));
  return group;
}
function autumnSky(){
  const sphere=mesh(new T.SphereGeometry(76,24,12),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,
    vertexShader:'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 dir;void main(){
      vec3 p=normalize(dir),sun=normalize(vec3(-.16,.18,-1.));
      float a=clamp(p.y*1.45,0.,1.),s=max(dot(p,sun),0.);
      vec3 c=mix(vec3(.99,.78,.52),vec3(.39,.63,.72),a);
      c+=vec3(.17,.11,.035)*pow(s,40.);
      c=mix(c,vec3(1.,.94,.72),smoothstep(.9988,.9994,s));
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`}));
  sphere.renderOrder=-2;return sphere;
}
export function orchardWorld(){
  const scene=new T.Scene(),rand=seeded(11381);scene.fog=new T.FogExp2('#e5cda9',.039);
  scene.background=new T.Color('#e8cba6');scene.add(new T.HemisphereLight('#fae9ce','#98a29a',1.35));
  const sun=new T.DirectionalLight('#ffe2ac',2.38);sun.position.set(-5.8,6.2,3.8);sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-6,right:6,top:6,bottom:-6,far:25});sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.001;sun.shadow.normalBias=.018;scene.add(sun);
  const fill=new T.DirectionalLight('#d2e4ef',.85);fill.position.set(3.7,2.9,6.2);scene.add(fill);
  const turf=mesh(new T.PlaneGeometry(125,120),material('#ffffff',{map:fieldTexture(true)}));turf.rotation.x=-Math.PI/2;scene.add(turf);
  const path=mesh(new T.PlaneGeometry(3.3,44),material('#ffffff',{map:fieldTexture(false)}),0,.011,-12);path.rotation.x=-Math.PI/2;scene.add(path);
  const grass=[],stones=[],hills=[];
  for(let i=0;i<780;i++){
    const x=(rand()-.5)*22,z=4-rand()*23,a=rand()*tau;
    if(Math.abs(x)<1.43 && rand()>.12)continue;
    grass.push([x,.05,z,.023,.10+rand()*.18,.048,.20*Math.sin(a),a,.26*Math.cos(a),['#728349','#94a259','#acaa63'][i%3]]);
  }
  for(let i=0;i<190;i++)stones.push([(rand()-.5)*3.1,.017,4-rand()*22,.018+rand()*.065,.014,.038,0,rand()*tau,0,i%2?'#b89e73':'#d1bb8d']);
  for(let i=0;i<16;i++)hills.push([(i-8)*6.2,1,-40-rand()*9,10,3+rand()*5,6,.06,rand(),0,i%2?'#869277':'#a6a988']);
  const foreground=focalTree(rand),distant=orchardRows(rand),edges=meadowEdge(rand),shed=barn();
  shed.position.x=-5;scene.add(instances(new T.ConeGeometry(1,1,3),grass),instances(canopy,stones),instances(canopy,hills),distant,shed,foreground,edges);
  const ladder=[];
  for(const x of [-2.87,-2.20])ladder.push([[x,.02,.27],[x+.35,2.61,-.34],.048]);
  for(let i=1;i<=7;i++){const u=i/8;ladder.push([[-2.87+.35*u,2.61*u,.27-.61*u],[-2.20+.35*u,2.61*u,.27-.61*u],.038]);}
  const rack=rodBatch(ladder,material('#ac916d'));rack.position.x=-.46;scene.add(rack);
  scene.traverse(node=>{if(node.isMesh){node.receiveShadow=true;node.castShadow=node!==turf && node!==path;}});
  distant.traverse(node=>{if(node.isMesh)node.castShadow=false;});
  edges.traverse(node=>{if(node.isMesh)node.castShadow=false;});
  scene.add(autumnSky());
  return scene;
}
