import * as T from '/finger-rehab-demo/beta/vendor/three.module.js';

// A barn swallow, facing left in the same side view as the balloon.
export function createSwallow(){
  const root=new T.Group(),sphere=new T.SphereGeometry(1,16,12);
  const feathers=new T.MeshLambertMaterial({color:'#25465c',side:T.DoubleSide});
  const breast=new T.MeshLambertMaterial({color:'#f7d3a3'});
  const throat=new T.MeshLambertMaterial({color:'#c36542'});
  const dark=new T.MeshLambertMaterial({color:'#172831'});
  function oval(material,x,y,z,sx,sy,sz){
    const mesh=new T.Mesh(sphere,material);
    mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);root.add(mesh);
  }
  function feather(parent,points){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geometry.setIndex([0,1,2,0,2,3]);geometry.computeVertexNormals();
    parent.add(new T.Mesh(geometry,feathers));
  }
  oval(feathers,0,0,0,.61,.22,.23);
  oval(breast,-.06,-.085,.01,.45,.15,.21);
  oval(feathers,-.47,.12,0,.23,.22,.2);
  oval(throat,-.51,.04,.07,.16,.13,.15);
  oval(dark,-.56,.17,.158,.043,.043,.043);
  const beak=new T.Mesh(new T.ConeGeometry(.085,.25,6),dark);
  beak.position.set(-.73,.11,0);beak.rotation.z=Math.PI/2;root.add(beak);
  const wings=[];
  for(const side of [-1,1]){
    const wing=new T.Group();root.add(wing);wings.push(wing);
    feather(wing,[-.27,.04,0, -.1,.13,.65*side, .58,.19,1.26*side, .27,.015,.23*side]);
    feather(root,[.39,.06,0, .53,.075,.16*side, 1.10,.17,.46*side, .73,.075,.12*side]);
  }
  root.scale.setScalar(1.22);
  let crossingY=null,lastTime=0;
  return {root,update(encounter,frame,atThreshold,quiet){
    root.visible=encounter.active && encounter.outcome!=='unknown';
    if(!encounter.active){crossingY=null;lastTime=0;return;}
    const t=encounter.elapsed;
    if(!encounter.outcome)crossingY=null;
    const approach=Math.max(0,Math.min(1,(2.3-encounter.untilCrossing)/2));
    const targetY=atThreshold?frame.height-1.25:frame.height+3.1;
    const approachingY=8.3+(targetY-8.3)*approach;
    const dt=Math.max(0,t-lastTime);
    const glideY=t<=lastTime || !lastTime?approachingY:root.position.y+(approachingY-root.position.y)*-Math.expm1(-dt/.16);
    lastTime=t;
    if(encounter.outcome && crossingY===null)
      crossingY=encounter.outcome==='passed'?frame.height-1.25:frame.height+3.1;
    const after=Math.max(0,-encounter.untilCrossing);
    root.position.set(-2.6+frame.forwardOffset+4.8*encounter.untilCrossing,
      (crossingY??glideY)+Math.min(2,after)*.75,1.05);
    root.rotation.z=encounter.outcome==='hit'&&!quiet?-.3*Math.sin(after*4)*Math.exp(-after*2):0;
    root.rotation.x=.4;
    const flap=quiet?.48:.48+.69*Math.sin(t*11);
    wings[0].rotation.x=flap;wings[1].rotation.x=-flap;
  }};
}
