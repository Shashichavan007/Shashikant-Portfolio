'use strict';
(() => {
const canvas=document.querySelector('#orb'), scene=document.querySelector('#scene'), softwareCanvas=document.querySelector('#orb-software');
const motionStopped=()=>document.body.classList.contains('motion-paused');
let gl, program, live=false, active=true, frame=0, last=0, seconds=0, mx=0,my=0, smoothX=0,smoothY=0, meshes={};
const TAU=Math.PI*2;
const vs=`
attribute vec3 aPosition; attribute vec3 aNormal;attribute vec2 aUV;
uniform mat4 uModel,uViewProjection;
varying vec3 vPosition,vNormal;varying vec2 vUV;
void main(){vec4 p=uModel*vec4(aPosition,1.0);vPosition=p.xyz;vNormal=normalize(mat3(uModel)*aNormal);vUV=aUV;gl_Position=uViewProjection*p;}`;
const fs=`
precision mediump float;
varying vec3 vPosition,vNormal;varying vec2 vUV;
uniform vec3 uTint;uniform float uType,uTime;
float line(float x,float width){return 1.0-smoothstep(width,width+.025,abs(sin(x)));}
void main(){
vec3 n=normalize(vNormal), v=normalize(vec3(0.,0.,7.1)-vPosition), r=reflect(-v,n);
vec3 L=normalize(vec3(-.8,.9,1.4)), L2=normalize(vec3(.9,-.15,.5));
float diffuse=max(0.,dot(n,L)), fr=pow(1.0-max(dot(n,v),0.0),3.0);
float panel=fract(floor(vUV.x*18.)*.617+floor(vUV.y*12.)*.337);
float highlight=pow(max(dot(n,normalize(L+v)),0.),78.);
float highlight2=pow(max(dot(n,normalize(L2+v)),0.),40.);
float strip=pow(max(dot(r,normalize(vec3(-.75,.65,1.))),0.),17.);
float side=pow(max(dot(r,normalize(vec3(.9,.05,.6))),0.),10.);
float rim=pow(max(dot(r,normalize(vec3(.1,-.9,-1.))),0.),11.);
vec3 ref=vec3(.08,.09,.17)+vec3(.67,.85,1.)*strip*1.6+vec3(.63,.25,1.)*side*1.7+vec3(.15,.72,1.)*rim*1.5;
vec3 col=uTint*(.25+diffuse*.58)+ref*(.43+fr*.5)+highlight*vec3(.9,.98,1.)+highlight2*vec3(.53,.25,1.);
if(uType<.5){
 float seams=max(line(vUV.x*56.549,.045),line(vUV.y*37.699,.055));
 float microlines=pow(max(0.,sin(vUV.y*330.)*cos(vUV.x*270.)),14.);
 float chip=step(.81,fract(vUV.x*18.))*step(.34,fract(vUV.y*12.))*step(fract(vUV.y*12.),.72);
 col*=.68+panel*.67;col=mix(col,vec3(.055,.045,.12),seams*.86);
 col+=vec3(.13,.56,1.0)*seams*(.3+.7*pow(max(0.,sin(vUV.x*45.+vUV.y*19.-uTime*.6)),3.));
 col+=microlines*vec3(.18,.42,.65)+chip*vec3(.14,.20,.46);
}else if(uType<1.5){
 float plate=line(vUV.x*100.53,.044);
 float brushed=.85+.15*sin(vUV.x*280.+vUV.y*130.);
 col*=brushed;col=mix(col,vec3(.035,.028,.08),plate*.75);
 col+=vec3(.35,.42,.9)*fr*.45;
}else if(uType<2.5){
 float dash=.56+.44*smoothstep(-.4,.1,sin(vUV.x*75.4-uTime*1.1));
 col=uTint*(1.0+diffuse*.55)*dash+vec3(.42,.47,.65)*highlight+uTint*fr*.55;
}else{
 float ring=line(length(vUV-vec2(.5))*34.,.08);col=uTint*(1.1+fr*.4)+ring*.22;
}
col=col/(1.+col*.52);
gl_FragColor=vec4(pow(max(col,vec3(0.)),vec3(.88)),1.);
}`;
const I=()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
function mul(a,b){let o=Array(16).fill(0);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o}
const transforms=(...m)=>m.reduce(mul,I());
function rx(a){let c=Math.cos(a),s=Math.sin(a);return [1,0,0,0,0,c,s,0,0,-s,c,0,0,0,0,1]}
function ry(a){let c=Math.cos(a),s=Math.sin(a);return [c,0,-s,0,0,1,0,0,s,0,c,0,0,0,0,1]}
function rz(a){let c=Math.cos(a),s=Math.sin(a);return [c,s,0,0,-s,c,0,0,0,0,1,0,0,0,0,1]}
const trans=(x,y,z)=>[1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1];
function perspective(aspect){let f=1/Math.tan(Math.PI/7.7),n=.1,far=60;return [f/aspect,0,0,0,0,f,0,0,0,0,(far+n)/(n-far),-1,0,0,(2*far*n)/(n-far),0]}
function surface(nu,nv,sampler){const data=[];for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){let a=sampler(i/nu,j/nv),b=sampler((i+1)/nu,j/nv),c=sampler((i+1)/nu,(j+1)/nv),d=sampler(i/nu,(j+1)/nv);data.push(...a,...b,...c,...a,...c,...d)}return data}
function sphere(rad,nu=72,nv=44){return surface(nu,nv,(u,v)=>{let a=u*TAU,b=v*Math.PI,x=Math.cos(a)*Math.sin(b),y=Math.cos(b),z=Math.sin(a)*Math.sin(b);return [rad*x,rad*y,rad*z,x,y,z,u,v]})}
function torus(rad,tube,nu=100,nv=14,start=0,end=TAU,ratio=1){return surface(nu,nv,(u,v)=>{let a=start+u*(end-start),b=v*TAU,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);return [(rad+tube*cb)*ca,(rad+tube*cb)*sa,tube*sb*ratio,ca*cb,sa*cb,sb,u,v]})}
function combineRings(rad,tube,segments,gap){let data=[];for(let i=0;i<segments;i++)data=data.concat(torus(rad,tube,Math.max(7,Math.ceil(112/segments)),9,i*TAU/segments+gap,(i+1)*TAU/segments-gap,.65));return data}
function mesh(data){let buff=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buff);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);return {buff,count:data.length/8}}
function compile(type,src){let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
let loc={},vp;
function drawMesh(m,model,tint,type){gl.bindBuffer(gl.ARRAY_BUFFER,m.buff);gl.vertexAttribPointer(loc.aPosition,3,gl.FLOAT,false,32,0);gl.vertexAttribPointer(loc.aNormal,3,gl.FLOAT,false,32,12);gl.vertexAttribPointer(loc.aUV,2,gl.FLOAT,false,32,24);gl.uniformMatrix4fv(loc.uModel,false,new Float32Array(model));gl.uniform3fv(loc.uTint,tint);gl.uniform1f(loc.uType,type);gl.drawArrays(gl.TRIANGLES,0,m.count)}
function renderScene(){
 if(!gl||gl.isContextLost())return;
 gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 gl.uniformMatrix4fv(loc.uViewProjection,false,new Float32Array(vp));gl.uniform1f(loc.uTime,seconds);
 const group=transforms(ry(smoothX*.34),rx(-smoothY*.27),rz(-.12));
 const hull=transforms(group,ry(seconds*.24),rx(.19));
 drawMesh(meshes.hull,hull,[.19,.16,.29],0);
 drawMesh(meshes.hullBand,transforms(hull,rx(.8),ry(.15)),[.32,.19,.44],1);
 drawMesh(meshes.hullLine,transforms(hull,rx(.8),ry(.15),trans(0,0,.065)),[.23,1.7,2.2],2);
 drawMesh(meshes.hullBand,transforms(hull,ry(1.57),rx(.4)),[.24,.25,.46],1);
 const eye=transforms(group,ry(.28+smoothX*.2),rx(-.15),trans(0,0,.88));
 drawMesh(meshes.lensOuter,eye,[.24,.21,.43],1);
 drawMesh(meshes.lensInner,transforms(eye,trans(0,0,.07)),[.25,1.55,2.3],2);
 drawMesh(meshes.lensCore,transforms(eye,trans(0,0,.06)),[.28,.62,1.2],3);
 const rings=[
  {m:transforms(group,rz(-.75+seconds*.11),rx(.84),ry(seconds*.18)),k:'a',color:[.28,.31,.49],light:[.22,1.5,2.1]},
  {m:transforms(group,rz(.83-seconds*.12),rx(1.06),ry(seconds*.13)),k:'b',color:[.36,.20,.52],light:[1.18,.38,2.0]},
  {m:transforms(group,rz(.33+seconds*.035),rx(1.25),ry(-seconds*.08)),k:'c',color:[.3,.32,.54],light:[.42,.95,2.0]}
 ];
 for(let i=0;i<rings.length;i++){let {m,k,color,light}=rings[i];drawMesh(meshes[k+'rail'],m,color,1);drawMesh(meshes[k+'armor'],transforms(m,rz(seconds*(i%2?.08:-.08))),color.map(x=>x*1.23),1);drawMesh(meshes[k+'light'],transforms(m,trans(0,0,.038)),light,2);drawMesh(meshes[k+'edge'],transforms(m,trans(0,0,-.046)),light.map(x=>x*.62),2);
 let radius=[1.23,1.49,1.75][i];
 for(let j=0;j<4;j++){let a=seconds*(.34+i*.11)+j*Math.PI*.5+i;let pos=transforms(m,trans(radius*Math.cos(a),radius*Math.sin(a),.055));drawMesh(meshes.marker,pos,light,3)}
 }
}
function resize(){if(!gl)return;let r=canvas.getBoundingClientRect(),scale=Math.min(devicePixelRatio||1,1.55,1350/Math.max(r.width,1));canvas.width=Math.max(1,Math.floor(r.width*scale));canvas.height=Math.max(1,Math.floor(r.height*scale));gl.viewport(0,0,canvas.width,canvas.height);vp=mul(perspective(canvas.width/canvas.height),trans(0,0,-5.7));renderScene()}
// A live CPU-rendered 3D model keeps the experience interactive when WebGL is unavailable.
let soft=null,sw=0,sh=0,softLast=-1;
const softMeshes={};
const xyz=(m,p)=>[m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12],m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13],m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const norm=a=>{let len=Math.hypot(...a)||1;return a.map(x=>x/len)};
function softMesh(nu,nv,sample){let out=[];for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){let samples=[[i/nu,j/nv],[(i+1)/nu,j/nv],[(i+1)/nu,(j+1)/nv],[i/nu,(j+1)/nv]].map(([u,v])=>sample(u,v));let mid=sample((i+.5)/nu,(j+.5)/nv);out.push({p:samples.map(x=>x.p),mid:mid.p,n:mid.n,i,j,u:(i+.5)/nu,v:(j+.5)/nv})}return out}
function softSphere(r,nu=36,nv=24){return softMesh(nu,nv,(u,v)=>{let a=u*TAU,b=v*Math.PI,n=[Math.cos(a)*Math.sin(b),Math.cos(b),Math.sin(a)*Math.sin(b)];return {p:n.map(x=>x*r),n}})}
function softTorus(r,t,nu=80,nv=7){return softMesh(nu,nv,(u,v)=>{let a=u*TAU,b=v*TAU,c=Math.cos(a),d=Math.sin(a),e=Math.cos(b),f=Math.sin(b);return {p:[(r+t*e)*c,(r+t*e)*d,t*f*.75],n:[c*e,d*e,f]}})}
function initSoft(){if(softMeshes.hull)return;softMeshes.hull=softSphere(.94);softMeshes.band=softTorus(.96,.045,64,7);softMeshes.lens=softTorus(.34,.075,44,8);softMeshes.lensInner=softTorus(.25,.032,40,7);softMeshes.eye=softSphere(.17,24,14);for(let [i,rad,t] of [[0,1.23,.075],[1,1.49,.057],[2,1.75,.041]])softMeshes['ring'+i]=softTorus(rad,t,84,8)}
function sizeSoft(){if(!soft)return;let r=softwareCanvas.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,1.5,1300/Math.max(r.width,1));sw=r.width;sh=r.height;softwareCanvas.width=Math.max(1,Math.floor(sw*d));softwareCanvas.height=Math.max(1,Math.floor(sh*d));soft.setTransform(d,0,0,d,0,0);renderSoft()}
function renderSoft(){
 if(!soft||!sw||!sh)return;
 soft.clearRect(0,0,sw,sh);
 let centerX=sw*.5,centerY=sh*.5, focal=sh*1.16, cam=5.7;
 let proj=p=>[centerX+p[0]*focal/(cam-p[2]),centerY-p[1]*focal/(cam-p[2])];
 let group=transforms(ry(smoothX*.34),rx(-smoothY*.27),rz(-.12));
 let hull=transforms(group,ry(seconds*.24),rx(.19)),faces=[],spec=norm([-.7,.8,1]),side=norm([.8,-.25,.5]);
 function add(mesh,m,tint,type){
  for(let f of mesh){
   let pos=xyz(m,f.mid),n=norm([m[0]*f.n[0]+m[4]*f.n[1]+m[8]*f.n[2],m[1]*f.n[0]+m[5]*f.n[1]+m[9]*f.n[2],m[2]*f.n[0]+m[6]*f.n[1]+m[10]*f.n[2]]);
   let view=norm([-pos[0],-pos[1],cam-pos[2]]),vis=dot(n,view);if(vis<-.035)continue;
   let diffuse=Math.max(0,dot(n,spec)),hi=Math.pow(Math.max(0,dot(n,norm([spec[0]+view[0],spec[1]+view[1],spec[2]+view[2]]))),25),edge=Math.pow(1-Math.max(0,vis),2),purple=Math.max(0,dot(n,side));
   let panel=.7+.32*((f.i*13+f.j*7)%11)/10,metal=.24+.68*diffuse+.44*edge,bright=type===2?(f.i%7===0?.65:1.05):0;
   let red=tint[0]*(metal*panel+bright)+hi*150+purple*23,green=tint[1]*(metal*panel+bright)+hi*160+edge*24,blue=tint[2]*(metal*panel+bright)+hi*190+purple*46+edge*45;
   let rgb=[red,green,blue].map(x=>Math.min(255,Math.max(0,Math.round(x))));
   faces.push({z:pos[2],p:f.p.map(p=>proj(xyz(m,p))),color:'rgb('+rgb.join(',')+')',outline:type===0&&((f.i+f.j)%4===0)?'rgba(99,171,255,.58)':type===1?'rgba(153,174,247,.28)':null});
  }
 }
 const glow=soft.createRadialGradient(centerX,centerY,0,centerX,centerY,sh*.44);glow.addColorStop(0,'rgba(85,59,190,.25)');glow.addColorStop(.5,'rgba(68,48,160,.16)');glow.addColorStop(1,'rgba(30,23,96,0)');soft.fillStyle=glow;soft.fillRect(0,0,sw,sh);
 add(softMeshes.hull,hull,[70,73,132],0);
 add(softMeshes.band,transforms(hull,rx(.8),ry(.15)),[105,133,193],1);
 add(softMeshes.band,transforms(hull,ry(1.57),rx(.4)),[108,87,180],1);
 let eye=transforms(group,ry(.28+smoothX*.2),rx(-.15),trans(0,0,.88));
 add(softMeshes.lens,eye,[122,131,205],1);add(softMeshes.lensInner,transforms(eye,trans(0,0,.065)),[39,192,255],2);add(softMeshes.eye,transforms(eye,trans(0,0,.065)),[48,159,250],2);
 let rings=[transforms(group,rz(-.75+seconds*.11),rx(.84),ry(seconds*.18)),transforms(group,rz(.83-seconds*.12),rx(1.06),ry(seconds*.13)),transforms(group,rz(.33+seconds*.035),rx(1.25),ry(-seconds*.08))];
 rings.forEach((m,i)=>{let colors=[[91,160,224],[137,87,237],[89,145,235]],radius=[1.23,1.49,1.75][i];add(softMeshes['ring'+i],m,colors[i],1);for(let j=0;j<100;j++){let a=j*TAU/100,b=(j+1.08)*TAU/100,point=x=>xyz(m,[radius*Math.cos(x),radius*Math.sin(x),.06]),p=point(a),q=point(b);faces.push({z:(p[2]+q[2])*.5+.025,p:[proj(p),proj(q)],line:true,color:i===1?'#c17dff':'#75d9ff',weight:(j%10===0?2.2:1.0)*Math.max(.6,sh/800)})}});
 faces.sort((a,b)=>a.z-b.z);soft.lineJoin='round';soft.lineCap='round';
 for(let f of faces){soft.beginPath();soft.moveTo(f.p[0][0],f.p[0][1]);for(let i=1;i<f.p.length;i++)soft.lineTo(f.p[i][0],f.p[i][1]);if(f.line){soft.strokeStyle=f.color;soft.lineWidth=f.weight;soft.stroke()}else{soft.closePath();soft.fillStyle=f.color;soft.fill();soft.strokeStyle=f.outline||f.color;soft.lineWidth=f.outline?.65:.7;soft.stroke()}}
 // Bloom at the front aperture, positioned with its 3D transform.
 let ep=xyz(eye,[0,0,.20]),xy=proj(ep),rr=sh*.046;let lensGlow=soft.createRadialGradient(xy[0],xy[1],0,xy[0],xy[1],rr);lensGlow.addColorStop(0,'rgba(198,250,255,.92)');lensGlow.addColorStop(.15,'rgba(99,224,255,.65)');lensGlow.addColorStop(.48,'rgba(56,121,255,.23)');lensGlow.addColorStop(1,'rgba(49,99,255,0)');soft.fillStyle=lensGlow;soft.fillRect(xy[0]-rr,xy[1]-rr,rr*2,rr*2);
}
function fail(){live=false;gl=null;canvas.hidden=true;softwareCanvas.hidden=false;soft=softwareCanvas.getContext('2d');if(soft){initSoft();sizeSoft();addEventListener('resize',sizeSoft,{passive:true})}document.querySelector('#render-label').textContent='LIVE 3D';document.querySelector('#render-mode').textContent='INTERACTIVE MODEL'}
try{
 gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false,powerPreference:'high-performance'});
 if(!gl)throw Error('WebGL unavailable');
 program=gl.createProgram();gl.attachShader(program,compile(gl.VERTEX_SHADER,vs));gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fs));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
 for(let x of ['aPosition','aNormal','aUV']){loc[x]=gl.getAttribLocation(program,x);gl.enableVertexAttribArray(loc[x])}
 for(let x of ['uModel','uViewProjection','uTint','uType','uTime'])loc[x]=gl.getUniformLocation(program,x);
 gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);
 meshes.hull=mesh(sphere(.94));meshes.hullBand=mesh(torus(.95,.035,100,13));meshes.hullLine=mesh(torus(.96,.013,100,8));meshes.lensOuter=mesh(torus(.34,.058,72,14));meshes.lensInner=mesh(torus(.26,.03,72,10));meshes.lensCore=mesh(sphere(.17,36,24));meshes.marker=mesh(sphere(.043,16,12));
 for(let [k,rad,thick] of [['a',1.23,.054],['b',1.49,.042],['c',1.75,.029]]){meshes[k+'rail']=mesh(torus(rad,thick,112,12,0,TAU,.72));meshes[k+'armor']=mesh(combineRings(rad,thick*1.8,12,.035));meshes[k+'light']=mesh(torus(rad+.006,.012,120,7));meshes[k+'edge']=mesh(torus(rad-thick*.9,.009,112,7))}
 live=true;canvas.hidden=false;softwareCanvas.hidden=true;resize();
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail()});
 addEventListener('resize',resize,{passive:true});
}catch(e){console.info('Live 3D software renderer:',e.message);fail()}
addEventListener('pointermove',e=>{if(motionStopped())return;mx=(e.clientX/innerWidth-.5)*2;my=(e.clientY/innerHeight-.5)*2;scene.style.setProperty('--px',mx*15+'px');scene.style.setProperty('--py',my*15+'px')},{passive:true});
if('IntersectionObserver'in window)new IntersectionObserver(entries=>{active=entries[0].isIntersecting;if(active)resume()}).observe(document.querySelector('#home'));
/* Light motes and orbit trails remain available in browsers without WebGL. */
const atm=document.querySelector('#atmosphere'), context=atm.getContext('2d');
let width=0,height=0,points=[];
function sizeAtmosphere(){if(!context)return;let rect=atm.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,1.5);width=rect.width;height=rect.height;atm.width=width*d;atm.height=height*d;context.setTransform(d,0,0,d,0,0);points=Array.from({length:Math.min(150,Math.floor(width/8))},(_,i)=>({x:Math.random(),y:Math.random(),r:.4+Math.random()*1.65,phase:Math.random()*TAU,speed:.12+Math.random()*.44,c:i%4===0?'172,119,255':'130,212,255'}));drawAtmosphere()}
function drawAtmosphere(){if(!context||!width)return;context.clearRect(0,0,width,height);for(let p of points){let x=((p.x+seconds*p.speed*.004)%1)*width,y=(p.y+.018*Math.sin(seconds*p.speed+p.phase))*height;let a=(.26+.38*(.5+.5*Math.sin(p.phase+seconds*.9)))*(x/width*.65+.35);context.fillStyle='rgba('+p.c+','+a+')';context.beginPath();context.arc(x,y,p.r,0,TAU);context.fill();if(p.r>1.55){context.strokeStyle='rgba('+p.c+','+(a*.55)+')';context.beginPath();context.moveTo(x-5,y);context.lineTo(x+5,y);context.moveTo(x,y-5);context.lineTo(x,y+5);context.stroke()}}}
function tick(now){frame=0;if(!active||motionStopped()||document.hidden){last=0;return}if(!last)last=now;let dt=Math.min((now-last)/1000,.07);last=now;seconds+=dt;smoothX+=(mx-smoothX)*.055;smoothY+=(my-smoothY)*.055;if(live)renderScene();else if(soft&&(softLast<0||now-softLast>=32)){softLast=now;renderSoft()}drawAtmosphere();resume()}
function resume(){if(!frame&&active&&!motionStopped()&&!document.hidden)frame=requestAnimationFrame(tick)}
window.resumeGraphics=resume;addEventListener('resize',sizeAtmosphere,{passive:true});document.addEventListener('visibilitychange',()=>{if(!document.hidden)resume()});sizeAtmosphere();resume();
})();
