/* ScaleFlow interactive architecture lab.
   Discrete-event simulation with deterministic local fixtures, not production data. */
(function(root){
  'use strict';
  const scenarios={
    steady:{name:'Steady traffic',count:24,interval:180,seed:38,cache:true,description:'A mixed flow of product reads and order events. Cached reads avoid a database trip.'},
    surge:{name:'Traffic surge',count:72,interval:25,seed:61,cache:true,description:'A burst of requests competes for the same database connections and workers. Watch queueing increase end-to-end latency.'},
    outage:{name:'Cache outage',count:36,interval:112,seed:92,cache:false,description:'Redis is unavailable. Reads fall back to PostgreSQL, preserving service at the cost of additional database work.'}
  };
  const nodes={
    client:{name:'Client',tech:'HTTP / REST',desc:'Sends simulated product reads and order requests. Each packet follows its own path through the architecture.',color:'#9db7ff'},
    api:{name:'API services',tech:'Microservices',desc:'Handles requests and dispatches work. Reads look up cached data; orders persist information and publish events.',color:'#a59bff'},
    cache:{name:'Redis cache',tech:'Key-value store',desc:'A cache hit avoids a database query. If Redis is unavailable, product reads fall back to PostgreSQL.',color:'#7ee8ff'},
    db:{name:'PostgreSQL',tech:'Relational data',desc:'Provides durable data storage and handles cache misses and order writes. Limited connections create a queue under load.',color:'#91b5ff'},
    queue:{name:'Apache Kafka',tech:'Event streaming',desc:'Decouples order processing from API services. Events are buffered while consumer workers process them independently.',color:'#cca2ff'},
    worker:{name:'Event workers',tech:'Asynchronous consumers',desc:'Process queued order events using a finite pool of consumers. Backpressure increases the time an event spends waiting.',color:'#d69aff'}
  };
  const keys=Object.keys(nodes);
  function makeRandom(seed){let s=seed;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
  function simulate(key){
    const conf=scenarios[key]; if(!conf)throw Error('Unknown scenario');
    const rng=makeRandom(conf.seed), pools={api:[0,0,0,0],db:[0,0],worker:[0,0]},requests=[];
    const cost=(base,variance)=>base+Math.round(rng()*variance);
    function service(pool,at,ms){const slots=pools[pool],i=slots.indexOf(Math.min(...slots)),from=Math.max(at,slots[i]);slots[i]=from+ms;return slots[i];}
    for(let i=0;i<conf.count;i++){
      const start=i*conf.interval+cost(0,Math.min(20,conf.interval)),read=rng()<.68,hit=read&&conf.cache&&rng()<.74;
      const r={id:i+1,start,read,hit,segments:[],color:read?(hit?'#70eaff':'#ffb27e'):'#c5a1ff',label:read?(hit?'CACHE HIT':conf.cache?'CACHE MISS':'DB FALLBACK'):'ORDER EVENT'};
      let t=start,node='client';
      function move(next,ms){r.segments.push({from:node,to:next,start:t,end:t+ms});t+=ms;node=next;}
      function hold(end){if(end>t){r.segments.push({from:node,to:node,start:t,end});t=end;}}
      move('api',cost(13,8));hold(service('api',t,cost(13,12)));
      if(read){
        move('cache',cost(5,6));hold(t+(conf.cache?cost(6,7):cost(42,26)));
        if(!hit){move('db',cost(7,7));hold(service('db',t,cost(90,60)));move('api',cost(9,9));}
        else move('api',cost(4,6));
        move('client',cost(8,8));
      }else{
        move('db',cost(8,7));hold(service('db',t,cost(110,55)));
        move('queue',cost(11,8));hold(t+cost(10,12));
        move('worker',cost(8,7));hold(service('worker',t,cost(130,65)));
      }
      r.end=t;r.latency=t-start;requests.push(r);
    }
    return {key,conf,requests,duration:Math.max(...requests.map(r=>r.end))};
  }
  function summary(model,t){
    const done=model.requests.filter(r=>r.end<=t),active=model.requests.filter(r=>r.start<=t&&r.end>t);
    const reads=done.filter(r=>r.read),hits=reads.filter(r=>r.hit);
    return {done,active,latency:done.length?Math.round(done.reduce((a,r)=>a+r.latency,0)/done.length):null,hitRate:reads.length?Math.round(hits.length/reads.length*100):null};
  }
  if(typeof module!=='undefined'&&module.exports){module.exports={simulate,summary,scenarios};return;}
  if(!root.document)return;
  const doc=root.document, section=doc.getElementById('lab'); if(!section)return;
  const $=id=>doc.getElementById(id), shell=section.querySelector('.lab-shell'), stage=$('lab-stage'), canvas=$('lab-canvas'),ctx=canvas.getContext('2d'),nodeButtons=[...section.querySelectorAll('[data-lab-node]')],scenarioButtons=[...section.querySelectorAll('[data-lab-scenario]')],progress=section.querySelector('.lab-progress'),run=$('lab-run');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const edges=[['client','api'],['api','cache'],['cache','db'],['api','db'],['api','queue'],['db','queue'],['queue','worker']];
  let selected='client',model=simulate('steady'),running=false,simTime=0,elapsed=0,previousFrame=0,raf=0,visible=false,w=0,h=0,dpr=1,lastUi=-1,lastLog=-1,started=false;
  let positions={},pa=0,pb=0,targetA=0,targetB=0;
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  function layout(){
    w=stage.clientWidth;h=stage.clientHeight;if(!w||!h)return;
    dpr=Math.min(devicePixelRatio||1,1.65);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    const compact=w<420, coords=compact?[[.23,.13],[.73,.13],[.23,.43],[.73,.43],[.23,.73],[.73,.73]]:[[.12,.47],[.33,.47],[.59,.20],[.83,.20],[.59,.74],[.83,.74]];
    const size=clamp(w*(compact?.075:.049),17,39);
    keys.forEach((k,i)=>{positions[k]={x:coords[i][0]*w,y:coords[i][1]*h,size};const btn=nodeButtons[i];btn.style.setProperty('--nx',coords[i][0]*100+'%');btn.style.setProperty('--ny',((coords[i][1]*h+size*.62+8)/h)*100+'%');});
    if(ctx)draw(performance.now());schedule();
  }
  function inspect(key){
    selected=key;const n=nodes[key];
    $('lab-node-title').textContent=n.name;$('lab-node-tech').textContent=n.tech;
    $('lab-node-description').textContent=key==='cache'&&!model.conf.cache?'Redis is offline in this scenario. All read requests take the database fallback route.':n.desc;
    nodeButtons.forEach(b=>{const active=b.dataset.labNode===key;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
    schedule();
  }
  function reset(key){
    model=simulate(key);running=false;simTime=0;elapsed=0;previousFrame=0;lastUi=-1;lastLog=-1;
    scenarioButtons.forEach(b=>{const active=b.dataset.labScenario===key;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
    nodeButtons.find(b=>b.dataset.labNode==='cache').classList.toggle('is-offline',!model.conf.cache);
    $('lab-scenario-title').textContent=model.conf.name;$('lab-scenario-description').textContent=model.conf.description;
    $('lab-status').textContent='Ready';shell.classList.remove('running');run.innerHTML='<span class="lab-play" aria-hidden="true"></span> Run simulation';
    inspect(selected);updateUI(true);
  }
  function start(){
    started=true;reset(model.key);running=true;shell.classList.add('running');$('lab-status').textContent='Simulating';run.innerHTML='<span class="lab-play" aria-hidden="true"></span> Restart simulation';
    if(reduced.matches){simTime=model.duration;finish();updateUI(true);if(ctx)draw(0);}
    else schedule();
  }
  function finish(){running=false;simTime=model.duration;elapsed=12000;shell.classList.remove('running');$('lab-status').textContent='Run complete';run.innerHTML='<span class="lab-play" aria-hidden="true"></span> Replay simulation';}
  function setValue(id,number,unit=''){const e=$(id);e.replaceChildren(doc.createTextNode(number==null?'—':String(number)));if(unit){const s=doc.createElement('small');s.textContent=unit;e.append(s);}}
  function updateUI(force=false){
    const stats=summary(model,simTime),n=stats.done.length;
    if(!force&&lastUi===n&&lastLog===stats.active.length)return;
    lastUi=n;lastLog=stats.active.length;
    const completed=$('lab-completed');completed.replaceChildren(doc.createTextNode(String(n)));const total=doc.createElement('span');total.textContent=' / '+model.conf.count;completed.append(total);
    setValue('lab-latency',stats.latency,' ms');setValue('lab-cache-rate',stats.hitRate,'%');setValue('lab-inflight',stats.active.length);
    $('lab-event-count').textContent=n+' completed';
    const log=$('lab-log');log.replaceChildren();
    const tail=stats.done.slice().sort((a,b)=>b.end-a.end).slice(0,6);
    if(!tail.length){const li=doc.createElement('li');li.className='lab-empty';li.textContent=running?'Waiting for the first request to complete…':'Run a scenario to see the request trace.';log.append(li);}
    tail.forEach(r=>{const li=doc.createElement('li');[['log-id','#'+String(r.id).padStart(3,'0')],['log-type',r.label],['log-latency',r.latency+'ms']].forEach(([cls,txt])=>{const s=doc.createElement('span');s.className=cls;s.textContent=txt;li.append(s);});log.append(li);});
  }
  function timeUI(){
    const pct=Math.round(simTime/model.duration*100);progress.firstElementChild.style.width=pct+'%';progress.setAttribute('aria-valuenow',String(pct));
    $('lab-clock').textContent=(simTime/1000).toFixed(2).padStart(5,'0')+'s';
  }
  // Projected isometric objects; all artwork generated by code, no external dependencies.
  function path(points,stroke,fill,width=1,alpha=1){
    ctx.save();ctx.globalAlpha=alpha;ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}ctx.restore();
  }
  function glowDot(x,y,color,r,alpha=1){ctx.save();ctx.globalAlpha=alpha;ctx.shadowColor=color;ctx.shadowBlur=11;ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.restore();}
  function geometry(p,x,z,y,time){const angle=.58+pa*.10,ca=Math.cos(angle),sa=Math.sin(angle);return {x:p.x+x*ca-z*sa,y:p.y+(x*sa+z*ca)*.50-y+pb*.9};}
  function cuboid(p,size,base,high,color,active,time){
    const s=size,points=[[-s,-s],[s,-s],[s,s],[-s,s]],bottom=points.map(([x,z])=>geometry(p,x,z,base,time)),top=points.map(([x,z])=>geometry(p,x,z,base+high,time));
    path([bottom[0],bottom[1],top[1],top[0]],color,'#131c3b',.75,.83);
    path([bottom[1],bottom[2],top[2],top[1]],color,active?'#412f68':'#25294d',.85,.96);
    path([bottom[2],bottom[3],top[3],top[2]],color,active?'#31295b':'#13223c',.85,.96);
    ctx.save();ctx.shadowBlur=active?15:5;ctx.shadowColor=color;path(top,color,active?'#4c3977':'#30365a',active?1.4:.85,1);ctx.restore();
    const q=geometry(p,s*.52,s,base+high*.33,time);glowDot(q.x,q.y,color,active?1.8:1.25,.85);
    return top;
  }
  function drawNode(k,p,now,activity){
    const color=k==='cache'&&!model.conf.cache?'#ff936d':nodes[k].color,active=selected===k||activity>0;
    const s=p.size,base=0;
    const ring=[[-s*1.36,-s*1.36],[s*1.36,-s*1.36],[s*1.36,s*1.36],[-s*1.36,s*1.36]].map(([x,z])=>geometry(p,x,z,-3,now));
    ctx.save();ctx.shadowColor=color;ctx.shadowBlur=active?15:3;path(ring,color,active?'#271a4b70':'#10182a88',active?1.4:1,.8);ctx.restore();
    // A tiny tower represents service components; distinct layers signal storage/queue/compute.
    if(k==='client'){
      cuboid(p,s*.61,0,s*.31,color,active,now);const top=cuboid(p,s*.53,s*.34,s*.16,color,active,now);path([top[0],top[2]],color,null,1,.75);
    }else if(k==='api'||k==='worker'){
      for(let i=0;i<3;i++)cuboid(p,s*.61,i*s*.31,s*.24,color,active,now);
    }else if(k==='cache'||k==='db'){
      for(let i=0;i<3;i++)cuboid(p,s*.67,i*s*.27,s*.20,color,active,now);
      const top=geometry(p,0,0,s*.80,now);glowDot(top.x,top.y,color,2.2,active?1:.7);
    }else{
      for(let i=0;i<2;i++)cuboid(p,s*.69,i*s*.28,s*.21,color,active,now);
      const top=geometry(p,0,0,s*.69,now);glowDot(top.x,top.y,color,2.6,active?1:.7);
    }
    if(active){
      const phase=reduced.matches?0:(now*.00045)%1, rr=s*(1.3+phase*.5);
      path([[-rr,-rr],[rr,-rr],[rr,rr],[-rr,rr]].map(([x,z])=>geometry(p,x,z,-3,now)),color,null,1,.3*(1-phase));
    }
  }
  function edgePoint(from,to,t){
    const a=positions[from],b=positions[to],ax=a.x,ay=a.y-a.size*.25,bx=b.x,by=b.y-b.size*.25;
    if(from===to)return {x:ax,y:ay};
    const distance=Math.hypot(bx-ax,by-ay),curve=Math.min(24,distance*.13),mx=(ax+bx)/2,my=(ay+by)/2-curve;
    return {x:(1-t)**2*ax+2*(1-t)*t*mx+t*t*bx,y:(1-t)**2*ay+2*(1-t)*t*my+t*t*by};
  }
  function draw(now){
    if(!ctx||!w||!h)return;
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    pa+=(targetA-pa)*.065;pb+=(targetB-pb)*.065;
    // Perspective floor, subtle radial wash and lattice.
    const gradient=ctx.createRadialGradient(w*.49,h*.44,0,w*.49,h*.44,Math.max(w,h)*.52);gradient.addColorStop(0,'#1c21554d');gradient.addColorStop(1,'#07091000');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
    const gap=clamp(w/16,27,50);
    for(let i=-h;i<w+h;i+=gap){path([{x:i,y:0},{x:i-h*.46,y:h}],'#8f84e1',null,.5,.095);path([{x:i,y:0},{x:i+h*.46,y:h}],'#718de6',null,.5,.095);}
    edges.forEach(([a,b])=>{const p=Array.from({length:35},(_,i)=>edgePoint(a,b,i/34));path(p,'#9485eb',null,1.5,.31);path(p,'#a9d3ff',null,.6,.40);});
    const stats=summary(model,simTime),activeNodes={};
    // Recent traversals leave a fading light trail so even short simulated network
    // transfers remain readable during slowed-down playback.
    if(running&&!reduced.matches){
      const recent=new Map();
      for(const r of model.requests){
        if(r.start>simTime||r.end<simTime-160)continue;
        for(const seg of r.segments){
          if(seg.from===seg.to||seg.start>simTime||seg.end<simTime-160)continue;
          const route=seg.from+'>'+seg.to, strength=clamp(1-(simTime-seg.end)/160,0,1);
          const prior=recent.get(route);if(!prior||prior.strength<strength)recent.set(route,{seg,r,strength});
        }
      }
      recent.forEach(({seg,r,strength})=>{
        const points=Array.from({length:29},(_,i)=>edgePoint(seg.from,seg.to,i/28));
        ctx.save();ctx.shadowColor=r.color;ctx.shadowBlur=12;path(points,r.color,null,1.8,.5*strength);ctx.restore();
        const phase=clamp((simTime-seg.start)/(seg.end-seg.start+150),0,1);
        const p=edgePoint(seg.from,seg.to,phase);glowDot(p.x,p.y,r.color,2.4,.8*strength);
      });
    }
    for(const r of stats.active){const seg=r.segments.find(s=>s.start<=simTime&&simTime<s.end);if(!seg)continue;activeNodes[seg.from]=(activeNodes[seg.from]||0)+1;activeNodes[seg.to]=(activeNodes[seg.to]||0)+1;
      const t=clamp((simTime-seg.start)/(seg.end-seg.start),0,1),point=edgePoint(seg.from,seg.to,t);
      if(seg.from!==seg.to){const trail=Array.from({length:7},(_,i)=>edgePoint(seg.from,seg.to,clamp(t-(6-i)*.037,0,1)));ctx.save();ctx.shadowColor=r.color;ctx.shadowBlur=9;path(trail,r.color,null,2.2,.75);ctx.restore();}
      glowDot(point.x,point.y,r.color,2.5,.95);
    }
    // Idle electrons suggest available routes before a visitor runs the demo.
    if(!running&&!started&&!reduced.matches){
      edges.forEach(([a,b],i)=>{const t=(now*.00020+i*.21)%1,p=edgePoint(a,b,t);glowDot(p.x,p.y,i>3?'#c5a1ff':'#70eaff',1.7,.42);});
    }
    keys.slice().sort((a,b)=>positions[a].y-positions[b].y).forEach(k=>drawNode(k,positions[k],now,activeNodes[k]||0));
  }
  function schedule(){if(!raf&&visible&&!doc.hidden&&(running||!reduced.matches))raf=requestAnimationFrame(frame);}
  function frame(now){
    raf=0;if(!visible||doc.hidden){previousFrame=0;return;}
    if(running){
      if(previousFrame)elapsed+=Math.min(70,now-previousFrame);previousFrame=now;
      simTime=Math.min(model.duration,elapsed/12000*model.duration);
      if(elapsed>=12000){finish();updateUI(true);}else updateUI();timeUI();
    }
    draw(now);schedule();
  }
  nodeButtons.forEach(b=>b.addEventListener('click',()=>{inspect(b.dataset.labNode);if(reduced.matches&&ctx)draw(0);}));
  scenarioButtons.forEach(b=>b.addEventListener('click',()=>{reset(b.dataset.labScenario);timeUI();start();}));
  run.addEventListener('click',()=>{start();timeUI();});
  stage.addEventListener('pointermove',e=>{if(reduced.matches||e.pointerType==='touch')return;const r=stage.getBoundingClientRect();targetA=clamp((e.clientX-r.left)/r.width*2-1,-1,1);targetB=clamp((e.clientY-r.top)/r.height*2-1,-1,1);});
  stage.addEventListener('pointerleave',()=>{targetA=0;targetB=0;});
  new ResizeObserver(layout).observe(stage);
  new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;previousFrame=0;if(visible){if(!started&&!reduced.matches)start();schedule();}else if(raf){cancelAnimationFrame(raf);raf=0;}},{threshold:.28}).observe(stage);
  doc.addEventListener('visibilitychange',()=>{previousFrame=0;if(doc.hidden&&raf){cancelAnimationFrame(raf);raf=0;}else schedule();});
  reduced.addEventListener('change',()=>{if(reduced.matches){if(raf)cancelAnimationFrame(raf);raf=0;if(running){finish();updateUI(true);timeUI();}draw(0);}else schedule();});
  layout();reset('steady');timeUI();
})(typeof globalThis!=='undefined'?globalThis:this);
