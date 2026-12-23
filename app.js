'use strict';
const $=(sel,root=document)=>root.querySelector(sel), $$=(sel,root=document)=>[...root.querySelectorAll(sel)];
const motionPreference=matchMedia('(prefers-reduced-motion: reduce)');
const reduced=motionPreference.matches;
let paused=reduced;
const heroVideo=$('#galaxy-background');let heroVisible=true;
function syncHeroVideo(){if(!heroVideo)return;heroVideo.muted=true;if(paused||!heroVisible||document.hidden){heroVideo.pause();return}heroVideo.play().catch(()=>{});}
if('IntersectionObserver' in window)new IntersectionObserver(entries=>{heroVisible=entries[0].isIntersecting;syncHeroVideo()},{threshold:0}).observe($('#home'));
document.addEventListener('visibilitychange',syncHeroVideo);
function motionState(){document.body.classList.toggle('motion-paused',paused);syncHeroVideo();}
motionState();
motionPreference.addEventListener('change',e=>{paused=e.matches;motionState();if(paused)$$('.reveal').forEach(n=>n.classList.add('visible'));else window.resumeGraphics?.();});
const nav=$('#nav'), menu=$('#menu');
menu.addEventListener('click',()=>{const open=nav.classList.toggle('open');menu.setAttribute('aria-expanded',String(open));menu.setAttribute('aria-label',open?'Close menu':'Open menu')});
$$('#nav a').forEach(a=>a.addEventListener('click',()=>{nav.classList.remove('open');menu.setAttribute('aria-expanded','false');menu.setAttribute('aria-label','Open menu')}));
function scrollUpdate(){let max=document.documentElement.scrollHeight-innerHeight;$('#progress').style.width=(max>0?Math.min(100,scrollY/max*100):0)+'%';let current='';for(const s of $$('main section[id]'))if(s.getBoundingClientRect().top<=innerHeight*.32)current=s.id;$$('#nav a').forEach(a=>a.classList.toggle('active',a.hash==='#'+current));}
addEventListener('scroll',scrollUpdate,{passive:true});scrollUpdate();
if(!reduced&&'IntersectionObserver' in window){const observer=new IntersectionObserver((entries)=>{for(const e of entries)if(e.isIntersecting){e.target.classList.add('visible');observer.unobserve(e.target)}},{threshold:.08});$$('.section-heading,.intro-layout,.experience-panel,.project-card,.stack-layout,.research-layout,.education-layout,.contact-panel').forEach(n=>{n.classList.add('reveal');observer.observe(n)});}
const projectCards=$$('.project-card'), selectorRoot=$('#project-selectors'), navigation=$('.project-navigation');
const projectButtons=projectCards.map((card,i)=>{let button=document.createElement('button');button.textContent=card.querySelector('h3').textContent;button.dataset.index=i;button.addEventListener('click',()=>showProject(i));selectorRoot.append(button);return button});
projectCards.forEach((card,i)=>{const art=card.querySelector('.art');const file=['scaleflow','cipherlink','attendai','cardioai'][i];let img=new Image();img.onload=()=>{art.style.backgroundImage='url("assets/'+file+'.webp")';art.classList.add('loaded')};img.src='assets/'+file+'.webp'});
let available=projectCards.map((_,i)=>i), current=0;
function showProject(i){if(!available.includes(i))i=available[0];current=i;projectCards.forEach((card,j)=>{card.hidden=j!==i;card.classList.toggle('selected',j===i);card.classList.add('visible');card.style.transform='';projectButtons[j].hidden=!available.includes(j);projectButtons[j].classList.toggle('active',j===i);projectButtons[j].setAttribute('aria-pressed',String(j===i))});$('#project-position').textContent=(available.indexOf(i)+1)+' / '+available.length;$('#project-prev').disabled=$('#project-next').disabled=available.length<=1;}
function stepProject(n){showProject(available[(available.indexOf(current)+n+available.length)%available.length]);}
$('#project-prev').addEventListener('click',()=>stepProject(-1));$('#project-next').addEventListener('click',()=>stepProject(1));
$('.project-stage').addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();stepProject(e.key==='ArrowLeft'?-1:1)}});
$$('.filter').forEach(btn=>btn.addEventListener('click',()=>{$$('.filter').forEach(b=>{b.classList.toggle('active',b===btn);b.setAttribute('aria-pressed',String(b===btn))});available=projectCards.map((card,i)=>btn.dataset.filter==='all'||card.dataset.category===btn.dataset.filter?i:-1).filter(i=>i>=0);showProject(available.includes(current)?current:available[0]);}));
navigation.hidden=false;document.body.classList.add('enhanced');showProject(0);
const data={
 scaleflow:{title:'ScaleFlow',type:'Distributed commerce platform',description:'A multi-microservice e-commerce platform designed around event-driven architecture, with asynchronous communication and independent infrastructure components.',features:['Apache Kafka for event-driven communication between services.','PostgreSQL for relational data and Redis for caching.','Docker containers and Kubernetes deployment.'],tags:['Apache Kafka','PostgreSQL','Redis','Docker','Kubernetes'],url:'https://github.com/Shashichavan007/ScaleFlow-Event-Driven-Distributed-Commerce-Platform'},
 cipherlink:{title:'CipherLink',type:'Secure messaging web app',description:'A real-time messaging application featuring end-to-end encryption and interactive communication.',features:['FastAPI backend and React frontend.','WebSockets for bidirectional messaging.','Diffie–Hellman key exchange and AES-256-GCM encryption.'],tags:['FastAPI','React','WebSockets','Diffie–Hellman','AES-256-GCM'],url:'https://github.com/Shashichavan007/Cipher-Link-Diff-hellman'},
 attendai:{title:'AttendAI',type:'Smart attendance system',description:'An automated attendance application using facial recognition to streamline record keeping and reporting.',features:['OpenCV and LBPH facial recognition.','FastAPI backend and React frontend.','Automated attendance logging, analytics and reporting.'],tags:['Python','OpenCV','LBPH','FastAPI','React'],url:'https://github.com/Shashichavan007/AttendAI-Smart-Attendance-System'},
 cardioai:{title:'CardioAI',type:'Heart disease risk prediction',description:'A machine learning project for exploring heart disease risk predictions, with model explainability and data visualization. This is a research and learning project, not a clinical diagnosis tool.',features:['Random Forest model trained using Scikit-learn.','Explainable AI techniques for examining model predictions.','Interactive Plotly visualizations in Streamlit.'],tags:['Scikit-learn','Random Forest','XAI','Plotly','Streamlit'],url:'https://github.com/Shashichavan007/CardioAI'}
};
const dialog=$('#project-dialog');
let dialogTrigger;
$$('[data-project]').forEach(btn=>btn.addEventListener('click',()=>{const d=data[btn.dataset.project];dialogTrigger=btn;$('#dialog-type').textContent=d.type;$('#dialog-title').textContent=d.title;$('#dialog-description').textContent=d.description;$('#dialog-features').replaceChildren(...d.features.map(v=>{const li=document.createElement('li');li.textContent=v;return li}));$('#dialog-tags').replaceChildren(...d.tags.map(v=>{const s=document.createElement('span');s.textContent=v;return s}));$('#dialog-link').href=d.url;dialog.showModal();}));
$('.close-dialog').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
dialog.addEventListener('close',()=>dialogTrigger?.focus());
if(matchMedia('(pointer:fine)').matches&&!reduced){$$('.project-card').forEach(card=>{card.addEventListener('pointermove',e=>{if(paused)return;const r=card.getBoundingClientRect();const x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;card.style.transform='perspective(1400px) rotateX('+(-y*4)+'deg) rotateY('+(x*4)+'deg) translateY(-3px)'});card.addEventListener('pointerleave',()=>card.style.transform='')})}
const skills={
 backend:['Backend engineering','Designing scalable APIs, services and secure application logic.',['Java','Python','Spring Boot','REST APIs','Microservices','WebSockets','OOP','DBMS','PHP']],
 frontend:['Frontend development','Building responsive interfaces and connecting them with backend systems.',['React.js','JavaScript','HTML5','CSS3','Tailwind CSS']],
 cloud:['DevOps & cloud','Containerization, distributed communication and cloud infrastructure.',['Docker','Kubernetes','AWS','Apache Kafka']],
 data:['Data & databases','Working with relational data, query optimization and caching.',['SQL','MySQL','PostgreSQL','SQLite','Redis']],
 ai:['AI & machine learning','Exploring predictive models, intelligent tools and explainability.',['Scikit-learn','Generative AI','LLMs','Prompt Engineering','Explainable AI','OpenCV']],
 tools:['Development tools','Supporting collaboration, source control and API testing.',['Git','GitHub','Postman','VS Code']]
};
$$('[data-skill]').forEach(btn=>btn.addEventListener('click',()=>{let d=skills[btn.dataset.skill];$$('[data-skill]').forEach(b=>{const active=b.dataset.skill===btn.dataset.skill;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))});const area=$('#skill-content');const h=document.createElement('h3'),p=document.createElement('p'),items=document.createElement('div');h.textContent=d[0];p.textContent=d[1];items.className='skill-items';d[2].forEach(name=>{let s=document.createElement('span');s.textContent=name;items.append(s)});area.replaceChildren(h,p,items)}));
const email='Shashichavan098765@gmail.com';let toastTimer;
function toast(message){let t=$('#toast');t.textContent=message;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),3000)}
$('#copy-email').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(email);toast('Email copied')}catch(e){toast('Copy this email: '+email)}});
$('#contact-form').addEventListener('submit',e=>{e.preventDefault();const form=e.currentTarget;const name=form.elements.namedItem('name').value.trim(),from=form.elements.namedItem('email').value.trim(),message=form.elements.namedItem('message').value.trim();location.href='mailto:'+email+'?subject='+encodeURIComponent('Portfolio inquiry from '+name)+'&body='+encodeURIComponent(message+'\n\nFrom: '+name+'\nEmail: '+from);$('#form-status').textContent='Email draft requested. Send it using your email app.'});

// An optional, brief, first-visit cinematic introduction.
const loader=$('#intro-loader');let loaderDone=false;
function closeLoader(){if(loaderDone)return;loaderDone=true;loader.classList.add('leaving');setTimeout(()=>{loader.hidden=true;document.body.classList.add('intro-complete')},380);}
$('#skip-loader').addEventListener('click',closeLoader);
let firstVisit=true;try{firstVisit=!sessionStorage.getItem('sc-intro');sessionStorage.setItem('sc-intro','1')}catch{}
if(!reduced&&firstVisit){loader.hidden=false;const start=performance.now();function loadTick(now){if(loaderDone)return;let p=Math.min(1,(now-start)/850);$('#load-count').textContent=String(Math.floor((1-Math.pow(1-p,2))*100)).padStart(2,'0');$('.loader-track i').style.width=p*100+'%';if(p<1)requestAnimationFrame(loadTick);else closeLoader()}requestAnimationFrame(loadTick)}else{loader.hidden=true;document.body.classList.add('intro-complete');}
const orbDisplay=$('.orbit-display');orbDisplay.addEventListener('pointermove',e=>{if(paused)return;let r=orbDisplay.getBoundingClientRect();orbDisplay.style.setProperty('--tiltX',((e.clientY-r.top)/r.height-.5)*-12+'deg');orbDisplay.style.setProperty('--tiltY',((e.clientX-r.left)/r.width-.5)*12+'deg')});orbDisplay.addEventListener('pointerleave',()=>{orbDisplay.style.setProperty('--tiltX','0deg');orbDisplay.style.setProperty('--tiltY','0deg')});
