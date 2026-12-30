import {sprint} from './live.js?v=9';
import {terrainHeight as height,altitude,newFlight,resetFlight,stepFlight,airSteer,speedPadAt,turnStress,WIPEOUT_THRESHOLD,CLIFF_INTERVAL} from './physics.js';
import {stageSpec,stageProgress,riderContact,bumpOutcome} from './race.js?v=8';
import {FIRST_ROAD,ROAD_HALF_WIDTH,nextRoadAt,makeCrossing,carX,vehicleHit} from './traffic.js';
const $=id=>document.getElementById(id);
const canvas=$('world');
const gl=canvas.getContext('webgl',{alpha:true,antialias:true,powerPreference:'high-performance'})||canvas.getContext('experimental-webgl');
if(!gl){$('error').hidden=false;throw new Error('WebGL unavailable')}
const PI=Math.PI, TAU=PI*2, rand=(a,b)=>a+Math.random()*(b-a), clamp=(v,a,b)=>Math.min(b,Math.max(a,v)), lerp=(a,b,t)=>a+(b-a)*t;
const rgb=h=>[parseInt(h.slice(0,2),16)/255,parseInt(h.slice(2,4),16)/255,parseInt(h.slice(4,6),16)/255];
const col={skin:rgb('9e653d'),dark:rgb('243a3b'),pants:rgb('303c3d'),cream:rgb('e6d6b9'),boot:rgb('292b27'),board:rgb('1e4f54'),gold:rgb('f6b342'),leaf:rgb('727649'),bark:rgb('634733'),rock:rgb('865c48'),dust:rgb('dfaa73')};
function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s}
function program(v,f){let p=gl.createProgram();gl.attachShader(p,shader(gl.VERTEX_SHADER,v));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,f));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));return p}
const heightGL=`
float h(float x,float s){
  float main = 2.55*sin(s*0.039)+1.3*sin(s*0.081+x*0.061)+1.1*sin(x*0.11+s*0.025);
  float sides=pow(abs(x)*0.027,1.45)*(1.9+1.2*sin(s*0.023+x*0.037)) + 0.64*sin(x*0.21+s*0.067);
  float q=s+1.4*sin(x*0.09);
  float cycle=floor(q/126.0),p=q-cycle*126.0;
  float depth=5.25+1.25*sin(cycle*1.73+0.4);
  float cliff=-depth*(smoothstep(56.0,60.0,p)-smoothstep(74.0,124.0,p));
  return main+sides+cliff;
}`;
const groundProg=program(`
attribute vec2 aXZ;
uniform mat4 uVP;uniform float uTravel,uBase;
varying vec3 vPos,vNormal;varying vec2 vWorld;
${heightGL}
void main(){
 float x=aXZ.x,s=aXZ.y,w=s+uTravel;
 float y=h(x,w)-uBase-s*0.17;
 float dx=(h(x+0.3,w)-h(x-0.3,w))/0.6;
 float dz=(h(x,w+0.3)-h(x,w-0.3))/0.6-0.17;
 vNormal=normalize(vec3(-dx,1.0,dz));
 vWorld=vec2(x,w);vPos=vec3(x,y,-s);
 gl_Position=uVP*vec4(vPos,1.0);
}`,`
precision mediump float;
varying vec3 vPos,vNormal;varying vec2 vWorld;
uniform vec3 uEye;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*4375.103);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
void main(){
 float dist=length(vPos-uEye);
 vec3 n=normalize(vNormal),sun=normalize(vec3(-0.72,0.66,-0.38));
 vec2 p=vWorld;
 float macro=noise(p*0.13)*0.58+noise(p*0.47)*0.25+noise(p*1.2)*0.17;
 float phase=(p.y*3.65+p.x*1.48)+2.5*noise(p*0.18)+0.5*sin(p.x*0.65);
 float wave=sin(phase)+0.24*sin(phase*2.04);
 float detail=1.0-smoothstep(19.0,95.0,dist);
 float grit=(noise(p*42.0)-0.5)*0.115*detail+(noise(p*12.0)-0.5)*0.068*detail;
 float ripple=wave*0.055*detail;
 vec3 sand=mix(vec3(0.68,0.32,0.15),vec3(0.94,0.66,0.38),macro*0.78+0.18);
 sand += vec3(grit+ripple,grit*0.84+ripple*0.72,grit*0.62+ripple*0.45);
 float light=0.6+0.48*max(0.0,dot(n,sun));
 sand*=light; sand+=vec3(0.055,0.025,0.008);
 float fog=1.0-exp(-pow(dist*0.0087,1.34));
 sand=mix(sand,vec3(0.80,0.66,0.51),fog*0.9);
 gl_FragColor=vec4(sand,1.);
}`);
const objectProg=program(`
attribute vec3 aPos,aNormal,aColor;attribute float aKind;
uniform mat4 uVP;varying vec3 vPos,vNormal,vColor;varying float vKind;
void main(){vPos=aPos;vNormal=aNormal;vColor=aColor;vKind=aKind;gl_Position=uVP*vec4(aPos,1.0);}
`,`
precision mediump float;
varying vec3 vPos,vNormal,vColor;varying float vKind;
uniform vec3 uEye;
void main(){
 vec3 n=normalize(vNormal),sun=normalize(vec3(-0.72,0.66,-0.38));
 float d=max(0.0,dot(n,sun));float dist=length(vPos-uEye);
 vec3 c=vColor*(0.56+d*0.57);
 if(vKind>0.5 && vKind<1.5) c=vColor*1.15+vec3(0.1,0.07,0.025);
 if(vKind>1.5)c=vColor;
 float fog=(1.-exp(-pow(dist*0.0087,1.34)))*0.90;
 c=mix(c,vec3(0.80,0.66,0.51),fog);
 gl_FragColor=vec4(c,vKind>2.5?clamp((vKind-2.9)*0.46,0.025,0.44):(vKind>1.5?0.35:1.0));
}`);
let travel=0,px=0,base=0,camX=0,camY=0,lean=0,jump=0;
const ground=(x,s)=>height(x,travel+s)-base-s*.17;
function normalize(v){let l=Math.hypot(...v)||1;return v.map(n=>n/l)}
const sub=(a,b)=>a.map((x,i)=>x-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
function view(eye,target){let z=normalize(sub(eye,target)),x=normalize(cross([0,1,0],z)),y=cross(z,x);return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]}
function perspective(fov,asp,n,f){let k=1/Math.tan(fov/2);return [k/asp,0,0,0,0,k,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0]}
function mul(a,b){let c=new Float32Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++)for(let k=0;k<4;k++)c[i*4+j]+=a[k*4+j]*b[i*4+k];return c}
const terrainV=[],terrainI=[],NX=96,NZ=130;
for(let j=0;j<=NZ;j++){let t=j/NZ,s=-22+Math.pow(t,1.55)*330;for(let i=0;i<=NX;i++){let tx=(i/NX)*2-1,x=Math.sign(tx)*Math.pow(Math.abs(tx),1.4)*125;terrainV.push(x,s)}}
for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++){let a=j*(NX+1)+i,b=a+1,c=a+NX+1,d=c+1;terrainI.push(a,c,b,b,c,d)}
const gv=gl.createBuffer(),gi=gl.createBuffer(),ob=gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER,gv);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(terrainV),gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gi);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(terrainI),gl.STATIC_DRAW);
let ga=gl.getAttribLocation(groundProg,'aXZ'),og=['aPos','aNormal','aColor','aKind'].map(n=>gl.getAttribLocation(objectProg,n));
const uniform=(p,n)=>gl.getUniformLocation(p,n);
const gu={vp:uniform(groundProg,'uVP'),travel:uniform(groundProg,'uTravel'),base:uniform(groundProg,'uBase'),eye:uniform(groundProg,'uEye')},ou={vp:uniform(objectProg,'uVP'),eye:uniform(objectProg,'uEye')};
gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthFunc(gl.LEQUAL);gl.clearColor(0,0,0,0);
const mobile=matchMedia('(pointer:coarse)').matches;
let W=0,H=0,quality=1,slowFrames=0;
function resize(){let maxDpr=mobile?1.1:1.4,dpr=Math.min(devicePixelRatio||1,maxDpr)*quality,area=innerWidth*innerHeight*dpr*dpr,limit=mobile?650000:1300000;if(area>limit)dpr*=Math.sqrt(limit/area);W=canvas.width=Math.round(innerWidth*dpr);H=canvas.height=Math.round(innerHeight*dpr);gl.viewport(0,0,W,H)}
window.addEventListener('resize',resize);resize();
// Batched mesh building: every visible prop and rider uses one GPU draw call.
let batch=new Float32Array(1000000),bi=0;
function vertex(p,n,c,k=0){if(bi+10>batch.length){let b=new Float32Array(batch.length*2);b.set(batch);batch=b}batch[bi++]=p[0];batch[bi++]=p[1];batch[bi++]=p[2];batch[bi++]=n[0];batch[bi++]=n[1];batch[bi++]=n[2];batch[bi++]=c[0];batch[bi++]=c[1];batch[bi++]=c[2];batch[bi++]=k}
function tri(a,b,c,color,k=0,n=null){n=n||normalize(cross(sub(b,a),sub(c,a)));vertex(a,n,color,k);vertex(b,n,color,k);vertex(c,n,color,k)}
function sphMesh(rows,cols){let out=[];function pos(i,j){let a=PI*i/rows,b=TAU*j/cols;return [Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b)]}for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){let a=pos(i,j),b=pos(i+1,j),c=pos(i,j+1),d=pos(i+1,j+1);if(i!==0)out.push(a,b,c);if(i!==rows-1)out.push(c,b,d)}return out}
const sphere=sphMesh(5,8),smoothSphere=sphMesh(8,12),rockMesh=sphMesh(3,5);
function ellipsoid(center,scale,c,yaw=0,mesh=sphere,kind=0){let cs=Math.cos(yaw),sn=Math.sin(yaw);for(let n of mesh){let x=n[0]*scale[0],y=n[1]*scale[1],z=n[2]*scale[2];let nx=n[0]/scale[0],ny=n[1]/scale[1],nz=n[2]/scale[2],l=Math.sqrt(nx*nx+ny*ny+nz*nz)||1;vertex([center[0]+x*cs-z*sn,center[1]+y,center[2]+x*sn+z*cs],[(nx*cs-nz*sn)/l,ny/l,(nx*sn+nz*cs)/l],c,kind)}}
function limb(a,b,ra,rb,c,sides=6){let axis=normalize(sub(b,a)),u=normalize(cross(axis,Math.abs(axis[1])>.85?[1,0,0]:[0,1,0])),v=cross(axis,u);
for(let i=0;i<sides;i++){let n1=u.map((q,j)=>q*Math.cos(i*TAU/sides)+v[j]*Math.sin(i*TAU/sides)),n2=u.map((q,j)=>q*Math.cos((i+1)*TAU/sides)+v[j]*Math.sin((i+1)*TAU/sides));let p=a.map((q,j)=>q+n1[j]*ra),q=b.map((q,j)=>q+n1[j]*rb),r=a.map((q,j)=>q+n2[j]*ra),s=b.map((q,j)=>q+n2[j]*rb);vertex(p,n1,c);vertex(q,n1,c);vertex(r,n2,c);vertex(r,n2,c);vertex(q,n1,c);vertex(s,n2,c);tri(a,r,p,c);tri(b,q,s,c)}}
function box(center,scale,c,yaw=0){let corners=[];for(let i=0;i<8;i++){let x=(i&1?1:-1)*scale[0],y=(i&2?1:-1)*scale[1],z=(i&4?1:-1)*scale[2];corners.push([center[0]+x*Math.cos(yaw)-z*Math.sin(yaw),center[1]+y,center[2]+x*Math.sin(yaw)+z*Math.cos(yaw)])}for(let f of [[0,2,3,1],[4,5,7,6],[0,4,6,2],[1,3,7,5],[2,6,7,3],[0,1,5,4]]){tri(corners[f[0]],corners[f[1]],corners[f[2]],c);tri(corners[f[0]],corners[f[2]],corners[f[3]],c)}}
function shadow(x,s,rx,rz,shade=.84){let y=ground(x,s)+.045,c=[.53*shade,.31*shade,.18*shade],a=[x,y,-s];for(let j=0;j<12;j++){let t=j*TAU/12,b=(j+1)*TAU/12,xx=x+Math.cos(t)*rx,zz=s+Math.sin(t)*rz,x2=x+Math.cos(b)*rx,z2=s+Math.sin(b)*rz;tri(a,[xx,ground(xx,zz)+.055,-zz],[x2,ground(x2,z2)+.055,-z2],c,2,[0,1,0])}}
function rider(x,s,jumpHeight,tilt,color,isPlayer=false){
 // A side-on sandboard stance: feet straddle the length of the board, toes
 // face across it, and BOTH knees bend toward the toes. The hips stay low and
 // behind the knees, while the head turns downhill, independently of the torso.
 let y=ground(x,s)+.18+jumpHeight,z=-s,yaw=-tilt*.38,bodyYaw=yaw+1.02,headYaw=yaw+.28;
 const r=(a,b,d)=>[x+a*Math.cos(yaw)-d*Math.sin(yaw)+tilt*b*.13,y+b,z+a*Math.sin(yaw)+d*Math.cos(yaw)];
 shadow(x+.12,s-.05,.52+jumpHeight*.1,1.02+jumpHeight*.1,.95);
 ellipsoid(r(0,0,0),[.32,.057,1.04],isPlayer?col.board:color,yaw,smoothSphere);
 ellipsoid(r(0,.055,-.80),[.30,.042,.23],col.cream,yaw,sphere);
 // Bindings lie across the board, not along its length.
 box(r(0,.068,-.43),[.275,.028,.115],col.dark,yaw);
 box(r(0,.068,.43),[.275,.028,.115],col.dark,yaw);
 const crouch=Math.min(.08,Math.abs(tilt)*.06);
 const hip=r(-.15,.85-crouch,.01),hipFront=r(-.12,.82-crouch,-.19),hipBack=r(-.17,.82-crouch,.20);
 const frontKnee=r(.10,.44,-.35),backKnee=r(.13,.45,.36);
 const frontAnkle=r(-.055,.14,-.43),backAnkle=r(-.065,.14,.43);
 // Build each leg from anatomically corresponding hip, knee and ankle.
 for(const [h,k,a] of [[hipFront,frontKnee,frontAnkle],[hipBack,backKnee,backAnkle]]){
  limb(h,k,.155,.113,col.pants,8);ellipsoid(k,[.126,.127,.126],col.pants,bodyYaw);
  limb(k,a,.106,.083,col.pants,8);
 }
 ellipsoid(hip,[.22,.205,.29],col.pants,yaw,smoothSphere);
 // Boot heels sit left of bindings; toes point right/across the board,
 // with the front foot also facing a little downhill.
 ellipsoid(r(.035,.135,-.47),[.123,.100,.247],col.boot,yaw+1.25,smoothSphere);
 ellipsoid(r(.035,.135,.47),[.123,.100,.247],col.boot,yaw+1.77,smoothSphere);
 box(r(.02,.20,-.45),[.11,.025,.126],col.cream,yaw+1.25);
 box(r(.02,.20,.45),[.11,.025,.126],col.cream,yaw+1.77);
 const chest=r(-.07,1.16-crouch,-.10),collar=r(-.005,1.48-crouch,-.16);
 ellipsoid(chest,[.29,.38,.21],color,bodyYaw,smoothSphere);limb(chest,collar,.17,.115,color);
 const head=r(.015,1.64-crouch,-.22);
 ellipsoid(head,[.183,.207,.18],col.skin,headYaw,smoothSphere);
 ellipsoid(r(.015,1.70-crouch,-.22),[.205,.184,.196],col.cream,headYaw,smoothSphere);
 ellipsoid(r(.065,1.64-crouch,-.365),[.18,.066,.087],col.dark,headYaw);
 // Backpack fits the turned torso; the shoulders and bent elbows
 // form a relaxed balancing pose. Wrists continue the forearm axis instead
 // of bending at a sharp angle or resembling backwards hands.
 ellipsoid(r(-.22,1.19-crouch,.025),[.215,.29,.12],col.dark,bodyYaw,sphere);
 box(r(-.30,1.19-crouch,.09),[.105,.025,.012],isPlayer?col.gold:col.cream,bodyYaw);
 const flightSpread=Math.min(.17,jumpHeight*.045);
 const frontShoulder=r(-.075,1.32-crouch,-.33),frontElbow=r(.065,1.12+flightSpread,-.61),frontWrist=r(.262,.97+flightSpread,-.795);
 const backShoulder=r(-.155,1.30-crouch,.19),backElbow=r(-.08,1.09+flightSpread,.48),backWrist=r(.105,.94+flightSpread,.67);
 for(const [shoulder,elbow,wrist] of [[frontShoulder,frontElbow,frontWrist],[backShoulder,backElbow,backWrist]]){
  ellipsoid(shoulder,[.105,.108,.105],color,bodyYaw);
  limb(shoulder,elbow,.095,.072,color,8);ellipsoid(elbow,[.078,.076,.078],color,bodyYaw);
  limb(elbow,wrist,.07,.052,color,8);
  // A tapered glove extends along the wrist/forearm vector, with rounded tip.
  const dir=normalize(sub(wrist,elbow)),tip=wrist.map((v,i)=>v+dir[i]*.125);
  limb(wrist,tip,.053,.044,col.skin,7);ellipsoid(tip,[.047,.047,.047],col.skin,bodyYaw);
 }
}
function fallenRider(r,s){
 const y=ground(r.x,s)+.15,z=-s,d=r.crashDir,angle=d*.8;
 shadow(r.x,s,.72,1.05,.95);
 ellipsoid([r.x-d*.9,y+.04,z+.38],[.31,.055,1.03],r.color,angle,smoothSphere);
 ellipsoid([r.x,y+.20,z],[.45,.19,.23],r.color,angle,smoothSphere);
 ellipsoid([r.x+d*.51,y+.22,z-.14],[.19,.19,.18],col.cream,angle,smoothSphere);
 limb([r.x-d*.18,y+.16,z],[r.x-d*.65,y+.17,z+.20],.13,.11,col.pants);
 limb([r.x-d*.65,y+.17,z+.20],[r.x-d*.96,y+.13,z+.03],.105,.08,col.pants);
 limb([r.x-d*.18,y+.16,z+.18],[r.x-d*.64,y+.14,z+.51],.13,.11,col.pants);
 limb([r.x-d*.64,y+.14,z+.51],[r.x-d*.92,y+.12,z+.37],.105,.08,col.pants);
 limb([r.x+d*.20,y+.18,z-.12],[r.x+d*.42,y+.12,z-.48],.085,.055,r.color);
 limb([r.x+d*.15,y+.18,z+.15],[r.x+d*.34,y+.12,z+.50],.085,.055,r.color);
}
function rivalMarker(x,s,c,h=0){let y=ground(x,s)+2.23+h,z=-s;tri([x-.15,y+.24,z],[x+.15,y+.24,z],[x,y,z],c,1,[0,0,1]);}
function finishGate(s){
 const dark=rgb('282e2b'),white=rgb('f9e6bd');
 // A checker stripe follows the actual dune surface across the riding corridor.
 for(let x=-18;x<18;x+=1.5){for(let j=0;j<2;j++){
  let a=s-.45+j*.45,b=a+.45,c=(Math.round((x+18)/1.5)+j)%2?dark:white;
  tri([x,ground(x,a)+.13,-a],[x+1.5,ground(x+1.5,a)+.13,-a],[x,ground(x,b)+.13,-b],c,2,[0,1,0]);
  tri([x+1.5,ground(x+1.5,a)+.13,-a],[x+1.5,ground(x+1.5,b)+.13,-b],[x,ground(x,b)+.13,-b],c,2,[0,1,0]);
 }}
 for(const side of [-1,1]){let x=side*17,y=ground(x,s),z=-s;limb([x,y,z],[x,y+3.6,z],.055,.055,col.bark,6);
 for(let i=0;i<4;i++)for(let j=0;j<3;j++){const x0=x-side*i*.19,x1=x-side*(i+1)*.19,y0=y+3.48-j*.19,y1=y0-.19,c=(i+j)%2?dark:white;
 tri([x0,y0,z],[x1,y0,z],[x1,y1,z],c,1,[0,0,1]);tri([x0,y0,z],[x1,y1,z],[x0,y1,z],c,1,[0,0,1]);}}
}
function padSurface(p){
 const start=p.start-travel,end=p.end-travel;
 let left=p.x-p.width,right=p.x+p.width,mat=rgb('674d30'),gold=rgb('f6bc4c'),pale=rgb('ffe3a0'),dark=rgb('4b3b27');
 const at=(x,z,h=.12)=>[x,ground(x,z)+h,-z];
 function patch(x0,x1,z0,z1,c,kind=1,h=.12){let a=at(x0,z0,h),b=at(x1,z0,h),d=at(x0,z1,h),e=at(x1,z1,h);tri(a,b,d,c,kind,[0,1,0]);tri(b,e,d,c,kind,[0,1,0])}
 for(let z=start;z<end-.01;z+=.8){
  let zz=Math.min(z+.8,end);
  patch(left,right,z,zz,mat,1,.14);
  patch(left,left+.14,z,zz,gold,1,.16);patch(right-.14,right,z,zz,gold,1,.16);
  patch(p.x-.04,p.x+.04,z,zz,dark,1,.165);
 }
 // Bold gold chevrons point downhill. Their borders contrast against the sand.
 for(let z=start+1.6;z<end-1.3;z+=3.0){
  let x=p.x,w=p.width*.70,h=.20;
  let points=[[x-w,z-.65],[x,z+.7],[x+w,z-.65],[x+w,z+.12],[x,z+1.4],[x-w,z+.12]];
  let v=points.map(q=>at(q[0],q[1],h));
  tri(v[0],v[1],v[5],gold,1,[0,1,0]);tri(v[5],v[1],v[4],gold,1,[0,1,0]);
  tri(v[1],v[2],v[3],pale,1,[0,1,0]);tri(v[1],v[3],v[4],pale,1,[0,1,0]);
 }
}
function warningPost(x,s){
 const y=ground(x,s),z=-s,warning=rgb('f3aa45'),dark=rgb('343625');
 limb([x,y,z],[x,y+1.6,z],.048,.048,col.bark,5);
 tri([x-.26,y+1.12,z],[x+.26,y+1.12,z],[x,y+1.66,z],warning,1,[0,0,1]);
 box([x,y+1.34,z+.014],[.025,.12,.015],dark);
}

function roadSurface(road){
 const s=road.s-travel,asphalt=rgb('4d4941'),edge=rgb('e6d4ab'),line=rgb('e7b958');
 const at=(x,q,h)=>[x,ground(x,q)+h,-q];
 function patch(a,b,c,d,color,h=.15){let p=at(a,c,h),q=at(b,c,h),r=at(a,d,h),u=at(b,d,h);tri(p,q,r,color,0,[0,1,0]);tri(q,u,r,color,0,[0,1,0])}
 for(let x=-64;x<64;x+=2){
  for(let z=s-ROAD_HALF_WIDTH;z<s+ROAD_HALF_WIDTH-.001;z+=.82)patch(x,x+2,z,Math.min(z+.82,s+ROAD_HALF_WIDTH),asphalt);
  patch(x,x+2,s-ROAD_HALF_WIDTH+.12,s-ROAD_HALF_WIDTH+.25,edge,.20);
  patch(x,x+2,s+ROAD_HALF_WIDTH-.25,s+ROAD_HALF_WIDTH-.12,edge,.20);
  if(Math.floor((x+64)/2)%2===0)patch(x,x+1.4,s-.07,s+.07,line,.21);
 }
 // Crossing sign has a red border, amber face, and a dark car silhouette.
 for(const x of [-15,15]){
   const q=s-7,y=ground(x,q),z=-q;
   limb([x,y,z],[x,y+2.6,z],.065,.065,col.bark,5);
   const plate=(w,h,c,d)=>tri([x-w,y+1.65,z+d],[x+w,y+1.65,z+d],[x,y+1.65+h,z+d],c,1,[0,0,1]);
   plate(.70,1.30,rgb('b84129'),.02);plate(.55,1.03,rgb('f5d16e'),.04);
   box([x,y+2.02,z+.08],[.30,.10,.025],rgb('292d29'));
   box([x-.03,y+2.16,z+.10],[.16,.07,.026],rgb('292d29'));
   for(const side of [-1,1])ellipsoid([x+side*.21,y+1.90,z+.11],[.075,.07,.025],rgb('292d29'),0,rockMesh);
 }
}
function trafficCar(car,x,s){
 const y=ground(x,s)+.11,dir=car.dir,len=car.length/2,w=car.width/2;
 const paint=rgb(car.color),trim=rgb('272d2d'),glass=rgb('20384c'),silver=rgb('c7c6b7');
 const slopeX=(ground(x+.60,s)-ground(x-.60,s))/1.2,slopeZ=(ground(x,s-.60)-ground(x,s+.60))/1.2;
 // car local x points forward, local z points across the vehicle.
 const pt=(a,b,c)=>[x+dir*a,y+b+slopeX*dir*a+slopeZ*dir*c,-s+dir*c];
 function block(a,b,c,la,lb,lc,color){
  let v=[];for(let i=0;i<8;i++)v.push(pt(a+(i&1?la:-la),b+(i&2?lb:-lb),c+(i&4?lc:-lc)));
  for(const f of [[0,2,3,1],[4,5,7,6],[0,4,6,2],[1,3,7,5],[2,6,7,3],[0,1,5,4]]){tri(v[f[0]],v[f[1]],v[f[2]],color);tri(v[f[0]],v[f[2]],v[f[3]],color)}
 }
 function quad(a,b,c,d,color,k=0){tri(pt(...a),pt(...b),pt(...c),color,k);tri(pt(...a),pt(...c),pt(...d),color,k)}
 shadow(x,s,len+.15,w+.2,.67);
 // Taper each end and round the shoulders down to the sills.
 const profile=(a,b,h)=>[[a,.25,-b*.86],[a,.38,-b],[a,h-.115,-b],[a,h,-b*.9],[a,h,b*.9],[a,h-.115,b],[a,.38,b],[a,.25,b*.86]];
 const sections=[profile(-len,.84*w,.74),profile(-len+.26,w,.84),profile(-len*.62,w,.84),profile(0,w,.84),profile(len*.62,w,.84),profile(len-.29,.97*w,.78),profile(len,.8*w,.69)];
 for(let i=1;i<sections.length;i++){
  const a=sections[i-1],b=sections[i];
  for(let n=0;n<8;n++){
   const m=(n+1)%8;
   quad(a[n],b[n],b[m],a[m],n===7?trim:paint);
  }
 }
 for(const face of [sections[0],sections[6]])for(let n=1;n<7;n++)tri(pt(...face[0]),pt(...face[n]),pt(...face[n+1]),paint);
 
 block(len-.07,.42,0,.09,.12,w*.99,trim);block(-len+.07,.42,0,.09,.12,w*.99,trim);
 const cabMin=car.pickup?-.88:-1.28,cabMax=car.pickup?1.13:1.21,roofMin=car.pickup?-.70:-.90,roofMax=.56,roof=car.height-.06;
 // One continuous roof, slanted windshield and rear glass, side windows.
 block((roofMin+roofMax)/2,roof-.045,0,(roofMax-roofMin)/2,.055,w*.77,paint);
 quad([cabMax,.84,-w*.90],[cabMax,.84,w*.90],[roofMax,roof,w*.77],[roofMax,roof,-w*.77],glass);
 quad([cabMin,.84,w*.90],[cabMin,.84,-w*.90],[roofMin,roof,-w*.77],[roofMin,roof,w*.77],glass);
 for(const side of [-1,1]){
  quad([cabMin,.84,side*w*.90],[cabMax,.84,side*w*.90],[roofMax,roof,side*w*.77],[roofMin,roof,side*w*.77],glass);
  quad([.0,.84,side*w*.91],[.085,.84,side*w*.91],[.085,roof,side*w*.78],[0,roof,side*w*.78],paint);
  block(.55,.74,side*w*.98,.10,.025,.025,trim);
  block(.72,1.03,side*(w+.06),.12,.075,.09,trim);
  const pillar=rgb('182532');
  for(const [u,v] of [[cabMin,roofMin],[cabMax,roofMax]]){
   limb(pt(u,.84,side*w*.9),pt(v,roof,side*w*.77),.05,.04,paint);
  }
  limb(pt(cabMin,.85,side*w*.91),pt(cabMax,.85,side*w*.91),.024,.024,silver);
  limb(pt(cabMin+.11,.92,side*w*.893),pt(cabMax-.14,.92,side*w*.893),.018,.018,rgb('91b7ce'));
  block(-.51,.74,side*w,.11,.022,.022,silver);
  block(0,.55,side*w,.008,.23,.008,pillar);
  block(0,.34,side*w*.98,len*.45,.035,.025,trim);
  for(const ax of [-len*.62,len*.62]){
   const hub=(u,v,depth)=>pt(ax+u,.32+v,side*(w+depth));
   const rubber=rgb('16191e');
   limb(hub(0,0,-.19),hub(0,0,.073),.345,.345,rubber,16);
   const disc=(radius,depth,c)=>{
    for(let i=0;i<16;i++){
     const edge=n=>hub(radius*Math.cos(n*TAU/16),radius*Math.sin(n*TAU/16),depth);
     tri(hub(0,0,depth),edge(i),edge(i+1),c);
    }
   };
   disc(.345,.074,rubber);disc(.229,.076,silver);disc(.195,.078,trim);
   for(let n=0;n<5;n++){
    const angle=n*TAU/5-dir*((runTime*car.speed/.345)%TAU);
    const spoke=(r,t)=>hub(r*Math.cos(angle+t),r*Math.sin(angle+t),.082);
    tri(spoke(.01,0),spoke(.21,-.16),spoke(.21,.16),silver);
   }
   disc(.062,.084,silver);
  }
  block(len+.008,.605,side*w*.59,.025,.064,.18,rgb('fff5cf'));
  block(len-.07,.6,side*w*.8,.09,.05,.035,rgb('ffae37'));
  block(-len-.008,.63,side*w*.62,.025,.076,.17,rgb('c51c26'));
  block(-len-.035,.63,side*w*.62,.01,.016,.135,rgb('ff8771'));
 }
 block(len+.025,.56,0,.035,.12,w*.37,trim);
 for(let i=0;i<3;i++)block(len+.064,.5+i*.06,0,.006,.009,w*.34,silver);
 for(const end of [-1,1]){
  block(end*(len+.08),.395,0,.017,.061,.235,rgb(end===1?'f3f4ec':'f2bf39'));
  for(let n=-3;n<=3;n++)block(end*(len+.1),.395,n*.047,.005,.028,.012,trim);
 }
 if(car.pickup){block(-1.68,.87,0,.64,.045,w*.95,trim);for(const side of [-1,1])block(-1.65,.99,side*w*.92,.62,.16,.07,paint);block(-len+.12,.98,0,.10,.17,w,paint)}
}
function crossingNear(s,range=43){return crossings.find(r=>r.s>=s-ROAD_HALF_WIDTH&&r.s-s<=range)}
function trafficContact(oldX,oldS,oldH,x,s,h,t0,t1){
 let hit=null;
 for(const road of crossings){
  if(road.s<Math.min(oldS,s)-6||road.s>Math.max(oldS,s)+6)continue;
  for(const car of road.cars){
    // Convert foot height to height above the vehicle's moving road surface.
    const rel0=oldH+.18+altitude(oldX,oldS)-altitude(carX(car,t0),car.s),
          rel1=h+.18+altitude(x,s)-altitude(carX(car,t1),car.s);
    const t=vehicleHit({oldX,oldS,oldH:rel0,x,s,h:rel1},car,t0,t1);
    if(t!==null&&(!hit||t<hit.t))hit={car,t};
  }
 }
 return hit;
}

function rock(o,s,y,z){let scale=o.size;shadow(o.x,s,scale*.9,scale*.75);ellipsoid([o.x,y+scale*.43,z],[scale*.85,scale*.53,scale*.8],o.tint,o.seed,rockMesh);if(scale>.9)ellipsoid([o.x+.3*scale,y+scale*.18,z-.6*scale],[scale*.45,scale*.32,scale*.48],rgb('a17457'),o.seed+1,rockMesh)}
function shrub(o,s,y,z){let scale=o.size;shadow(o.x,s,scale*.75,scale*.65);for(let i=0;i<5;i++){let a=o.seed+i*2.4,dx=Math.cos(a)*scale*.46,dz=Math.sin(a)*scale*.4,tip=[o.x+dx,y+scale*(.45+.12*Math.sin(i)),z+dz];limb([o.x,y+.02,z],tip,.028*scale,.014*scale,col.bark,4);ellipsoid(tip,[scale*.33,scale*.29,scale*.36],i%2?rgb('828451'):rgb('666d43'),a,rockMesh)}}
function tree(o,s,y,z){let sz=o.size,x=o.x,seed=o.seed;shadow(x+sz*.35,s,sz*1.3,sz*.85,.9);let a=[x,y,z],b=[x+sz*.09,y+1.25*sz,z+sz*.05],c=[x-sz*.07,y+2.05*sz,z];limb(a,b,.17*sz,.105*sz,col.bark,7);limb(b,c,.105*sz,.06*sz,col.bark,6);for(let i=0;i<5;i++){let theta=seed+i*TAU/5,rr=sz*(.65+.17*Math.sin(i+seed)),tip=[x+Math.cos(theta)*rr,y+(2.02+.28*Math.cos(theta*1.4))*sz,z+Math.sin(theta)*rr];limb(i%2?b:c,tip,.067*sz,.025*sz,col.bark,5);ellipsoid([tip[0],tip[1]+.12*sz,tip[2]],[.68*sz,.33*sz,.55*sz],i%2?rgb('6d7948'):rgb('828453'),theta,rockMesh);if(i%2)ellipsoid([tip[0]+.2*sz,tip[1]+.25*sz,tip[2]],[.49*sz,.25*sz,.47*sz],rgb('93965b'),theta,rockMesh)}}
function log(o,s,y,z){let a=[o.x-o.size,y+.18,z-.22],b=[o.x+o.size,y+.23,z+.22];shadow(o.x,s,o.size*1.15,.49);limb(a,b,.20,.15,col.bark,7);limb([o.x-.18,y+.26,z], [o.x+.38,y+.75,z+.27],.09,.045,col.bark,5);ellipsoid(a,[.12,.19,.19],rgb('c09661'),0,rockMesh)}
function diamond(o,s,y,z,time){let a=time*2+o.seed,x=o.x,cy=y+.82+.15*Math.sin(time*3+o.seed),top=[x,cy+.34,z],bottom=[x,cy-.34,z],ring=[];for(let i=0;i<4;i++){let b=a+i*PI/2;ring.push([x+.25*Math.cos(b),cy,z+.25*Math.sin(b)])}for(let i=0;i<4;i++){let j=(i+1)%4;tri(top,ring[i],ring[j],o.royal?(i%2?rgb('86ccff'):rgb('4169ff')):i%2?rgb('ffe591'):rgb('ffb443'),1);tri(bottom,ring[j],ring[i],o.royal?rgb('142bdd'):rgb('f2a32d'),1)}shadow(x,s,.25,.25,1.08)}
// Faceted floating turquoise energy crystal, with an overhead sparkle for distant visibility.
function drawEnergyCrystal(o,s){
 const x=o.x,z=-s,y=ground(x,s),a=time*1.8+o.seed,cy=y+1.02+.16*Math.sin(time*3+o.seed);
 const top=[x,cy+.85,z],bottom=[x,cy-.68,z],ring=[];
 for(let i=0;i<6;i++){let b=a+i*TAU/6;ring.push([x+.52*Math.cos(b),cy,z+.52*Math.sin(b)])}
 const faces=[rgb('d3fff7'),rgb('38e8ef'),rgb('168cbb'),rgb('9afff5'),rgb('20d4dc'),rgb('1aa5c8')];
 for(let i=0;i<6;i++){let k=(i+1)%6;tri(top,ring[i],ring[k],faces[i],1);tri(bottom,ring[k],ring[i],faces[(i+2)%6],1)}
 shadow(x,s,.66,.66,1.04);
 const sy=cy+1.24,pulse=.24+.10*Math.sin(time*5+o.seed),glow=rgb('d9fffa');
 tri([x-pulse,sy,z],[x,sy+.34,z],[x+pulse,sy,z],glow,1,[0,0,1]);
 tri([x+pulse,sy,z],[x,sy-.34,z],[x-pulse,sy,z],glow,1,[0,0,1]);
 for(let i=0;i<3;i++){const t=a+i*TAU/3,xx=x+Math.cos(t)*.78,zz=z+Math.sin(t)*.78,yy=cy+.12*Math.sin(t*2);
 tri([xx-.11,yy,zz],[xx,yy+.20,zz],[xx+.11,yy,zz],glow,1,[0,0,1]);tri([xx+.11,yy,zz],[xx,yy-.20,zz],[xx-.11,yy,zz],glow,1,[0,0,1])}
}
const obstacles=[],particles=[],riders=[],pads=[],crossings=[];
const LOW_ENERGY=30,CRYSTAL_REFILL=45,START_ENERGY=55;
let energyCrystal=null,crystalRetryAt=0;
let nextRoad=FIRST_ROAD,roadIndex=0,carCrash=false;
let nextPad=28,stripTime=0,onStrip=false,turnLoad=0,wipeoutTime=0,wipeoutDir=1,stripLock=0,boostDust=0,airNotice=false;
const flight=newFlight();
let nextRow=22,nextScenery=4,mode='menu',speed=0,health=100,boost=START_ENERGY,coins=0,score=0,best=0,rank=4,steer=0,vy=0,inv=0,flash=0,noticeUntil=0,countdown=0,time=0,clock=performance.now(),runTime=0,lastMilestone=0,boosting=false,started=false,muted=false,keys=new Set(),lastHUD=0;
try{best=+(localStorage.getItem('kgalagadi-best')||0);muted=localStorage.getItem('kgalagadi-muted')==='1'}catch{}
let stageNumber=1,stage=stageSpec(1),stageStart=0,stageKOs=0,stagesCleared=0,totalKOs=0,bumpCooldown=0,lastKnockAt=-Infinity,stageHintShown=false;
const playerColor=rgb('2b9390');
const riderDefs=[{name:'NALEDI',color:rgb('d66a3c'),css:'#df7952',base:19.6},{name:'KAGO',color:rgb('e7c059'),css:'#efca65',base:18.5},{name:'LEBO',color:rgb('5077b8'),css:'#7699dc',base:17.1}];
let nextRoyal=0,nextAid=39;
function firstAid(o,s,y,z){
 const h=y+.91+.13*Math.sin(time*3+o.s),a=.38*Math.sin(time*2+o.s);
 const part=(dx,dy,dz,w,h2,d,color)=>box([o.x+dx*Math.cos(a)-dz*Math.sin(a),h+dy,z+dx*Math.sin(a)+dz*Math.cos(a)],[w,h2,d],rgb(color),a);
 shadow(o.x,s,.48,.28,1);
 part(0,0,0,.44,.32,.16,'f8fffc');
 part(0,.43,0,.16,.035,.055,'08785b');
 for(const sign of [-1,1]){
  part(sign*.13,.37,0,.03,.07,.05,'08785b');
  part(sign*.42,0,0,.045,.32,.17,'0f9466');
  part(0,0,sign*.17,.19,.06,.014,'079853');
  part(0,0,sign*.17,.06,.19,.015,'079853');
 }
}

const creekX=d=>5*Math.sin(d*.043)+1.2*Math.sin(d*.091);
const dry=d=>crossings.some(c=>Math.abs(c.s-d)<6)||pads.some(p=>d>p.start-1&&d<p.end+1&&Math.abs(creekX(d)-p.x)<6);
function creek(){
 const colors=['087caa','0598bb','16b9cc','35cee0','a5f5ff'].map(h=>rgb(h));
 const point=(d,i)=>{
  const s=d-travel,x=creekX(d)+i*(.93+.09*Math.sin(d*.16));
  return [x,ground(x,s)+.115+.026*Math.sin(d*2+i+time*4),-s];
 };
 for(let d=Math.floor(travel)-7;d<travel+130;d++){
  if(dry(d+.5))continue;
  for(let i=-3;i<3;i++){
   const a=point(d,i),b=point(d,i+1),c=point(d+1,i+1),e=point(d+1,i);
   const shade=Math.floor(Math.abs(i+.5))+(Math.sin(d*.8+time*3+i)> .65?1:0);
   tri(a,b,c,colors[shade],1);tri(a,c,e,colors[shade],1);
   if(d<travel+45&&Math.sin(d*3.4+i*9+time*4)>.82){
    const [x,y,z]=point(d+.4,i+.5);
    tri([x-.26,y+.04,z],[x+.27,y+.04,z],[x,y+.05,z-.08],colors[4],1);
   }
  }
  if(d%6===0&&d<travel+38&&!dry(d)){
   const dir=Math.cos(d)>0?1:-1,x=creekX(d)+dir*1.55*Math.sin(time*1.7+d),s=d-travel;
   const y=ground(x,s)+.19,z=-s,face=dir*Math.sign(Math.cos(time*1.7+d)||1);
   const tail=x-face*.52,wag=z+.14*Math.sin(time*12+d);
   ellipsoid([x,y,z],[.34,.14,.15],rgb('ffae39'));
   tri([x-face*.2,y,z],[tail,y+.16,wag],[tail,y-.09,wag+.09],rgb('ff6028'),1);
   ellipsoid([x+face*.18,y+.065,z+.105],[.04,.04,.04],rgb('122142'));
  }
 }
}
let courseSeed=1;
function randomCourse(){
 courseSeed=(Math.imul(1664525,courseSeed)+1013904223)>>>0;
 return courseSeed/4294967296;
}
const courseRange=(a,b)=>a+(b-a)*randomCourse();
function obstacle(type,x,s,scenery=false){if(crossings.some(r=>Math.abs(r.s-s)<8))return;let size=type==='tree'?courseRange(.85,1.35):type==='shrub'?courseRange(.75,1.35):type==='rock'?courseRange(.65,1.22):type==='log'?courseRange(.95,1.55):1;let r=type==='tree'?.78:type==='shrub'?size*.62:type==='rock'?size*.73:type==='log'?size:0.65;obstacles.push({type,x,s,size,r,scenery,seed:courseRange(0,TAU),tint:rgb(randomCourse()<.5?'89694f':'ae805c'),hit:false})}
function buildAhead(){
 while(nextRoad<travel+240){crossings.push(makeCrossing(nextRoad,roadIndex));nextRoad=nextRoadAt(nextRoad,roadIndex++);}
 while(crossings.length&&crossings[0].s<travel-45)crossings.shift();
 while(nextPad<travel+230){courseSeed=Math.floor(nextPad*1000)+317;
  const x=nextPad===28?0:courseRange(-9,9);
  pads.push({x,width:2.8,start:nextPad,end:nextPad+23});
  nextPad+=CLIFF_INTERVAL;
 }
 for(let i=pads.length-1;i>=0;i--)if(pads[i].end<travel-40)pads.splice(i,1);
 while(nextRow<travel+212){courseSeed=Math.floor(nextRow*1000)+317;let difficulty=clamp(nextRow/1300,0,1),safe=courseRange(-13,13),count=1+Math.floor(courseRange(0,2.7+difficulty*1.6));let used=[];for(let i=0;i<count;i++){let x=courseRange(-16,16);if(Math.abs(x-safe)<3.1||used.some(q=>Math.abs(q-x)<3)||pads.some(p=>nextRow>p.start-3&&nextRow<p.end+4&&Math.abs(x-p.x)<p.width+2))continue;used.push(x);let r=randomCourse(),type=r<.34?'shrub':r<.57?'rock':r<.78?'tree':'log';obstacle(type,x,nextRow+courseRange(-2,2))}
 // A visible winding line of usable collectibles, never hidden inside the same row.
 if(randomCourse()<.84){for(let j=0;j<3+randomCourse()*2;j++)obstacle('gem',safe+Math.sin(j*.6)*.65,nextRow+4+j*2.8)}
 nextRow+=courseRange(18,27)-difficulty*5}
 while(nextScenery<travel+240){courseSeed=Math.floor(nextScenery*1000)+317;let side=randomCourse()<.5?-1:1;obstacle(randomCourse()<.36?'tree':randomCourse()<.75?'shrub':'rock',side*courseRange(21,55),nextScenery,true);nextScenery+=courseRange(5,12)}

 while(nextAid<travel+145){
  const d=nextAid;nextAid+=CLIFF_INTERVAL;
  const x=[0,-4,4,-8,8].find(x=>!obstacles.some(o=>Math.abs(o.s-d)<3&&Math.abs(o.x-x)<2.4)&&!pads.some(p=>d>=p.start&&d<=p.end&&Math.abs(x-p.x)<p.width+1));
  if(x!==undefined&&!crossings.some(c=>Math.abs(c.s-d)<9))obstacles.push({type:'gem',aid:true,x,s:d,r:.65,hit:false});
 }
 if(stageNumber===3){
  while(nextRoyal<travel+160){
   const d=nextRoyal;nextRoyal+=11;
   if(!dry(d)&&!dry(d-1)&&!dry(d+1))
    obstacles.push({type:'gem',royal:true,x:creekX(d),s:d,size:1,r:.65,seed:d,hit:false});
  }
  for(let i=obstacles.length-1;i>=0;i--){
   const o=obstacles[i];
   if(o.type!=='gem'&&Math.abs(o.x-creekX(o.s))<3.5&&!dry(o.s))obstacles.splice(i,1);
  }
 }
}
// Find an edge crystal with enough approach distance to reach it.
// Prefer hazard-adjacent spots and cliff approaches; avoid the hazards themselves.
function chooseEnergyCrystal(playerX,at,velocity,props,roads,strips,rng=Math.random){
 let best=null,bestCost=Infinity;
 const pace=Math.max(16,velocity),first=rng()<.5?-1:1;
 for(const side of [first,-first])for(const edge of [13.5,15.2,16.5]){
  const x=side*edge,sideDistance=Math.abs(x-playerX);
  const lead=Math.max(30,Math.ceil(pace*(.9+sideDistance/(6.7+pace*.12)*1.35)));
  if(lead>112)continue;
  for(let offset=0;offset<=36&&lead+offset<=132;offset+=3){
   const s=at+lead+offset;
   const phase=((s+1.4*Math.sin(x*.09))%CLIFF_INTERVAL+CLIFF_INTERVAL)%CLIFF_INTERVAL;
   if(phase>=51&&phase<=80)continue;
   if(roads.some(r=>Math.abs(r.s-s)<ROAD_HALF_WIDTH+12))continue;
   if(strips.some(p=>s>p.start-3&&s<p.end+4&&Math.abs(x-p.x)<p.width+1.35))continue;
   if(props.some(o=>o.type==='gem'&&!o.hit&&Math.hypot(o.x-x,o.s-s)<3))continue;
   const nearby=props.filter(o=>o.type!=='gem'&&!o.scenery&&!o.hit&&Math.abs(o.s-s)<10);
   if(nearby.some(o=>Math.abs(o.s-s)<3.2&&Math.abs(o.x-x)<o.r+1.6))continue;
   const gap=Math.min(20,...nearby.map(o=>Math.hypot(o.x-x,o.s-s)-o.r));
   const nearHazard=gap>=2.4&&gap<8.5,cliffApproach=phase>=40&&phase<51;
   const cost=lead*.08+offset*.24+(nearHazard?-2.4:0)+(cliffApproach?-1.4:0)-(edge-13.5)*.30+(side===first?-.15:0)+rng()*.32;
   if(cost<bestCost){bestCost=cost;best={x,s,seed:rng()*TAU}}
  }
 }
 return best;
}
function crystalContact(c,oldX,oldS,oldH,x,s,h){
 if(c.s<oldS-1.1||c.s>s+1.1)return false;
 const t=clamp((c.s-oldS)/Math.max(.001,s-oldS),0,1);
 return Math.abs(lerp(oldX,x,t)-c.x)<=1.14&&lerp(oldH,h,t)<1.65;
}
function updateEnergyCrystal(oldX,oldS,oldH){
 if(boost>LOW_ENERGY){energyCrystal=null;crystalRetryAt=0;return}
 if(energyCrystal){
  if(wipeoutTime<=0&&crystalContact(energyCrystal,oldX,oldS,oldH,px,travel,jump)){
   energyCrystal=null;boost=Math.min(100,boost+CRYSTAL_REFILL);score+=100;
   message('ENERGY CRYSTAL! +'+CRYSTAL_REFILL+'% BOOST',1.6);soundEffect(820,.22);percussion(true);return;
  }
  if(energyCrystal.s<travel-2){energyCrystal=null;crystalRetryAt=travel+4}
 }
 if(!energyCrystal&&travel>=crystalRetryAt){
  energyCrystal=chooseEnergyCrystal(px,travel,speed,obstacles,crossings,pads);
  if(!energyCrystal)crystalRetryAt=travel+6;
 }
}
function spawnRivals(){
 riders.length=0;
 const offsets=[-3.3,3.5,.20],gaps=[13,18,6.8];
 riderDefs.forEach((r,i)=>{
   let x=clamp(px+offsets[i],-14.2,14.2);
   riders.push({...r,x,s:travel+gaps[i],speed:11.8,target:x,lean:0,seed:rand(0,TAU),choose:i===2?2.8:1.3,
     slow:0,cooldown:0,out:false,crashAge:0,crashDir:0,flight:newFlight(),stumble:0,turnLoad:0,padTime:0});
 });
}
function setup(){nextAid=39;energyCrystal=null;crystalRetryAt=0;crossings.length=0;nextRoad=FIRST_ROAD;roadIndex=0;carCrash=false;resetFlight(flight);stripTime=turnLoad=wipeoutTime=stripLock=boostDust=0;onStrip=false;nextPad=28;pads.length=0;stageNumber=1;stage=stageSpec(1);stageStart=0;stageKOs=stagesCleared=totalKOs=0;bumpCooldown=0;lastKnockAt=-Infinity;stageHintShown=false;lastCount=0;travel=0;px=0;base=height(0,0);camX=0;camY=0;lean=jump=vy=steer=0;speed=0;health=100;boost=START_ENERGY;coins=score=0;rank=4;inv=flash=0;runTime=0;lastMilestone=0;boosting=false;noticeUntil=0;keys.clear();updateButtons();particles.length=obstacles.length=riders.length=0;nextRow=32;nextScenery=0;
spawnRivals();
obstacle('shrub',-6,18);obstacle('rock',6,24);obstacle('tree',-12,38);obstacle('tree',14,45);obstacle('gem',0,18);obstacle('gem',0,21);obstacle('gem',0,24);buildAhead();hud(true);$('countdown').textContent='';$('notify').style.opacity=0}
function message(msg,dur=1.3){$('notify').textContent=msg;$('notify').style.opacity=1;noticeUntil=time+dur}
function showMenu(menu){$('overlay').classList.remove('off');for(let id of ['startMenu','pauseMenu','stageMenu','endMenu'])$(id).hidden=id!==menu}
function hideMenu(){$('overlay').classList.add('off')}
function setMode(m){if(m==='run')runTime=Date.now()/1000;mode=m;document.body.classList.toggle('playing',m!=='menu');$('pause').textContent=m==='pause'?'▶':'Ⅱ';$('pause').setAttribute('aria-label',m==='pause'?'Resume game':'Pause game')}
function beginCountdown(){
 setMode('count');countdown=3;hideMenu();initAudio();started=true;
 $('countdown').textContent='3';lastCount=3;soundEffect(480,.12)
}
function start(){recordRun();setup();beginCountdown()}
function clearStage(){
 if(mode!=='run')return;
 energyCrystal=null;crystalRetryAt=0;stagesCleared++;const reward=350+stageNumber*100;score+=reward;health=Math.min(100,health+22);boost=Math.min(100,boost+30);
 setMode('stage');resetFlight(flight);jump=0;stripTime=turnLoad=wipeoutTime=0;onStrip=false;keys.clear();updateButtons();noticeUntil=0;$('notify').style.opacity=0;speed=0;boosting=false;stopSound();
 $('stageClearLabel').textContent='STAGE '+stageNumber+' COMPLETE';
 $('stageClearTitle').innerHTML=stageNumber===5?'KGALAGADI <em>CHAMPION!</em>':'STAGE <em>CLEARED!</em>';
 const next=stageSpec(stageNumber+1);
 $('stageClearMessage').textContent=(stageNumber===5?'You won the Kgalagadi Crown! Keep the endless challenge going. ':'')+'Next: '+next.name+' — '+next.distance+' m, '+next.knockouts+' rival knockout'+(next.knockouts===1?'':'s')+'.';
 $('stageResultKOs').textContent=stageKOs;$('stageResultDistance').textContent=Math.floor(travel-stageStart)+' m';$('stageReward').textContent='+'+reward;
 $('nextStage').textContent='NEXT STAGE  ·  '+(stageNumber+1);
 recordRun();hud(true);showMenu('stageMenu');percussion(true);
}
function continueStage(){
 if(mode!=='stage')return;
 energyCrystal=null;crystalRetryAt=0;resetFlight(flight);stripTime=turnLoad=wipeoutTime=stripLock=boostDust=0;onStrip=false;stageNumber++;nextRoyal=Math.ceil(travel)+10;for(let i=obstacles.length-1;i>=0;i--)if(obstacles[i].royal)obstacles.splice(i,1);stage=stageSpec(stageNumber);stageStart=travel;stageKOs=0;stageHintShown=false;
 bumpCooldown=0;lastKnockAt=-Infinity;inv=jump=vy=lean=steer=flash=0;rank=4;speed=0;boosting=false;px=clamp(px,-13,13);
 keys.clear();updateButtons();particles.length=0;
 // A clean starting zone prevents newly spawned riders from landing inside a prop.
 for(let i=obstacles.length-1;i>=0;i--)if(!obstacles[i].scenery&&obstacles[i].type!=='gem'&&obstacles[i].s>travel-2&&obstacles[i].s<travel+24)obstacles.splice(i,1);
 spawnRivals();buildAhead();hud(true);beginCountdown();
}
function pause(){if(mode==='run'||mode==='count'){keys.clear();updateButtons();setMode('pause');$('countdown').textContent='';showMenu('pauseMenu')}else if(mode==='pause'){resume()}}
function resume(){if(mode!=='pause')return;setMode('run');if(!speed)speed=9;hideMenu();initAudio()}
function recordRun(){let d=Math.floor(travel);if(d>best){best=d;try{localStorage.setItem('kgalagadi-best',best)}catch{}}}
function home(){recordRun();setup();setMode('menu');showMenu('startMenu');stopSound()}
function finish(reason=''){setMode('end');keys.clear();updateButtons();score=Math.floor(score);const d=Math.floor(travel),record=d>best;if(record){best=d;try{localStorage.setItem('kgalagadi-best',best)}catch{}}
$('endLabel').textContent=reason==='traffic'?'GAME OVER':record?'NEW PERSONAL RECORD':'RUN COMPLETE';$('endTitle').innerHTML=reason==='traffic'?'CAR<br><em>COLLISION!</em>':'DUNE<br><em>DUSTED!</em>';$('endMessage').textContent=reason==='traffic'?'You hit a crossing vehicle. Brake and wait for a gap in traffic on your next run.':record?'A new record on the red dunes!':'The desert wins this time. Ready for another run?';$('resultDist').textContent=d.toLocaleString()+' m';$('resultScore').textContent=score.toLocaleString();$('resultBest').textContent=best.toLocaleString()+' m';$('resultStages').textContent=stagesCleared;showMenu('endMenu');hud(true);stopSound();soundEffect(75,.5,'sawtooth');}
$('start').onclick=start;$('retry').onclick=start;$('restart').onclick=start;$('resume').onclick=resume;$('home').onclick=home;$('endHome').onclick=home;$('pause').onclick=pause;$('nextStage').onclick=continueStage;$('stageHome').onclick=home;
let ac=null,wind=null,gain=null,lastCount=0;
function initAudio(){if(muted)return;try{if(!ac){ac=new (window.AudioContext||window.webkitAudioContext)();let buf=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate),a=buf.getChannelData(0);let last=0;for(let i=0;i<a.length;i++){last=(last+.04*(Math.random()*2-1))/.99*.95;a[i]=last*4}wind=ac.createBufferSource();wind.buffer=buf;wind.loop=true;let f=ac.createBiquadFilter();f.type='lowpass';f.frequency.value=420;gain=ac.createGain();gain.gain.value=0;wind.connect(f);f.connect(gain);gain.connect(ac.destination);wind.start()}ac.resume()}catch{}}
function stopSound(){if(gain&&ac)gain.gain.setTargetAtTime(0,ac.currentTime,.15)}
function soundEffect(hz=550,seconds=.12,type='sine'){if(muted||!ac)return;try{let o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.setValueAtTime(hz,ac.currentTime);o.frequency.exponentialRampToValueAtTime(hz*1.45,ac.currentTime+seconds);g.gain.setValueAtTime(.065,ac.currentTime);g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+seconds);o.connect(g);g.connect(ac.destination);o.start();o.stop(ac.currentTime+seconds)}catch{}}
function percussion(celebrate){
 if(muted||!ac)return;
 try{
  const notes=celebrate?[196,247,294]:[196,247];
  notes.forEach((hz,i)=>{
   const at=ac.currentTime+i*.095,o=ac.createOscillator(),o2=ac.createOscillator(),g=ac.createGain(),g2=ac.createGain();
   o.type='sine';o.frequency.setValueAtTime(hz*1.08,at);o.frequency.exponentialRampToValueAtTime(hz,at+.05);
   o2.type='triangle';o2.frequency.value=hz*2.76;
   g.gain.setValueAtTime(.065,at);g.gain.exponentialRampToValueAtTime(.0001,at+.22);
   g2.gain.setValueAtTime(.015,at);g2.gain.exponentialRampToValueAtTime(.0001,at+.08);
   o.connect(g);o2.connect(g2);g.connect(ac.destination);g2.connect(ac.destination);
   o.start(at);o2.start(at);o.stop(at+.25);o2.stop(at+.1);
  });
 }catch{}
}
function soundUI(){$('sound').textContent=muted?'♫̸':'♪';$('sound').setAttribute('aria-label',muted?'Enable sound':'Mute sound');$('sound').title=muted?'Enable sound':'Mute sound'}
$('sound').onclick=()=>{muted=!muted;try{localStorage.setItem('kgalagadi-muted',muted?'1':'0')}catch{}soundUI();if(muted){stopSound();}else initAudio()};soundUI();
const keyMap={KeyA:'ArrowLeft',KeyD:'ArrowRight',KeyW:'ArrowUp',KeyS:'ArrowDown',ShiftRight:'ShiftLeft'};
function keydown(k){if(k==='Escape'||k==='KeyP'){pause();return}if(k==='Enter'&&mode==='stage'){continueStage();return}if(k==='Enter'&&(mode==='menu'||mode==='end')){start();return}keys.add(keyMap[k]||k);if(keyMap[k]||k.startsWith('Arrow')||k==='Space'||k==='ShiftLeft')updateButtons()}
function keyup(k){keys.delete(keyMap[k]||k);updateButtons()}
window.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight','KeyW','KeyA','KeyS','KeyD','Escape','KeyP','Enter'].includes(e.code)){if(e.target instanceof HTMLButtonElement&&e.code==='Enter')return;e.preventDefault();if(!e.repeat)keydown(e.code)}});
window.addEventListener('keyup',e=>keyup(e.code));
window.addEventListener('blur',()=>{keys.clear();updateButtons();if(mode==='run'||mode==='count')pause()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(mode==='run'||mode==='count'))pause()});
const buttons=[...document.querySelectorAll('[data-key]')];function updateButtons(){for(let b of buttons)b.classList.toggle('active',keys.has(b.dataset.key))}
for(let b of buttons){b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);keydown(b.dataset.key)});for(let type of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(type,e=>{e.preventDefault();keyup(b.dataset.key)})}
function dust(x,s,vx,amount=1,power=1){
 const limit=mobile?155:245;
 for(let i=0;i<amount;i++){
  if(particles.length>=limit)particles.shift();
  const spread=power>1.5?.43:.23;
  particles.push({x:x+rand(-spread,spread),s:s-.75+rand(-.28,.16),h:rand(.04,.12),
   vx:vx*.15+rand(-1.7,1.7)*power,vs:rand(-2.8,-.6)*power,vy:rand(.6,1.8)*power,
   life:rand(.40,.78)*(power>1.5?1.45:1),age:0,size:rand(.09,.18)*(power>1.5?power:1),power});
 }
}
function wipeout(dir){
 if(wipeoutTime>0)return;
 wipeoutDir=Math.sign(dir)||1;wipeoutTime=1.25;stripLock=1.9;stripTime=turnLoad=0;onStrip=false;
 resetFlight(flight);jump=0;vy=0;speed*=.36;boosting=false;steer=0;health=Math.max(0,health-22);
 inv=1.35;flash=.82;bumpCooldown=1.45;dust(px,0,wipeoutDir*16,28,2.35);
 message('WIPEOUT! −22 CONDITION',1.7);soundEffect(65,.35,'triangle');
 if(health<=0)finish();
}
function simulate(dt){
 if(mode==='count'){countdown-=dt;let number=Math.max(0,Math.ceil(countdown));$('countdown').textContent=number>0?number:'GO!';if(number>0&&number!==lastCount){lastCount=number;soundEffect(370+number*35,.12)}if(countdown<=0){setMode('run');speed=9;message('STAGE '+stageNumber+' • '+stage.name.toUpperCase(),1.4);setTimeout(()=>{$('countdown').textContent=''},400);soundEffect(650,.2)}return}
 if(mode!=='run'){stopSound();return}
 runTime+=dt;bumpCooldown=Math.max(0,bumpCooldown-dt);stripLock=Math.max(0,stripLock-dt);
 let oldPx=px,old=travel,oldFloor=altitude(px,travel),oldJump=jump;
 let dir=(keys.has('ArrowRight')?1:0)-(keys.has('ArrowLeft')?1:0),accelerate=keys.has('ArrowUp'),brake=keys.has('ArrowDown');
 const wasFallen=wipeoutTime>0,wasAir=flight.airborne;
 if(wipeoutTime>0)wipeoutTime=Math.max(0,wipeoutTime-dt);
 // The speed strip works automatically on ground only. After leaving it,
 // momentum lasts briefly, making the approaching cliff a genuine launch.
 const pad=(!wasFallen&&!flight.airborne&&stripLock<=0)?speedPadAt(pads,px,travel):null;
 const wasOnStrip=onStrip;onStrip=!!pad;
 if(onStrip){stripTime=.94;if(!wasOnStrip){message('SPEED STRIP! STEER GENTLY',1.55);soundEffect(790,.22);percussion(false)}}
 else stripTime=Math.max(0,stripTime-dt);
 const wasBoosting=boosting;
 boosting=keys.has('ShiftLeft')&&boost>0&&!brake&&!wasFallen&&!flight.airborne;
 if(boosting&&!wasBoosting)percussion(false);
 if(boosting)boost=Math.max(0,boost-dt*21);
 let fast=boosting||stripTime>0;
 const jumpRequested=keys.has('Space')&&!flight.airborne&&!wasFallen;
 if(jumpRequested){keys.delete('Space');updateButtons();soundEffect(350,.14)}
 if(wasFallen){
   speed=lerp(speed,4.2,1-Math.exp(-dt*3.2));px=clamp(px+wipeoutDir*2.2*dt,-18,18);lean=lerp(lean,0,dt*8);
 }else if(wasAir||jumpRequested){
   // No sudden braking, acceleration or ground carving when airborne.
   speed*=Math.exp(-dt*.027);flight.vx=airSteer(flight.vx,dir,dt);
   px=clamp(px+flight.vx*dt,-18,18);steer=lerp(steer,flight.vx/10,1-Math.exp(-dt*2.2));lean=lerp(lean,steer*.66,dt*4);
 }else{
   let target=brake?5.6:stripTime>0?42:boosting?35.5:accelerate?26+Math.min(travel/1000,3):15.4+Math.min(travel/800,3);
   if(inv>.7&&!onStrip)target*=.68;
   speed=lerp(speed,target,1-Math.exp(-dt*(brake?3.2:stripTime>0?3.7:boosting?2:1.25)));
   steer=lerp(steer,dir,1-Math.exp(-dt*7));
   flight.vx=steer*(6.7+speed*.12);
   px=clamp(px+flight.vx*dt,-18,18);lean=lerp(lean,steer,1-Math.exp(-dt*6));
 }
 travel+=speed*dt;score+=speed*dt*(fast?1.6:1)*.75;inv=Math.max(0,inv-dt);flash=Math.max(0,flash-dt*2.1);
 const nextFloor=altitude(px,travel);
 const airEvent=stepFlight(flight,oldFloor,nextFloor,dt,speed,jumpRequested,!wasFallen);
 jump=flight.height;vy=flight.vy;
 const hit=trafficContact(oldPx,old,oldJump,px,travel,jump,runTime-dt,runTime);
 if(hit){
   px=lerp(oldPx,px,hit.t);travel=lerp(old,travel,hit.t);runTime-=dt*(1-hit.t);
   carCrash=true;wipeoutDir=hit.car.dir;wipeoutTime=1;resetFlight(flight);jump=0;health=0;speed=0;boosting=false;stripTime=0;flash=1;
   dust(px,0,hit.car.dir*13,24,2.2);finish('traffic');return;
 }
 const road=crossingNear(travel);
 if(road&&!road.warned){road.warned=true;message('TRAFFIC CROSSING AHEAD • BRAKE',2.2);soundEffect(185,.35,'triangle')}

 if(airEvent.launched==='cliff'){
   message('CLIFF DROP! AIRBORNE',1.4);dust(px,0,flight.vx,9,1.7);soundEffect(420,.14);
 }
 if(airEvent.landed){
   dust(px,0,flight.vx,12,airEvent.impact>8?1.8:1.25);score+=10;message('LANDED! +10',.85);soundEffect(145,.10,'triangle');
   if(airEvent.impact>13.5){health=Math.max(0,health-8);flash=.35;if(health<=0){finish();return}}
 }
 turnLoad=turnStress(turnLoad,steer,speed,fast,flight.airborne,dt);
 if(!wasFallen&&!flight.airborne&&turnLoad>=WIPEOUT_THRESHOLD){wipeout(dir||steer);if(mode==='end')return}
 buildAhead();
 // Competitors avoid terrain, stay in a catchable race pack and, in later
 // stages, close in for more aggressive challenges.
 for(let r of riders){
  let prevX=r.x,prevS=r.s,prevH=r.flight.height,delta=r.s-travel;r.cooldown=Math.max(0,r.cooldown-dt);
  if(r.out){
    r.crashAge+=dt;r.speed*=Math.exp(-dt*2.4);r.s+=r.speed*dt;r.x=clamp(r.x+r.crashDir*Math.max(0,6-r.crashAge*7)*dt,-20,20);
    if(r.crashAge<.8&&Math.random()<dt*35)dust(r.x,r.s-travel,r.crashDir*10,2);
    continue;
  }
  if(r.stumble>0){
    r.stumble=Math.max(0,r.stumble-dt);r.speed=lerp(r.speed,6,dt*3);r.x=clamp(r.x+r.crashDir*1.6*dt,-18,18);r.s+=r.speed*dt;
    resetFlight(r.flight);if(Math.random()<dt*25)dust(r.x,r.s-travel,r.crashDir*4,2,1.4);continue;
  }
  const rivalOldFloor=altitude(r.x,r.s),rAir=r.flight.airborne,rPad=!rAir?speedPadAt(pads,r.x,r.s):null;
  r.padTime=rPad?.60:Math.max(0,r.padTime-dt);
  let desired=r.base+Math.sin(time*.63+r.seed)*1.6+Math.min(stageNumber-1,8)*.57;
  // Elastic AI pacing avoids impossible stages when a rival falls far ahead
  // or behind; the player still must physically steer into each target.
  desired+=clamp((10-delta)*.12,-9,6);
  if(delta>32)desired=Math.min(desired,Math.max(6,speed-4));
  if(delta<-12)desired=Math.max(desired,Math.min(36,speed+5.5));
  r.slow=Math.max(0,r.slow-dt);if(r.slow)desired*=.67;
  if(!rAir){
   if(r.padTime>0)desired=Math.max(desired,34);
   // Computer riders check the approaching traffic and slow for a gap.
   const crossing=crossingNear(r.s,20);
   if(crossing&&crossing.s-r.s>0){
     const eta=(crossing.s-r.s)/Math.max(5,r.speed);
     if(crossing.cars.some(c=>Math.abs(carX(c,runTime+eta)-r.x)<c.length/2+3.4))desired=Math.min(desired,5);
   }
   r.speed=lerp(r.speed,clamp(desired,5,37),1-Math.exp(-dt*(r.padTime>0?2.6:1.8)));
  }else r.speed*=Math.exp(-dt*.03);
  r.choose-=dt;
  if(r.choose<=0){
   r.choose=.55+Math.random()*.45;
   let threat=obstacles.find(o=>o.type!=='gem'&&!o.scenery&&o.s>r.s&&o.s<r.s+19&&Math.abs(o.x-r.x)<o.r+1.15);
   if(threat){let l=clamp(threat.x-3.1,-15,15),rr=clamp(threat.x+3.1,-15,15);r.target=Math.abs(l-r.x)<Math.abs(rr-r.x)?l:rr}
   else {
    let weave=Math.sin(r.s*.032+r.seed)*(stageNumber>1?3.8:2.7);
    let challenge=stageNumber>=3&&Math.abs(delta)<4.5&&Math.random()<.55;
    r.target=clamp(px+(challenge?rand(-.6,.6):weave+(r.base-18)*1.2),-15.4,15.4);
   }
  }
  let rv=clamp((r.target-r.x)*1.6,-5.6,5.6);
  if(rAir){r.flight.vx=airSteer(r.flight.vx,clamp((r.target-r.x)*.35,-1,1),dt);rv=r.flight.vx}else r.flight.vx=rv;
  r.x=clamp(r.x+rv*dt,-18,18);r.lean=lerp(r.lean,rv/6,dt*(rAir?2:5));r.s+=r.speed*dt;
  const rEvent=stepFlight(r.flight,rivalOldFloor,altitude(r.x,r.s),dt,r.speed,false,true);
  if(trafficContact(prevX,prevS,prevH,r.x,r.s,r.flight.height,runTime-dt,runTime)){
   // Traffic cannot award a player's required knockout or permanently remove a rival.
   r.s=prevS-4;r.speed=3;r.stumble=1.1;r.crashDir=-Math.sign(rv)||1;resetFlight(r.flight);dust(r.x,r.s-travel,0,8,1.6);continue;
  }
  if(rEvent.landed||rEvent.launched==='cliff')dust(r.x,r.s-travel,rv,7,1.5);
  r.turnLoad=turnStress(r.turnLoad,rv/6,r.speed,r.padTime>0,r.flight.airborne,dt);
  if(r.turnLoad>=WIPEOUT_THRESHOLD){r.stumble=1.0;r.crashDir=Math.sign(rv)||1;r.turnLoad=0;r.padTime=0;r.speed*=.48;dust(r.x,r.s-travel,rv,14,1.9);continue}

  for(let o of obstacles)if(r.flight.height<.6&&o.type!=='gem'&&!o.scenery&&Math.abs(r.s-o.s)<.55&&Math.abs(r.x-o.x)<o.r+.24)r.slow=.55;
  if(!r.flight.airborne&&delta<140&&delta>-12&&Math.random()<dt*(r.padTime>0?26:13))dust(r.x,r.s-travel,rv,r.padTime>0?3:1,r.padTime>0?1.65:1);
  const player={oldX:oldPx,oldS:old,x:px,s:travel,jump,cooldown:wipeoutTime>0?1:bumpCooldown,speed,steer,boosting:boosting||stripTime>0};
  const rival={oldX:prevX,oldS:prevS,x:r.x,s:r.s,out:r.out,cooldown:r.cooldown,speed:r.speed,jump:r.flight.height};
  if(riderContact(player,rival)){
    let result=bumpOutcome(player,rival),side=Math.sign(r.x-px)||Math.sign(steer)||1;
    r.cooldown=1.15;bumpCooldown=.65;speed*=result.speedFactor;
    px=clamp(px-side*.40,-18,18);
    dust(r.x,r.s-travel,side*15,14);dust(px,0,-side*7,6);
    if(result.knockout){
      r.out=true;r.crashAge=0;r.crashDir=side;r.speed*=.66;
      stageKOs++;totalKOs++;score+=result.score;boost=Math.min(100,boost+result.boost);lastKnockAt=time;
      message(r.name+' KNOCKED OUT! +'+result.score,1.7);soundEffect(115,.15,'triangle');percussion(true);
    }else{
      r.target=clamp(r.x+side*2.5,-16,16);r.x=clamp(r.x+side*.65,-16,16);r.slow=.38;
      health=Math.max(0,health-result.damage);flash=.4;
      message('RIVAL BUMP! BOOST TO KNOCK OUT',1.6);soundEffect(95,.16,'triangle');
      if(health<=0){finish();return}
    }
  }
 }
 for(let o of obstacles){if(o.hit||o.scenery||wipeoutTime>0)continue;let dz=o.s-travel,dx=Math.abs(o.x-px);if(o.s>=old-.65&&dz<=.95&&dz>=-1.5){if(o.aid){
   if(dx<1.05&&jump<1.3&&health<100){
    o.hit=true;const healed=Math.min(30,100-health);health+=healed;
    message('FIRST AID +'+Math.round(healed)+' HP');soundEffect(820,.18);
   }
  }else if(o.type==='gem'&&dx<1.0&&jump<1.3){o.hit=true;coins++;score+=o.royal?200:75;boost=Math.min(100,boost+12);soundEffect(680+coins%4*90,.11);if(o.royal)message('ROYAL +200',.55);else if(coins%5===0){message('+'+75+' • BOOST CHARGED!');percussion(false)}}
 else if(o.type!=='gem'&&dx<o.r+.34&&(jump<(o.type==='tree'?2.45:o.type==='log'?.75:o.type==='rock'?.78:.68))&&inv<=0){o.hit=true;let damage={tree:40,rock:29,shrub:16,log:24}[o.type];health=Math.max(0,health-damage);speed*=.48;inv=1.15;flash=.72;dust(px,0,0,12);message(o.type==='tree'?'TREE COLLISION!':o.type==='rock'?'ROCK STRIKE!':o.type==='log'?'WATCH THE LOGS!':'SHRUB HIT!');soundEffect(85,.22,'triangle');if(health<=0){finish();return}}
 else if(o.type!=='gem'&&dz<0&&dx>=o.r+.35&&dx<o.r+1.55){o.hit=true;score+=35;boost=Math.min(100,boost+3);message('NEAR MISS! +35',.72);}
 }}
 while(obstacles.length&&obstacles[0].s<travel-30)obstacles.shift();for(let i=obstacles.length-1;i>=0;i--)if(obstacles[i].s<travel-35)obstacles.splice(i,1);
 if(travel>=lastMilestone+250){lastMilestone+=250;boost=Math.min(100,boost+15);health=Math.min(100,health+10);score+=150;message(lastMilestone+' M • CHECKPOINT +150',2);soundEffect(450,.3);percussion(true)}
 updateEnergyCrystal(oldPx,old,oldJump);
 if(!flight.airborne&&wipeoutTime<=0){
  if(boosting||stripTime>0){
   boostDust+=dt*76;
   if(boostDust>=1){let n=Math.floor(boostDust);boostDust-=n;dust(px,0,flight.vx,Math.min(9,n),2.25)}
  }else{boostDust=0;if(Math.random()<dt*(speed+Math.abs(steer)*19))dust(px,0,flight.vx,2,1.0)}
 }else if(wipeoutTime>0&&Math.random()<dt*32)dust(px,0,wipeoutDir*4,3,1.75);
 for(let i=particles.length-1;i>=0;i--){let p=particles[i];p.age+=dt;if(p.age>=p.life){particles.splice(i,1);continue}p.s+=(p.vs-speed)*dt;p.x+=p.vx*dt;p.h=Math.max(.04,p.h+p.vy*dt);p.vy-=2.6*dt}
 if(gain&&ac&&!muted)gain.gain.setTargetAtTime(speed/38*.055,ac.currentTime,.18);
 const progress=stageProgress(stage,stageStart,travel,stageKOs);
 if(progress.cleared){clearStage();return}
 if(progress.remaining===0&&!stageHintShown){stageHintShown=true;message('FINISH REACHED • KNOCK OUT '+progress.needed+' MORE',2.5);}
}
function hud(force=false){if(!force&&time-lastHUD<.12)return;lastHUD=time;
 $('distance').innerHTML=Math.floor(travel).toLocaleString()+'<span> m</span>'; $('best').innerHTML=best.toLocaleString()+'<span> m</span>';
 $('speed').textContent=Math.round(speed*3.6);document.querySelector('.speed-ring').style.setProperty('--speed',Math.min(270,speed*3.6/152*270)+'deg');
 $('health').style.width=health+'%';$('healthNumber').textContent=Math.round(health)+'%';$('health').style.background=health<35?'#e86c4b':'linear-gradient(90deg,#5eae93,#b3deb4)';
 $('boost').style.width=boost+'%';$('boostNumber').textContent=Math.round(boost)+'%';
 const hint=$('energyHint'),low=mode==='run'&&boost<=LOW_ENERGY;
 if(hint){hint.hidden=!low;if(low){const c=energyCrystal,delta=c?c.x-px:0;hint.textContent=c?(Math.abs(delta)<1.15?'↑':delta<0?'←':'→')+' ◈ '+Math.max(0,Math.ceil(c.s-travel))+' M':'◈ LOW ENERGY'}}
 $('coins').textContent=coins;$('score').textContent=Math.floor(score).toLocaleString();
 const ride=$('ride-state'),warning=turnLoad>.22;
 ride.hidden=mode!=='run'||(!flight.airborne&&!onStrip&&stripTime<=0&&!boosting&&wipeoutTime<=0);
 ride.className=wipeoutTime>0||warning?'danger':flight.airborne?'air':'';
 $('turnTrack').hidden=wipeoutTime>0||flight.airborne||!((boosting||stripTime>0)&&speed>23);
 $('turnFill').style.width=Math.min(100,turnLoad/WIPEOUT_THRESHOLD*100)+'%';
 $('rideLabel').textContent=wipeoutTime>0?'WIPEOUT':flight.airborne?'AIRBORNE':warning?'EASE OFF STEERING':onStrip?'SPEED STRIP':'TURBO BOOST';
 $('rideDetail').textContent=wipeoutTime>0?'Regaining balance':flight.airborne?'Limited steering · '+jump.toFixed(1)+' m above sand':warning?'Hard turns will make you fall':'Tap left or right gently';
 const approach=crossingNear(travel,48);
 if(mode==='run'&&approach&&!flight.airborne&&wipeoutTime<=0){
   const dist=Math.max(0,Math.ceil(approach.s-travel-ROAD_HALF_WIDTH));
   ride.hidden=false;ride.className='danger';$('turnTrack').hidden=true;
   $('rideLabel').textContent=dist>0?'⚠ TRAFFIC CROSSING · '+dist+' m':'⚠ CROSSING TRAFFIC';
   $('rideDetail').textContent='Brake ↓ · A car collision ends the run';
 }
 const progress=stageProgress(stage,stageStart,travel,stageKOs);
 $('stageNumber').textContent=stageNumber;$('stageName').textContent=stage.name.toUpperCase();
 $('stageFill').style.width=(progress.ratio*100)+'%';$('stageProgress').setAttribute('aria-valuenow',String(Math.round(progress.ratio*100)));
 $('stageDistance').textContent=Math.min(stage.distance,Math.floor(progress.distance))+' / '+stage.distance+' m';
 $('stageKOs').textContent=stageKOs+' / '+stage.knockouts+' KO';
 document.querySelector('.stage-hud').classList.toggle('complete',progress.cleared);
 $('stageHint').textContent=progress.needed===0?(progress.remaining===0?'Stage cleared!':'Knockouts done · reach finish'):(progress.remaining===0?'Finish reached · '+progress.needed+' KO left':'Boost or carve into rivals');
 let sorted=[...riders.map(r=>({name:r.name,dist:r.s,css:r.css,out:r.out})),{name:'YOU',dist:travel,css:'#6ed1be',you:true,out:false}].sort((a,b)=>(Number(a.out)-Number(b.out))||b.dist-a.dist);
 let newRank=sorted.findIndex(r=>r.you)+1;
 if(newRank<rank&&mode==='run'&&time-lastKnockAt>1.7){message(newRank===1?'YOU ARE IN THE LEAD!':'OVERTAKE! +100');score+=100;soundEffect(520,.19);percussion(newRank===1)}
 rank=newRank;
 $('position').innerHTML=rank+'<span>/4</span>';
 $('ranks').innerHTML=sorted.map((r,i)=>'<div class="rank-row '+(r.you?'you':'')+(r.out?' out':'')+'"><b>'+(r.out?'×':i+1)+'</b><span class="badge" style="--rider:'+r.css+'"></span><span>'+r.name+'</span><span class="gap">'+(r.out?'OUT':r.you?'—':(r.dist>=travel?'+':'−')+Math.round(Math.abs(r.dist-travel))+'m')+'</span></div>').join('');
}
function draw(dt){
 base=height(px,travel);
 const portrait=W/H<.74;
 // The slightly oblique chase view exposes both legs and both bindings,
 // rather than letting the rear boot completely hide the front one.
 camX=lerp(camX,px+(mode==='menu'?-2.8:portrait?-1.15:-2.0),1-Math.exp(-Math.max(dt,.001)*5));
 let cameraZ=mode==='menu'?10.8:portrait?10.5:9.1;
 // Stay above the lip, follow airborne rider vertically without dropping the
 // camera through the cliff face, and show the landing below.
 let minEye=ground(camX,-cameraZ)+2.65;
 let eye=[camX,Math.max(minEye,(portrait?6:5.2)+jump*.90),cameraZ];
 let target=[px+(mode==='menu'?-6:portrait?1.65:3.0),(portrait?-1.4:-2.2)+jump*.34,-23];
 let vp=mul(perspective((portrait?71:60)*PI/180,W/H,.18,400),view(eye,target));
 gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 gl.useProgram(groundProg);gl.uniformMatrix4fv(gu.vp,false,vp);gl.uniform1f(gu.travel,travel);gl.uniform1f(gu.base,base);gl.uniform3fv(gu.eye,eye);
 gl.bindBuffer(gl.ARRAY_BUFFER,gv);gl.enableVertexAttribArray(ga);gl.vertexAttribPointer(ga,2,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gi);gl.drawElements(gl.TRIANGLES,terrainI.length,gl.UNSIGNED_SHORT,0);gl.disableVertexAttribArray(ga);
 bi=0;
 if(stageNumber===3)creek();
 for(const crossing of crossings){
   const s=crossing.s-travel;if(s>-12&&s<139){
    roadSurface(crossing);
    for(const car of crossing.cars){const x=carX(car,runTime);if(Math.abs(x-px)<Math.min(65,29+Math.max(0,s)*.58))trafficCar(car,x,car.s-travel);}
   }
 }
 for(const pad of pads)if(pad.start-travel<125&&pad.end-travel>-12)padSurface(pad);
 for(let n=Math.max(0,Math.floor((travel-12)/CLIFF_INTERVAL));n<=Math.floor((travel+125)/CLIFF_INTERVAL);n++){
  let lip=n*CLIFF_INTERVAL+54-travel;if(lip>-9&&lip<125){warningPost(-15,lip);warningPost(15,lip)}
 }
 for(let o of obstacles){let s=o.s-travel;if(s<-10||s>155||o.type==='gem'&&o.hit)continue;if(Math.abs(o.x-px)>30+s*.54)continue;let y=ground(o.x,s),z=-s;if(o.aid){firstAid(o,s,y,z);continue}if(o.type==='gem'){diamond(o,s,y,z,time);continue}if(o.type==='rock')rock(o,s,y,z);else if(o.type==='tree')tree(o,s,y,z);else if(o.type==='shrub')shrub(o,s,y,z);else log(o,s,y,z)}
 if(energyCrystal&&boost<=LOW_ENERGY&&mode!=='menu'&&mode!=='stage'&&mode!=='end'){
  const s=energyCrystal.s-travel;if(s>-4&&s<155)drawEnergyCrystal(energyCrystal,s)
 }
 let gate=stageStart+stage.distance-travel;if(gate>-8&&gate<140)finishGate(gate);
 for(let r of riders){let s=r.s-travel;if(s>-9&&s<140){
  if(r.out){if(r.crashAge<2.0)fallenRider(r,s)}
  else if(r.stumble>0)fallenRider(r,s);
  else{rider(r.x,s,r.flight.height,r.lean,r.color);if(s>-.5&&s<42&&mode!=='menu')rivalMarker(r.x,s,r.color,r.flight.height)}
 }}

 onlineRace.draw(dt,(x,s,y,t,fall)=>{
  const cyan=rgb('10b9d6');
  if(Math.abs(x-px)<.52&&Math.abs(s)<.95)return;
  if(fall)fallenRider({x,crashDir:fall,color:cyan},s);
  else rider(x,s,y,t,cyan);
  rivalMarker(x,s,rgb('00ffec'),fall?-.7:y+.35);
 });
 if(wipeoutTime>0)fallenRider({x:px,crashDir:wipeoutDir,color:playerColor},0);else if(inv<=0||Math.floor(time*16)%3!==0)rider(px,0,jump,lean,playerColor,true);
 for(let p of particles){let frac=1-p.age/p.life;let size=p.size*(1+p.age*1.8)*Math.sqrt(Math.max(.04,frac));ellipsoid([p.x,ground(p.x,p.s)+p.h,-p.s],[size,.045+size*.55,size*.90],col.dust,0,rockMesh,3+frac*(p.power>1.5?.75:.48))}
 gl.useProgram(objectProg);gl.uniformMatrix4fv(ou.vp,false,vp);gl.uniform3fv(ou.eye,eye);gl.bindBuffer(gl.ARRAY_BUFFER,ob);gl.bufferData(gl.ARRAY_BUFFER,batch.subarray(0,bi),gl.DYNAMIC_DRAW);
 for(let i=0;i<4;i++){gl.enableVertexAttribArray(og[i]);gl.vertexAttribPointer(og[i],i===3?1:3,gl.FLOAT,false,40,i===3?36:i*12)}
 gl.drawArrays(gl.TRIANGLES,0,bi/10);for(let a of og)gl.disableVertexAttribArray(a);
}
function loop(now){let raw=Math.max(0,(now-clock)/1000),dt=Math.min(.18,raw);clock=now;if(raw>.05)slowFrames++;else slowFrames=Math.max(0,slowFrames-1);if(slowFrames>22&&quality>.57){quality*=.84;slowFrames=0;resize()}time+=dt;let remain=dt;while(remain>0){let step=Math.min(.035,remain);simulate(step);remain-=step}onlineRace.tick(mode==='run'&&!document.hidden,travel,{stage:stageNumber,d:travel,x:px,y:jump,v:speed,tilt:lean,fall:wipeoutTime>0?wipeoutDir:0});hud();if(noticeUntil&&time>noticeUntil){$('notify').style.opacity=0;noticeUntil=0}$('flash').style.opacity=flash;draw(dt);requestAnimationFrame(loop)}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();pause();$('error').hidden=false;$('error').querySelector('p').textContent='The graphics context was interrupted. Reload this page to continue.'});
const onlineRace=sprint(document.querySelector('.region'),message);
setup();requestAnimationFrame(loop);
