
const $=id=>document.getElementById(id),sl=ms=>new Promise(r=>setTimeout(r,ms)),L='1234',COL={'1':'--op1','2':'--op2','3':'--op3','4':'--op4'};
const overlaySession=new URLSearchParams(window.location.search).get('overlaySession');
let animationFrame=0;
// ---- sonido (se genera en el navegador, sin archivos) ----
let ac,mg;
function audio(){if(!ac){ac=new(window.AudioContext||window.webkitAudioContext)();const c=ac.createDynamicsCompressor();mg=ac.createGain();mg.gain.value=.88;mg.connect(c);c.connect(ac.destination)}
 if(ac.state==='suspended')ac.resume().catch(()=>{});return ac.state==='running'}
function tone(f,t,d,ty,g){if(!audio())return;const o=ac.createOscillator(),v=ac.createGain(),T=ac.currentTime+t;o.type=ty;o.frequency.value=f;
 v.gain.setValueAtTime(0,T);v.gain.linearRampToValueAtTime(g,T+.005);v.gain.exponentialRampToValueAtTime(.0001,T+d);o.connect(v);v.connect(mg);o.start(T);o.stop(T+d+.05)}
function whoosh(){if(!audio())return;const n=ac.sampleRate*.6,b=ac.createBuffer(1,n,ac.sampleRate),a=b.getChannelData(0);for(let i=0;i<n;i++)a[i]=(Math.random()*2-1)*Math.sin(Math.PI*i/n);
 const s=ac.createBufferSource(),f=ac.createBiquadFilter(),v=ac.createGain();s.buffer=b;f.type='bandpass';f.Q.value=1.2;f.frequency.setValueAtTime(400,ac.currentTime);f.frequency.exponentialRampToValueAtTime(4000,ac.currentTime+.55);v.gain.value=.5;s.connect(f);f.connect(v);f.connect(mg);s.start()}
function bell(f,t,d,g){tone(f,t,d,'sine',g);tone(f*2,t,d*.6,'sine',g*.35);tone(f*3.01,t,d*.35,'sine',g*.15)}
function chipNote(f,t,d,g=.13){tone(f,t,d,'square',g);tone(f*.5,t,d,'triangle',g*.8)}
function thump(){if(!audio())return;const o=ac.createOscillator(),v=ac.createGain(),T=ac.currentTime;o.frequency.setValueAtTime(170,T);o.frequency.exponentialRampToValueAtTime(45,T+.25);
 v.gain.setValueAtTime(.55,T);v.gain.exponentialRampToValueAtTime(.0001,T+.32);o.connect(v);v.connect(mg);o.start(T);o.stop(T+.4)}
function crowd(t,d,g){if(!audio())return;const n=ac.sampleRate*d,b=ac.createBuffer(1,n,ac.sampleRate),a=b.getChannelData(0);
 for(let i=0;i<n;i++){const x=i/n;a[i]=(Math.random()*2-1)*Math.min(1,x*8)*Math.pow(1-x,1.5)*(.55+.45*Math.sin(i/ac.sampleRate*38))}
 const s=ac.createBufferSource(),f=ac.createBiquadFilter(),v=ac.createGain();s.buffer=b;f.type='bandpass';f.frequency.value=2400;f.Q.value=.6;v.gain.value=g;s.connect(f);f.connect(v);f.connect(mg);s.start(ac.currentTime+t)}
const SND={
 tic:(n,u)=>tone(n%2?1250:1900,0,.06,'square',u?.16:.09),
 buzz:()=>tone(150,0,.18,'square',.1),
 ok:full=>{thump();[523.25,659.25,783.99,1046.5].forEach((f,i)=>bell(f,.06+i*.08,1.6,.17));
  for(let i=0;i<9;i++)tone(2200+Math.random()*2400,.3+Math.random()*.8,.14,'sine',.05);if(full)crowd(.2,1.5,.16)},
 nueva:()=>{whoosh();tone(660,.35,.4,'sine',.15)},
 pop:()=>tone(880,0,.1,'sine',.1),
 victoria:()=>{
  const lead=[
   [523.25,0.00,0.11],[659.25,0.12,0.11],[783.99,0.24,0.11],[1046.50,0.36,0.20],
   [783.99,0.60,0.11],[1046.50,0.72,0.42],
   [587.33,1.22,0.11],[739.99,1.34,0.11],[880.00,1.46,0.11],[1174.66,1.58,0.20],
   [987.77,1.82,0.11],[1174.66,1.94,0.16],[1318.51,2.14,0.58]
  ];
  const arp=[
   [261.63,0.00,0.10],[329.63,0.12,0.10],[392.00,0.24,0.10],[523.25,0.36,0.18],
   [293.66,1.22,0.10],[369.99,1.34,0.10],[440.00,1.46,0.10],[587.33,1.58,0.18],
   [329.63,2.14,0.52],[659.25,2.14,0.52]
  ];
  lead.forEach(([f,t,d])=>chipNote(f,t,d,.12));
  arp.forEach(([f,t,d])=>tone(f,t,d,'triangle',.11));
  bell(1318.51,2.14,.75,.08);
 }
};
const play=(n,...a)=>{try{SND[n](...a)}catch(e){}};
['click','keydown','pointerdown'].forEach(e=>addEventListener(e,()=>{audio();$('snd').style.display='none'}));
setTimeout(()=>{audio();if(ac.state!=='running')$('snd').style.display='block'},1200);

// ---- scroll vertical automático del ranking ----
function syncRankScroll(){
 const box=$('rank-scroll'),ul=$('rank');
 if(!box||!ul)return;
 ul.classList.remove('scroll-active');
 ul.style.removeProperty('--scroll-dist');
 ul.style.removeProperty('--scroll-dur');
 void ul.offsetWidth;
 const dist=Math.max(0,ul.scrollHeight-box.clientHeight);
 if(dist>4){
  const dur=Math.max(10,Math.round(dist/22));
  ul.style.setProperty('--scroll-dist',dist+'px');
  ul.style.setProperty('--scroll-dur',dur+'s');
  ul.classList.add('scroll-active');
 }
}

// ---- confeti y estrellas ----
const cv=$('fx'),cx=cv.getContext('2d');let W,H;const P=[],CONF=[];
function rs(){W=cv.width=innerWidth;H=cv.height=innerHeight;syncRankScroll()}
addEventListener('resize',rs);rs();
for(let i=0;i<60;i++)P.push({x:Math.random(),y:Math.random(),r:.6+Math.random()*1.8,v:.00003+Math.random()*.0001,p:Math.random()*6});
const C_COLS=['#ffc83d','#ff4d6d','#38bdf8','#34d399','#c084fc','#ffffff'];
function lanzarConfeti(cantidad=95){
 for(let i=0;i<cantidad;i++){
  CONF.push({
   x:W*(0.15+Math.random()*0.7),
   y:H*(0.15+Math.random()*0.3),
   vx:(Math.random()-0.5)*11,
   vy:-4-Math.random()*8,
   w:6+Math.random()*8,
   h:4+Math.random()*6,
   rot:Math.random()*Math.PI*2,
   vr:(Math.random()-0.5)*0.25,
   col:C_COLS[Math.floor(Math.random()*C_COLS.length)],
   life:1
  });
 }
}
function animationLoop(t){
 cx.clearRect(0,0,W,H);
 for(const s of P){s.y-=s.v*16;if(s.y<0)s.y=1;cx.fillStyle='rgba(255,215,130,'+(.25+.35*Math.sin(t/700+s.p))+')';cx.beginPath();cx.arc(s.x*W,s.y*H,s.r,0,6.3);cx.fill()}
 for(let i=CONF.length-1;i>=0;i--){
  const c=CONF[i];
  c.x+=c.vx;c.y+=c.vy;c.vy+=0.26;c.vx*=0.985;c.rot+=c.vr;c.life-=0.0065;
  if(c.life<=0||c.y>H+30){CONF.splice(i,1);continue}
  cx.save();cx.translate(c.x,c.y);cx.rotate(c.rot);cx.globalAlpha=Math.max(0,c.life);
  cx.fillStyle=c.col;cx.fillRect(-c.w/2,-c.h/2,c.w,c.h);cx.restore();
 }
 animationFrame=requestAnimationFrame(animationLoop);
}
animationFrame=requestAnimationFrame(animationLoop);

// ---- podio de fin de ronda ----
let confettiTimer=null;
function setSpot(elId,jugador){
 const el=$(elId);
 const name=jugador?(jugador.nombre||'Jugador'):'Sin jugador';
 el.querySelector('.name').textContent=Array.from(name).length>14?Array.from(name).slice(0,13).join('')+'…':name;
 el.querySelector('.pts').textContent=jugador?(jugador.puntos+' pts'):'0 pts';
 const avatarWrap=el.querySelector('.podium-avatar');
 avatarWrap.hidden=!jugador;
 mostrarAvatarJugador(jugador,avatarWrap.querySelector('.champion-avatar'),avatarWrap.querySelector('.champion-avatar-fallback'));
}
function mostrarPodio(data){
 const list=(data&&data.podio)||[];
 const rNum=data&&data.ronda?data.ronda:1;
 const rTot=data&&data.totalRondas?data.totalRondas:1;
 const sig=data&&data.siguienteRonda?data.siguienteRonda:1;
 setSpot('spot-2',list[1]||null);
 setSpot('spot-1',list[0]||null);
 setSpot('spot-3',list[2]||null);
 $('podium-badge').textContent=rTot>1?`🎉 ¡Ronda ${rNum} de ${rTot} terminada!`:'🎉 ¡Ronda terminada!';
 $('podium-title').textContent=rTot>1?`Campeones · Ronda ${rNum}`:'Campeones de la ronda';
 $('podium-ftr').textContent=rTot>1
  ?`Preparando la Ronda ${sig}…`
  :'Preparando la siguiente ronda…';
 const pod=$('podium');
 pod.classList.remove('show');
 void pod.offsetWidth;
 pod.classList.add('show');
 play('victoria');
 lanzarConfeti(110);
 clearInterval(confettiTimer);
 confettiTimer=setInterval(()=>lanzarConfeti(45),1300);
 setTimeout(()=>clearInterval(confettiTimer),7500);
}
function ocultarPodio(){
 clearInterval(confettiTimer);
 $('podium').classList.remove('show');
}

// ---- ceremonia de campeones del set ----
let championTimer=null,championAckSent=false;
function limpiarConfetiCampeon(){ $('champion-confetti').replaceChildren(); }
function crearConfetiCampeon(){
 const layer=$('champion-confetti');layer.replaceChildren();
 for(let i=0;i<62;i++){
  const piece=document.createElement('i');piece.className='champion-confetti-piece';
  piece.style.left=(Math.random()*100)+'%';
  piece.style.setProperty('--fall-time',(7+Math.random()*8)+'s');
  piece.style.setProperty('--fall-delay',(-Math.random()*12)+'s');
  piece.style.setProperty('--drift',((Math.random()-.5)*38)+'vw');
  piece.style.opacity=(.45+Math.random()*.55).toFixed(2);
  piece.style.transform=`scale(${(.55+Math.random()*.8).toFixed(2)})`;
  layer.appendChild(piece);
 }
}
function mostrarAvatarJugador(jugador,image,fallback){
 image.onload=null;image.onerror=null;image.removeAttribute('src');image.style.display='none';fallback.style.display='grid';
 image.alt=`Retrato de ${jugador&&jugador.nombre?jugador.nombre:'participante'}`;
 const value=jugador&&typeof jugador.avatar==='string'?jugador.avatar.trim():'';
 if(!value)return;
 let url;
 try{url=new URL(value,window.location.href)}catch(_e){return}
 if(url.protocol!=='http:'&&url.protocol!=='https:')return;
 const requested=url.href;
 image.onload=()=>{if(image.dataset.requested===requested){fallback.style.display='none';image.style.display='block'}};
 image.onerror=()=>{if(image.dataset.requested===requested){image.style.display='none';fallback.style.display='grid'}};
 image.dataset.requested=requested;image.src=requested;
}
function mostrarAvatarCampeon(card,jugador){
 mostrarAvatarJugador(jugador,card.querySelector('.champion-avatar'),card.querySelector('.champion-avatar-fallback'));
}
function mostrarCampeones(jugadores){
 const container=$('champion-players'),template=$('champion-player-template');
 container.replaceChildren();container.classList.toggle('co-champions',jugadores.length>1);
 container.classList.toggle('many-champions',jugadores.length>2);
 container.style.setProperty('--champion-columns',String(Math.min(3,Math.max(1,jugadores.length))));
 for(const [index,jugador] of jugadores.entries()){
  const card=template.content.firstElementChild.cloneNode(true);
  const name=jugador?(jugador.nombre||'Campeón'):'Sin participantes';
  const nameEl=card.querySelector('.champion-name');
  nameEl.textContent=Array.from(name).length>22?Array.from(name).slice(0,21).join('')+'…':name;
  nameEl.title=name;
  card.querySelector('.champion-avatar').alt=`Retrato de ${name}`;
  card.querySelector('.champion-wins').textContent=jugador
   ?`${jugador.victorias} ${jugador.victorias===1?'victoria':'victorias'} de ronda`
   :'No hubo campeón en esta ocasión.';
  card.querySelector('.champion-index').textContent=jugadores.length>1?`Co-campeón ${index+1} de ${jugadores.length}`:'';
  const suffix=`-${index}`;
  const crown=card.querySelector('.champion-crown');
  crown.querySelector('#crownGold').id=`crownGold${suffix}`;
  crown.querySelector('#crownBase').id=`crownBase${suffix}`;
  crown.querySelectorAll('[fill="url(#crownGold)"]').forEach(node=>node.setAttribute('fill',`url(#crownGold${suffix})`));
  crown.querySelectorAll('[fill="url(#crownBase)"]').forEach(node=>node.setAttribute('fill',`url(#crownBase${suffix})`));
  container.appendChild(card);
  mostrarAvatarCampeon(card,jugador);
 }
}
function finalizarCelebracionSet(){
 if(championAckSent)return;
 championAckSent=true;
 window.parent.postMessage({type:'trivia-overlay:control',session:overlaySession,action:'set_celebracion_finalizada'},window.location.origin);
}
function mostrarCampeonesSet(data,celebracionTerminada=false){
 clearTimeout(championTimer);championAckSent=!!celebracionTerminada;
 const champions=(data&&Array.isArray(data.campeones))?data.campeones:[];
 const displayed=champions.length?champions:[null];
 ocultarPodio();crearConfetiCampeon();
 $('champion-screen').classList.add('show');$('champion-screen').setAttribute('aria-hidden','false');
 $('champion-title').textContent=displayed.length>1?'¡Saluden a los campeones!':'¡Saluden al campeón!';
 mostrarCampeones(displayed);
 if(!celebracionTerminada)championTimer=setTimeout(finalizarCelebracionSet,8000);
}
function ocultarCampeonesSet(){
 clearTimeout(championTimer);championTimer=null;championAckSent=false;
 $('champion-screen').classList.remove('show');$('champion-screen').setAttribute('aria-hidden','true');
 limpiarConfetiCampeon();
}

// ---- pantalla ----
let off=0,cur=null,loop=null,last=-1,pausado=false;
let previousRankPositions=new Map(),previousRankOrder=[];

function ranking(r){
 const ul=$('rank');
 const list=Array.isArray(r)?r.slice(0,25):[];
 if(!list.length){
  if(previousRankOrder.length||!ul.querySelector('.vacio')){
   ul.replaceChildren();
   const empty=document.createElement('li');empty.className='vacio';empty.textContent='Sé el primero en responder bien 😎';ul.appendChild(empty);
  }
  previousRankPositions.clear();previousRankOrder=[];
  syncRankScroll();
  return;
 }
 ul.querySelector('.vacio')?.remove();
 const keys=list.map((player,index)=>player.id!=null?String(player.id):`name:${player.nombre||'participante'}:${index}`);
 const orderUnchanged=keys.length===previousRankOrder.length&&keys.every((key,index)=>key===previousRankOrder[index]);
 const existing=new Map([...ul.querySelectorAll('li[data-player-key]')].map(item=>[item.dataset.playerKey,item]));
 const nextPositions=new Map();
 const orderedItems=[];
 list.forEach((player,index)=>{
  const key=keys[index],position=index+1,oldPosition=previousRankPositions.get(key);
  let li=existing.get(key);
  if(li)existing.delete(key);
  else li=$('rank-player-template').content.firstElementChild.cloneNode(true);

  li.dataset.playerKey=key;
  li.classList.remove('top1','top2','top3');
  if(position===1)li.classList.add('top1');
  else if(position===2)li.classList.add('top2');
  else if(position===3)li.classList.add('top3');
  li.querySelector('.nm').textContent=player.nombre||'Invitado';
  li.querySelector('.rank-points').textContent=`${player.puntos} pts`;

  const indicator=li.querySelector('.rank-movement');
  let movement,description;
  if(oldPosition==null){movement='neutral';description=`Nueva entrada en la posición ${position}`}
  else if(oldPosition>position){movement='up';description=`Subió de la posición ${oldPosition} a la ${position}`}
  else if(oldPosition<position){movement='down';description=`Bajó de la posición ${oldPosition} a la ${position}`}
  else if(orderUnchanged&&li.dataset.movement){movement=li.dataset.movement;description=li.dataset.movementDescription}
  else{movement='neutral';description=`Mantuvo la posición ${position}`}
  indicator.className=`rank-movement ${movement}`;
  indicator.textContent=movement==='up'?'↑':movement==='down'?'↓':'→';
  indicator.setAttribute('aria-label',description);
  li.dataset.movement=movement;
  li.dataset.movementDescription=description;

  const avatarUrl=typeof player.avatar==='string'?player.avatar.trim():'';
  if(li.dataset.avatarUrl!==avatarUrl){
   const avatar=li.querySelector('.champion-avatar');
   const fallback=li.querySelector('.champion-avatar-fallback');
   mostrarAvatarJugador(player,avatar,fallback);
   li.dataset.avatarUrl=avatarUrl;
  }
  nextPositions.set(key,position);
  orderedItems.push(li);
 });

 existing.forEach(item=>item.remove());
 if(!orderUnchanged)orderedItems.forEach(item=>ul.appendChild(item));
 previousRankPositions=nextPositions;
 previousRankOrder=keys;
 requestAnimationFrame(syncRankScroll);
}

function pintar(p){
 const rTxt=(p.totalRondas&&p.totalRondas>1)?`Ronda ${p.ronda}/${p.totalRondas} · `:'';
 $('num').textContent=`${rTxt}Pregunta ${p.n} de ${p.total}`;
 const q=$('q');q.textContent=p.texto;
 let questionSize=5.1;
 q.style.fontSize=`calc(var(--u)*${questionSize})`;
 const questionBox=$('qbox'),boxStyle=getComputedStyle(questionBox);
 const availableHeight=questionBox.clientHeight-parseFloat(boxStyle.paddingTop)-parseFloat(boxStyle.paddingBottom);
 while(q.scrollHeight>availableHeight+1&&questionSize>2.4){questionSize=Math.max(2.4,questionSize-.15);q.style.fontSize=`calc(var(--u)*${questionSize})`}

 const vals=L.split('').map(k=>(p.opciones[k]||'').length);
 const maxLen=Math.max(...vals,0);
 const optSize=maxLen>46?2.65:maxLen>32?3.05:maxLen>20?3.45:3.85;

 const a=$('ans');a.innerHTML='';L.split('').forEach((k,i)=>{
  const d=document.createElement('div');d.className='opt in';d.style.setProperty('--i',i);d.dataset.k=k;
d.innerHTML='<div class="box"><i>'+(i+1)+')</i><span class="tx"></span><span class="pc"></span></div>';

 d.querySelector('.box').style.backgroundColor='var('+COL[k]+')';
  const tx=d.querySelector('.tx');
  tx.textContent=p.opciones[k];
  tx.style.fontSize=`calc(var(--u)*${optSize})`;
  a.appendChild(d);
 });
 $('qbox').className='in';
}

function iniciarReloj(p){
 clearInterval(loop);
 loop=setInterval(()=>{
  if(pausado)return;
  const r=(p.endsAt-(Date.now()+off))/1000,s=Math.max(0,Math.ceil(r));$('t').textContent=s;
  $('ring').style.strokeDashoffset=552.92*(1-Math.max(0,r)/p.segundos);$('ring').style.stroke=r<=5?'#ff4d4d':'#ffc83d';
  if(s!==last&&s>0){last=s;play('tic',s,s<=5);$('timer').classList.toggle('hurry',s<=5)}
  if(r<=0){clearInterval(loop);play('buzz')}
 },100);
}

function animarSalidaPregunta(){
 if(!$('ans').children.length)return false;
 play('nueva');
 $('qbox').className='out';
 [...$('ans').children].forEach((e,i)=>{e.style.animation='fuera .5s '+i*.06+'s ease-in forwards'});
 return true;
}

async function pregunta(p,anim=true){
 ocultarPodio();
 ocultarCampeonesSet();
 if(p&&p.n===1)ranking([]);
 off=p.ahora-Date.now();cur=p;last=-1;clearInterval(loop);
 if(anim&&animarSalidaPregunta())await sl(650);
 pintar(p);$('cnt').textContent='';$('fact').classList.remove('show');$('fact').textContent='';$('timer').classList.remove('hurry');$('ans').classList.add('ticking');
 iniciarReloj(p);
}

function aplicarConfiguracionJuego(configuracion){
 if(!configuracion||typeof configuracion.tituloJuego!=='string')return;
 const titulo=configuracion.tituloJuego;
 const gameTitle=titulo.trim()||'TRIVIA EN VIVO';
 const category=document.documentElement.dataset.category||'General';
 const title=/\bde$/i.test(gameTitle)?`${gameTitle} ${category}?`:`${gameTitle} · ${category}`;
 const heading=$('hook-title');
 let titleSize=Math.max(4.4,Math.min(7.3,280/Math.max(Array.from(title).length,1)));
 heading.textContent=title;
 heading.setAttribute('aria-label',title);
 const titleFits=()=>{
  const range=document.createRange();range.selectNodeContents(heading);
  const lines=new Set(Array.from(range.getClientRects(),rect=>Math.round(rect.top)));
  return lines.size<=2&&heading.scrollHeight<=heading.clientHeight+1;
 };
 heading.style.fontSize=`calc(var(--u)*${titleSize})`;
 while(!titleFits()&&titleSize>4.4){titleSize=Math.max(4.4,titleSize-.15);heading.style.fontSize=`calc(var(--u)*${titleSize})`}
}

function revelar(v){
 if(v.dato){$('fact').textContent='💡 '+v.dato;$('fact').classList.add('show')}
 else{$('fact').classList.remove('show');$('fact').textContent=''}
 clearInterval(loop);$('t').textContent='0';$('ring').style.strokeDashoffset=552.92;$('timer').classList.remove('hurry');$('ans').classList.remove('ticking');
 [...$('ans').children].forEach(e=>{
  const k=e.dataset.k,ok=k===v.correcta;e.classList.add(ok?'ok':'no');e.style.animation='none';
  if(ok)e.querySelector('.box').style.backgroundColor='#1fcf55';
  e.querySelector('.pc').textContent=v.total?Math.round(100*v.conteos[k]/v.total)+'%':'';
 });
 const respuestasLabel=v.total===1?'1 persona respondió':`${v.total} personas respondieron`;
 $('cnt').textContent=v.total?`👥 ${respuestasLabel} · ${v.aciertos} acertaron 🎉`:'Nadie respondió esta vez 😅';
 setTimeout(()=>play('ok',v.aciertos>0),250);
 ranking(v.ranking);
}

function aplicarPausa(estadoPausa){
 pausado=!!estadoPausa;
 const banner=$('pause-banner');
 banner.classList.toggle('show',pausado);
 banner.setAttribute('aria-hidden',String(!pausado));
 $('ans').classList.toggle('ticking',!pausado&&!$('ans').querySelector('.ok'));
}

let cola=[],mostrando=false;

async function toast(){
 mostrando=true;
 while(cola.length){
  const t=$('toast'),nombre=cola.shift();
  t.innerHTML='👋 ¡Bienvenido/a, <span class="u-name"></span>! Escribe 1, 2, 3 o 4';
  t.querySelector('.u-name').textContent=nombre;
  t.classList.add('on');
  play('pop');
  await sl(3200);
  t.classList.remove('on');
  await sl(600);
 }
 mostrando=false;
}

let overlayInitialized=false,overlayDestroyed=false;
function renderSnapshot(state){
 if(!state||typeof state!=='object')return;
 const displayPhase=state.pausado?(state.faseAntesPausa||state.fase):state.fase;
 aplicarConfiguracionJuego(state.configuracion);
 ranking(state.ranking);
 if(displayPhase==='fin_ronda'&&state.podio){
  ocultarCampeonesSet();mostrarPodio(state.podio);aplicarPausa(!!state.pausado);return;
 }
 if(displayPhase==='set_completado'&&state.resultadoSet){
  mostrarCampeonesSet(state.resultadoSet,!!state.celebracionTerminada);return;
 }
 ocultarPodio();ocultarCampeonesSet();
 if(state.pregunta){
  let displayQuestion=state.pregunta;
  if(state.pausado&&state.faseAntesPausa==='pregunta'&&Number.isFinite(state.restanteMs)){
   const ahora=Date.now();
   displayQuestion={...displayQuestion,endsAt:ahora+Math.max(0,state.restanteMs),ahora};
  }
  pregunta(displayQuestion,false);
  if(displayPhase==='revelar'&&state.reveal)revelar(state.reveal);
  else $('cnt').textContent=state.n?`${state.n} han respondido`:'';
 }
 aplicarPausa(!!state.pausado||state.fase==='pausa');
}

function updateOverlay(state){
 if(!state||typeof state!=='object')return;
 const event=state.event;
 if(!event||!event.name){renderSnapshot(state);return}
 switch(event.name){
  case 'estado':renderSnapshot(state);break;
  case 'pregunta':pregunta(event.payload||state.pregunta);break;
  case 'pregunta_salida':animarSalidaPregunta();break;
  case 'reanudar_pregunta':{
   const data=event.payload||{};
   if(!cur||!data.endsAt)return;
   off=data.ahora-Date.now();
   cur={...cur,...data};iniciarReloj(cur);
   if(pausado){$('t').textContent=cur.segundos;$('ring').style.strokeDashoffset=0}
   break;
  }
  case 'configuracion_juego':aplicarConfiguracionJuego(state.configuracion);break;
  case 'pausa':aplicarPausa(!!(event.payload&&event.payload.pausado));break;
  case 'revelar':revelar(event.payload||state.reveal);break;
  case 'fin_ronda':mostrarPodio(event.payload||state.podio);break;
  case 'set_completado':mostrarCampeonesSet(event.payload||state.resultadoSet);break;
  case 'ranking':ranking(state.ranking);break;
  case 'conteo':$('cnt').textContent=`👥 ${state.n}${state.n===1?' persona ha respondido':' personas han respondido'}`;break;
  case 'bienvenida':{
   const nombre=event.payload&&event.payload.nombre;
   if(nombre&&cola.length<2)cola.push(nombre);
   if(!mostrando&&cola.length)toast();
   break;
  }
 }
}

function destroyOverlay(){
 if(overlayDestroyed)return;
 overlayDestroyed=true;
 clearInterval(loop);clearInterval(confettiTimer);clearTimeout(championTimer);
 if(animationFrame)cancelAnimationFrame(animationFrame);
 removeEventListener('message',handleOverlayMessage);
}

function handleOverlayMessage(event){
 if(event.origin!==window.location.origin||event.source!==window.parent)return;
 const message=event.data;
 if(!message||typeof message!=='object'||message.session!==overlaySession)return;
 if(message.type==='trivia-overlay:init'){
  try{
   window.TriviaOverlay.init(message.state);
   overlayInitialized=true;
   window.parent.postMessage({type:'trivia-overlay:initialized',session:overlaySession},window.location.origin);
  }catch(error){
   window.parent.postMessage({type:'trivia-overlay:error',session:overlaySession,message:String(error&&error.message||error)},window.location.origin);
  }
 }else if(message.type==='trivia-overlay:update'&&overlayInitialized){
  try{window.TriviaOverlay.update({...message.state,event:message.event})}
  catch(error){window.parent.postMessage({type:'trivia-overlay:error',session:overlaySession,message:String(error&&error.message||error)},window.location.origin)}
 }
}

window.TriviaOverlay={
 init:renderSnapshot,
 update:updateOverlay,
 setTitle:(title,_subtitle)=>aplicarConfiguracionJuego({tituloJuego:title}),
 setQuestion:(question,counter)=>{
  const normalized={...question,...(counter&&typeof counter==='object'?counter:{})};
  pregunta(normalized,false);
 },
 setAnswers:(answers,correctOption)=>{
  if(!cur||!answers||typeof answers!=='object')return;
  cur={...cur,opciones:answers};pintar(cur);
  if(correctOption)revelar({correcta:String(correctOption),conteos:{1:0,2:0,3:0,4:0},total:0,aciertos:0,ranking:[]});
 },
 setTimer:(seconds,maxSeconds)=>{
  const duration=Math.max(0,Number(maxSeconds)||0),remaining=Math.max(0,Number(seconds)||0);
  $('t').textContent=String(Math.ceil(remaining));
  $('ring').style.strokeDashoffset=duration?552.92*(1-Math.min(1,remaining/duration)):552.92;
 },
 setLeaderboard:players=>ranking(players),
 updatePlayer:(rank,playerData)=>{
  const players=[...$('rank').querySelectorAll('li[data-player-key]')].map(item=>({
   id:item.dataset.playerKey,nombre:item.querySelector('.nm').textContent,
   puntos:Number.parseInt(item.querySelector('.rank-points').textContent,10)||0
  }));
  if(!playerData)return;
  const index=players.findIndex(player=>String(player.id)===String(playerData.id));
  if(index>=0)players[index]={...players[index],...playerData};
  else players.splice(Math.max(0,Number(rank)-1),0,playerData);
  ranking(players);
 },
 destroy:destroyOverlay
};

addEventListener('message',handleOverlayMessage);
addEventListener('pagehide',destroyOverlay,{once:true});
if(!overlaySession)throw new Error('Missing overlay session token.');
window.parent.postMessage({type:'trivia-overlay:ready',session:overlaySession},window.location.origin);
