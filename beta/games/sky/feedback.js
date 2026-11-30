import * as T from '/finger-rehab-demo/beta/vendor/three.module.js';

// The reference point on the balloon is the middle of its basket.
const BASKET_OFFSET=.42;
function stroke(points,color,radius){
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  return new T.Mesh(new T.TubeGeometry(path,14,radius,5,false),new T.MeshBasicMaterial({color}));
}
export function altitudeGuide(){
  const root=new T.Group(),band=new T.Group();
  root.add(band);
  const outline=stroke([[.05,-.5,0],[.17,-.5,0],[.26,-.5,0],[.26,0,0],[.26,.5,0],[.17,.5,0],[.05,.5,0]],'#243d34',.052);
  band.add(outline);
  const markers=[-1,1].map(()=>stroke([[-1,0,0],[-.5,0,0],[0,0,0]],'#fff2c5',.055));
  root.add(...markers);
  const target=new T.Mesh(new T.OctahedronGeometry(.16),new T.MeshBasicMaterial({color:'#fef9df'}));
  const frame=new T.Mesh(new T.TorusGeometry(.22,.04,6,24),new T.MeshBasicMaterial({color:'#395448'}));
  root.add(target,frame);
  const flagGeometry=new T.BufferGeometry();
  flagGeometry.setAttribute('position',new T.Float32BufferAttribute([0,0,0,.51,-.06,.06,0,-.24,0],3));
  const flags=new T.InstancedMesh(flagGeometry,new T.MeshBasicMaterial({side:T.DoubleSide}),4);root.add(flags);
  const transform=new T.Object3D(),earned=new T.Color('#dfaa41'),empty=new T.Color('#677e70');
  const sparks=new T.InstancedMesh(new T.OctahedronGeometry(.075),new T.MeshBasicMaterial({color:'#f9d889'}),9);
  root.add(sparks);
  // A pair of brass hoops marks the bottom and top of the safe corridor.
  // The gate stays at the patient's prescribed heights even while the
  // balloon drops. Its pennants fill only for observed hold time.
  const metal=new T.MeshLambertMaterial({color:'#a56a40'});
  const glass=new T.MeshBasicMaterial({color:'#fff1b8'});
  const rim=new T.TorusGeometry(.57,.078,6,30),buoy=new T.OctahedronGeometry(.115);
  const gates=[-1,1].map(sign=>{
    const rimGroup=new T.Group(),hoop=new T.Mesh(rim,metal);
    hoop.rotation.x=1.11;rimGroup.add(hoop);
    const light=new T.Mesh(buoy,glass);light.position.set(-.52,sign*.05,0);rimGroup.add(light);
    root.add(rimGroup);return rimGroup;
  });
  const thread=new T.Mesh(new T.CylinderGeometry(.018,.018,1,5),metal);root.add(thread);
  const cloth=new T.Shape();cloth.moveTo(0,0);cloth.lineTo(.39,-.07);cloth.lineTo(.26,-.16);cloth.lineTo(.42,-.27);cloth.lineTo(0,-.23);cloth.closePath();
  const streamer=new T.Mesh(new T.ShapeGeometry(cloth),new T.MeshBasicMaterial({color:'#bd5337',side:T.DoubleSide}));root.add(streamer);
  const path=new T.InstancedMesh(new T.OctahedronGeometry(.12),new T.MeshBasicMaterial({color:'#fff3b3'}),15);
  path.frustumCulled=false;root.add(path);
  return {root,update(state,reading,quiet,narrow){
    root.visible=Boolean(reading) && reading.status!=='ended';if(!root.visible)return;
    root.position.x=narrow?.35:3.0;
    const lo=state.lowHeight+BASKET_OFFSET,hi=state.highHeight+BASKET_OFFSET;
    const basketX=-2.6+(state.forwardOffset??0)-root.position.x;
    const returning=state.cue==='release'||state.cue==='rest';
    const destination=returning?2.2+BASKET_OFFSET:state.targetHeight+BASKET_OFFSET;
    path.visible=reading.status==='running'&&Number.isFinite(reading.forceN);
    for(let i=0;i<15;i++){
      const t=(i+1)/16,ease=t*t*(3-2*t);
      transform.position.set(basketX+(0-basketX)*t,(state.height+BASKET_OFFSET)*(1-ease)+destination*ease,-.15);
      transform.scale.setScalar(i%4===3?1.2:.67);transform.rotation.set(0,0,0);transform.updateMatrix();path.setMatrixAt(i,transform.matrix);
    }
    path.instanceMatrix.needsUpdate=true;
    band.position.y=(lo+hi)/2;band.scale.y=Math.max(.001,hi-lo);
    markers[0].position.y=lo;markers[1].position.y=hi;
    target.position.set(.26,state.targetHeight+BASKET_OFFSET,.03);frame.position.copy(target.position);
    gates[0].position.set(0,lo,0);gates[1].position.set(0,hi,0);
    thread.position.set(.5,(lo+hi)/2,0);thread.scale.y=Math.max(.001,hi-lo);
    streamer.position.set(.5,hi+.03,.02);streamer.rotation.y=quiet?0:.2*Math.sin(state.windSeconds*2);
    glass.color.set(state.inZone?'#fffbd3':'#edce81');
    const fraction=reading.holdFraction??0;
    for(let i=0;i<4;i++){
      transform.position.set(.43+i*.32,hi+.03,.02);
      transform.rotation.set(0,0,quiet?0:.06*Math.sin(state.windSeconds*2.7+i));
      transform.scale.setScalar(fraction>=(i+1)/4?.92:.47);transform.updateMatrix();flags.setMatrixAt(i,transform.matrix);
      flags.setColorAt(i,fraction>=(i+1)/4?earned:empty);
    }
    flags.instanceMatrix.needsUpdate=true;flags.instanceColor.needsUpdate=true;
    sparks.visible=!quiet && state.celebration>0 && reading.status!=='paused';
    if(sparks.visible){
      const elapsed=1-state.celebration;
      for(let i=0;i<9;i++){
        const angle=i*2.4,r=.2+elapsed*1.15;
        transform.position.set(-2.6+(state.forwardOffset??0)-root.position.x+Math.cos(angle)*r,
          state.height+.65+elapsed*1.15+Math.sin(angle)*r*.65,.48+.12*Math.cos(i*3));
        transform.rotation.set(0,angle+elapsed,angle);transform.scale.setScalar(state.celebration);
        transform.updateMatrix();sparks.setMatrixAt(i,transform.matrix);
      }
      sparks.instanceMatrix.needsUpdate=true;
    }
  }};
}

export {cycleChime} from '../chime.js';
