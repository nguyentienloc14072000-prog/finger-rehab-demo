import * as T from '/finger-rehab-demo/beta/vendor/three.module.js';
import {instances,material,mesh,rod,rodBatch,seeded,turned} from './geometry.js';

const box=new T.BoxGeometry(1,1,1),ball=new T.IcosahedronGeometry(1,1);
const tau=2*Math.PI;
function gravel(){
  const size=192,data=new Uint8Array(size*size*4),rand=seeded(2718);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const grain=rand(),patch=Math.cos(x*tau/size)*Math.sin(y*tau/size*3),i=4*(y*size+x);
    const shade=grain>.96?49:grain<.05?-38:Math.round(24*(grain-.5)+10*patch);
    data.set([148+shade,140+shade,109+shade,255],i);
  }
  const map=new T.DataTexture(data,size,size);map.wrapS=map.wrapT=T.RepeatWrapping;
  map.repeat.set(50,46);map.colorSpace=T.SRGBColorSpace;map.magFilter=T.LinearFilter;
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.needsUpdate=true;return map;
}
function skyDome(){
  return mesh(new T.SphereGeometry(64,32,16),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,
    uniforms:{top:{value:new T.Color('#93b9ba')},horizon:{value:new T.Color('#f6d5a7')}},
    vertexShader:'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 dir;uniform vec3 top,horizon;
      void main(){vec3 d=normalize(dir);float h=smoothstep(-.05,.52,d.y);
      vec3 c=mix(horizon,top,h);float glow=max(dot(d,normalize(vec3(-.48,.40,-1.))),0.);
      gl_FragColor=vec4(c+vec3(.3,.21,.10)*pow(glow,35.),1.);
      #include <colorspace_fragment>
      }`}));
}
function greenhouse(){
  const house=new T.Group(),steel=material('#687b70',{metalness:.38});
  const glass=new T.MeshPhysicalMaterial({color:'#91bab1',transparent:true,opacity:.32,roughness:.25,
    metalness:.16,side:T.DoubleSide,depthWrite:false});
  const frames=[];
  for(const z of [-3,-1.5,0,1.5,3]){
    for(const side of [-1,1]){
      frames.push([[2*side,0,z],[2*side,2.8,z],.055],[[2*side,2.8,z],[0,4.15,z],.055]);
    }
    if(z!==-3 && z!==3)continue;
    for(const x of [-1,0,1])frames.push([[x,0,z],[x,4.15-Math.abs(x)*.675,z],.043]);
    frames.push([[-2,2.8,z],[2,2.8,z],.06]);
  }
  for(const s of [-1,1]){
    const wall=mesh(new T.PlaneGeometry(6,2.8),glass,s*2,1.4,0);
    wall.rotation.y=s*Math.PI/2;house.add(wall);
    const roof=mesh(new T.PlaneGeometry(2.42,6),glass,s,3.475,0);
    roof.rotation.order='ZXY';roof.rotation.x=-Math.PI/2;roof.rotation.z=-s*.593;house.add(roof);
    for(const y of [.08,1.4,2.8])frames.push([[s*2,y,-3],[s*2,y,3],.055]);
  }
  frames.push([[0,4.15,-3],[0,4.15,3],.075]);house.add(rodBatch(frames,steel));
  const interior=instances(new T.IcosahedronGeometry(1,0),Array.from({length:20},(_,i)=>
    [(i%4-.9)*.68,.68,-2+Math.floor(i/4)*.84,.53,.7,.53,.2,i,.1,['#61774d','#648358','#84965e'][i%3]]));
  house.add(interior);house.position.set(-6,-.01,-6);house.rotation.y=.28;return house;
}
function plantingBeds(rand){
  const foliage=[],flowers=[],wood=[],stones=[],soil=[];
  for(const side of [-1,1]){
    const x=side*4.5;
    soil.push([x,.158,-.4,2.54,.30,6.72,0,0,0,'#665544']);
    for(const offset of [-1.3,1.3])wood.push([x+offset,.21,-.4,.11,.43,6.8,0,0,0,'#927253']);
    for(const z of [-3.8,3])wood.push([x,.21,z,2.71,.43,.13,0,0,0,'#a17c59']);
    for(let i=0;i<93;i++){
      const px=x+(rand()-.5)*2.48,pz=-.45+(rand()-.5)*6.55,angle=rand()*tau,h=.27+rand()*.46;
      foliage.push([px,.33+h*.35,pz,.07,h,.13,.38*Math.sin(angle),angle,.54*Math.cos(angle),
        ['#506b4c','#66825b','#92a16e'][i%3]]);
      if(i%3===0){
        const color=side<0?'#a293b4':i%2?'#d68b64':'#e9ba84';
        for(let k=0;k<5;k++){
          const a=angle+k*tau/5;
          flowers.push([px+.075*Math.cos(a),.45+h,pz+.075*Math.sin(a),.108,.061,.059,.14,-a,.12,color]);
        }
        flowers.push([px,.49+h,pz,.068,.057,.068,0,angle,0,'#e9ae52']);
      }
    }
  }
  for(let row=0;row<19;row++)for(let col=0;col<3;col++){
    const z=5-row*.58,x=(col-1)*.81+Math.sin(z*.28)*.72+.34+(rand()-.5)*.09;
    stones.push([x,.014,z,.77,.055,.54,0,(rand()-.5)*.13,0,['#c5ac8c','#c8b79d','#bcac94'][Math.floor(rand()*3)]]);
  }
  const group=new T.Group();group.add(instances(box,soil),instances(box,wood),instances(box,stones),
    instances(ball,foliage),instances(ball,flowers));return group;
}
export function createGardenWorld(){
  const scene=new T.Scene(),rand=seeded(7091);
  scene.background=new T.Color('#d2ded4');scene.fog=new T.FogExp2('#e4ebd7',.029);
  scene.add(skyDome(),new T.HemisphereLight('#fff5df','#78985a',1.28));
  const sun=new T.DirectionalLight('#ffe3bc',2.15);sun.position.set(4,8,5);scene.add(sun);
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-8,right:8,top:8,bottom:-8,near:.5,far:28});sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias=-.001;sun.shadow.normalBias=.025;
  const fill=new T.DirectionalLight('#c0d8dc',.75);fill.position.set(6,4,-5);scene.add(fill);
  const ground=mesh(new T.PlaneGeometry(110,100),material('#ffffff',{map:gravel()}));ground.rotation.x=-Math.PI/2;scene.add(ground);
  const hills=[],trees=[],trunks=[],wall=[];
  for(let i=0;i<26;i++){
    const x=(i-13)*3.6,z=-18-rand()*14;
    hills.push([x,1,z,8+rand()*6,2+rand()*4,6,0,rand(),0,i%2?'#78937a':'#98aa87']);
  }
  for(let i=0;i<68;i++){
    const x=(rand()-.5)*48,z=-8-rand()*10,h=2.4+rand()*3.7;
    trunks.push([x,h*.3,z,.12,h*.66,.12,0,rand(),0,'#796b53']);
    const color=['#547357','#819767','#71875c','#97a779'][i%4];
    for(let branch=0;branch<4;branch++){
      const a=branch*tau/3+i,r=branch===3?0:.7;
      trees.push([x+r*Math.cos(a),h*(branch===3?.90:.65),z+r*Math.sin(a),.72+rand()*.5,
        h*(.21+rand()*.08),.73+rand()*.46,.12,rand(),.15,color]);
    }
  }
  for(let row=0;row<5;row++)for(let i=0;i<32;i++){
    const x=(i-16)*.96+row%2*.46;
    if(x>1.2 && x<3.7)continue;
    wall.push([x,row*.27+.14,-7.1,.93,.255,.56,0,(rand()-.5)*.045,0,
      ['#bbac94','#bdad96','#ae9b84','#c7b8a2'][Math.floor(rand()*4)]]);
  }
  scene.add(instances(ball,hills),instances(box,trunks),instances(ball,trees),instances(box,wall),greenhouse(),plantingBeds(rand));
  const gate=[],gateMat=material('#817762');
  for(let i=0;i<9;i++)gate.push([1.3+i*.295,.74,-7.04,.20,1.48,.11,0,0,0,'#aaa18c']);
  scene.add(instances(box,gate),rod([1.26,.25,-6.94],[3.67,1.24,-6.94],.07,gateMat));
  // Focal planter, graduated clay lip and two incised bands above the foot.
  const pot=turned([[0,0],[.6,0],[.64,.13],[.67,.14],[.67,.19],[.7,.2],[.92,.92],
    [.98,.95],[1,.99],[1,1.10],[.96,1.13],[.88,1.1],[.86,1.02]],material('#ad684c',{side:T.DoubleSide}));
  const earth=mesh(new T.CylinderGeometry(.89,.88,.05,48),material('#514337'),0,1.035,0);
  const saucer=turned([[0,.01],[.88,.01],[.99,.10],[.98,.16],[.89,.13],[.82,.05]],material('#b97f5e',{side:T.DoubleSide}));
  scene.add(pot,earth,saucer);
  // A slip-painted band of alternating leaves follows the curved clay body.
  const brush=new T.SphereGeometry(1,7,5),pattern=[];
  for(let i=0;i<32;i++){
    const a=i*tau/32;
    pattern.push([.845*Math.sin(a),.69,.845*Math.cos(a),.041,.069,.012,.12,a,(i%2?.48:-.48),'#eac19a']);
  }
  const collar=turned([[.854,.697],[.863,.724]],material('#657961',{side:T.DoubleSide}));
  scene.add(instances(brush,pattern),collar);
  const furniture=[
    [3.7,1.04,-3.8,2.6,.10,.72,0,-.14,0,'#bb946d'],
    [2.7,.51,-3.78,.11,.97,.12,0,0,0,'#887153'],[4.7,.51,-3.8,.11,.97,.12,0,0,0,'#887153']
  ];
  const pots=[];
  for(let i=0;i<4;i++)pots.push([2.87+i*.49,1.24,-3.79,.15,.31,.15,0,.35*i,0,i%2?'#c48565':'#a9674d']);
  scene.add(instances(box,furniture),instances(new T.CylinderGeometry(1,.72,1,12),pots));
  const chips=Array.from({length:40},(_,i)=>{
    const a=rand()*tau,r=Math.sqrt(rand())*.81;
    return [r*Math.cos(a),1.065,r*Math.sin(a),.037,.013,.025,.1,a,.1,i%2?'#796750':'#8a7255'];
  });
  scene.add(instances(ball,chips));
  const shadow=mesh(new T.CircleGeometry(1,48),new T.MeshBasicMaterial({color:'#6e624c',transparent:true,opacity:.23,depthWrite:false}),.25,.053,.12);
  shadow.rotation.x=-Math.PI/2;shadow.scale.set(1.37,1.03,1);scene.add(shadow);
  scene.traverse(object=>{
    if(!object.isMesh || object.material.isShaderMaterial || object.material.transparent)return;
    object.receiveShadow=true;object.castShadow=object!==ground && object.geometry!==ball;
  });
  return scene;
}
