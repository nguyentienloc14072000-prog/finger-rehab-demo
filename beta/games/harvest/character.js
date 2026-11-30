import * as T from '/finger-rehab-demo/beta/vendor/three.module.js';
import {curve,material,mesh,rod,rodBatch,turned} from '../geometry.js';
import {nextFruit,carriedCentre} from './fruit.js';

const up=new T.Vector3(0,1,0),sphere=new T.SphereGeometry(1,20,14);
function oval(mat,x,y,z,w,h,d){
  const part=mesh(sphere,mat,x,y,z);part.scale.set(w,h,d);return part;
}
function tapered(mat,lower,upper,height,y){
  return mesh(new T.CylinderGeometry(upper,lower,height,18),mat,0,y,0);
}
function glove(gloveMat,seam){
  const palm=new T.Group();palm.add(oval(gloveMat,-.055,.0,0,.106,.066,.075));
  palm.add(curve([[-.006,.035,.067],[-.059,.043,.073],[-.102,.031,.061]],.006,seam,8));
  const fingers=[];
  for(let i=0;i<4;i++){
    const first=new T.Group(),second=new T.Group(),len=.065-(i===3?.019:0);
    first.position.set(-.115,.017,.048-i*.031);second.position.x=-len;
    first.add(oval(gloveMat,-len/2,0,0,len*.64,.019,.019),second);
    second.add(oval(gloveMat,-len*.39,0,0,len*.53,.016,.017));
    palm.add(first);fingers.push([first,second]);
  }
  const thumb=new T.Group();thumb.position.set(-.035,-.014,.060);
  thumb.add(oval(gloveMat,-.032,-.028,.023,.047,.026,.026));palm.add(thumb);
  return {palm,close(amount){
    fingers.forEach(([a,b],i)=>{a.rotation.z=.04+.52*amount+.03*i;b.rotation.z=.11+1.04*amount;});
    thumb.rotation.y=.28+amount*.85;thumb.rotation.z=.16+.29*amount;
  }};
}
export function gardener(){
  const root=new T.Group();root.position.set(.82,.015,-.15);root.rotation.y=-.55;
  const pants=material('#455a54'),shirt=material('#be8a55'),fold=material('#aa794c'),apron=material('#526f67'),
    stitch=material('#d9bd8b'),leather=material('#65503d'),skin=material('#bb8c6c'),hair=material('#554b42'),
    straw=material('#caa366',{side:T.DoubleSide}),gloveMat=material('#6c99a5');
  for(const side of [-1,1]){
    const x=side*.145,z=side*.055;
    root.add(rod([x,1,z],[x+side*.025,.51,z+.025],.112,pants,16),
      rod([x+side*.025,.53,z+.025],[x+side*.035,.15,z],.091,pants,16),
      oval(leather,x+side*.035,.096,z+.075,.115,.112,.186));
    const sole=oval(material('#494537'),x+side*.035,.044,z+.081,.119,.046,.188);root.add(sole);
  }
  root.add(oval(pants,0,1.04,0,.254,.19,.177),oval(shirt,0,1.43,0,.288,.414,.183),
    oval(apron,0,1.19,.119,.244,.315,.087));
  const bib=mesh(new T.BoxGeometry(.32,.40,.032),apron,0,1.48,.178);bib.rotation.x=-.08;root.add(bib);
  for(const side of [-1,1]){
    root.add(curve([[side*.116,1.65,.186],[side*.185,1.75,.094],[side*.193,1.72,-.063],[side*.128,1.43,-.16]],.028,apron,10));
    root.add(oval(stitch,side*.115,1.64,.205,.016,.016,.009));
  }
  root.add(mesh(new T.BoxGeometry(.18,.115,.021),fold,-.015,1.35,.203),
    rod([-.098,1.404,.219],[.071,1.404,.219],.006,stitch,6));
  const neck=tapered(skin,.094,.083,.20,1.81);root.add(neck);
  const head=new T.Group();head.position.set(-.018,1.97,.006);head.rotation.y=-.25;root.add(head);
  head.add(oval(skin,0,.025,0,.184,.233,.164),oval(skin,0,-.074,.056,.141,.117,.118),
    oval(hair,0,.082,-.058,.183,.18,.145),oval(skin,-.008,.007,.165,.043,.055,.044));
  for(const side of [-1,1]){
    head.add(oval(skin,side*.176,.015,-.005,.037,.055,.030),
      oval(hair,side*.071,.056,.147,.022,.011,.008),
      rod([side*.040,.082,.153],[side*.098,.085,.14],.008,hair,6));
  }
  head.add(curve([[-.046,-.063,.154],[-.004,-.071,.174],[.045,-.061,.154]],.0055,material('#976852'),8));
  const hat=new T.Group();hat.position.y=.178;hat.rotation.z=.056;
  hat.add(turned([[.01,.038],[.19,.044],[.292,.020],[.358,-.004],[.388,.012],[.365,.03],[.238,.061],
    [.212,.10],[.183,.245],[.095,.257],[.045,.240],[.001,.244]],straw));
  hat.add(tapered(material('#926248'),.215,.208,.041,.105));
  const hatSeams=[];
  for(let k=0;k<8;k++){
    const a=k*Math.PI/4;hatSeams.push([[.23*Math.cos(a),.067,.23*Math.sin(a)],[.36*Math.cos(a),.030,.36*Math.sin(a)],.003]);
  }
  hat.add(rodBatch(hatSeams,material('#a98b62')));head.add(hat);
  const farShoulder=[.249,1.63,-.015],farElbow=[.36,1.34,-.025],farHand=[.25,1.22,.11];
  root.add(rod(farShoulder,farElbow,.087,shirt),oval(fold,...farElbow,.088,.07,.084),
    rod(farElbow,farHand,.061,skin),oval(gloveMat,...farHand,.077,.09,.068));
  const upper=new T.Group(),fore=new T.Group(),wrist=new T.Group(),hand=glove(gloveMat,stitch);
  upper.name='shoulder';fore.name='elbow';wrist.name='wrist';
  const shoulder=new T.Vector3(-.236,1.66,.034),upperLength=.47,foreLength=.45;
  upper.position.copy(shoulder);fore.position.y=upperLength;wrist.position.y=foreLength;
  upper.add(tapered(shirt,.103,.077,upperLength,upperLength/2),fore);
  fore.add(oval(fold,0,.028,0,.091,.084,.088),tapered(skin,.071,.049,foreLength-.04,foreLength*.54),wrist);
  wrist.add(hand.palm);root.add(upper);
  const axis=new T.Vector3(),bend=new T.Vector3(),elbow=new T.Vector3(),end=new T.Vector3(),direction=new T.Vector3();
  const foreQ=new T.Quaternion(),inverse=new T.Quaternion(),palmQ=new T.Quaternion();
  const rest=new T.Vector3(.36,1.35,.30),offset=new T.Vector3(.214,.032,.061);
  const contact=new T.Vector3(),target=new T.Vector3(),wristAnchor=rest.clone();
  let grip=0;
  return {root,update(frame,seconds){
    const blend=seconds===undefined?1:-Math.expm1(-seconds/.10);
    const reach=frame.reach??(frame.grip>0?.76+.24*frame.grip:0);
    const demand=frame.carrying?1-Math.min(1,Math.max(0,(frame.transfer-.93)/.07)):frame.grip;
    if(frame.carrying){
      carriedCentre(frame,wristAnchor).add(offset);
      grip=demand;
    }else if(!frame.paused){
      grip+=(demand-grip)*blend;
      contact.copy(nextFruit(frame.count)).add(offset);target.lerpVectors(rest,contact,reach);wristAnchor.lerp(target,blend);
    }
    target.copy(wristAnchor);
    root.worldToLocal(target);axis.subVectors(target,shoulder);
    const distance=T.MathUtils.clamp(axis.length(),Math.abs(upperLength-foreLength)+.001,upperLength+foreLength-.001);
    axis.normalize();end.copy(shoulder).addScaledVector(axis,distance);
    bend.set(0,-1,.55);bend.addScaledVector(axis,-bend.dot(axis)).normalize();
    const along=(upperLength**2-foreLength**2+distance**2)/(2*distance);
    elbow.copy(shoulder).addScaledVector(axis,along).addScaledVector(bend,Math.sqrt(Math.max(0,upperLength**2-along**2)));
    upper.quaternion.setFromUnitVectors(up,direction.subVectors(elbow,shoulder).normalize());
    foreQ.setFromUnitVectors(up,direction.subVectors(end,elbow).normalize());
    fore.quaternion.copy(inverse.copy(upper.quaternion).invert().multiply(foreQ));
    palmQ.setFromAxisAngle(up,.42);wrist.quaternion.copy(inverse.copy(foreQ).invert().multiply(palmQ));
    hand.close(grip);head.rotation.z=frame.reducedMotion?0:.014*Math.sin(frame.time*.83);
  }};
}
