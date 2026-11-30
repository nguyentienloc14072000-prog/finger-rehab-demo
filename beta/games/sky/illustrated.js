import * as T from '/finger-rehab-demo/beta/vendor/three.module.js';
import {seeded} from '../geometry.js';

const W=1536,H=512,TAU=Math.PI*2;
function texture(width,height,paint){
  const c=document.createElement('canvas');c.width=width;c.height=height;
  paint(c.getContext('2d'),width,height);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;return map;
}
function poly(c,color,points){
  c.fillStyle=color;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill();
}
function pine(c,x,y,h,color){
  c.fillStyle=color;c.fillRect(x-h*.016,y-h*.6,h*.032,h*.61);
  for(let j=0;j<4;j++){
    const a=j*.15,w=h*(.09+j*.031);
    poly(c,color,[[x,y-h*(1-a)],[x+w*.65,y-h*(.78-a)],[x+w*.49,y-h*(.80-a)],[x+w,y-h*(.64-a)],[x,y-h*(.68-a)],[x-w,y-h*(.62-a)],[x-w*.62,y-h*(.78-a)]]);
  }
}
function sky(c,w,h,atlas=false){
  const grad=c.createLinearGradient(0,0,0,h);for(const [v,t] of [[0,'#6478a2'],[.32,'#ce9e9c'],[.64,'#f3c799'],[1,'#ffe2a7']])grad.addColorStop(v,t);
  c.fillStyle=grad;c.fillRect(0,0,w,h);
  if(!atlas){const x=w*.71,y=h*.29,r=h*.076,glow=c.createRadialGradient(x,y,r*.6,x,y,r*3.2);
  glow.addColorStop(0,'#fff1b899');glow.addColorStop(1,'#fff1b800');c.fillStyle=glow;c.fillRect(x-r*3.2,y-r*3.2,r*6.4,r*6.4);
  c.fillStyle='#fff3c9';c.beginPath();c.arc(x,y,r,0,TAU);c.fill();}
  const rng=seeded(3902);
  for(let i=0;i<47;i++){
    const sx=rng()*w,sy=rng()*h*.51,l=16+rng()*170;
    c.fillStyle=i%3?'#ffe2bd71':'#f4d7cb83';c.beginPath();c.moveTo(sx,sy);
    c.bezierCurveTo(sx+l*.24,sy-2,sx+l*.37,sy-8,sx+l,sy-1);c.quadraticCurveTo(sx+l*.6,sy+4,sx,sy);c.fill();
  }
}
function ridge(depth){
  const colors=[['#b6a9b4','#a399b0','#ddd0ca'],['#918ca6','#767d98','#c4b8c2'],['#78899a','#596f81','#a9a7a5']];
  return texture(W,H,(c,w,h)=>{
    const rng=seeded(1954+depth),[base,shadow,snow]=colors[depth],peaks=[],count=6+depth*2;
    for(let j=0;j<count;j++)peaks.push([w*(j+.15+.5*rng())/count,80+rng()*128]);
    for(let j=-1;j<count+1;j++){
      const peak=peaks[(j+count)%count],x=peak[0]+(j<0?-w:j>=count?w:0),y=peak[1],a=w/count*(.85+.36*Math.sin(j*2.3+depth));
      const points=[[x-a*1.5,h],[x-a*1.30,y+157],[x-a*.8,y+96],[x-a*.60,y+85],[x-a*.55,y+60],[x-a*.31,y+42],[x-a*.20,y+18],[x,y],[x+a*.35,y+45],[x+a*.46,y+49],[x+a*.73,y+93],[x+a*1.05,y+112],[x+a*1.6,h]];
      poly(c,base,points);poly(c,shadow,[[x,y],[x+a*.35,y+45],[x+a*.46,y+49],[x+a*.73,y+93],[x+a*1.05,y+112],[x+a*1.6,h],[x+a*.7,h],[x+.12*a,y+113],[x+.17*a,y+68],[x-.03*a,y+32]]);
      poly(c,snow,[[x-a*.37,y+49],[x-a*.2,y+18],[x,y],[x+a*.35,y+45],[x+.14*a,y+33],[x+.05*a,y+19],[x-.07*a,y+36],[x-.12*a,y+30],[x-.27*a,y+50],[x-.26*a,y+41]]);
      for(let k=0;k<24;k++){const t=rng(),xx=x+a*(.28+rng()*.57),yy=y+80+175*t;poly(c,shadow+'60',[[xx,yy],[xx+a*.20,yy+24],[xx+a*.28,yy+28]]);}
    }
  });
}
function shore(){
 return texture(W,H,(c,w,h)=>{
  const rng=seeded(672),water=c.createLinearGradient(0,h*.43,0,h);
  water.addColorStop(0,'#b9c9b5');water.addColorStop(.38,'#7ca8a4');water.addColorStop(1,'#3e7483');
  c.fillStyle=water;c.fillRect(0,h*.43,w,h);
  for(let i=0;i<700;i++){const x=rng()*w,y=h*(.44+.56*rng());c.fillStyle=i%4?'#e4cfab69':'#4e81933b';c.fillRect(x,y,4+rng()*49,.7+rng()*2);}
  for(let j=-1;j<5;j++){
   const x=j*w/4,base=h*.47+(j%2?17:0);
   c.fillStyle='#75948c';c.beginPath();c.moveTo(x-160,base);c.bezierCurveTo(x-50,base-8,x+3,base-93,x+95,base-48);c.quadraticCurveTo(x+172,base-18,x+249,base);c.closePath();c.fill();
   for(let i=0;i<33;i++){const dx=i*7;pine(c,x-68+dx,base-3-31*Math.sin(i/33*Math.PI),10+rng()*23,'#557978');}
   poly(c,'#e2bd93',[[x-117,base],[x+83,base-3],[x+240,base],[x+101,base+3]]);
  }
 });
}
function nearBank(){
 return texture(W,H,(c,w,h)=>{
  const rng=seeded(303);const coast=x=>h*(.57+.12*Math.cos(TAU*x/w)+.055*Math.sin(3*TAU*x/w));
  const pts=[];for(let i=0;i<=256;i++)pts.push([w*i/256,coast(w*i/256)]);
  poly(c,'#385f64',[...pts,[w,h],[0,h]]);
  for(let i=0;i<90;i++){const x=rng()*w,y=coast(x)+rng()*70;pine(c,x,y,14+rng()**2*76,i%3?'#345a5f':'#49716d');}
  for(let i=0;i<400;i++){const x=rng()*w,y=coast(x)+10+rng()*120;poly(c,i%4?'#698472':'#d5aa76',[[x,y],[x+3,y-6],[x+1,y]]);}
 });
}
export function createIllustratedWorld(atlas){
 const scene=new T.Scene();scene.background=texture(1024,576,(c,w,h)=>sky(c,w,h,!!atlas));
 const travel=atlas?.(scene);
 let skyBlend;
 if(atlas){
   skyBlend={value:0};
   const paint=new T.ShaderMaterial({uniforms:{map:{value:scene.background},travel:skyBlend},depthWrite:false,depthTest:false,
     vertexShader:`varying vec2 paperUV;void main(){paperUV=uv;gl_Position=vec4(position.xy,1.,1.);}`,
     fragmentShader:`varying vec2 paperUV;uniform sampler2D map;uniform float travel;
       void main(){vec3 color=texture2D(map,paperUV).rgb;float midday=sin(travel*3.14159);
       color=mix(color,color*vec3(.79,1.12,1.21),midday*.77);
       color=mix(color,color*vec3(1.18,.78,.81),travel*travel*.82);
       gl_FragColor=vec4(color,1.);
       #include <colorspace_fragment>
       }`});
   const skySheet=new T.Mesh(new T.PlaneGeometry(2,2),paint);skySheet.frustumCulled=false;skySheet.renderOrder=-100;
   scene.background=new T.Color('#ddbdac');scene.add(skySheet);
 }
 if(atlas){
   const solar=new T.Mesh(new T.CircleGeometry(4.3,64),new T.MeshBasicMaterial({color:'#fff1c5',toneMapped:false}));
   solar.position.set(18,23,-112);scene.add(solar);
 }
 const layers=[];
 function layer(map,w,h,y,z,rate){
   map.wrapS=T.RepeatWrapping;
   const m=new T.Mesh(new T.PlaneGeometry(w*3,h),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false}));
   map.repeat.x=3;m.position.set(0,y,z);
   if(atlas){
     // The paper silhouettes have solid interiors. Draw the closest sheet first so
     // covered lake and mountain fragments can be rejected by the depth buffer.
     m.material.transparent=false;m.material.alphaTest=.08;m.material.depthWrite=true;
     m.renderOrder=6-layers.length;m.updateMatrix();m.matrixAutoUpdate=false;
   }else m.renderOrder=layers.length-10;
   scene.add(m);layers.push({map,w,rate});
 }
 layer(ridge(0),140,42,1,-74,.12);layer(ridge(1),106,35,-.5,-52,.22);layer(ridge(2),92,24,-1,-37,.33);
 layer(shore(),90,26,-6,-19,.53);layer(nearBank(),63,17,-3,-3,.88);
 scene.add(new T.HemisphereLight('#fff2dc','#9092aa',1.65));const key=new T.DirectionalLight('#ffdbab',2.6);key.position.set(-8,16,8);scene.add(key);
 return {scene,update(frame,quiet){travel?.(frame,quiet);if(skyBlend)skyBlend.value=frame.legFraction;for(const l of layers)l.map.offset.x=quiet?0:frame.distance*l.rate/l.w;}};
}
