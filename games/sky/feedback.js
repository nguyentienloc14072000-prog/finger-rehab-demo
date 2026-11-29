import * as T from '../../vendor/three.module.js';

// The reference point on the balloon is the middle of its basket.
const BASKET_OFFSET=.42;
function stroke(points,color,radius){
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  return new T.Mesh(new T.TubeGeometry(path,14,radius,5,false),new T.MeshBasicMaterial({color}));
}
export function altitudeGuide(){
  const root=new T.Group(),band=new T.Group();
  root.add(band);
  const outline=stroke([[.05,-.5,0],[.17,-.5,0],[.26,-.5,0],[.26,0,0],[.26,.5,0],[.17,.5,0],[.05,.5,0]],'#3c574b',.032);
  band.add(outline);
  const markers=[-1,1].map(()=>stroke([[-1,0,0],[-.5,0,0],[0,0,0]],'#f4e6be',.032));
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
  return {root,update(state,reading,quiet,narrow){
    root.visible=Boolean(reading);if(!reading)return;
    root.position.x=narrow?-.2:2.8;
    const lo=state.lowHeight+BASKET_OFFSET,hi=state.highHeight+BASKET_OFFSET;
    band.position.y=(lo+hi)/2;band.scale.y=Math.max(.001,hi-lo);
    markers[0].position.y=lo;markers[1].position.y=hi;
    target.position.set(.26,state.targetHeight+BASKET_OFFSET,.03);frame.position.copy(target.position);
    const fraction=reading.holdFraction??0;
    for(let i=0;i<4;i++){
      transform.position.set(.43+i*.32,hi+.03,.02);
      transform.rotation.set(0,0,quiet?0:.06*Math.sin(state.windSeconds*2.7+i));
      transform.scale.setScalar(.57);transform.updateMatrix();flags.setMatrixAt(i,transform.matrix);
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
