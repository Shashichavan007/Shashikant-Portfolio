/* Interactive research illustrations. All computations and drawing stay local. */
(function(root){
 'use strict';
 function simulateBB84(count,intercept=false,noise=0,rng=Math.random){
   const bit=()=>rng()<.5?0:1, rows=[];
   for(let i=0;i<count;i++){
     const aliceBit=bit(),aliceBasis=bit(),bobBasis=bit();let transmittedBit=aliceBit,transmittedBasis=aliceBasis,eveBasis=null;
     if(intercept){eveBasis=bit();transmittedBit=eveBasis===aliceBasis?aliceBit:bit();transmittedBasis=eveBasis;}
     let bobBit=bobBasis===transmittedBasis?transmittedBit:bit();if(rng()<noise)bobBit^=1;
     const kept=aliceBasis===bobBasis,error=kept&&aliceBit!==bobBit;
     rows.push({aliceBit,aliceBasis,bobBasis,bobBit,eveBasis,kept,error});
   }
   return rows;
 }
 function summarize(rows){const sifted=rows.filter(r=>r.kept),errors=sifted.filter(r=>r.error).length;return {sifted:sifted.length,errors,qber:sifted.length?100*errors/sifted.length:null};}
 if(typeof module!=='undefined'&&module.exports){module.exports={simulateBB84,summarize};return;}
 const doc=root.document,section=doc?.getElementById('research-lab');if(!section)return;
 const $=id=>doc.getElementById(id),reduced=matchMedia('(prefers-reduced-motion: reduce)'),tabs=[...section.querySelectorAll('[data-ob-tab]')];
 let active='quantum';
 function chooseTab(next){active=next;tabs.forEach(t=>{const on=t.dataset.obTab===active;t.classList.toggle('active',on);t.setAttribute('aria-selected',String(on));t.tabIndex=on?0:-1;});
   $('ob-quantum').hidden=active!=='quantum';$('ob-ink').hidden=active!=='ink';
   if(active==='quantum'){resizeQuantum();schedule();}else{if(qRaf){cancelAnimationFrame(qRaf);qRaf=0;}qPrev=0;resizeInk();}
 }
 tabs.forEach((t,i)=>{t.addEventListener('click',()=>chooseTab(t.dataset.obTab));t.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const j=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;chooseTab(tabs[j].dataset.obTab);tabs[j].focus();}});});
 // BB84: a classical stochastic illustration of basis matching and disturbance.
 const qCanvas=$('q-canvas'),qctx=qCanvas.getContext('2d'),qViz=$('q-viz'),count=$('q-count'),noise=$('q-noise'),intercept=$('q-intercept'),qRun=$('q-run'),qGrid=$('q-bit-grid');
 let qRows=[],qShown=0,qRunning=false,qElapsed=0,qPrev=0,qRaf=0,qVisible=false,qW=0,qH=0,qDpr=1,qPointer=0,qTilt=0;
 function status(text,alert=false){const el=$('q-result');el.textContent=text;el.classList.toggle('alert',alert);}
 function renderBits(n){
   qGrid.replaceChildren();const recent=qRows.slice(Math.max(0,n-32),n);
   const limit=recent.length||24;for(let i=0;i<limit;i++){
     const r=recent[i],cell=doc.createElement('span');cell.className='q-bit-cell';
     if(r){cell.classList.add(r.error?'error':r.kept?'kept':'discard');cell.textContent=r.kept?String(r.bobBit):'·';cell.title='Alice '+(r.aliceBasis?'diagonal':'rectilinear')+' / Bob '+(r.bobBasis?'diagonal':'rectilinear')+(r.kept?(r.error?' · bit error':' · matched bit'):' · basis discarded');}
     else cell.textContent='·';qGrid.append(cell);
   }
 }
 function renderMetrics(n){
   qShown=n;const s=summarize(qRows.slice(0,n));$('q-sifted').textContent=n?s.sifted:'—';$('q-errors').textContent=n?s.errors:'—';$('q-qber').textContent=n&&s.qber!=null?s.qber.toFixed(1)+'%':'—';$('q-progress-label').textContent=qRows.length?n+' / '+qRows.length+' photons':'Ready';renderBits(n);
 }
 function setChannel(){qViz.classList.toggle('intercepting',intercept.checked);$('q-eve-label').textContent=intercept.checked?'Intercepting':'Not intercepting';$('q-channel-label').textContent=intercept.checked?'INTERCEPT–RESEND':Number(noise.value)>0?'NOISY CHANNEL':'IDEAL CHANNEL';}
 function invalidate(){qRunning=false;qRows=[];qShown=0;qElapsed=0;qPrev=0;qRun.disabled=false;qRun.textContent='Run quantum exchange';renderMetrics(0);status('Run an exchange to inspect the results.');setChannel();if(reduced.matches)drawQuantum(0);}
 count.addEventListener('input',()=>{$('q-count-label').textContent=count.value;invalidate();});
 noise.addEventListener('input',()=>{$('q-noise-label').textContent=noise.value+'%';invalidate();});
 intercept.addEventListener('change',invalidate);
 function finish(){qRunning=false;renderMetrics(qRows.length);qRun.disabled=false;qRun.textContent='Run again';const s=summarize(qRows);
   if(!s.sifted)status('No matching measurement bases this run. Try another exchange.');
   else if(s.errors)status(s.errors+' disagreement'+(s.errors!==1?'s':'')+' among '+s.sifted+' sifted bits. Disturbance can come from noise or interception; this is not a security verdict.',true);
   else status('No errors observed among '+s.sifted+' sifted bits in this run. This alone does not establish a secure key.');
 }
 qRun.addEventListener('click',()=>{setChannel();qRows=simulateBB84(Number(count.value),intercept.checked,Number(noise.value)/100);qShown=0;qElapsed=0;qPrev=0;qRunning=true;qRun.disabled=true;qRun.textContent='Transmitting photons…';renderMetrics(0);status('Photon measurements and basis comparison in progress.');
   if(reduced.matches){finish();drawQuantum(0);}else schedule();
 });
 function resizeQuantum(){if(active!=='quantum')return;const w=qViz.clientWidth,h=qViz.clientHeight;if(!w||!h)return;qW=w;qH=h;qDpr=Math.min(root.devicePixelRatio||1,1.6);qCanvas.width=Math.round(w*qDpr);qCanvas.height=Math.round(h*qDpr);drawQuantum(performance.now());}
 function qLine(points,color,width=1,glow=0){qctx.save();qctx.strokeStyle=color;qctx.lineWidth=width;if(glow){qctx.shadowColor=color;qctx.shadowBlur=glow;}qctx.beginPath();points.forEach((p,i)=>i?qctx.lineTo(p.x,p.y):qctx.moveTo(p.x,p.y));qctx.stroke();qctx.restore();}
 function qDot(x,y,r,color,glow=8){qctx.save();qctx.fillStyle=color;qctx.shadowColor=color;qctx.shadowBlur=glow;qctx.beginPath();qctx.arc(x,y,r,0,Math.PI*2);qctx.fill();qctx.restore();}
 function drawQuantum(now){
   if(!qctx||!qW||!qH)return;const w=qW,h=qH,t=reduced.matches?0:now/1000,cy=h*.32,dim=Math.min(w,h),radius=Math.min(w*.105,h*.115);
   qTilt+=(qPointer-qTilt)*.055;qctx.setTransform(qDpr,0,0,qDpr,0,0);qctx.clearRect(0,0,w,h);
   const glow=qctx.createRadialGradient(w*.5,cy,0,w*.5,cy,w*.65);glow.addColorStop(0,'#5f5baf31');glow.addColorStop(1,'#080b1b00');qctx.fillStyle=glow;qctx.fillRect(0,0,w,h);
   for(let i=0;i<27;i++){const x=(i*71.13)%w,y=22+(i*43.21)%(h*.51);qDot(x,y,.7+(i%3)*.3,'rgba(159,181,255,'+(.15+.3*(.5+.5*Math.sin(t+i)))+')',4);}
   const positions=[w/6,w/2,w*5/6],colors=['#91dfff',intercept.checked?'#ffae93':'#a79bcd48','#c4a4ff'];
   const wave=(p,offset=0)=>({x:positions[0]+(positions[2]-positions[0])*p,y:cy+Math.sin(p*Math.PI*7-t*1.8+offset)*radius*.28*Math.sin(p*Math.PI)});
   qLine(Array.from({length:100},(_,i)=>wave(i/99)),intercept.checked?'#ffad9377':'#8bebff99',1.5,13);
   qLine(Array.from({length:100},(_,i)=>wave(i/99,Math.PI)),'#b99bff60',1.2,8);
   // Data pulses move along the optical path; their axis represents a simulated polarization basis.
   for(let i=0;i<5;i++){
     const p=(t*(qRunning?.30:.12)+i*.218)%1;if(reduced.matches&&i>1)continue;
     const pt=wave(p),r=qRows.length?qRows[Math.min(qRows.length-1,Math.max(0,qShown+i-2))]:null,a=r?(r.aliceBasis?Math.PI/4:0)+(r.aliceBit?Math.PI/2:0):i*Math.PI/4;
     const color=intercept.checked&&p>.48?'#ffb69d':'#b6efff';
     qDot(pt.x,pt.y,3.1,color,15);qLine([{x:pt.x-Math.cos(a)*7,y:pt.y-Math.sin(a)*7},{x:pt.x+Math.cos(a)*7,y:pt.y+Math.sin(a)*7}],color,1.5,10);
   }
   positions.forEach((x,index)=>{
     const c=colors[index],r=radius*(index===1?.82:1),angle=t*.32+index*.82;
     const grad=qctx.createRadialGradient(x,cy,0,x,cy,r*1.4);grad.addColorStop(0,index===1&&!intercept.checked?'#27253d36':'#a69cff20');grad.addColorStop(1,'#10102200');qctx.fillStyle=grad;qctx.beginPath();qctx.arc(x,cy,r*1.4,0,Math.PI*2);qctx.fill();
     function project(a,b,z){const yaw=.34+qTilt*.18,xx=a*Math.cos(yaw)+z*Math.sin(yaw),zz=z*Math.cos(yaw)-a*Math.sin(yaw),scale=dim*1.9/(dim*1.9-zz);return {x:x+xx*scale,y:cy+b*scale};}
     for(let j=0;j<3;j++){const tilt=[.42,1.01,1.43][j],rot=angle+j*Math.PI/3,ring=a=>{const xx=Math.cos(a)*r,yy=Math.sin(a)*r*Math.cos(tilt),z=Math.sin(a)*r*Math.sin(tilt);return project(xx*Math.cos(rot)-yy*Math.sin(rot),xx*Math.sin(rot)+yy*Math.cos(rot),z);};
       qLine(Array.from({length:73},(_,k)=>ring(k*Math.PI*2/72)),c,j===0?1.6:.9,index===1&&!intercept.checked?0:10);
       const p=ring(t*.55+j*1.8);if(index!==1||intercept.checked)qDot(p.x,p.y,2.1,c,12);
     }
     const axis=angle*.27; qLine([{x:x-Math.cos(axis)*r*.49,y:cy-Math.sin(axis)*r*.49},{x:x+Math.cos(axis)*r*.49,y:cy+Math.sin(axis)*r*.49}],c,2,10);qDot(x,cy,3.5,c,12);
   });
 }
 function schedule(){if(!qRaf&&qVisible&&active==='quantum'&&!doc.hidden&&!reduced.matches)qRaf=requestAnimationFrame(qFrame);}
 function qFrame(now){qRaf=0;if(!qVisible||doc.hidden||active!=='quantum'){qPrev=0;return;}
   if(qRunning){if(qPrev)qElapsed+=Math.min(85,now-qPrev);qPrev=now;const n=Math.min(qRows.length,Math.floor(qElapsed/4300*qRows.length));if(n!==qShown)renderMetrics(n);if(n===qRows.length)finish();}
   drawQuantum(now);schedule();
 }
 new ResizeObserver(resizeQuantum).observe(qViz);new IntersectionObserver(e=>{qVisible=e[0].isIntersecting;qPrev=0;if(qVisible){resizeQuantum();schedule();}else if(qRaf){cancelAnimationFrame(qRaf);qRaf=0;}},{threshold:0}).observe(qViz);
 qViz.addEventListener('pointermove',e=>{if(e.pointerType!=='touch'){const r=qViz.getBoundingClientRect();qPointer=(e.clientX-r.left)/r.width*2-1;}});
 qViz.addEventListener('pointerleave',()=>qPointer=0);
 doc.addEventListener('visibilitychange',()=>{qPrev=0;if(doc.hidden&&qRaf){cancelAnimationFrame(qRaf);qRaf=0;}else schedule();});
 reduced.addEventListener('change',()=>{if(reduced.matches){if(qRaf)cancelAnimationFrame(qRaf);qRaf=0;if(qRunning)finish();drawQuantum(0);}else schedule();});
 // Digital ink: normalized pointer positions, time stamps and replay, no handwriting recognition.
 const pad=$('ink-pad'),inkCanvas=$('ink-canvas'),ictx=inkCanvas.getContext('2d'),inkButtons=[...section.querySelectorAll('[data-ink-color]')];
 let inkColor='#a8e9ff',strokes=[],current=null,inkW=0,inkH=0,inkDpr=1,replayRaf=0,replaying=false,strokeStart=0;
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 function updateInk(){
   const points=strokes.reduce((sum,s)=>sum+s.points.length,0);$('ink-strokes').textContent=strokes.length;$('ink-points').textContent=points;
   $('ink-undo').disabled=!strokes.length||replaying;$('ink-clear').disabled=!strokes.length||replaying;$('ink-replay').disabled=!strokes.length||replaying;pad.classList.toggle('empty',!strokes.length);
   const last=strokes[strokes.length-1],p=last?.points?.at(-1);
   $('ink-data').textContent=p?'x: '+p.x.toFixed(3)+'  y: '+p.y.toFixed(3)+'\nt: '+Math.round(p.t)+' ms\nstroke: '+strokes.length+'  points: '+points:'Draw to capture coordinates.';
 }
 function paint(visibleTime=Infinity){
   if(!ictx||!inkW||!inkH)return;ictx.setTransform(inkDpr,0,0,inkDpr,0,0);ictx.clearRect(0,0,inkW,inkH);
   let offset=0;
   for(const s of strokes){
     const points=s.points.filter(p=>offset+p.t<=visibleTime);if(points.length){
       ictx.save();ictx.strokeStyle=s.color;ictx.fillStyle=s.color;ictx.shadowColor=s.color;ictx.shadowBlur=13;ictx.lineWidth=2.8;ictx.lineJoin='round';ictx.lineCap='round';
       const first=points[0];if(points.length===1){ictx.beginPath();ictx.arc(first.x*inkW,first.y*inkH,1.5,0,Math.PI*2);ictx.fill();}
       else{ictx.beginPath();ictx.moveTo(first.x*inkW,first.y*inkH);for(let i=1;i<points.length;i++){const p=points[i];ictx.lineTo(p.x*inkW,p.y*inkH);}ictx.stroke();}
       ictx.restore();
     }
     offset+=(s.points.at(-1)?.t||0)+100;
   }
 }
 function resizeInk(){if(active!=='ink')return;const w=pad.clientWidth,h=pad.clientHeight;if(!w||!h)return;inkW=w;inkH=h;inkDpr=Math.min(root.devicePixelRatio||1,1.8);inkCanvas.width=Math.round(w*inkDpr);inkCanvas.height=Math.round(h*inkDpr);paint();}
 function cancelReplay(){if(replayRaf)cancelAnimationFrame(replayRaf);replayRaf=0;replaying=false;}
 function sample(){
   cancelReplay();const curves=[[[.43,.21],[.37,.17],[.27,.18],[.20,.24],[.21,.32],[.30,.38],[.40,.43],[.45,.51],[.43,.61],[.35,.66],[.25,.68],[.19,.64]],[[.77,.23],[.70,.18],[.61,.18],[.55,.24],[.50,.35],[.49,.47],[.52,.59],[.60,.67],[.70,.68],[.79,.62]]];
   strokes=curves.map((curve,i)=>({color:i?'#c3a1ff':'#a8e9ff',points:curve.flatMap((p,k)=>{if(k===curve.length-1)return [{x:p[0],y:p[1],t:k*85}];const n=curve[k+1];return Array.from({length:8},(_,j)=>({x:p[0]+(n[0]-p[0])*j/8,y:p[1]+(n[1]-p[1])*j/8,t:k*85+j*85/8}));})}));
   $('ink-status').textContent='Sample loaded';paint();updateInk();
 }
 function capture(e){const r=inkCanvas.getBoundingClientRect();return {x:clamp((e.clientX-r.left)/r.width,0,1),y:clamp((e.clientY-r.top)/r.height,0,1),t:performance.now()-strokeStart};}
 inkCanvas.addEventListener('pointerdown',e=>{if(replaying||e.button!==0||current)return;if(strokes.length>=150){$('ink-status').textContent='Stroke limit reached · clear pad';return;}e.preventDefault();inkCanvas.setPointerCapture(e.pointerId);strokeStart=performance.now();current={color:inkColor,points:[capture(e)]};strokes.push(current);$('ink-status').textContent='Capturing stroke';paint();updateInk();});
 inkCanvas.addEventListener('pointermove',e=>{if(!current||!inkCanvas.hasPointerCapture(e.pointerId))return;if(current.points.length<4000)current.points.push(capture(e));paint();updateInk();});
 function endStroke(){if(!current)return;current=null;$('ink-status').textContent='Stroke captured';updateInk();}
 ['pointerup','pointercancel','lostpointercapture'].forEach(event=>inkCanvas.addEventListener(event,endStroke));
 inkButtons.forEach(b=>b.addEventListener('click',()=>{inkColor=b.dataset.inkColor;inkButtons.forEach(x=>{const on=x===b;x.classList.toggle('active',on);x.setAttribute('aria-pressed',String(on));});}));
 $('ink-sample').addEventListener('click',sample);
 $('ink-clear').addEventListener('click',()=>{cancelReplay();strokes=[];current=null;$('ink-status').textContent='Pad cleared';paint();updateInk();});
 $('ink-undo').addEventListener('click',()=>{strokes.pop();$('ink-status').textContent='Last stroke removed';paint();updateInk();});
 $('ink-replay').addEventListener('click',()=>{
   if(!strokes.length)return;if(reduced.matches){paint();$('ink-status').textContent='Replay complete';return;}
   cancelReplay();replaying=true;updateInk();$('ink-status').textContent='Replaying strokes';
   const duration=strokes.reduce((n,s)=>n+(s.points.at(-1)?.t||0)+100,0),start=performance.now(),speed=Math.max(1,duration/9000);
   function frame(now){const t=(now-start)*speed;paint(t);if(t<duration){replayRaf=requestAnimationFrame(frame);}else{cancelReplay();paint();updateInk();$('ink-status').textContent='Replay complete';}}
   replayRaf=requestAnimationFrame(frame);
 });
 new ResizeObserver(resizeInk).observe(pad);sample();invalidate();resizeQuantum();
})(typeof globalThis!=='undefined'?globalThis:this);
