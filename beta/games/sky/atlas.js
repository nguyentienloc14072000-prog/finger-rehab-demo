import * as T from '/finger-rehab-demo/beta/vendor/three.module.js';
import {seeded} from '../geometry.js';

const ink='#385962', timber='#855c47', cream='#f3d5a1', tile='#ad5c49', light='#f7e7b9';
function polygon(c,fill,points){
 c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);c.closePath();c.fillStyle=fill;c.fill();
}
function box(c,color,...rect){c.fillStyle=color;c.fillRect(...rect);}
function house(c,x,y,size,roof){
 c.save();c.translate(x,y);c.scale(size,size);
 polygon(c,cream,[[-28,0],[-28,-34],[-7,-54],[18,-34],[18,0]]);
 polygon(c,'#d2ab82',[[18,0],[18,-34],[40,-42],[40,-8]]);
 polygon(c,roof,[[-11,-55],[15,-63],[46,-43],[17,-32]]);polygon(c,timber,[[-32,-32],[-9,-57],[18,-33],[15,-32],[-9,-51]]);
 box(c,ink,-18,-23,7,9);box(c,ink,-2,-17,8,17);box(c,timber,22,-26,4,7);box(c,timber,31,-29,4,7);
 c.restore();
}
function fir(c,x,y,h){
 box(c,timber,x-1.5,y-h*.48,3,h*.48);
 for(let j=0;j<3;j++){const r=h*(.12+j*.037),top=y-h+j*h*.18;polygon(c,j===2?'#426f66':'#648679',[[x,top],[x+r,top+h*.43],[x,top+h*.38],[x-r,top+h*.44]]);}
}
function bridge(c,x,y){
 c.fillStyle='#c39977';c.beginPath();c.moveTo(x,y-38);c.lineTo(x+186,y-38);c.lineTo(x+186,y);
 for(let j=2;j>=0;j--){const mid=x+31+j*62;c.lineTo(mid+24,y);c.arc(mid,y,24,0,-Math.PI,true);}
 c.lineTo(x,y);c.closePath();c.fill();box(c,'#906951',x-1,y-39,188,5);
 for(let i=0;i<=12;i++)box(c,timber,x+i*15,y-50,2.2,12);box(c,timber,x,y-51,182,2);
}
function beacon(c,x,y){
 polygon(c,cream,[[x-20,y],[x-12,y-104],[x+12,y-104],[x+21,y]]);
 polygon(c,tile,[[x-17,y-24],[x-15,y-51],[x+16,y-59],[x+18,y-33]]);
 box(c,ink,x-18,y-106,36,5);box(c,light,x-10,y-125,20,18);
 for(const dx of [-11,0,10])box(c,ink,x+dx,y-125,2,19);
 polygon(c,ink,[[x-17,y-125],[x,y-140],[x+17,y-125]]);box(c,ink,x-3,y-19,6,19);
}
function painting(index){
 const cv=document.createElement('canvas');cv.width=768;cv.height=384;const c=cv.getContext('2d'),rand=seeded(321+index);
 const shore=[[8,280],[69,274],[113,257],[194,251],[244,255],[292,247],[370,242],[443,251],[498,260],[601,266],[648,276],[748,279],[665,285],[380,288],[169,287]];
 if(index===2){for(let j=0;j<6;j++){box(c,timber,115+j*22,264,4,18);box(c,'#d5af81',104+j*22,263,23,4);}}
 polygon(c,'#e2be91',shore);polygon(c,'#6e907a',shore.slice(0,13).concat([[532,274],[360,266],[190,276]]));
 if(index===0){
   for(let j=0;j<43;j++){const x=98+rand()*510;fir(c,x,272-20*Math.sin((x-98)/510*Math.PI),16+rand()**2*74);}
   house(c,358,253,.67,tile);
 }else if(index===1){
   bridge(c,268,276);
   for(let j=0;j<10;j++){const x=97+j*46,y=251+Math.sin(j*2)*5;if(j<4||j>7)house(c,x,y,.64+rand()*.34,j%3===0?'#855c56':tile);}
   for(const x of [135,202,516,559])fir(c,x,258,46);
 }else{
   beacon(c,469,261);house(c,385,265,.75,tile);house(c,313,270,.52,tile);
   for(const x of [226,255,512,530])fir(c,x,270,39);
   for(let j=0;j<2;j++){const x=160+j*57;polygon(c,light,[[x,278],[x,242-j*10],[x-18,277]]);polygon(c,timber,[[x-20,279],[x+12,279],[x+6,283],[x-14,283]]);}
 }
 for(let j=0;j<95;j++){const x=85+rand()*578,y=289+rand()**2*32;box(c,j%3?'#e5c69595':'#547c7a78',x,y,3+rand()*24,1+rand());}
 const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;
 const mesh=new T.Mesh(new T.PlaneGeometry(32,16),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false}));
 mesh.renderOrder=-3;return mesh;
}
export function journeyAtlas(scene){
 const sites=[0,1,2].map(painting);scene.add(...sites);
 return (f,quiet)=>{
   // The two outer stations sit at the start and end even on a one-repetition prescription.
   const leg=quiet?f.credit:f.legFraction;
   for(let i=0;i<sites.length;i++)sites[i].position.set(4+(i-2*leg)*32-(quiet?0:1.5*Math.sin(f.distance*.032)),1.7,-12);
 };
}