/* Textured 3D relief: original generated art, depth mesh, animated camera,
   pointer parallax and projected, project-specific light geometry. */
(() => {
  'use strict';
  const files = ['scaleflow','cipherlink','attendai','cardioai'];
  const palette = ['#8f91ff','#b98aff','#55d9ff','#ef9bff'];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const cards = [...document.querySelectorAll('.project-card')];
  const COLS = 12, ROWS = 9, TAU = Math.PI*2;
  const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
  const states = [];
  let raf = 0, last = 0;
  function paused(){return reduced.matches || document.body.classList.contains('motion-paused');}
  function visible(s){return s.ready && s.visible && !s.card.hidden;}
  function sampleDepth(image, index) {
    const small = document.createElement('canvas'); small.width=48;small.height=32;
    const ctx=small.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(image,0,0,48,32);
    const pixels=ctx.getImageData(0,0,48,32).data;
    return (u,v) => {
      const x=clamp(Math.round(u*47),1,46),y=clamp(Math.round(v*31),1,30);
      let lum=0;
      for(let j=-1;j<=1;j++) for(let i=-1;i<=1;i++){
        const k=((y+j)*48+x+i)*4;
        lum+=(pixels[k]*.2126+pixels[k+1]*.7152+pixels[k+2]*.0722)/255/9;
      }
      const center=Math.exp(-((u-.5)**2/(index===0?.10:.055)+(v-.46)**2/.18));
      const base=index===0?.26*Math.exp(-((v-.75)**2)/.08):.06;
      return clamp(.08+center*.57+lum*.26+base,0,1);
    };
  }
  function resize(s){
    const w=s.art.clientWidth,h=s.art.clientHeight;if(!w||!h)return false;
    const ratio=Math.min(devicePixelRatio||1,1.35,1050/w);
    if(w===s.w && h===s.h && ratio===s.ratio)return true;
    s.w=w;s.h=h;s.ratio=ratio;
    s.canvas.width=Math.max(1,Math.round(w*ratio));s.canvas.height=Math.max(1,Math.round(h*ratio));
    const im=s.image,iw=im.naturalWidth,ih=im.naturalHeight;
    const sw=Math.min(iw,ih*w/h),sh=Math.min(ih,iw*h/w);
    s.crop={x:(iw-sw)/2,y:(ih-sh)/2,w:sw,h:sh};
    const v=[];
    for(let j=0;j<=ROWS;j++)for(let i=0;i<=COLS;i++){
      const u=i/COLS,q=j/ROWS;
      const sx=s.crop.x+u*sw,sy=s.crop.y+q*sh;
      v.push({u,q,sx,sy,z:s.depth(sx/iw,sy/ih)});
    }
    s.vertices=v;
    return true;
  }
  // Affine texture mapping on a projected triangle. Slightly overlapping
  // clip edges remove antialias seams between adjacent triangles.
  function triangle(ctx,img,p0,p1,p2){
    const x0=p0.sx,y0=p0.sy,x1=p1.sx,y1=p1.sy,x2=p2.sx,y2=p2.sy;
    const den=x0*(y1-y2)+x1*(y2-y0)+x2*(y0-y1);
    const ax=(p0.x*(y1-y2)+p1.x*(y2-y0)+p2.x*(y0-y1))/den;
    const bx=(p0.y*(y1-y2)+p1.y*(y2-y0)+p2.y*(y0-y1))/den;
    const cx=(p0.x*(x2-x1)+p1.x*(x0-x2)+p2.x*(x1-x0))/den;
    const dx=(p0.y*(x2-x1)+p1.y*(x0-x2)+p2.y*(x1-x0))/den;
    const ex=p0.x-ax*x0-cx*y0,fx=p0.y-bx*x0-dx*y0;
    const mx=(p0.x+p1.x+p2.x)/3,my=(p0.y+p1.y+p2.y)/3;
    ctx.save();ctx.beginPath();
    [p0,p1,p2].forEach((p,i)=>{
      const d=Math.hypot(p.x-mx,p.y-my)||1;
      const x=p.x+(p.x-mx)*.85/d,y=p.y+(p.y-my)*.85/d;
      i?ctx.lineTo(x,y):ctx.moveTo(x,y);
    });
    ctx.closePath();ctx.clip();ctx.transform(ax,bx,cx,dx,ex,fx);
    const l=Math.max(0,Math.floor(Math.min(x0,x1,x2)-2)),top=Math.max(0,Math.floor(Math.min(y0,y1,y2)-2));
    const r=Math.min(img.naturalWidth,Math.ceil(Math.max(x0,x1,x2)+2)),b=Math.min(img.naturalHeight,Math.ceil(Math.max(y0,y1,y2)+2));
    ctx.drawImage(img,l,top,r-l,b-top,l,top,r-l,b-top);ctx.restore();
  }
  function line(ctx,points,color,width=1,alpha=.7,glow=5) {
    if(points.length<2)return;
    ctx.save();ctx.strokeStyle=color;ctx.globalAlpha=alpha;ctx.lineWidth=width;ctx.lineCap='round';ctx.lineJoin='round';
    ctx.shadowColor=color;ctx.shadowBlur=glow;
    ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke();ctx.restore();
  }
  function dot(ctx,p,color,r=2,alpha=.85) {
    ctx.save();ctx.globalAlpha=alpha;ctx.fillStyle=color;ctx.shadowColor=color;ctx.shadowBlur=10;
    ctx.beginPath();ctx.arc(p.x,p.y,r,0,TAU);ctx.fill();ctx.restore();
  }
  function orbit(project,rx,ry,z,start,arc,tilt=0) {
    return Array.from({length:45},(_,i)=>{
      const a=start+arc*i/44,x=Math.cos(a)*rx,y=Math.sin(a)*ry;
      return project(x,y*Math.cos(tilt),z+y*Math.sin(tilt));
    });
  }
  function effects(s,t,project) {
    const {ctx,w,h,index}=s,m=Math.min(w,h),color=palette[index];
    if(index===0){
      // Moving data along perspective network routes.
      const routes=[[-.48,.30,.29,.02],[-.43,-.19,.15,.26],[.45,.29,-.27,.06],[.35,-.37,-.11,.18],[-.08,.42,.18,-.13]];
      routes.forEach((r,i)=>{
        const path=q=>project(r[0]*w+(r[2]-r[0])*w*q,r[1]*h+(r[3]-r[1])*h*q+Math.sin(q*Math.PI)*m*.10,m*(.04+Math.sin(q*Math.PI)*.08));
        const phase=(t*.22+i*.23)%1;
        line(ctx,Array.from({length:25},(_,k)=>path(k/24)),color,.8,.27,2);
        line(ctx,Array.from({length:13},(_,k)=>path(clamp(phase-.17+k*.17/12,0,1))), '#a7ccff',2,.8,10);
        dot(ctx,path(phase),'#c8e8ff',2.5,.9);
      });
    }else if(index===1){
      // Interlocking, articulated rings surrounding the vault.
      const r=m*.27;
      const a=t*.45;
      line(ctx,orbit(project,r,r,m*.15,a,Math.PI*.77,.13),'#af8cff',1.6,.8,9);
      line(ctx,orbit(project,r*1.24,r*1.24,m*.1,-a*.72,Math.PI*.48,-.22),'#61baff',1.1,.65,8);
      line(ctx,orbit(project,r*1.24,r*1.24,m*.1,-a*.72+Math.PI,Math.PI*.35,-.22),'#b697ff',1.3,.6,8);
      [a,a+Math.PI].forEach(theta=>dot(ctx,project(Math.cos(theta)*r,Math.sin(theta)*r,m*.15),'#c7baff',2.4,.95));
    }else if(index===2){
      // Volumetric scanning slice and moving face landmark tracking.
      const y=Math.sin(t*.75)*m*.23-m*.035;
      const rx=m*.29;
      const sweep=Array.from({length:35},(_,k)=>{const x=-rx+rx*2*k/34;return project(x,y,m*(.12+.09*Math.cos(x/rx*Math.PI/2)));});
      line(ctx,sweep,'#7ee9ff',1.9,.9,12);
      line(ctx,orbit(project,m*.27,m*.045,m*.11,t*.65,TAU,1.1),'#5ebeff',.8,.4,4);
      [[-.11,-.10],[.11,-.10],[0,-.01],[-.07,.12],[.07,.12],[0,.21]].forEach(([x,v],i)=>dot(ctx,project(x*m,v*m,m*.23),'#9ce7ff',1.55,.35+.5*(.5+.5*Math.sin(t*2+i*.6))));
      const a=project(-m*.31,-m*.30,m*.08),b=project(m*.31,m*.28,m*.08);
      for(const [p,sx,sy] of [[a,1,1],[b,-1,-1]])line(ctx,[{x:p.x+sx*15,y:p.y},{x:p.x,y:p.y},{x:p.x,y:p.y+sy*15}],'#9ce7ff',1.2,.64,4);
    }else{
      // ECG travelling through the foreground; heartbeat drives the orbit.
      const beat=t*1.45%1, pulse=Math.exp(-((beat-.14)**2)/.006);
      const trace=x=>{const q=((x+.5)*2.0-t*.66)%1;const p=(q+1)%1;return .018*Math.sin(p*TAU)+.19*Math.exp(-((p-.42)**2)/.001)-.075*Math.exp(-((p-.49)**2)/.0015)+.042*Math.exp(-((p-.61)**2)/.007);};
      line(ctx,Array.from({length:101},(_,k)=>{const x=-.52+k*1.04/100;return project(x*w,(.17-trace(x))*h,m*.16)}),'#ea9cff',1.4,.75,10);
      line(ctx,orbit(project,m*(.37+.018*pulse),m*.105,m*.14,t*.38,Math.PI*1.18,Math.PI*.30),'#ae9bff',1.25,.6,8);
      line(ctx,orbit(project,m*.33,m*.075,m*.17,-t*.52,Math.PI*.65,-.52),'#7bbdff',1,.55,7);
    }
    // Small fixed-depth particles drift around the subject and respond to camera movement.
    for(let i=0;i<12;i++){
      const a=i*2.399+t*(.10+i%3*.03),r=.29+(i%4)*.055;
      const p=project(Math.cos(a)*w*r,Math.sin(a)*h*r,m*(.13+.025*(i%5)));
      dot(ctx,p,color,1+(i%3)*.37,.16+.48*(.5+.5*Math.sin(t*1.7+i)));
    }
  }
  function draw(s,now,still=false){
    if(!resize(s))return;
    const {ctx,w,h,ratio,image,crop}=s,m=Math.min(w,h),t=still?0:(now-s.start)/1000;
    s.px+=(s.tx-s.px)*.09;s.py+=(s.ty-s.py)*.09;
    const yaw=still?0:Math.sin(t*.55)*.105+s.px*.13;
    const pitch=still?0:Math.cos(t*.48)*.075+s.py*.10;
    const cy=Math.cos(yaw),sy=Math.sin(yaw),cx=Math.cos(pitch),sx=Math.sin(pitch);
    const focus=Math.max(w,h)*1.55, zoom=1.10+(still?0:.018*Math.sin(t*.65));
    function project(x,y,z){
      const xx=x*cy+z*sy,zz=z*cy-x*sy,yy=y*cx-zz*sx,Z=y*sx+zz*cx,k=focus/(focus-Z);
      return {x:w/2+xx*k,y:h/2+yy*k};
    }
    ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
    ctx.drawImage(image,crop.x,crop.y,crop.w,crop.h,0,0,w,h);
    const p=s.vertices.map(v=>({...v,...project((v.u-.5)*w*zoom,(v.q-.5)*h*zoom,m*(.018+.16*v.z))}));
    for(let j=0;j<ROWS;j++)for(let i=0;i<COLS;i++){
      const a=j*(COLS+1)+i,b=a+1,c=a+COLS+1,d=c+1;
      triangle(ctx,image,p[a],p[b],p[c]);triangle(ctx,image,p[b],p[d],p[c]);
    }
    effects(s,t,project);
    if(!s.art.classList.contains('depth-ready'))s.art.classList.add('depth-ready');
  }
  function frame(t){
    raf=0;if(document.hidden||paused())return;
    const active=states.filter(visible);
    if(!active.length)return;
    if(t-last>=1000/30){last=t;for(const s of active)draw(s,t);}
    raf=requestAnimationFrame(frame);
  }
  function schedule(){
    if(document.hidden)return;
    if(paused()){if(raf)cancelAnimationFrame(raf);raf=0;for(const s of states.filter(visible))draw(s,0,true);return;}
    if(!raf&&states.some(visible))raf=requestAnimationFrame(frame);
  }
  const observer=new IntersectionObserver(entries=>{for(const entry of entries){const s=states.find(v=>v.art===entry.target);if(s){s.visible=entry.isIntersecting;if(s.visible)schedule();}}},{threshold:0});
  const sizeObserver=new ResizeObserver(entries=>{for(const e of entries){const s=states.find(v=>v.art===e.target);if(s?.ready&&visible(s)){draw(s,performance.now(),paused());schedule();}}});
  cards.forEach((card,index)=>{
    const art=card.querySelector('.art'),canvas=document.createElement('canvas');canvas.className='project-depth-canvas';canvas.setAttribute('aria-hidden','true');
    const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)return;
    art.appendChild(canvas);
    const image=new Image();
    const s={card,art,canvas,ctx,image,index,ready:false,visible:false,px:0,py:0,tx:0,ty:0,start:performance.now()};
    states.push(s);observer.observe(art);sizeObserver.observe(art);
    art.addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;const r=art.getBoundingClientRect();s.tx=clamp((e.clientX-r.left)/r.width*2-1,-1,1);s.ty=clamp((e.clientY-r.top)/r.height*2-1,-1,1);});
    art.addEventListener('pointerleave',()=>{s.tx=0;s.ty=0;});
    image.onload=()=>{try{s.depth=sampleDepth(image,index);s.ready=true;if(visible(s))draw(s,performance.now(),paused());schedule();}catch(err){canvas.remove();s.ready=false;console.warn('Artwork depth unavailable; using static art.',err);}};
    image.src='assets/'+files[index]+'.webp';
    new MutationObserver(()=>{if(!card.hidden){s.start=performance.now();schedule();}}).observe(card,{attributes:true,attributeFilter:['hidden']});
  });
  reduced.addEventListener('change',schedule);
  document.addEventListener('visibilitychange',schedule);
})();
