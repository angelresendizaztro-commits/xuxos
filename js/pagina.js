{
const WA='524423218464';
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>'$'+n.toLocaleString('es-MX');
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Menú (precios de la carta) */
const M=[
 {id:'tacos',n:'Tacos',t:'Tacos al carbón',sub:'Precio por taco.',items:[['Jalapeño XuxoSpecial',69,'Queso + carne',1],['Tocineta',52,'',1],['Arrachera',50],['Asada',42],['Bistec',42],['Chorizo',39],['Pastor',39]],ups:[['Quesadilla',15],['Volcán',20],['Gringa',30]]},
 {id:'burger',n:'Hamburguesa',t:'Hamburguesa',sub:'',items:[['Tocineta o Arrachera',146,'Pan tipo brioche con 220 g de carne cortada en bastones, aderezo de la casa, lechuga y queso.']]},
 {id:'kilo',n:'Por kilo',t:'Por kilo',sub:'Toca el precio de medio kilo o de kilo para agregarlo.',kilo:[['Tocineta',255,499],['Arrachera',250,479],['Asada',220,409],['Bistec',220,409],['Pastor',200,389],['Chorizo',200,389]]},
 {id:'comp',n:'Complementos',t:'Complementos',sub:'',items:[['Orden de cebollitas o nopales',45],['Jalapeño light con queso',30],['Quesadilla',20]]},
 {id:'beb',n:'Bebidas',t:'Bebidas',sub:'',items:[['Refresco',35],['Agua chica',35],['Agua grande',50],['Rusa',45],['Limonada',45],['Limonada especial',50]]}
];
const IDX={};
M.forEach(c=>{
  (c.items||[]).forEach((it,i)=>IDX[c.id+'-'+i]={name:(c.id==='tacos'?'Taco ':c.id==='burger'?'Hamburguesa ':'')+it[0],price:it[1],sub:c.t});
  (c.ups||[]).forEach((it,i)=>IDX[c.id+'-u'+i]={name:'Mejora a '+it[0],price:it[1],sub:'Extra por taco'});
  (c.kilo||[]).forEach((it,i)=>{IDX['kilo-h'+i]={name:it[0]+' ½ kg',price:it[1],sub:'Por kilo'};IDX['kilo-k'+i]={name:it[0]+' 1 kg',price:it[2],sub:'Por kilo'};});
});

const addBtn=(k,label)=>`<button class="add" type="button" data-k="${k}" aria-label="Agregar ${esc(label)}">${'<i class="fa-solid fa-plus"></i><span></span>'}</button>`;
const item=(k,n,p,d,hot,plus)=>`<div class="item"><span class="n">${esc(n)}${hot?'<i class="fa-solid fa-fire" title="Especial"></i>':''}${d?`<small>${esc(d)}</small>`:''}</span><span class="p">${plus?'+':''}${money(p)}</span>${addBtn(k,n)}</div>`;
const panelHTML=c=>{
  let h=`<h3>${esc(c.t)}</h3>${c.sub?`<p class="sub">${esc(c.sub)}</p>`:''}`;
  if(c.items)h+=`<div class="items ${c.items.length>3?'two':''}">${c.items.map((it,i)=>item(c.id+'-'+i,it[0],it[1],it[2],it[3])).join('')}</div>`;
  if(c.ups)h+=`<div class="ups"><h4>¡Mejóralos!</h4><p>Convierte cualquier taco. Precio extra por taco.</p><div class="items two">${c.ups.map((it,i)=>item(c.id+'-u'+i,it[0],it[1],'',0,1)).join('')}</div></div>`;
  if(c.kilo)h+=`<table class="kilo"><thead><tr><th>Carne</th><th>½ kg</th><th>1 kg</th></tr></thead><tbody>${c.kilo.map((it,i)=>`<tr><td>${esc(it[0])}</td><td><button class="add" type="button" data-k="kilo-h${i}" aria-label="Agregar ${esc(it[0])} medio kilo">${money(it[1])} <span></span></button></td><td><button class="add" type="button" data-k="kilo-k${i}" aria-label="Agregar ${esc(it[0])} un kilo">${money(it[2])} <span></span></button></td></tr>`).join('')}</tbody></table>`;
  return h;
};
let cur=0;
const tabs=$('tabs'),panel=$('panel');
tabs.innerHTML=M.map((c,i)=>`<button type="button" role="tab" id="tab-${c.id}" aria-selected="${i===0}">${esc(c.n)}</button>`).join('');
const show=i=>{
  cur=i;
  [...tabs.children].forEach((b,j)=>b.setAttribute('aria-selected',j===i));
  panel.innerHTML=panelHTML(M[i]);
  panel.setAttribute('aria-labelledby','tab-'+M[i].id);
  panel.classList.remove('swap');void panel.offsetWidth;panel.classList.add('swap');
  paint();
};
tabs.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const i=[...tabs.children].indexOf(b);show(i);b.scrollIntoView({block:'nearest',inline:'center',behavior:reduce?'auto':'smooth'});});
tabs.addEventListener('keydown',e=>{if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return;const i=(cur+(e.key==='ArrowRight'?1:-1)+M.length)%M.length;show(i);tabs.children[i].focus();});

/* Marquesina */
const mqWords=['Tacos al carbón','Jalapeño XuxoSpecial','Arrachera','Tocineta','Hamburguesa brioche','Por kilo','Gringas','Volcanes','Limonada especial'];
const half=mqWords.map(w=>`<span>${esc(w)}<i class="fa-solid fa-fire"></i></span>`).join('');
$('mq').innerHTML=half+half;

/* Pedido */
let cart={};
try{const s=JSON.parse(localStorage.getItem('xuxos-cart2')||'{}');for(const k in s)if(IDX[k]&&s[k]>0)cart[k]=Math.min(99,s[k]|0)}catch(e){}
const save=()=>{try{localStorage.setItem('xuxos-cart2',JSON.stringify(cart))}catch(e){}};
const count=()=>Object.values(cart).reduce((a,b)=>a+b,0);
const total=()=>Object.entries(cart).reduce((a,[k,q])=>a+IDX[k].price*q,0);
const msg=()=>{
  const L=Object.entries(cart).map(([k,q])=>`• ${q} x ${IDX[k].name} = ${money(IDX[k].price*q)}`);
  let t='¡Hola! Quiero hacer un pedido para llevar:\n'+L.join('\n')+'\nTotal estimado: '+money(total());
  const n=$('fname').value.trim(),h=$('ftime').value.trim(),o=$('fnote').value.trim();
  if(n)t+='\nNombre: '+n;if(h)t+='\nPaso a recoger: '+h;if(o)t+='\nNotas: '+o;
  return 'https://wa.me/'+WA+'?text='+encodeURIComponent(t);
};
function paint(){
  document.querySelectorAll('.add[data-k]').forEach(b=>{const q=cart[b.dataset.k]||0;b.classList.toggle('has',q>0);const s=b.querySelector('span');if(s)s.textContent=q?(b.closest('.kilo')?'×'+q:q):'';});
  const c=count();
  $('cartbtn').classList.toggle('show',c>0);
  $('ccount').textContent=c;$('ctotal').textContent=money(total());$('dtotal').textContent=money(total());
  const ks=Object.keys(cart);
  $('lines').innerHTML=ks.length?ks.map(k=>`<div class="line"><span class="n">${esc(IDX[k].name)}<small>${esc(IDX[k].sub)} · ${money(IDX[k].price)}</small></span><div class="qty"><button type="button" data-d="-1" data-k="${k}" aria-label="Quitar uno">−</button><span>${cart[k]}</span><button type="button" data-d="1" data-k="${k}" aria-label="Agregar uno">+</button></div></div>`).join(''):'<p class="empty">Tu pedido está vacío. Toca + en el menú para agregar.</p>';
  $('send').href=msg();
  save();
}
const change=(k,d,btn)=>{cart[k]=Math.max(0,Math.min(99,(cart[k]||0)+d));if(!cart[k])delete cart[k];paint();if(btn&&d>0&&!reduce){btn.classList.remove('bump');void btn.offsetWidth;btn.classList.add('bump');}};
document.addEventListener('click',e=>{const b=e.target.closest('.add[data-k]');if(b)change(b.dataset.k,1,b);});
$('lines').addEventListener('click',e=>{const b=e.target.closest('button[data-d]');if(b)change(b.dataset.k,+b.dataset.d);});
const dlg=$('dlg');
$('cartbtn').onclick=()=>{paint();if(dlg.showModal)dlg.showModal();else dlg.setAttribute('open','');};
$('close').onclick=()=>{if(dlg.close)dlg.close();else dlg.removeAttribute('open');};
dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close();});
['fname','ftime','fnote'].forEach(id=>$(id).addEventListener('input',()=>{$('send').href=msg();}));
$('send').addEventListener('click',e=>{if(!count())e.preventDefault();});
$('clear').onclick=()=>{cart={};paint();};

/* Horario en hora de Querétaro */
const DAYS=['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
let now;
try{const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Mexico_City',weekday:'short',hour:'numeric',minute:'numeric',hourCycle:'h23'}).formatToParts(new Date()).map(x=>[x.type,x.value]));now={d:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(p.weekday),m:(+p.hour%24)*60+(+p.minute)};}
catch(e){const d=new Date();now={d:d.getDay(),m:d.getHours()*60+d.getMinutes()};}
const openDay=d=>d!==1,O=900,C=1320;
$('hours').innerHTML=[2,3,4,5,6,0,1].map(d=>`<tr class="${d===now.d?'today':''} ${openDay(d)?'':'off'}"><td>${DAYS[d]}</td><td>${openDay(d)?'3:00 PM – 10:00 PM':'Cerrado por descanso'}</td></tr>`).join('');
const st=$('status'),sl=st.querySelector('span');
if(now.d>=0){
  const isOpen=openDay(now.d)&&now.m>=O&&now.m<C;
  st.classList.toggle('open',isOpen);
  if(isOpen)sl.textContent='Abierto ahora · hasta 10 PM';
  else if(openDay(now.d)&&now.m<O)sl.textContent='Hoy abrimos a las 3 PM';
  else{let n=(now.d+1)%7;if(!openDay(n))n=(n+1)%7;sl.textContent=n===(now.d+1)%7?'Mañana abrimos a las 3 PM':'Abrimos el '+DAYS[n].toLowerCase()+' a las 3 PM';}
}
$('yr').textContent=new Date().getFullYear();

/* Aparecer al hacer scroll */
const rvs=document.querySelectorAll('.rv');
if('IntersectionObserver' in window&&!reduce){
  const io=new IntersectionObserver(es=>es.forEach(en=>{if(en.isIntersecting){en.target.classList.add('in');io.unobserve(en.target);}}),{threshold:.15,rootMargin:'0px 0px -40px 0px'});
  rvs.forEach(el=>io.observe(el));
}else rvs.forEach(el=>el.classList.add('in'));

/* Encabezado al hacer scroll */
const top=$('top');
addEventListener('scroll',()=>top.classList.toggle('sc',scrollY>20),{passive:true});

/* Brasas */
const cv=$('embers'),ctx=cv.getContext&&cv.getContext('2d');
if(ctx&&!reduce){
  let W=0,H=0,P=[],run=true;
  const size=()=>{const r=cv.getBoundingClientRect(),dpr=Math.min(2,devicePixelRatio||1);W=r.width;H=r.height;cv.width=W*dpr;cv.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);};
  const ro=new ResizeObserver(size);ro.observe(cv);size();
  const spawn=()=>({x:Math.random()*W,y:H+10,r:Math.random()*2.2+.6,vy:-(Math.random()*.9+.4),vx:(Math.random()-.5)*.4,life:0,max:Math.random()*260+160,h:Math.random()*40+10});
  for(let i=0;i<60;i++){const p=spawn();p.y=Math.random()*H;P.push(p);}
  const vis=new IntersectionObserver(es=>{run=es[0].isIntersecting;if(run)requestAnimationFrame(tick);});vis.observe(cv);
  function tick(){
    if(!run)return;
    ctx.clearRect(0,0,W,H);
    ctx.globalCompositeOperation='lighter';
    for(const p of P){
      p.life++;p.x+=p.vx+Math.sin((p.life+p.h)*.03)*.3;p.y+=p.vy;
      const a=Math.max(0,1-p.life/p.max);
      ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,6.283);
      ctx.fillStyle=`hsla(${p.h},100%,60%,${a*.9})`;ctx.shadowBlur=8;ctx.shadowColor=`hsla(${p.h},100%,55%,${a})`;ctx.fill();
      if(p.life>p.max||p.y<-10)Object.assign(p,spawn());
    }
    ctx.shadowBlur=0;ctx.globalCompositeOperation='source-over';
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

/* Inclinación suave de tarjetas favoritas */
if(!reduce&&matchMedia('(hover:hover)').matches){
  document.querySelectorAll('.fav').forEach(c=>{
    c.addEventListener('pointermove',e=>{const r=c.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;c.style.transform=`translate(-3px,-3px) rotateX(${-y*6}deg) rotateY(${x*6}deg)`;});
    c.addEventListener('pointerleave',()=>{c.style.transform='';});
  });
}

/* Galería: foto en grande */
const lb=document.getElementById('lb'),lbimg=document.getElementById('lbimg'),lbcap=document.getElementById('lbcap');
document.querySelectorAll('.g').forEach(g=>g.addEventListener('click',()=>{
  const im=g.querySelector('img');lbimg.src=im.src;lbimg.alt=im.alt;lbcap.textContent=g.dataset.cap||'';
  if(lb.showModal)lb.showModal();else lb.setAttribute('open','');
}));
lb.querySelector('.lbx').addEventListener('click',()=>lb.close());
lb.addEventListener('click',e=>{if(e.target===lb)lb.close();});

show(0);
}
