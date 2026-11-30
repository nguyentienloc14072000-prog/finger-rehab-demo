import * as T from '/finger-rehab-demo/beta/vendor/three.module.js';

const TAU=Math.PI*2;
const fabric=['#ad4434','#eeb77a','#cf6341','#f8ddb0','#ac4835','#deb06d','#c45237','#ffe4a7'];
const profile=new T.SplineCurve([[.31,0],[.47,.31],[1.06,1.20],[1.72,2.14],[2.02,2.94],[1.9,3.57],
  [1.52,4.19],[.88,4.57],[.2,4.68],[.035,4.69]].map(([r,y])=>new T.Vector2(r,y)));
function envelope(){
  const positions=[],colors=[],indices=[],seams=[];
  const gores=24,across=5,rings=32;
  function point(g,u,v){
    const p=profile.getPoint(v),theta=TAU*(g+u)/gores;
    const r=p.x*(1+.032*Math.sin(Math.PI*u));
    return [r*Math.cos(theta),1.58+p.y,r*Math.sin(theta)];
  }
  for(let g=0;g<gores;g++){
    for(let j=0;j<rings;j++){
      for(let i=0;i<across;i++){
        const u=i/across,nextU=(i+1)/across,v=j/rings,nextV=(j+1)/rings;
        const offset=positions.length/3;
        positions.push(...point(g,u,v),...point(g,nextU,v),...point(g,u,nextV),...point(g,nextU,nextV));
        indices.push(offset,offset+2,offset+1,offset+1,offset+2,offset+3);
        const trim=j===6 || j===10 || j===26;
        const chevron=j>=7 && j<=9 && (Math.abs(i-2)+j-7<3);
        const diamond=Math.abs((g%4)*5+i-9.5)/8+Math.abs(j-20)/5;
        const vScallop=j===12+Math.round(1.6*Math.cos(Math.PI*(g+i/across)));
        const dye=vScallop?'#fff1bf':diamond<.43?'#ffd789':diamond<.94?'#28616a':trim?'#794c3c':chevron?'#f2d493':j<4?'#aa6e4d':fabric[g%fabric.length];
        const c=new T.Color(dye).multiplyScalar(.98+.028*Math.sin(g*.83+j*.38));
        for(let k=0;k<4;k++)colors.push(c.r,c.g,c.b);
      }
      seams.push(...point(g,0,j/rings),...point(g,0,(j+1)/rings));
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const shell=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.97,side:T.DoubleSide}));
  const seamGeometry=new T.BufferGeometry();seamGeometry.setAttribute('position',new T.Float32BufferAttribute(seams,3));
  shell.add(new T.LineSegments(seamGeometry,new T.LineBasicMaterial({color:'#845437',transparent:true,opacity:.48})));
  return shell;
}

function struts(segments,radius,color){
  const mesh=new T.InstancedMesh(new T.CylinderGeometry(radius,radius,1,6),new T.MeshStandardMaterial({color,roughness:.78}),segments.length);
  const up=new T.Vector3(0,1,0),transform=new T.Object3D();
  segments.forEach(([a,b],i)=>{
    const start=new T.Vector3(...a),end=new T.Vector3(...b),d=end.clone().sub(start);
    transform.position.copy(start).add(end).multiplyScalar(.5);transform.scale.set(1,d.length(),1);
    transform.quaternion.setFromUnitVectors(up,d.normalize());transform.updateMatrix();mesh.setMatrixAt(i,transform.matrix);
  });
  return mesh;
}
function ring(radius,tube,y,color,sides=32){
  const mesh=new T.Mesh(new T.TorusGeometry(radius,tube,6,sides),new T.MeshStandardMaterial({color,roughness:.68}));
  mesh.rotation.x=Math.PI/2;mesh.position.y=y;return mesh;
}
export function createBalloon(){
  const root=new T.Group(),rig=new T.Group(),hull=envelope();
  root.add(rig);rig.add(hull);
  rig.add(ring(.35,.046,1.65,'#594a3b'),ring(.18,.037,6.265,'#906047'));
  const cables=[],spars=[],wicker=[];
  for(let i=0;i<8;i++){
    const a=TAU*(i+.5)/8,c=Math.cos(a),s=Math.sin(a);
    cables.push([[.47*c,.43,.40*s],[1.01*c,2.51,1.01*s]]);
    if(i%2===0)spars.push([[.45*c,.45,.39*s],[.42*c,1.26,.36*s]]);
  }
  const lines=struts(cables,.016,'#584836'),pendulum=new T.Group(),platform=new T.Group(),pivot=1.55;
  pendulum.position.y=pivot;platform.position.y=-pivot;pendulum.add(platform);rig.add(pendulum,lines);
  platform.add(struts(spars,.032,'#424e4c'));
  const basket=new T.Group(),body=new T.Mesh(new T.CylinderGeometry(.55,.43,.49,12,1,false),
    new T.MeshStandardMaterial({color:'#9f6d3f',roughness:.98}));
  body.position.y=.24;body.scale.z=.84;basket.add(body);
  for(let k=0;k<6;k++){
    const band=ring(.437+.018*k,.02,.05+k*.08,k%2?'#d3a267':'#c48d53',24);
    band.scale.y=.84;basket.add(band);
  }
  for(let k=0;k<22;k++){
    const a=TAU*k/22,c=Math.cos(a),s=Math.sin(a);
    wicker.push([[.43*c,.02,.36*s],[.54*c,.46,.455*s]]);
  }
  basket.add(struts(wicker,.012,'#815a37'));platform.add(basket);
  const burner=new T.Mesh(new T.CylinderGeometry(.19,.14,.25,12),new T.MeshStandardMaterial({color:'#454943',metalness:.42,roughness:.42}));
  burner.position.y=1.17;platform.add(burner);
  const flame=new T.Mesh(new T.SphereGeometry(1,12,8),new T.MeshBasicMaterial({color:'#ffc96d'}));
  flame.position.y=1.42;flame.scale.set(.075,.19,.075);platform.add(flame);
  const wick=new T.Mesh(new T.ConeGeometry(.15,1,10),new T.MeshBasicMaterial({color:'#ffeabd'}));
  platform.add(wick);
  const rod=new T.Object3D(),start=new T.Vector3(),end=new T.Vector3(),span=new T.Vector3(),up=new T.Vector3(0,1,0);
  return {root,update(state,quiet){
    root.position.set(-2.6+(state.forwardOffset??0),state.height+.17,0);
    rig.rotation.z=quiet?0:state.tilt+.012*Math.sin(state.windSeconds*1.05);
    rig.rotation.x=quiet?0:.014*Math.sin(state.windSeconds*.69)*(.5+state.heat);
    rig.rotation.y=quiet?.23:.23+.065*Math.sin(state.windSeconds*.28);
    pendulum.rotation.z=quiet?0:-state.tilt*.66+.023*Math.sin(state.windSeconds*1.05-.55);
    for(let i=0;i<cables.length;i++){
      start.fromArray(cables[i][0]);start.y-=pivot;start.applyQuaternion(pendulum.quaternion);start.y+=pivot;
      end.fromArray(cables[i][1]);span.subVectors(end,start);rod.position.addVectors(end,start).multiplyScalar(.5);
      rod.scale.set(1,span.length(),1);rod.quaternion.setFromUnitVectors(up,span.normalize());rod.updateMatrix();lines.setMatrixAt(i,rod.matrix);
    }
    lines.instanceMatrix.needsUpdate=true;
    const heat=state.heat??0;
    const flicker=quiet?1:1+.035*Math.sin(state.windSeconds*7);
    const length=(.12+.66*heat)*flicker;
    wick.position.y=1.28+length*.5;wick.scale.set(.48+.5*heat,length,.48+.5*heat);
    flame.position.y=1.31+.22*length;flame.scale.set(.05+.055*heat,.10+length*.24,.05+.055*heat);
  }};
}
