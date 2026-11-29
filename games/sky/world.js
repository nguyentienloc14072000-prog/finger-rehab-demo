import * as T from '../../vendor/three.module.js';

const LOOP=168,TAU=Math.PI*2;
function random(seed){
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
}
function wave(x,harmonic,phase=0){return Math.sin(x*TAU/LOOP*harmonic+phase);}
function shore(x){return -13+5*wave(x,2,.7)+2*wave(x,5);}
function terrain(x,z){
  const inland=shore(x)-z;
  if(inland<0)return Math.max(-3,inland*.48);
  const foothills=.15+.07*wave(x,3)+.035*wave(x,9);
  return inland*foothills+Math.min(1,inland/7)*(1.4+.85*wave(x,4)+.38*Math.sin(z*.5+x*TAU/LOOP*3));
}
function grid(columns,rows,sample){
  const coords=[],colors=[],index=[];
  for(let j=0;j<=rows;j++)for(let i=0;i<=columns;i++){
    const {x,y,z,color}=sample(i/columns,j/rows);
    coords.push(x,y,z);colors.push(color.r,color.g,color.b);
    if(i<columns && j<rows){const n=j*(columns+1)+i;index.push(n,n+1,n+columns+1,n+1,n+columns+2,n+columns+1);}
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(coords,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.setIndex(index);geometry.computeVertexNormals();
  return geometry;
}
function mountain(x,j){
  const smooth=.5+.5*wave(x,2+j,j*.8);
  const mass=.65*Math.pow(smooth,1.5)+.35*(1-Math.abs(wave(x,4+j,.3*j)));
  return 3+j*1.4+(7+j*2.6)*mass+.9*wave(x,11+j,j)+.35*wave(x,29,j*1.3);
}
function mountainLayer(layer){
  const base=['#3e6863','#416f7a','#6a8a9c','#a1a8b0'][layer];
  const stone=new T.Color(base),snow=new T.Color(layer>1?'#eee0d7':'#aebdb7');
  const geo=grid(190,9,(u,v)=>{
    const x=(u-.5)*LOOP,peak=mountain(x,layer),z=-42-layer*17-v*(10+layer*2);
    const y=-1+(peak+1)*v+(1.3*wave(x,12,layer)+1.1*wave(x,5,v*4))*Math.sin(v*Math.PI);
    const streak=.45+.45*wave(x,18,layer)+.1*wave(x,43);
    const c=stone.clone().lerp(snow,Math.max(0,(v-.58)*2.2)*streak).multiplyScalar(.89+.11*wave(x,8,layer+v*4));
    return {x,y,z,color:c};
  });
  return new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide}));
}
function ground(){
  const sand=new T.Color('#cdaf83'),moss=new T.Color('#678b64'),field=new T.Color('#a5a16f');
  return new T.Mesh(grid(134,40,(u,v)=>{
    const x=(u-.5)*LOOP,z=-5-v*53,y=terrain(x,z);
    const grass=moss.clone().lerp(field,.5+.42*wave(x,7,z*.28));
    return {x,y,z,color:sand.clone().lerp(grass,T.MathUtils.smoothstep(y,.05,1.4))};
  }),new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
}
function instances(geometry,items){
  const mesh=new T.InstancedMesh(geometry,new T.MeshLambertMaterial({flatShading:true}),items.length);
  const object=new T.Object3D();
  items.forEach(([x,y,z,sx,sy,sz,angle,color],i)=>{
    object.position.set(x,y,z);object.rotation.set(0,angle,0);object.scale.set(sx,sy,sz);object.updateMatrix();
    mesh.setMatrixAt(i,object.matrix);mesh.setColorAt(i,new T.Color(color));
  });
  return mesh;
}
function forest(rand){
  const trunk=[],crown=[],leaf=[],greens=['#365d4d','#416952','#567654','#67845d','#889262'];
  for(let i=0;i<470;i++){
    const x=LOOP*(rand()-.5),z=shore(x)-3-rand()*28,y=terrain(x,z);
    if(Math.abs(x-11)<8 && z>-26)continue;
    const h=1.0+rand()*3.1,r=h*(.13+.09*rand()),a=TAU*rand(),color=greens[Math.floor(rand()*greens.length)];
    trunk.push([x,y+h*.22,z,.10,h*.5,.10,a,'#705a43']);
    if(i%5===0)leaf.push([x,y+h*.61,z,r*1.8,h*.44,r*1.35,a,color]);
    else{
      crown.push([x,y+h*.51,z,r,h*.74,r,a,color]);
      crown.push([x,y+h*.77,z,r*.77,h*.67,r*.77,a+.3,color]);
    }
  }
  // A tile is wider than the camera. Cull stands by position while keeping
  // each visible species instanced, including at the repeating valley seam.
  const group=new T.Group();
  for(const [geometry,parts] of [[new T.CylinderGeometry(.58,1,1,5),trunk],
    [new T.ConeGeometry(1,1,7),crown],[new T.IcosahedronGeometry(1,1),leaf]]){
    const stands=Map.groupBy(parts,part=>Math.floor((part[0]+LOOP/2)/28));
    for(const stand of stands.values())group.add(instances(geometry,stand));
  }
  return group;
}
function lakeside(rand){
  const walls=[],roofs=[],windows=[],chimneys=[],piers=[];
  const plaster=['#e6c298','#ece0bd','#d5ab83'],tiles=['#9c5641','#b0764d','#905345'];
  for(let i=0;i<11;i++){
    const x=3+(i%6)*2.3+(i>5?1.2:0),z=shore(x)-2.6-Math.floor(i/6)*2.6-rand();
    const y=terrain(x,z),h=.8+rand()*.65,w=1.05+rand()*.54,len=.9+rand()*.5;
    const angle=-.27-.17*Math.sin(i*2),cs=Math.cos(angle),sn=Math.sin(angle);
    const part=(dx,dy,dz,sx,sy,sz,color)=>[x+cs*dx+sn*dz,y+dy,z-sn*dx+cs*dz,sx,sy,sz,angle,color];
    walls.push(part(0,h*.4-.15,0,w,h+.38,len,plaster[i%3]));
    roofs.push(part(0,h*.95,0,w*1.19,h*.57,len*1.23,tiles[i%3]));
    chimneys.push(part(w*.23,h*1.31,-.1,.13,.43,.16,'#a07862'));
    for(const dx of [-.29,.29]){
      windows.push(part(w*dx,h*.57,len*.512,.18,.25,.03,'#4e6964'));
      windows.push(part(w*dx,h*.43,len*.53,.24,.035,.07,'#e5cf9e'));
    }
    windows.push(part(0,h*.23,len*.51,.19,.45,.03,'#775c49'));
  }
  const x=11,z=shore(x)+.8;
  for(let i=0;i<18;i++)piers.push([x,.24,z+i*.22,1.3,.12,.19,0,'#926f4d']);
  for(let i=0;i<4;i++)for(const dx of [-.53,.53])piers.push([x+dx,-.1,z+i*1.1,.11,1.25,.11,0,'#765943']);
  const roof=new T.BufferGeometry();
  const faces=[[-.5,0,.5],[.5,0,.5],[0,1,.5],[-.5,0,-.5],[0,1,-.5],[.5,0,-.5],
    [-.5,0,.5],[0,1,.5],[0,1,-.5],[-.5,0,.5],[0,1,-.5],[-.5,0,-.5],
    [.5,0,.5],[.5,0,-.5],[0,1,-.5],[.5,0,.5],[0,1,-.5],[0,1,.5]];
  roof.setAttribute('position',new T.Float32BufferAttribute(faces.flat(),3));roof.computeVertexNormals();
  const box=new T.BoxGeometry(1,1,1),group=new T.Group();group.add(instances(box,[...walls,...windows,...chimneys,...piers]),instances(roof,roofs));
  const paths=grid(75,1,(u,v)=>{
    const x=-8+u*41,z=shore(x)-1.1+.32*Math.sin(x*.63)+(v-.5)*.75;
    return {x,y:terrain(x,z)+.12,z,color:new T.Color('#d3b48b')};
  });
  group.add(new T.Mesh(paths,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})));
  const boats=[],rocks=[];
  for(const [dx,dz] of [[-1.3,2.4],[1.7,3.3]]){
    boats.push([x+dx,.13,z+dz,.34,.19,1.0,.15,'#975e44']);
    boats.push([x+dx,.22,z+dz,.25,.13,.78,.15,'#d2ac7c']);
  }
  for(let i=0;i<135;i++){
    const rx=(rand()-.5)*LOOP,rz=shore(rx)+rand()*1.4-.4,s=.12+rand()*.38;
    rocks.push([rx,Math.max(-.15,terrain(rx,rz)),rz,s*1.7,s*.54,s,rand()*TAU,'#958e79']);
  }
  group.add(instances(new T.IcosahedronGeometry(1,1),[...boats,...rocks]));
  const sail=new T.BufferGeometry(),bx=x+1.7,bz=z+3.3;
  sail.setAttribute('position',new T.Float32BufferAttribute([bx,.48,bz,bx,2.12,bz,bx+.84,.58,bz+.36,
    bx-.11,1.75,bz,bx-.49,.49,bz-.35,bx-.11,.52,bz],3));sail.computeVertexNormals();
  group.add(new T.Mesh(sail,new T.MeshLambertMaterial({color:'#f8dfae',side:T.DoubleSide})));
  group.add(instances(box,[[bx,1.14,bz,.046,2.15,.046,0,'#695c48']]));
  const towerX=2.8,towerZ=shore(towerX)-5,towerY=terrain(towerX,towerZ);
  const tower=new T.Group();tower.position.set(towerX,towerY,towerZ);
  const stone=new T.Mesh(new T.CylinderGeometry(.52,.68,3.8,10),new T.MeshLambertMaterial({color:'#c6b99c'}));
  stone.position.y=1.65;tower.add(stone);
  const gallery=new T.Mesh(new T.CylinderGeometry(.7,.56,.24,10),new T.MeshLambertMaterial({color:'#837767'}));
  gallery.position.y=3.6;tower.add(gallery);
  const lantern=new T.Mesh(new T.CylinderGeometry(.48,.49,.65,8),new T.MeshLambertMaterial({color:'#5e8282'}));
  lantern.position.y=4;tower.add(lantern);
  const cap=new T.Mesh(new T.ConeGeometry(.7,1.16,8),new T.MeshLambertMaterial({color:'#985f43'}));
  cap.position.y=4.85;tower.add(cap);group.add(tower);
  return group;
}
function makeSky(){
  const material=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{
    zenith:{value:new T.Color('#73adcc')},horizon:{value:new T.Color('#f3d8b1')},
    sunDir:{value:new T.Vector3(.26,.16,-1).normalize()}},vertexShader:`
    varying vec3 direction;
    void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
  `,fragmentShader:`varying vec3 direction;uniform vec3 zenith,horizon,sunDir;
    void main(){vec3 d=normalize(direction);float h=smoothstep(-.06,.36,d.y);
      vec3 c=mix(horizon,zenith,h);float s=max(dot(d,sunDir),0.);
      c+=vec3(.25,.14,.045)*pow(s,28.);
      c=mix(c,vec3(1.,.91,.65),smoothstep(.99937,.99962,s));
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`});
  const sky=new T.Mesh(new T.SphereGeometry(210,36,20),material);sky.renderOrder=-5;return sky;
}
function water(){
  const uniforms={time:{value:0},offset:{value:0},deep:{value:new T.Color('#5c9a9b')},shallow:{value:new T.Color('#9bb7a0')}};
  const mat=new T.ShaderMaterial({uniforms,vertexShader:`varying vec3 p;
    void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:`varying vec3 p;uniform float time,offset;uniform vec3 deep,shallow;
    void main(){float x=p.x+offset,z=p.z;
      float a=sin(z*5.1+x*.27+time*1.3+1.4*sin(x*.3+z*.24));
      float b=sin(z*8.0-x*.41+time*.7);
      float rip=smoothstep(.55,1.0,a)*smoothstep(.0,.9,b);
      float shore=.5+.5*sin(x*.08+z*.33);
    float sunPath=exp(-.09*abs(x-13.+sin(z*.6)*1.5));
    vec3 c=mix(deep,shallow,.20+.30*shore)+rip*(vec3(.083,.085,.062)+sunPath*vec3(.35,.26,.12));
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`});
  const mesh=new T.Mesh(new T.PlaneGeometry(340,105),mat);mesh.rotation.x=-Math.PI/2;mesh.position.z=-14;
  return {mesh,uniforms};
}
export function createSkyWorld(){
  const scene=new T.Scene();scene.fog=new T.FogExp2('#d8d8bd',.0078);
  scene.add(makeSky(),new T.HemisphereLight('#f3f8fa','#a9ab9a',1.35));
  const sun=new T.DirectionalLight('#ffe1b8',1.75);sun.position.set(-22,30,18);scene.add(sun);
  const blue=new T.DirectionalLight('#abcdcf',.58);blue.position.set(15,12,-23);scene.add(blue);
  const rand=random(687),land=new T.Group(),valley=new T.Group();
  valley.add(ground(),forest(rand),lakeside(rand));
  for(let i=0;i<4;i++)valley.add(mountainLayer(i));
  for(const shift of [-LOOP,0,LOOP]){const tile=shift===0?valley:valley.clone();tile.position.x=shift;land.add(tile);}
  scene.add(land);
  const lake=water();scene.add(lake.mesh);
  const clouds=[];
  for(let i=0;i<8;i++){
    const x=(rand()-.5)*195,y=16+rand()*9,z=-59-rand()*34,w=2+rand()*3;
    for(let j=0;j<7;j++)clouds.push([x+(j-3)*w*.61,y+.98*Math.sin(j*.57),z+rand()*1.4,
      w*(.66+.3*rand()),.49+Math.sin(j*.51)*1.05+rand()*.4,w*.8,rand()*TAU,'#fff4eb']);
  }
  const cloudMesh=instances(new T.SphereGeometry(1,14,8),clouds);
  cloudMesh.material.flatShading=false;scene.add(cloudMesh);
  let previousDistance=0,visibleDistance=0,visibleTime=0,previousTime=0;
  return {scene,update(state,quiet){
    const cameraDistance=state.distance-state.forwardOffset;
    if(!quiet){
      visibleDistance+=Math.max(0,cameraDistance-previousDistance);
      visibleTime+=Math.max(0,state.windSeconds-previousTime);
    }
    previousDistance=cameraDistance;previousTime=state.windSeconds;
    const offset=visibleDistance%LOOP;
    land.position.x=-offset;lake.uniforms.offset.value=offset;lake.uniforms.time.value=visibleTime;
    cloudMesh.position.x=4*Math.sin(visibleTime*.018);
  }};
}
