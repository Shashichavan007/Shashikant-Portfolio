/* Local, privacy-preserving browser demonstrations. No network requests. */
(function(root){
 'use strict';
 async function seal(webcrypto,message){
   const key=await webcrypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
   const iv=webcrypto.getRandomValues(new Uint8Array(12));
   const ciphertext=new Uint8Array(await webcrypto.subtle.encrypt({name:'AES-GCM',iv,tagLength:128},key,new TextEncoder().encode(message)));
   return {key,iv,ciphertext};
 }
 async function open(webcrypto,record){
   const plain=await webcrypto.subtle.decrypt({name:'AES-GCM',iv:record.iv,tagLength:128},record.key,record.ciphertext);
   return new TextDecoder().decode(plain);
 }
 function analyzePixels(rgba,w,h){
   const gray=new Uint8Array(w*h),edge=new Float32Array(w*h);
   for(let i=0;i<gray.length;i++){const j=i*4;gray[i]=Math.round(rgba[j]*.2126+rgba[j+1]*.7152+rgba[j+2]*.0722);}
   for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
     const k=y*w+x,a=gray[k-w-1],b=gray[k-w],c=gray[k-w+1],d=gray[k-1],f=gray[k+1],g=gray[k+w-1],i=gray[k+w],j=gray[k+w+1];
     const gx=-a+c-2*d+2*f-g+j,gy=-a-2*b-c+g+2*i+j;
     edge[k]=Math.min(255,Math.hypot(gx,gy)/4);
   }
   return {gray,edge};
 }
 function renderPixels(source,analysis,mode,threshold){
   const result=new Uint8ClampedArray(source.length);let count=0;
   for(let i=0;i<analysis.gray.length;i++){
     const j=i*4,gray=analysis.gray[i],m=analysis.edge[i];
     if(mode==='color'){result[j]=source[j];result[j+1]=source[j+1];result[j+2]=source[j+2];}
     else if(mode==='gray'){result[j]=result[j+1]=result[j+2]=gray;}
     else{const val=m>=threshold?Math.min(1,(m-threshold)/Math.max(1,255-threshold)+.48):0;if(m>=threshold)count++;result[j]=6+val*105;result[j+1]=12+val*201;result[j+2]=27+val*228;}
     result[j+3]=source[j+3];
   }
   return {result,count};
 }
 if(typeof module!=='undefined'&&module.exports){module.exports={seal,open,analyzePixels,renderPixels};return;}
 const doc=root.document, section=doc?.getElementById('experiments');if(!section)return;
 const $=id=>doc.getElementById(id),reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const tabs=[...section.querySelectorAll('[data-demo]')];
 let active='security';
 function selectDemo(next){
   active=next;tabs.forEach(t=>{const on=t.dataset.demo===next;t.classList.toggle('active',on);t.setAttribute('aria-selected',String(on));t.tabIndex=on?0:-1;});
   $('security-demo').hidden=next!=='security';$('vision-demo').hidden=next!=='vision';
   if(next==='security'){resizeCipher();scheduleCipher();}else renderVision();
 }
 tabs.forEach((t,i)=>{t.addEventListener('click',()=>selectDemo(t.dataset.demo));t.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const j=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;selectDemo(tabs[j].dataset.demo);tabs[j].focus();}});});
 // Authenticated encryption: one non-exportable ephemeral AES key per encryption, fresh 96-bit IV.
 const encrypt=$('cipher-encrypt'),tamper=$('cipher-tamper'),decrypt=$('cipher-decrypt'),input=$('cipher-message'),result=$('cipher-result'),visual=$('cipher-visual'),output=section.querySelector('.cipher-output');
 let record=null,changed=false,busy=false,phase='ready',phaseStart=performance.now();
 function message(text,kind=''){result.textContent=text;result.className='cipher-result'+(kind?' '+kind:'');}
 function setPhase(next,status,receiver='Waiting'){
   phase=next;phaseStart=performance.now();visual.dataset.phase=next;$('cipher-visual-status').textContent=status;$('cipher-receiver-label').textContent=receiver;
   scheduleCipher();if(reduced.matches)drawCipher(performance.now());
 }
 function syncButtons(){
   const unavailable=!root.crypto?.subtle;encrypt.disabled=busy||unavailable;tamper.disabled=busy||!record||changed;decrypt.disabled=busy||!record;
 }
 function showCipher(){
   const bytes=record.ciphertext;const hex=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join(' ');
   $('cipher-text').textContent=hex;$('cipher-bytes').textContent=bytes.length+' bytes';output.classList.toggle('tampered',changed);
 }
 encrypt.addEventListener('click',async()=>{
   if(!input.value.trim()){message('Enter a non-empty demonstration message.','error');input.focus();return;}
   busy=true;record=null;changed=false;syncButtons();
   try{record=await seal(root.crypto,input.value);showCipher();setPhase('sealed','Encrypted packet · authentication tag attached','Encrypted');message('Encrypted successfully with a fresh AES-256 key and IV. Try decrypting it or altering a byte.','success');}
   catch(e){message('Encryption is unavailable in this browser.','error');setPhase('ready','Encryption unavailable');}
   finally{busy=false;syncButtons();}
 });
 tamper.addEventListener('click',()=>{
   if(!record||changed)return;record.ciphertext=record.ciphertext.slice();record.ciphertext[0]^=1;changed=true;showCipher();setPhase('tampered','Packet altered · integrity test','Altered');message('One encrypted byte has been changed. Decrypt to test authentication.','error');syncButtons();
 });
 decrypt.addEventListener('click',async()=>{
   if(!record)return;busy=true;syncButtons();
   try{const plaintext=await open(root.crypto,record);setPhase('verified','Integrity verified · message recovered','Verified');message('Verified and decrypted: '+plaintext,'success');}
   catch(e){setPhase('rejected','Authentication failed · altered packet rejected','Rejected');message('Decryption rejected: the ciphertext or authentication tag did not verify.','error');}
   finally{busy=false;syncButtons();}
 });
 if(!root.crypto?.subtle){message('This demonstration requires a secure browser context (HTTPS).','error');syncButtons();}
 // Projected 3D cryptographic channel; cinematic rings and packet flight rendered on canvas.
 const cipherCanvas=$('cipher-canvas'),ctx=cipherCanvas.getContext('2d');
 let cw=0,ch=0,dpr=1,visible=false,raf=0,mouseX=0,mouseY=0,tiltX=0,tiltY=0;
 function resizeCipher(){
   if(active!=='security')return;const w=visual.clientWidth,h=visual.clientHeight;if(!w||!h)return;
   cw=w;ch=h;dpr=Math.min(devicePixelRatio||1,1.6);cipherCanvas.width=Math.round(w*dpr);cipherCanvas.height=Math.round(h*dpr);drawCipher(performance.now());
 }
 function rgba(color,alpha){return 'rgba('+color+','+alpha+')';}
 function poly(pts,stroke,width=1,glow=0){
   ctx.save();ctx.strokeStyle=stroke;ctx.lineWidth=width;if(glow){ctx.shadowColor=stroke;ctx.shadowBlur=glow;}ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke();ctx.restore();
 }
 function dot(x,y,r,color,glow=8){ctx.save();ctx.fillStyle=color;ctx.shadowColor=color;ctx.shadowBlur=glow;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.restore();}
 function drawCipher(now){
   if(!ctx||!cw||!ch)return;const w=cw,h=ch,t=reduced.matches?0:now/1000,dim=Math.min(w,h),cx=w*.5,cy=h*.46;
   tiltX+=(mouseX-tiltX)*.055;tiltY+=(mouseY-tiltY)*.055;
   ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
   const danger=phase==='tampered'||phase==='rejected',good=phase==='verified'||phase==='sealed',color=danger?'255,145,101':good?'107,245,209':'170,135,255';
   const glow=ctx.createRadialGradient(cx,cy,dim*.06,cx,cy,dim*.47);glow.addColorStop(0,'#080c1910');glow.addColorStop(.65,rgba(color,.12));glow.addColorStop(1,'#080a1800');ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
   function project(x,y,z){
     const a=.22+tiltX*.28,b=-.12+tiltY*.23,x2=x*Math.cos(a)+z*Math.sin(a),z2=z*Math.cos(a)-x*Math.sin(a),y2=y*Math.cos(b)-z2*Math.sin(b),z3=z2*Math.cos(b)+y*Math.sin(b),f=dim*1.7,k=f/(f-z3);
     return {x:cx+x2*k,y:cy+y2*k};
   }
   for(let j=0;j<3;j++){
     const r=dim*(.22+j*.038), inclination=[.55,1.01,1.42][j],rotation=t*(j%2?-.23:.19)+j*1.09;
     const p=theta=>{const x=r*Math.cos(theta),y=r*Math.sin(theta)*Math.cos(inclination),z=r*Math.sin(theta)*Math.sin(inclination);return project(x*Math.cos(rotation)-y*Math.sin(rotation),x*Math.sin(rotation)+y*Math.cos(rotation),z);};
     const points=Array.from({length:97},(_,i)=>p(i*Math.PI*2/96));poly(points,rgba(color,.44),1.1,10);
     for(let n=0;n<4;n++){const a=t*(.48+j*.08)+n*Math.PI*.5;const q=p(a);dot(q.x,q.y,1.7,rgba(color,.9),10);}
     poly(Array.from({length:20},(_,i)=>p(t*.55+j*1.5+i*.057)),rgba(color,.95),1.5,11);
   }
   // Hexagonal authentication seal, projected onto the vault.
   const R=dim*.12,hex=Array.from({length:7},(_,i)=>project(Math.cos(i*Math.PI/3)*R,Math.sin(i*Math.PI/3)*R,dim*.06));
   poly(hex,rgba(color,.85),1.8,15);
   const y=h*.58,start=w*.14,end=w*.86;
   const wire=x=>({x:start+(end-start)*x,y:y-Math.sin(x*Math.PI)*dim*.10});
   poly(Array.from({length:65},(_,i)=>wire(i/64)),rgba(color,.4),1.6,7);
   const since=(now-phaseStart)/1000,packet=phase==='ready'?(t*.23)%1:Math.min(1,since/1.55);
   if(phase!=='ready'||!reduced.matches){
     const progress=reduced.matches?1:packet;
     const p=wire(progress),trail=Array.from({length:18},(_,i)=>wire(Math.max(0,progress-(17-i)*.013)));
     poly(trail,rgba(color,.84),2.4,13);dot(p.x,p.y,5,rgba(color,.95),20);dot(p.x,p.y,2,'#fff',7);
   }
   for(let i=0;i<18;i++){
     const a=i*2.399+t*.08,r=dim*(.31+(i%3)*.035),p=project(Math.cos(a)*r,Math.sin(a)*r,Math.sin(i)*dim*.16);dot(p.x,p.y,1+(i%2)*.4,rgba(color,.19+.34*(.5+.5*Math.sin(t*1.35+i))),6);
   }
 }
 function frame(now){raf=0;if(!visible||active!=='security'||doc.hidden||reduced.matches)return;drawCipher(now);scheduleCipher();}
 function scheduleCipher(){if(!raf&&visible&&active==='security'&&!doc.hidden&&!reduced.matches)raf=requestAnimationFrame(frame);}
 if(ctx){
   new ResizeObserver(resizeCipher).observe(visual);
   new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(visible){resizeCipher();scheduleCipher();}else if(raf){cancelAnimationFrame(raf);raf=0;}},{threshold:0}).observe(visual);
   visual.addEventListener('pointermove',e=>{if(e.pointerType==='touch'||reduced.matches)return;const r=visual.getBoundingClientRect();mouseX=(e.clientX-r.left)/r.width*2-1;mouseY=(e.clientY-r.top)/r.height*2-1;});
   visual.addEventListener('pointerleave',()=>{mouseX=mouseY=0;});
   doc.addEventListener('visibilitychange',()=>{if(doc.hidden&&raf){cancelAnimationFrame(raf);raf=0;}else scheduleCipher();});
   reduced.addEventListener('change',()=>{if(reduced.matches){if(raf)cancelAnimationFrame(raf);raf=0;drawCipher(0);}else scheduleCipher();});
 }
 // Actual luminance and Sobel filtering of generated image, with comparison slider.
 const source=$('vision-source'),processed=$('vision-processed'),vctx=processed.getContext('2d',{willReadFrequently:true}),wrap=section.querySelector('.vision-image-wrap'),modeButtons=[...section.querySelectorAll('[data-vision-mode]')],split=$('vision-split'),threshold=$('vision-threshold');
 let sourcePixels=null,analysis=null,mode='edge',vw=0,vh=0,vraf=0;
 function loadVision(){
   if(!source.naturalWidth||!vctx)return;
   try{
     vw=source.naturalWidth;vh=source.naturalHeight;processed.width=vw;processed.height=vh;wrap.style.aspectRatio=vw+'/'+vh;
     vctx.drawImage(source,0,0,vw,vh);sourcePixels=vctx.getImageData(0,0,vw,vh);analysis=analyzePixels(sourcePixels.data,vw,vh);
     $('vision-dimensions').textContent=vw+' × '+vh+' px';$('vision-pixels').textContent=(vw*vh).toLocaleString();renderVision();
   }catch(e){$('vision-dimensions').textContent='Unable to process this image';}
 }
 function renderVision(){
   if(!analysis||!sourcePixels||!vctx)return;
   const r=renderPixels(sourcePixels.data,analysis,mode,Number(threshold.value));vctx.putImageData(new ImageData(r.result,vw,vh),0,0);
   $('vision-edges').textContent=mode==='edge'?((r.count/(vw*vh))*100).toFixed(1)+'%':'—';
 }
 function requestVision(){if(!vraf)vraf=requestAnimationFrame(()=>{vraf=0;renderVision();});}
 modeButtons.forEach(b=>b.addEventListener('click',()=>{
   mode=b.dataset.visionMode;modeButtons.forEach(x=>{const on=x===b;x.classList.toggle('active',on);x.setAttribute('aria-pressed',String(on));});
   $('vision-mode-label').textContent=mode==='edge'?'EDGE MAP':mode==='gray'?'GRAYSCALE':'ORIGINAL';threshold.disabled=mode!=='edge';renderVision();
 }));
 split.addEventListener('input',()=>{wrap.style.setProperty('--split',split.value+'%');$('vision-split-value').textContent=split.value+'%';});
 threshold.addEventListener('input',()=>{$('vision-threshold-value').textContent=threshold.value;requestVision();});
 source.addEventListener('load',loadVision);if(source.complete&&source.naturalWidth)loadVision();
 resizeCipher();syncButtons();
})(typeof globalThis!=='undefined'?globalThis:this);
