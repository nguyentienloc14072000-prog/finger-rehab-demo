import * as T from '/finger-rehab-demo/beta/vendor/three.module.js';
import {instances,seeded} from '../geometry.js';

const TAU=2*Math.PI;
// Each cliff has vertical limestone flutes, an undercut waterline and a rounded vegetated crown.
function limestone(seed){
  const rand=seeded(seed),sections=36,levels=14,positions=[],colors=[],indices=[];
  const grooves=Array.from({length:sections},()=>rand()),phase=rand()*TAU;
  for(let j=0;j<=levels;j++){
    const t=j/levels;
    for(let i=0;i<sections;i++){
      const a=TAU*i/sections;
      const radius=(.9+.10*Math.cos(a*3+phase)+.14*grooves[i])*(.74+.26*Math.sin(t*Math.PI*.94))*
        (t>.72?Math.sqrt(Math.max(.001,1-((t-.72)/.28)**2)):1);
      const x=radius*Math.cos(a)+.24*t*t, z=radius*Math.sin(a);
      positions.push(x,t+.036*Math.sin(a*3+phase)*Math.sin(t*Math.PI),z);
      const rock=new T.Color('#777d76').lerp(new T.Color('#dbbc93'),grooves[i]*.84);
      if(t<.15)rock.multiplyScalar(.68);
      if(t>.71+.08*Math.cos(a*3))rock.set('#365e4b').lerp(new T.Color('#95a45c'),grooves[i]*.76);
      colors.push(rock.r,rock.g,rock.b);
      if(j<levels){const k=j*sections+i,n=j*sections+(i+1)%sections;indices.push(k,k+sections,n,n,k+sections,n+sections);}
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();return g;
}
function lagoon(){
  const mat=new T.ShaderMaterial({uniforms:{clock:{value:0}},vertexShader:`varying vec3 wp;void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
    fragmentShader:`varying vec3 wp;uniform float clock;void main(){float d=clamp((-wp.z+4.)/105.,0.,1.);
    float ripple=sin(wp.z*4.+sin(wp.x*.72+clock*.5)*2.+clock*1.4)+sin(wp.x*2.-wp.z*7.+clock*.9)*.46;
    float glitter=smoothstep(.99,1.42,ripple)*(1.-smoothstep(2.,21.,abs(wp.x-12.+sin(wp.z*.4)*1.8)));
    vec3 color=mix(vec3(.055,.40,.45),vec3(.65,.80,.77),d);color+=vec3(.49,.45,.32)*glitter*(1.-d*.72);
    gl_FragColor=vec4(color,1.);}`});
  const water=new T.Mesh(new T.PlaneGeometry(410,240),mat);water.rotation.x=-Math.PI/2;water.position.set(0,-1,-70);return water;
}
function junk(){
  const boat=new T.Group();
  const hull=new T.Mesh(new T.SphereGeometry(1,16,8),new T.MeshStandardMaterial({color:'#543d30'}));
  hull.scale.set(2.9,.4,.75);boat.add(hull);
  const mast=new T.Mesh(new T.CylinderGeometry(.052,.07,3.65,8),hull.material);mast.position.y=1.88;boat.add(mast);
  const shape=new T.Shape();shape.moveTo(.10,.55);shape.lineTo(.10,3.68);shape.quadraticCurveTo(1.48,3.3,1.90,1);shape.quadraticCurveTo(1.2,.66,.10,.55);
  const sail=new T.Mesh(new T.ShapeGeometry(shape),new T.MeshStandardMaterial({color:'#c06944',side:T.DoubleSide}));boat.add(sail);
  for(let i=0;i<4;i++){const batten=new T.Mesh(new T.BoxGeometry(1.53-i*.28,.05,.06),hull.material);batten.position.set(.82-i*.14,1.05+i*.58,.03);batten.rotation.z=.15;boat.add(batten);}
  return boat;
}
export function createKarstWorld(){
  const scene=new T.Scene();scene.background=new T.Color('#a7cfd5');scene.fog=new T.FogExp2('#c0d7d2',.012);
  scene.add(new T.HemisphereLight('#fff5d8','#7b9dac',1.8));const sun=new T.DirectionalLight('#fff0c9',2.5);sun.position.set(-18,18,8);scene.add(sun);
  const water=lagoon();scene.add(water);
  const banks=[],rand=seeded(396);
  for(const [row,z,size,num] of [[0,-69,19,15],[1,-39,12,12],[2,-17,7,9]]){
    const parts=[];
    for(let i=0;i<num;i++){const x=(i-num/2)*(row===2?19:14)+rand()*6,h=size*(.42+.95*rand()),w=2+rand()*5;
      parts.push([x,-2,z-rand()*6,w,h,w*.85,0,rand()*TAU,0,'#ffffff']);}
    const bank=instances(limestone(27+row),parts,{vertexColors:true});banks.push(bank);scene.add(bank);
  }
  const clouds=[];for(let j=0;j<9;j++){const x=(j-4)*19,y=16+rand()*6,z=-46-rand()*20;for(let i=0;i<7;i++)clouds.push([x+i*(1+rand()),y+Math.sin(i*.57)*(1+rand()),z,2.6+rand(),1+rand(),1.9,0,0,0,'#ffedd4']);}
  const cloud=instances(new T.SphereGeometry(1,12,8),clouds);scene.add(cloud);
  const ship=junk();scene.add(ship);
  return {scene,update(f,quiet){
    const d=quiet?0:f.distance;for(let i=0;i<banks.length;i++)banks[i].position.x=-18*Math.sin(d*(.006+i*.003));
    cloud.position.x=quiet?0:3*Math.sin(f.windSeconds*.03);ship.position.set(7-12*Math.sin(d*.022),-.74,-10);ship.rotation.z=quiet?0:.023*Math.sin(f.windSeconds*1.4);
    water.material.uniforms.clock.value=quiet?0:f.windSeconds;
  }};
}