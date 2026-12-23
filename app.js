(function(){
'use strict';

/* ============================================================
   MOUVEMENT : micro-moteur de tweens (≈ 2 Ko) qui remplace GSAP.
   Il ne gère que ce dont le site a besoin : nombres, couleurs,
   transformations CSS, délais, easings, timelines et annulation.
   ============================================================ */
const gsap=(()=>{
  const pow=n=>({
    in:t=>Math.pow(t,n),
    out:t=>1-Math.pow(1-t,n),
    inOut:t=>t<.5?Math.pow(2,n-1)*Math.pow(t,n):1-Math.pow(-2*t+2,n)/2
  });
  const id=t=>t;
  const EASE={none:{in:id,out:id,inOut:id},linear:{in:id,out:id,inOut:id},power0:{in:id,out:id,inOut:id},power1:pow(2),power2:pow(3),power3:pow(4),power4:pow(5)};
  const cache={};
  function ease(spec){
    if(!spec)return id;
    if(cache[spec])return cache[spec];
    const m=/^([a-z0-9]+)(?:\.([a-z]+))?(?:\(([^)]*)\))?$/i.exec(spec)||[];
    const fam=(m[1]||'none').toLowerCase(),dir=(m[2]||'out').toLowerCase(),args=(m[3]||'').split(',').filter(Boolean).map(Number),fn=EASE[fam]||EASE.none;
    let f;
    if(dir==='in')f=fn.in;else if(dir==='inOut')f=fn.inOut;else f=fn.out;
    if(fam==='back'){
      const s=args.length?args[0]:1.70158;
      f=dir==='in'?(t=>t*t*((s+1)*t-s)):dir==='inOut'?(t=>t<.5?Math.pow(2*t,2)*((s*1.525+1)*2*t-s*1.525)/2:(Math.pow(2*t-2,2)*((s*1.525+1)*(2*t-2)+s*1.525)+2)/2):(t=>1+(s+1)*Math.pow(t-1,3)+s*Math.pow(t-1,2));
    }else if(fam==='elastic'){
      const a=Math.max(1,args.length?args[0]:1),p=args.length>1?args[1]:.3,c=Math.PI*2/p,ph=p/4,s=a===1?0:(p/c)*Math.asin(1/a);
      f=dir==='in'?(t=>t===0||t===1?t:-a*Math.pow(2,10*t-10)*Math.sin((t*10-10-s)*c)):dir==='inOut'?(t=>t===0||t===1?t:t<.5?-(a*Math.pow(2,20*t-10)*Math.sin((20*t-10-s)*c))/2:(a*Math.pow(2,-20*t+10)*Math.sin((20*t-10-s)*c))/2+.5):(t=>t===0||t===1?t:a*Math.pow(2,-10*t)*Math.sin((t-s)*c)+1);
    }
    cache[spec]=f;return f;
  }
  const tweens=new Set();let raf=0;
  const now=()=>performance.now();
  function tick(ts){
    raf=0;
    for(const tw of Array.from(tweens)){
      try{tw.step(ts);}catch(e){tw.dead=true;tweens.delete(tw);}
    }
    if(tweens.size)raf=requestAnimationFrame(tick);
  }
  function kick(){if(!raf)raf=requestAnimationFrame(tick);}
  const cssState=new WeakMap();
  function cst(el){let s=cssState.get(el);if(!s){s={x:0,y:0,scale:1};cssState.set(el,s);}return s;}
  function applyTransform(el){const s=cst(el);el.style.transform='translate('+s.x.toFixed(3)+'px,'+s.y.toFixed(3)+'px) scale('+s.scale.toFixed(5)+')';}
  const isEl=t=>t&&t.nodeType===1;
  function parseColor(v){
    if(Array.isArray(v))return v;
    v=String(v).trim();
    if(v==='transparent')return [0,0,0,0];
    if(v[0]==='#'){
      let h=v.slice(1);if(h.length===3||h.length===4)h=h.split('').map(c=>c+c).join('');
      return [parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16),h.length>=8?parseInt(h.slice(6,8),16)/255:1];
    }
    const m=/rgba?\(([^)]+)\)/.exec(v);if(!m)return [0,0,0,1];
    const q=m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    return [q[0]||0,q[1]||0,q[2]||0,q.length>3?q[3]:1];
  }
  const colorProps={backgroundColor:1,color:1,borderColor:1};
  function readVal(el,prop){
    if(isEl(el)){
      if(prop==='autoAlpha'||prop==='opacity'){const v=parseFloat(getComputedStyle(el).opacity);return isNaN(v)?1:v;}
      if(prop==='scale')return cst(el).scale;
      if(prop==='x')return cst(el).x;
      if(prop==='y')return cst(el).y;
      if(colorProps[prop])return parseColor(getComputedStyle(el)[prop]);
      const v=parseFloat(getComputedStyle(el)[prop]);return isNaN(v)?0:v;
    }
    return el[prop];
  }
  function writeVal(el,prop,v){
    if(isEl(el)){
      if(prop==='autoAlpha'){el.style.opacity=Math.max(0,Math.min(1,v)).toFixed(4);el.style.visibility=v<=.001?'hidden':'visible';return;}
      if(prop==='opacity'){el.style.opacity=String(v);return;}
      if(prop==='scale'){cst(el).scale=v;applyTransform(el);return;}
      if(prop==='x'){cst(el).x=v;applyTransform(el);return;}
      if(prop==='y'){cst(el).y=v;applyTransform(el);return;}
      if(colorProps[prop]){const c=v.map((q,i)=>i<3?Math.round(q):+q.toFixed(3));el.style[prop]='rgba('+c.join(',')+')';return;}
      el.style[prop]=v;return;
    }
    el[prop]=v;
  }
  function resolve(t){
    if(typeof t==='string')return Array.from(document.querySelectorAll(t));
    if(Array.isArray(t))return t.flatMap(resolve);
    return t?[t]:[];
  }
  function endVal(start,end){
    if(typeof end==='function')end=end();
    if(typeof end==='string'&&/^[+-]=/.test(end))return start+(end[0]==='+'?1:-1)*parseFloat(end.slice(2));
    return end;
  }
  function kill(targets,props){
    const list=resolve(targets),names=props?String(props).split(/[\s,]+/).filter(Boolean):null;
    for(const tw of Array.from(tweens)){
      if(!list.some(t=>tw.targets.indexOf(t)>=0))continue;
      if(names&&!tw.props.some(p=>names.indexOf(p)>=0))continue;
      tw.dead=true;tweens.delete(tw);
    }
  }
  function makeOne(target,vars,delay,fromVars){
    delay=delay||0;vars=vars||{};
    const dur=vars.duration==null?.5:Math.max(0,vars.duration),easeFn=ease(vars.ease),from={},to={},props=[];
    const keys=Object.keys(vars).concat(fromVars?Object.keys(fromVars):[]);
    for(const k of keys){
      if(k==='duration'||k==='delay'||k==='ease'||k==='onUpdate'||k==='onComplete'||k==='stagger'||k==='immediateRender')continue;
      if(!fromVars&&!Object.prototype.hasOwnProperty.call(vars,k))continue;
      if(props.indexOf(k)>=0)continue;
      props.push(k);
    }
    for(const k of props){
      const fromHas=fromVars&&Object.prototype.hasOwnProperty.call(fromVars,k);
      const toHas=Object.prototype.hasOwnProperty.call(vars,k);
      const a=fromHas?endVal(readVal(target,k),fromVars[k]):readVal(target,k);
      const b=toHas?endVal(a,vars[k]):a;
      if(k==='autoAlpha'){from[k]=a;to[k]=b;}
      else if(colorProps[k]||(Array.isArray(a)&&Array.isArray(b))){from[k]=parseColor(a);to[k]=parseColor(b);}
      else{from[k]=+a;to[k]=+b;}
    }
    const tw={targets:[target],props,start:now()+Math.max(0,delay)*1000,dur:dur*1000,ease:easeFn,from,to,onUpdate:vars.onUpdate,onComplete:vars.onComplete,dead:false};
    const a0=now();
    const paint=t=>{
      for(const k of props){
        const a=from[k],b=to[k];
        if(Array.isArray(a)){const c=[0,1,2,3];for(let i=0;i<4;i++)c[i]=a[i]+((b[i]??1)-(a[i]??1))*t;writeVal(target,k,c);}
        else writeVal(target,k,a+(b-a)*t);
      }
    };
    if(fromVars||vars.immediateRender)paint(0);
    tw.step=ts=>{
      if(tw.dead)return;
      const el=ts-tw.start;if(el<0)return;
      const p=tw.dur<=0?1:Math.min(1,el/tw.dur);
      paint(tw.ease(p));
      if(tw.onUpdate&&ts>=a0)tw.onUpdate();
      if(p>=1){tw.dead=true;tweens.delete(tw);if(tw.onComplete)tw.onComplete();}
    };
    return tw;
  }
  function add(targets,vars,delay,fromVars,overwrite){
    const list=resolve(targets);if(!list.length)return null;
    if(vars&&vars.delay)delay=(delay||0)+vars.delay;
    if(overwrite!==false){
      const skip=['duration','delay','ease','onUpdate','onComplete','stagger','immediateRender'];
      const names=Object.keys(Object.assign({},fromVars||{},vars||{})).filter(k=>skip.indexOf(k)<0);
      if(names.length)kill(list,names);
    }
    const tws=[];const st=vars&&vars.stagger;
    if(st&&list.length>1){
      const each=typeof st==='number'?st:(st.each||0),order=st.from==='random'?list.map((_,i)=>i).sort(()=>Math.random()-.5):list.map((_,i)=>i);
      order.forEach((idx,i)=>{const tw=makeOne(list[idx],vars,(delay||0)+i*each,fromVars);tws.push(tw);});
    }else list.forEach(t=>tws.push(makeOne(t,vars,delay,fromVars)));
    tws.forEach(tw=>tweens.add(tw));kick();return tws;
  }
  function to(target,vars,delay){return add(target,vars,delay,null,true);}
  function fromTo(target,fromVars,toVars,delay){return add(target,toVars,delay,fromVars,true);}
  function timeline(delay){
    const tl={_at:0,_delay:delay||0};
    tl.to=(target,vars)=>{const d=vars.duration==null?.5:vars.duration;add(target,vars,tl._delay+tl._at,null,false);tl._at+=d+(vars.delay||0);return tl;};
    return tl;
  }
  return {to,fromTo,killTweensOf:kill,timeline};
})();


/* ============================================================
   OUTILS
   ============================================================ */
const $=(s,r)=>(r||document).querySelector(s);
const $$=(s,r)=>Array.from((r||document).querySelectorAll(s));
const TAU=Math.PI*2;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
const LITE=Math.min(window.innerWidth,window.innerHeight)<620||matchMedia('(pointer: coarse)').matches;
const LOW=(navigator.hardwareConcurrency||4)<=2||(navigator.deviceMemory||4)<=2;
const CALM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const body=document.body;

/* L'état du voyage */
const S={step:'load',name:'',rhythm:null,done:{drum:false,breath:false,wish:false},shape:'tree',spin:!CALM,panel:null,back:null,photo:false,world:0,busy:false,midnightSeen:false};

function rngFrom(seed){let a=seed>>>0;return function(){a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};}
function hash(str){let h=2166136261;for(const ch of str){h^=ch.codePointAt(0);h=Math.imul(h,16777619);}return h>>>0;}
function cv(w,h){const c=document.createElement('canvas');c.width=w;c.height=h||w;return c;}

/* ---------- Le tisserand : motifs de pagne génératifs ---------- */
const PALETTES=[
  ['#15235c','#f9e6b8','#e58d1f','#b9361b'],
  ['#96260f','#f8c94a','#14264a','#fdf0d2'],
  ['#0d533b','#f7bb25','#cc3b1e','#fdf0d2'],
  ['#e79d16','#5c1422','#12445a','#fff4d8'],
  ['#631a47','#f4ab3b','#1f8379','#fdf0d2'],
  ['#0b6a78','#f9d86f','#ad2d1c','#fff4d8'],
  ['#cf4919','#fff0cf','#1c2f6b','#f6b82c'],
  ['#1d1410','#f3ac2b','#bd371b','#f9e6b8']
];
function disc(c,r,col,x,y){c.fillStyle=col;c.beginPath();c.arc(x||0,y||0,r,0,TAU);c.fill();}
function motif(c,kind,r,p,n){
  let i;
  switch(kind){
    case 0: // cible aux perles
      disc(c,r*.94,p[1]);disc(c,r*.82,p[0]);
      for(i=0;i<n*2;i++){const a=i/(n*2)*TAU;disc(c,r*.07,p[1],Math.cos(a)*r*.68,Math.sin(a)*r*.68);}
      disc(c,r*.52,p[2]);disc(c,r*.36,p[1]);disc(c,r*.2,p[3]);break;
    case 1: // hibiscus
      for(i=0;i<n;i++){c.save();c.rotate(i/n*TAU);c.fillStyle=p[1];c.beginPath();c.ellipse(0,-r*.56,Math.min(r*.3,r*2.1/n),r*.4,0,0,TAU);c.fill();c.fillStyle=p[2];c.beginPath();c.ellipse(0,-r*.5,Math.min(r*.16,r*1.1/n),r*.27,0,0,TAU);c.fill();c.restore();}
      disc(c,r*.24,p[3]);disc(c,r*.11,p[0]);break;
    case 2: // soleil d'harmattan
      c.fillStyle=p[1];
      for(i=0;i<n*2;i++){c.save();c.rotate(i/(n*2)*TAU);c.beginPath();c.moveTo(-r*.8/n-r*.02,-r*.5);c.lineTo(0,-r*.97);c.lineTo(r*.8/n+r*.02,-r*.5);c.fill();c.restore();}
      disc(c,r*.52,p[2]);disc(c,r*.38,p[1]);disc(c,r*.22,p[0]);break;
    case 3: // cauris
      for(i=0;i<n;i++){c.save();c.rotate(i/n*TAU);c.translate(0,-r*.6);c.fillStyle=p[1];c.beginPath();c.ellipse(0,0,Math.min(r*.22,r*1.5/n),r*.33,0,0,TAU);c.fill();c.strokeStyle=p[0];c.lineWidth=r*.055;c.beginPath();c.moveTo(0,-r*.22);c.lineTo(0,r*.22);for(let k=-2;k<=2;k++){c.moveTo(-r*.07,k*r*.08);c.lineTo(r*.07,k*r*.08);}c.stroke();c.restore();}
      disc(c,r*.2,p[2]);disc(c,r*.09,p[1]);break;
    case 4: // losange, l'oeil
      [[.98,1],[.8,0],[.62,2],[.4,1]].forEach(d=>{const q=r*d[0];c.fillStyle=p[d[1]];c.beginPath();c.moveTo(0,-q);c.lineTo(q,0);c.lineTo(0,q);c.lineTo(-q,0);c.closePath();c.fill();});
      disc(c,r*.2,p[3]);disc(c,r*.1,p[0]);break;
    case 5: // éventail
      for(i=5;i>0;i--){c.fillStyle=[p[1],p[2],p[0],p[3],p[1]][5-i];c.beginPath();c.moveTo(0,r*.6);c.arc(0,r*.6,r*.3*i,-Math.PI*.86,-Math.PI*.14);c.closePath();c.fill();}
      disc(c,r*.13,p[0],0,r*.5);break;
    case 6: // spirale, le vent
      disc(c,r*.92,p[2]);c.strokeStyle=p[1];c.lineWidth=r*.13;c.lineCap='round';c.beginPath();
      for(i=0;i<=64;i++){const a=i/64*TAU*2.6,q=r*.07+i/64*r*.7;i?c.lineTo(Math.cos(a)*q,Math.sin(a)*q):c.moveTo(q,0);}
      c.stroke();break;
    default: // chevrons
      c.lineWidth=r*.17;c.lineJoin='miter';
      for(i=-2;i<=2;i++){c.strokeStyle=[p[1],p[2],p[3],p[2],p[1]][i+2];c.beginPath();c.moveTo(-r*.92,i*r*.32+r*.2);c.lineTo(0,i*r*.32-r*.24);c.lineTo(r*.92,i*r*.32+r*.2);c.stroke();}
  }
}
function pagne(c,w,h,o){
  const r=rngFrom((o.seed||1)+77),p=o.pal,nx=o.cells,cw=w/nx,ny=Math.max(2,Math.round(h/cw/2)*2),ch=h/ny,st=cw/5;
  c.save();
  c.fillStyle=p[0];c.fillRect(0,0,w,h);
  c.globalAlpha=.5;c.fillStyle=p[2];
  for(let y=st/2;y<h;y+=st)for(let x=st/2;x<w;x+=st){c.beginPath();c.arc(x,y,st*.13,0,TAU);c.fill();}
  c.globalAlpha=1;
  for(let j=-1;j<=ny;j++)for(let i=-1;i<=nx;i++){
    const odd=((j%2)+2)%2;
    c.save();c.translate((i+.5+(odd?.5:0))*cw,(j+.5)*ch);
    motif(c,odd&&o.kind2!=null?o.kind2:o.kind,Math.min(cw,ch)*.5*(odd&&o.kind2!=null?.82:.98),p,o.n||6);
    c.restore();
  }
  // les craquelures de la cire
  c.strokeStyle=p[1];c.globalAlpha=.26;c.lineWidth=Math.max(.6,w/640);
  for(let k=0;k<(o.crack==null?22:o.crack);k++){
    let x=r()*w,y=r()*h,a=r()*TAU;c.beginPath();c.moveTo(x,y);
    for(let q=0;q<7;q++){a+=(r()-.5)*1.1;x+=Math.cos(a)*w*.035;y+=Math.sin(a)*w*.035;c.lineTo(x,y);}
    c.stroke();
  }
  c.restore();
}
/* Un prénom donne un tissage : la même personne retrouve toujours son motif */
function weave(name){
  const n=(name||'').trim().toLowerCase(),h=hash('benin:'+n),r=rngFrom(h),len=Array.from(n).length;
  const a=Math.floor(r()*8);let b=Math.floor(r()*8);if(b===a)b=(b+3)%8;
  const pal=PALETTES[Math.floor(r()*PALETTES.length)].slice();
  if(r()>.5){const t=pal[2];pal[2]=pal[3];pal[3]=t;}
  return {seed:h,pal,kind:a,kind2:b,n:clamp(len,3,12),cells:4+Math.floor(r()*3)};
}
/* La boule : le pagne tout autour, le prénom brodé sur l'équateur */
function paintBall(canvas,name){
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height,o=weave(name);
  pagne(c,w,h,Object.assign({},o,{cells:o.cells*2,crack:30}));
  const bh=h*.27,y=h*.5-bh/2;
  c.fillStyle=o.pal[1];c.fillRect(0,y-h*.03,w,bh+h*.06);
  c.fillStyle=o.pal[0];c.fillRect(0,y,w,bh);
  c.setLineDash([w*.012,w*.008]);c.strokeStyle=o.pal[1];c.lineWidth=h*.008;
  c.beginPath();c.moveTo(0,y+h*.022);c.lineTo(w,y+h*.022);c.moveTo(0,y+bh-h*.022);c.lineTo(w,y+bh-h*.022);c.stroke();c.setLineDash([]);
  const label=(name||'').trim();
  if(label){
    let fs=h*.2;c.font='400 '+fs+'px Italiana, serif';
    const tw=c.measureText(label).width,max=w*.42;if(tw>max){fs*=max/tw;c.font='400 '+fs+'px Italiana, serif';}
    c.textAlign='center';c.textBaseline='middle';c.fillStyle=o.pal[1];c.strokeStyle=o.pal[1];c.lineWidth=fs*.035;c.lineJoin='round';
    [.25,.75].forEach(u=>{c.fillText(label,w*u,h*.505);c.strokeText(label,w*u,h*.505);});
  }
  return o;
}

/* ---------- Le Bénin : contour et villes (longitude, latitude) ---------- */
const BENIN=[[2.692,6.259],[1.865,6.142],[1.619,6.832],[1.664,9.129],[1.463,9.335],[1.425,9.825],[1.078,10.176],[.772,10.471],[.9,10.997],[1.243,11.111],[1.447,11.548],[1.936,11.641],[2.154,11.94],[2.49,12.233],[2.849,12.236],[3.611,11.66],[3.572,11.328],[3.797,10.735],[3.6,10.332],[3.705,10.063],[3.22,9.444],[2.912,9.138],[2.724,8.507],[2.749,7.871]];
const CITIES=[[2.42,6.42],[2.62,6.6],[2.09,6.42],[1.99,7.18],[1.98,7.93],[2.45,7.62],[2.63,9.34],[1.72,9.7],[1.38,10.3],[2.94,11.13],[3.3,11.72],[3.21,9.94],[2.55,8.75],[1.82,6.32],[1.76,6.75],[2.6,7.05],[2.35,8.25],[1.78,8.95],[2.44,11.4],[3.55,10.9]];
const MAP_K=.86;
const mapXY=(lon,lat)=>[(lon-2.285)*.985*MAP_K,(lat-9.19)*MAP_K+2.95];
function inBenin(lon,lat){
  let ins=false;
  for(let i=0,j=BENIN.length-1;i<BENIN.length;j=i++){
    const a=BENIN[i],b=BENIN[j];
    if((a[1]>lat)!==(b[1]>lat)&&lon<(b[0]-a[0])*(lat-a[1])/(b[1]-a[1])+a[0])ins=!ins;
  }
  return ins;
}

/* ============================================================
   SON : « We Wish You a Merry Christmas » entièrement synthétisé.
   Sous la neige, une boîte à musique. Sous l'harmattan, un balafon
   posé sur la cloche 12/8 d'Afrique de l'Ouest.
   ============================================================ */
const Son=(()=>{
  let ac=null,master,music,fx,verb,an,bins,noiseBuf,windG,windF,timer=0,step=0,nextT=0,playing=false,muted=false,duck=1,hushed=false;
  const EIGHTH=60/148/2;
  const MEL=[[62,1],[67,1],[67,.5],[69,.5],[67,.5],[66,.5],[64,1],[64,1],[64,1],[69,1],[69,.5],[71,.5],[69,.5],[67,.5],[66,1],[62,1],[62,1],[71,1],[71,.5],[72,.5],[71,.5],[69,.5],[67,1],[64,1],[62,.5],[62,.5],[64,1],[69,1],[66,1],[67,2],
    [62,1],[67,1],[67,1],[67,1],[66,2],[66,1],[67,1],[66,1],[64,1],[62,2],[69,1],[71,1],[69,1],[67,1],[74,1],[62,1],[62,.5],[62,.5],[64,1],[69,1],[66,1],[67,2]];
  const NOTES=new Array(96).fill(null);
  (()=>{let t=0;MEL.forEach(m=>{NOTES[Math.round(t*2)]=m;t+=m[1];});})();
  const CH={G:[43,59,62],C:[48,60,64],A:[45,61,64],D:[50,57,66],B:[47,63,66],E:[40,59,64]};
  const BARS=['G','C','A','D','B','E','CD','G','G','D','A','D','G','G','CD','G'];
  const BELL=[1,0,1,0,1,1,0,1,0,1,0,1];
  const hz=m=>440*Math.pow(2,(m-69)/12);

  function unlock(){
    if(!ac){
      const AC=window.AudioContext||window.webkitAudioContext,ua=navigator.userActivation;
      if(!AC||(ua&&!ua.hasBeenActive))return false;
      try{ac=new AC();}catch(e){return false;}
      const comp=ac.createDynamicsCompressor();comp.threshold.value=-14;comp.ratio.value=5;
      master=ac.createGain();master.gain.value=muted?0:.9;
      an=ac.createAnalyser();an.fftSize=256;an.smoothingTimeConstant=.78;bins=new Uint8Array(an.frequencyBinCount);
      music=ac.createGain();music.gain.value=.55;fx=ac.createGain();fx.gain.value=.9;
      const len=Math.floor(ac.sampleRate*(LITE?1:1.7)),ir=ac.createBuffer(2,len,ac.sampleRate);
      for(let ch=0;ch<2;ch++){const d=ir.getChannelData(ch);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,3.2);}
      verb=ac.createConvolver();verb.buffer=ir;const vg=ac.createGain();vg.gain.value=.32;
      verb.connect(vg);vg.connect(master);
      music.connect(master);fx.connect(master);music.connect(verb);fx.connect(verb);
      master.connect(comp);comp.connect(an);an.connect(ac.destination);
      noiseBuf=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate);const nd=noiseBuf.getChannelData(0);for(let i=0;i<nd.length;i++)nd[i]=Math.random()*2-1;
      const wn=ac.createBufferSource();wn.buffer=noiseBuf;wn.loop=true;windF=ac.createBiquadFilter();windF.type='bandpass';windF.frequency.value=380;windF.Q.value=.8;
      windG=ac.createGain();windG.gain.value=0;wn.connect(windF);windF.connect(windG);windG.connect(master);wn.start();
    }
    if(ac.state==='suspended'){const p=ac.resume();if(p&&p.catch)p.catch(()=>{});}
    return true;
  }
  function env(g,t,v,d){g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(.0002,v),t+.004);g.gain.exponentialRampToValueAtTime(.0001,t+d);}
  function tone(type,f,t,v,d,out,f2){
    const o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.setValueAtTime(f,t);
    if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d*.7);
    env(g,t,v,d);o.connect(g);g.connect(out);o.start(t);o.stop(t+d+.03);
  }
  function hiss(t,v,d,type,f,q,out){
    const s=ac.createBufferSource(),b=ac.createBiquadFilter(),g=ac.createGain();s.buffer=noiseBuf;b.type=type;b.frequency.value=f;b.Q.value=q||.8;
    env(g,t,v,d);s.connect(b);b.connect(g);g.connect(out);s.start(t,Math.random());s.stop(t+d+.03);
  }
  const musicBox=(m,t,v)=>{const f=hz(m+12);tone('sine',f,t,v*.5,1.3,music);tone('sine',f*3.01,t,v*.13,.35,music);tone('sine',f*5.4,t,v*.05,.12,music);};
  const balafon=(m,t,v,out)=>{const f=hz(m),o=out||music;tone('sine',f,t,v*.85,.5,o);tone('triangle',f*2,t,v*.16,.22,o);tone('sine',f*3.93,t,v*.3,.09,o);hiss(t,v*.12,.03,'bandpass',f*4,2,o);};
  function hit(type,t,v,out){
    const o=out||fx;
    if(type==='bass'){tone('sine',132,t,v,.5,o,52);hiss(t,v*.25,.05,'lowpass',700,.7,o);}
    else if(type==='tone'){tone('sine',262,t,v*.7,.24,o,204);tone('triangle',412,t,v*.18,.1,o);hiss(t,v*.2,.03,'bandpass',1500,1,o);}
    else{tone('triangle',430,t,v*.32,.09,o,350);hiss(t,v*.55,.075,'bandpass',2600,.9,o);}
  }
  function playStep(s,t){
    const n=NOTES[s],since=(s-2+96)%96,bar=Math.floor(since/6),q=since%6,name=BARS[bar],ch=CH[name==='CD'?(q<2?'C':'D'):name];
    if(S.world<.5){
      if(n)musicBox(n[0],t,.5);
      if(q===0)tone('sine',hz(ch[0]+12),t,.16,.7,music);
      if(q===2||q===4){musicBox(ch[1]-12,t,.12);musicBox(ch[2]-12,t,.12);}
      if(q%2===0)hiss(t,.05,.09,'highpass',7000,.7,music);
    }else{
      if(n){balafon(n[0],t,.62);balafon(n[0]-12,t,.2);if(n[1]>=2){balafon(n[0]-5,t+EIGHTH,.24);balafon(n[0],t+EIGHTH*2,.32);balafon(n[0]-5,t+EIGHTH*3,.2);}}
      if(q===0){tone('triangle',hz(ch[0]),t,.4,.42,music);hit('bass',t,.42,music);}
      if(q===3)hit('tone',t,.24,music);
      if(q===5)hit('tone',t,.17,music);
      if(q===2||q===4){balafon(ch[1],t,.13);balafon(ch[2],t,.13);}
      if(BELL[since%12]){tone('square',845,t,.022,.12,music);tone('sine',1268,t,.05,.16,music);}
      hiss(t,q%2?.035:.06,.05,'highpass',5200,.7,music);
    }
  }
  function loop(){
    if(!playing||!ac||ac.state!=='running')return;
    if(nextT<ac.currentTime)nextT=ac.currentTime+.05;
    while(nextT<ac.currentTime+.32){if(!hushed)playStep(step,nextT);step=(step+1)%96;nextT+=EIGHTH;}
  }
  function start(){if(!unlock())return;if(playing)return;playing=true;nextT=ac.currentTime+.08;clearInterval(timer);timer=setInterval(loop,90);}
  function pause(){playing=false;clearInterval(timer);if(ac)music.gain.setTargetAtTime(0,ac.currentTime,.06);}
  function resume(){if(!unlock())return;music.gain.setTargetAtTime(.55*duck,ac.currentTime,.08);start();}
  return {
    unlock,start,
    get playing(){return playing;},get muted(){return muted;},
    toggle(){playing?pause():resume();return playing;},
    mute(b){muted=b;if(ac)master.gain.setTargetAtTime(b?0:.9,ac.currentTime,.04);},
    duck(v){duck=v;if(ac&&playing)music.gain.setTargetAtTime(.55*v,ac.currentTime,.15);},
    /* le silence juste avant que le monde se retourne, puis la reprise au premier temps */
    hush(){hushed=true;},
    drop(){hushed=false;step=0;if(ac)nextT=ac.currentTime+.05;},
    hit(type,v){if(ac)hit(type,ac.currentTime+.002,v==null?.9:v);},
    wind(v){if(!ac)return;windG.gain.setTargetAtTime(v*.42,ac.currentTime,.18);windF.frequency.setTargetAtTime(300+v*640,ac.currentTime,.3);},
    boom(v){if(!ac)return;const t=ac.currentTime+.01;hiss(t,.4*v,.9,'lowpass',520,.6,fx);tone('sine',92,t,.42*v,.5,fx,38);hiss(t+.13,.07*v,.7,'highpass',4200,.7,fx);},
    bell(){if(!ac)return;const t=ac.currentTime+.01;[[.5,.3,4.6],[1,.34,3.6],[1.19,.2,3],[1.56,.12,2.2],[2,.2,2.4],[2.51,.09,1.6],[3.01,.07,1.1]].forEach(p=>tone('sine',196*p[0],t,p[1]*.7,p[2],fx));},
    chime(){if(!ac)return;const t=ac.currentTime+.01;[67,71,74,79].forEach((m,i)=>S.world>.5?balafon(m,t+i*.1,.55,fx):musicBox(m,t+i*.1,.5));},
    pluck(i){if(!ac)return;balafon([62,64,67,69,71,74,76][i%7],ac.currentTime+.005,.4,fx);},
    creak(p){if(ac)tone('triangle',150+p*170,ac.currentTime+.002,.05,.07,fx);},
    levels(){
      if(!ac||!playing||muted||ac.state!=='running')return null;
      an.getByteFrequencyData(bins);
      return [bins[1],bins[3],bins[6],bins[12],bins[26]].map((v,i)=>clamp(v/255*(1+i*.13),0,1));
    },
    sleep(b){if(!ac)return;const p=b?ac.suspend():ac.resume();if(p&&p.catch)p.catch(()=>{});}
  };
})();

/* ============================================================
   MONDE : un seul nombre, W.front, dit où en est l'onde partie du
   tam-tam. Derrière elle le Bénin, devant elle la carte postale.
   ============================================================ */
const W={front:-4,warm:0,night:0,lamp:.55,grow:0,morph:1,wind:.12,whirl:0,whirlA:0,fall:0,drift:0,beat:0,beatV:0,twist:0,twistV:0,twistSide:1,portrait:false,time:0,spinA:0,palms:[],firs:null,firList:[]};
const FRONT_SNOW=-4,FRONT_BENIN=95;
const view={az:0,azT:0,el:.02,R:11,tY:1.7,baseR:11,baseY:2.7,baseEl:.09,shake:0};
let U,renderer,scene,cam,hemi,sun,lamp;

const G_WORLD=`
uniform float uFront;uniform vec3 uOrigin;
float edgeN(vec2 p){return sin(p.x*1.7+p.y*.9)*.32+sin(p.y*2.3-p.x*.7)*.28;}
float worldMix(vec2 p){return 1.-smoothstep(uFront-1.5,uFront,length(p-uOrigin.xz)+edgeN(p));}
float frontGlow(vec2 p){float k=length(p-uOrigin.xz)+edgeN(p)-uFront+.7;return exp(-k*k*.6);}
`;
const G_NOISE=`
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y);}
`;
const G_RELIEF=`float relief(vec2 p){float r=length(p);return smoothstep(9.,36.,r)*(sin(p.x*.11+1.3)*cos(p.y*.09)+sin((p.x+p.y)*.053)*.8+.6)*1.05;}`;
const relief=(x,z)=>smooth(9,36,Math.hypot(x,z))*(Math.sin(x*.11+1.3)*Math.cos(z*.09)+Math.sin((x+z)*.053)*.8+.6)*1.05;

function mkRenderer(){
  const aa=!LITE&&!LOW;
  renderer=new THREE.WebGLRenderer({canvas:$('#scene'),antialias:aa,alpha:false,stencil:false,powerPreference:'high-performance'});
  W.maxDpr=Math.min(window.devicePixelRatio||1,LITE?1.5:LOW?1.25:1.75);
  // Départ prudent sur mobile (1,25) comme sur ordinateur (1,5) : la définition monte d'elle-même
  // jusqu'au maximum (1,5 / 1,75) si l'appareil suit le rythme, ou redescend s'il peine.
  W.dpr=Math.min(W.maxDpr,LITE||LOW?1.25:1.5);
  renderer.setClearColor('#10143a',1);
  scene=new THREE.Scene();scene.fog=new THREE.Fog('#dfe3f2',18,72);
  cam=new THREE.PerspectiveCamera(42,1,.1,320);
  const f=v=>({value:v});
  U={uTime:f(0),uFront:f(-4),uOrigin:f(new THREE.Vector3(-2.8,0,2.3)),uWarm:f(0),uNight:f(0),uLamp:f(.5),uHor:f(new THREE.Color()),uFog:f(new THREE.Vector2(18,72)),
    uSkyC:f(new THREE.Color()),uGndC:f(new THREE.Color()),uSunC:f(new THREE.Color()),uSunD:f(new THREE.Vector3(.3,.8,.6).normalize()),
    uSkyL:f(new THREE.Color()),uGndL:f(new THREE.Color()),uSunL:f(new THREE.Color()),uLampL:f(0),
    uWind:f(.12),uWhirl:f(0),uWhirlA:f(0),uFall:f(0),uDrift:f(0),uPx:f(900),uMorph:f(1),uGrow:f(0),uBeat:f(0),uTwist:f(0),uCut:f(0),uSunX:f(.36),uLampP:f(new THREE.Vector3(.4,2.6,3.6))};
  hemi=new THREE.HemisphereLight('#ffffff','#888888',.75);sun=new THREE.DirectionalLight('#ffffff',.8);
  lamp=new THREE.PointLight('#ffb155',.6,15,1.6);lamp.position.set(.4,2.6,3.6);
  scene.add(hemi,sun,lamp);
}
const pick=(...k)=>{const o={};k.forEach(n=>{o[n]=U[n];});return o;};

/* ---------- Matières légères : mêmes lumières que le monde, shaders minuscules ----------
   Les matériaux intégrés de Three.js embarquent des dizaines de Ko de GLSL (morphing,
   peau, cartes normales…) dont on n'a pas besoin : leur compilation coûte plusieurs
   secondes sur mobile. Ces deux matières compactes les remplacent à l'identique. */
let whiteTex=null;
function texWhite(){if(!whiteTex){whiteTex=new THREE.DataTexture(new Uint8Array([255,255,255,255]),1,1,THREE.RGBAFormat);whiteTex.needsUpdate=true;}return whiteTex;}
function unlit(o){
  o=o||{};const map=o.map||texWhite();
  return new THREE.ShaderMaterial({
    transparent:!!o.transparent,depthWrite:o.depthWrite!==false,depthTest:o.depthTest!==false,side:o.side||THREE.FrontSide,blending:o.blending||THREE.NormalBlending,
    uniforms:{uCol:{value:new THREE.Color(o.color==null?'#ffffff':o.color)},uOpacity:{value:o.opacity==null?1:o.opacity},uMap:{value:map},uHor:U.uHor,uFog:U.uFog,uFogOn:{value:o.fog===false?0:1}},
    vertexShader:`varying vec2 vUv;varying float vD;void main(){vUv=uv;vec4 mv=modelViewMatrix*vec4(position,1.);vD=-mv.z;gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`uniform vec3 uCol,uHor;uniform float uOpacity,uFogOn;uniform vec2 uFog;uniform sampler2D uMap;varying vec2 vUv;varying float vD;
      void main(){vec4 t=texture2D(uMap,vUv);vec4 c=vec4(uCol*t.rgb,uOpacity*t.a);
        c.rgb=mix(c.rgb,uHor,uFogOn*smoothstep(uFog.x,uFog.y,vD));
        gl_FragColor=c;}`
  });
}
function paintMat(o){
  o=o||{};const map=o.map||texWhite(),defines={};if(o.vertexColors)defines.HAS_COLOR='';
  return new THREE.ShaderMaterial({
    side:o.side||THREE.FrontSide,defines,
    uniforms:Object.assign(pick('uSkyL','uGndL','uSunL','uSunD','uHor','uFog','uLampL','uLampP'),{
      uCol:{value:new THREE.Color(o.color==null?'#ffffff':o.color)},uMap:{value:map},
      uSpec:{value:new THREE.Color(o.spec||'#000000')},uEmis:{value:new THREE.Color(o.emissive||'#000000')},uShin:{value:o.shin||1}}),
    vertexShader:`varying vec2 vUv;varying vec3 vN,vP;
      #ifdef HAS_COLOR
        attribute vec3 color;varying vec3 vC;
      #endif
      void main(){vUv=uv;
        #ifdef HAS_COLOR
          vC=color;
        #endif
        vec4 p=vec4(position,1.);vec3 n=normal;
        #ifdef USE_INSTANCING
          p=instanceMatrix*p;n=mat3(instanceMatrix)*n;
        #endif
        vec4 mv=modelViewMatrix*p;vP=mv.xyz;vN=normalize(normalMatrix*n);gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`uniform vec3 uCol,uSpec,uEmis,uSkyL,uGndL,uSunL,uSunD,uHor,uLampP;uniform vec2 uFog;uniform float uLampL,uShin;uniform sampler2D uMap;
      varying vec2 vUv;varying vec3 vN,vP;
      #ifdef HAS_COLOR
        varying vec3 vC;
      #endif
      void main(){
        vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;
        vec3 WN=normalize((vec4(N,0.)*viewMatrix).xyz);
        vec3 base=uCol*texture2D(uMap,vUv).rgb;
        #ifdef HAS_COLOR
          base*=vC;
        #endif
        vec3 V=normalize(-vP),L=normalize((viewMatrix*vec4(uSunD,0.)).xyz);
        float sd=max(dot(N,L),0.);
        vec3 li=mix(uGndL,uSkyL,WN.y*.5+.5)+uSunL*sd;
        vec3 Lp=(viewMatrix*vec4(uLampP,1.)).xyz-vP;float dd=length(Lp);Lp/=max(dd,1e-4);
        float att=pow(clamp(1.-dd/15.,0.,1.),1.6)*uLampL;
        li+=vec3(1.,.69,.33)*att*max(dot(N,Lp),0.);
        vec3 c=base*li+uEmis;
        c+=uSpec*(pow(max(dot(N,normalize(L+V)),0.),uShin)*sd+att*.5*pow(max(dot(N,normalize(Lp+V)),0.),uShin));
        gl_FragColor=vec4(mix(c,uHor,smoothstep(uFog.x,uFog.y,-vP.z)),1.);
      }`
  });
}

/* ---------- Le ciel ---------- */
function mkSky(){
  const m=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:pick('uTime','uWarm','uNight','uHor','uSunX'),
    vertexShader:`varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 vP;uniform float uTime,uWarm,uNight,uSunX;uniform vec3 uHor;${G_NOISE}
    float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h21(vec2(i,3.7)),h21(vec2(i+1.,3.7)),f);}
    void main(){
      vec3 d=normalize(vP);float h=d.y,az=atan(d.x,-d.z);
      float w=smoothstep(0.,.75,uWarm*1.7-max(h,0.)*.95+(vn(vec2(az*4.,h*6.))-.5)*.3*uWarm*(1.-uWarm)*4.);
      vec3 top=mix(vec3(.075,.13,.33),vec3(.62,.27,.15),w),mid=mix(vec3(.30,.42,.70),vec3(.94,.60,.29),w);
      top=mix(top,vec3(.026,.032,.115),uNight);mid=mix(mid,vec3(.125,.07,.21),uNight);
      vec3 c=mix(uHor,mid,smoothstep(.0,.19,h));c=mix(c,top,smoothstep(.12,.46,h));
      float day=1.-uNight;
      float band=vn(vec2(az*2.6+uTime*.02,h*9.))*.6+vn(vec2(az*6.-uTime*.03,h*22.))*.4;
      c=mix(c,uHor*1.02,band*.42*w*day*(1.-smoothstep(.05,.6,h)));
      vec3 L=normalize(vec3(uSunX,.17,-1.));float s=max(dot(d,L),0.);
      c+=vec3(1.,.72,.36)*(pow(s,18.)*.24+pow(s,140.)*.38)*w*day;
      c=mix(c,vec3(1.,.965,.85),smoothstep(.99755,.99795,s)*w*day);
      vec3 M=normalize(vec3(-uSunX*1.2,.19,-1.));float mo=smoothstep(.99905,.99930,dot(d,M));
      float bite=smoothstep(.99905,.99930,dot(d,normalize(vec3(-uSunX*1.2+.024,.206,-1.))));
      float ns=max(uNight,(1.-w)*.75);
      c+=vec3(1.,.95,.82)*mo*(1.-bite)*ns*.95+vec3(.6,.62,.9)*pow(max(dot(d,M),0.),260.)*.24*ns;
      vec3 q=d*88.;vec3 id=floor(q),f=fract(q)-.5;float rn=h21(id.xy+id.z*7.13);
      float st=step(.976,rn)*(1.-smoothstep(0.,.34,length(f)))*(.55+.45*sin(uTime*(1.+rn*3.)+rn*900.));
      c+=vec3(1.,.93,.8)*st*(uNight*1.1+(1.-w)*.45)*smoothstep(.03,.2,h);
      float r1=(.045+.105*n1(az*3.1+9.)+.03*n1(az*11.))*(1.-smoothstep(.1,.9,uWarm));
      float peak=(1.-smoothstep(r1-.006,r1,h))*step(.004,r1);
      vec3 mt=mix(vec3(.60,.70,.90),vec3(.95,.97,1.),smoothstep(.0,.07,h-r1+.075+.03*n1(az*37.)));
      c=mix(c,mix(mix(mt,uHor,.3),vec3(.1,.11,.24),uNight),peak);
      float r2=(.022+.042*n1(az*4.2+2.)+.01*n1(az*17.))*smoothstep(.15,1.,uWarm);
      c=mix(c,mix(uHor*vec3(.86,.72,.62),vec3(.12,.045,.07),uNight),(1.-smoothstep(r2-.005,r2,h))*step(.002,r2)*.85);
      gl_FragColor=vec4(c,1.);
    }`});
  const o=new THREE.Mesh(new THREE.SphereGeometry(150,LITE?28:36,LITE?18:24),m);o.renderOrder=-10;o.frustumCulled=false;scene.add(o);W.sky=o;
}

/* ---------- Le sol : neige d'un côté du front, latérite de l'autre ---------- */
function mkGround(){
  const q=LOW?56:LITE?72:104,g=new THREE.PlaneGeometry(190,190,q,q);g.rotateX(-Math.PI/2);
  const m=new THREE.ShaderMaterial({uniforms:pick('uTime','uFront','uOrigin','uNight','uHor','uLamp','uFog','uBeat'),
    vertexShader:`varying vec3 vP;${G_RELIEF}void main(){vec3 p=position;p.y+=relief(p.xz);vP=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader:`varying vec3 vP;uniform float uTime,uNight,uLamp,uBeat;uniform vec3 uHor;uniform vec2 uFog;${G_WORLD}${G_NOISE}
    void main(){
      vec2 p=vP.xz;float r=length(p),w=worldMix(p),dc=distance(vP,cameraPosition);
      float n=vn(p*.55)*.55+vn(p*2.1)*.3+vn(p*8.)*.15;
      vec3 snow=mix(vec3(.55,.65,.88),vec3(.93,.955,1.),smoothstep(.22,.72,n));
      float sp=h21(floor(p*24.));snow+=step(.985,sp)*(.5+.5*sin(uTime*2.4+sp*500.))*.4*exp(-dc*.07);
      float rip=.5+.5*sin((p.x*.55+p.y*.95+vn(p*.6)*2.6)*8.);
      vec3 earth=mix(vec3(.43,.125,.055),vec3(.86,.39,.18),n*.86+rip*.13*exp(-dc*.05));
      earth*=1.-step(.978,h21(floor(p*9.)))*.28*exp(-dc*.06);
      vec3 c=mix(snow,earth,w);
      c*=mix(vec3(1.),mix(vec3(.38,.43,.66),vec3(.42,.29,.36),w),uNight);
      c*=1.-.55*exp(-r*r*.36);
      c+=mix(vec3(1.,.72,.4),vec3(1.,.5,.16),w)*exp(-r*.44)*uLamp*(.42+uBeat*.25);
      c+=vec3(1.,.63,.17)*frontGlow(p)*1.5;
      c=mix(c,uHor,smoothstep(uFog.x,uFog.y,dc));
      gl_FragColor=vec4(c,1.);
    }`});
  W.ground=new THREE.Mesh(g,m);W.ground.frustumCulled=false;scene.add(W.ground);
}
let blobTex=null;
function blob(rx,rz,op){
  if(!blobTex){const c=cv(128),x=c.getContext('2d'),g=x.createRadialGradient(64,64,4,64,64,64);g.addColorStop(0,'rgba(30,8,4,1)');g.addColorStop(.5,'rgba(30,8,4,.5)');g.addColorStop(1,'rgba(30,8,4,0)');x.fillStyle=g;x.fillRect(0,0,128,128);blobTex=new THREE.CanvasTexture(c);}
  const m=new THREE.Mesh(new THREE.PlaneGeometry(rx*2,rz*2),unlit({map:blobTex,transparent:true,opacity:op,depthWrite:false,fog:false}));
  m.rotation.x=-Math.PI/2;m.position.y=.02;m.renderOrder=1;return m;
}

/* ---------- Flocons, puis poussière d'or : ce sont les mêmes grains ---------- */
function mkDust(){
  const N=LOW?1400:LITE?2000:5200,P=new Float32Array(N*3),A=new Float32Array(N*4),r=rngFrom(25);
  for(let i=0;i<N;i++){P[i*3]=(r()-.5)*28;P[i*3+1]=r()*12;P[i*3+2]=(r()-.5)*22+.5;for(let k=0;k<4;k++)A[i*4+k]=r();}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('aS',new THREE.BufferAttribute(A,4));
  const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:pick('uTime','uFront','uOrigin','uFall','uDrift','uWhirl','uWhirlA','uPx','uNight','uWind','uCut'),
    vertexShader:`attribute vec4 aS;uniform float uTime,uFall,uDrift,uWhirl,uWhirlA,uPx,uNight,uWind,uCut;varying float vW,vA,vG;varying vec3 vC;${G_WORLD}
    void main(){
      vec3 b=position,p;
      p.x=mod(b.x+uDrift*(.45+aS.x*.95)+14.,28.)-14.;
      p.y=mod(b.y-uFall*(.55+aS.y*.65),12.);
      p.z=b.z;
      float w=worldMix(p.xz);
      p.x+=sin(uTime*(.5+aS.z)+aS.w*6.28)*.36;
      p.z+=cos(uTime*(.4+aS.x)+aS.y*6.28)*.36;
      p.y+=sin(uTime*.7+aS.z*20.+p.x*.4)*.3*w*(1.+uWind);
      float qy=mod(b.y+uWhirlA*(.35+aS.z*.55),9.);
      float R=1.25+aS.x*1.15+qy*.2;
      float a=aS.w*6.28+atan(b.z,b.x)+uWhirlA*(2.4+aS.y*1.8)/(.8+R*.4);
      vec3 q=vec3(cos(a)*R,qy,sin(a)*R);
      float k=smoothstep(aS.w*.55,aS.w*.55+.45,uWhirl);
      p=mix(p,q,k);
      vec4 mv=viewMatrix*vec4(p,1.);
      float s=mix(.045+aS.z*aS.z*.085,.022+aS.z*aS.z*.05,w)*(1.+k*.35);
      gl_PointSize=clamp(uPx*s/-mv.z,1.4,46.);
      gl_Position=projectionMatrix*mv;
      vG=frontGlow(p.xz);vW=w;
      vA=smoothstep(1.2,4.,-mv.z)*(1.-smoothstep(10.,12.,p.y))*mix(.92,.55+.4*aS.x,w)*(1.-.35*uNight*(1.-k))*step(p.z,uCut);
      vec3 dust=mix(vec3(1.,.86,.52),vec3(1.,.62,.17),aS.y);dust=mix(dust,vec3(.70,.30,.10),step(.68,aS.x)*(1.-uNight));
      vC=mix(vec3(1.),dust,w)+vec3(1.,.7,.25)*vG;
    }`,
    fragmentShader:`varying float vW,vA,vG;varying vec3 vC;void main(){float d=length(gl_PointCoord-.5);float a=(1.-smoothstep(mix(.08,.26,vW),.5,d))*vA;if(a<.01)discard;gl_FragColor=vec4(vC,a);}`});
  W.dust=new THREE.Points(g,m);W.dust.frustumCulled=false;W.dust.renderOrder=6;scene.add(W.dust);
}

/* ---------- Décors ---------- */
function fuse(list){
  const P=[],N=[],C=[];
  list.forEach(it=>{
    const q=it.g.index?it.g.toNonIndexed():it.g,p=q.attributes.position,n=q.attributes.normal;
    for(let i=0;i<p.count;i++){
      P.push(p.getX(i),p.getY(i),p.getZ(i));N.push(n.getX(i),n.getY(i),n.getZ(i));
      const k=it.c==null?null:(typeof it.c==='function'?it.c(p.getX(i),p.getY(i),p.getZ(i)):it.c);C.push(k?k.r:1,k?k.g:1,k?k.b:1);
    }
  });
  const o=new THREE.BufferGeometry();
  o.setAttribute('position',new THREE.Float32BufferAttribute(P,3));o.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));o.setAttribute('color',new THREE.Float32BufferAttribute(C,3));
  return o;
}
const col=h=>new THREE.Color(h);
const mixC=(a,b,t)=>a.clone().lerp(b,clamp(t,0,1));

function mkFirs(){
  const dark=col('#1d4a3d'),white=col('#f4f8ff'),wood=col('#4a2c1c'),parts=[{g:new THREE.CylinderGeometry(.1,.13,.5,6).translate(0,.2,0),c:wood}];
  [[.95,1.35,.95],[.74,1.2,1.65],[.5,1.1,2.35]].forEach(q=>{const lo=q[2]-q[1]/2;parts.push({g:new THREE.ConeGeometry(q[0],q[1],9,3).translate(0,q[2],0),c:(x,y)=>mixC(dark,white,((y-lo)/q[1]-.12)*1.9)});});
  const n=LOW?14:LITE?18:26,g=fuse(parts),m=new THREE.InstancedMesh(g,paintMat({vertexColors:true}),n),r=rngFrom(12);
  m.frustumCulled=false;
  for(let i=0;i<n;i++){
    const side=i%2?1:-1,a=side*(.2+r()*1.15),d=8.5+r()*22,x=Math.sin(a)*d,z=-Math.cos(a)*d-1.5;
    W.firList.push({x,z,y:relief(x,z),s:.95+r()*1.15,ry:r()*TAU});
  }
  scene.add(m);W.firs=m;
}
function frondParts(len,drop,yaw,tilt,out){
  const n=15,a=col('#1f5b2c'),b=col('#8fae3a'),P=[],C=[];
  const ry=s=>len*(tilt*s-drop*s*s),rx=s=>len*s*(1-.12*s);
  const put=(v,t)=>{P.push(v[0]*Math.cos(yaw)-v[2]*Math.sin(yaw),v[1],v[0]*Math.sin(yaw)+v[2]*Math.cos(yaw));const k=mixC(a,b,t);C.push(k.r,k.g,k.b);};
  for(let i=1;i<=n;i++){
    const s=i/n,s0=(i-.75)/n,w=len*.36*Math.sin(Math.PI*(s*.86+.1));
    [-1,1].forEach(sd=>{const A=[rx(s0),ry(s0),0],B=[rx(s),ry(s),0],T=[rx(s)+w*.42,ry(s)-w*.34,sd*w];put(A,.05);put(B,.15);put(T,.5+s*.5);});
  }
  out.push({P,C});
}
function mkPalms(){
  const curve=new THREE.CatmullRomCurve3([[0,-.2,0],[.1,1.3,0],[.36,2.8,0],[.9,4.25,0]].map(p=>new THREE.Vector3(p[0],p[1],p[2])));
  const seg=16,tg=new THREE.TubeGeometry(curve,seg,.12,8,false),p=tg.attributes.position,tmp=new THREE.Vector3();
  for(let i=0;i<=seg;i++){const c=curve.getPointAt(i/seg),k=1.35-.72*(i/seg)+(i%2?.09:0);for(let j=0;j<=8;j++){const id=i*9+j;tmp.fromBufferAttribute(p,id).sub(c).multiplyScalar(k).add(c);p.setXYZ(id,tmp.x,tmp.y,tmp.z);}}
  tg.computeVertexNormals();
  const parts=[],r=rngFrom(4);
  for(let i=0;i<12;i++)frondParts(1.75+r()*.45,.8+r()*.35,i/12*TAU+r()*.25,.55+r()*.3-(i%3===0?.38:0),parts);
  const P=[],C=[];parts.forEach(q=>{P.push(...q.P);C.push(...q.C);});
  const cg=new THREE.BufferGeometry();cg.setAttribute('position',new THREE.Float32BufferAttribute(P,3));cg.setAttribute('color',new THREE.Float32BufferAttribute(C,3));cg.computeVertexNormals();
  const tm=paintMat({color:'#8a5a3a'}),cm=paintMat({vertexColors:true,side:THREE.DoubleSide});
  for(let i=0;i<10;i++){
    const g=new THREE.Group(),t=new THREE.Mesh(tg,tm),c=new THREE.Mesh(cg,cm);c.position.set(.9,4.25,0);
    const s=blob(1.5,1.1,.3);g.add(t,c,s);g.visible=false;scene.add(g);W.palms.push({g,t,c,s,ph:i*1.7,k:0});
  }
}
const mat=(c,o)=>paintMat(Object.assign({color:c},o||{}));
function mkHouses(){
  // Le chalet de la carte postale
  const ch=new THREE.Group(),wood=mat('#7a4a2c'),snow=mat('#f7faff'),win=unlit({color:'#ffc766'});
  const add=(g,m,x,y,z)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);ch.add(o);return o;};
  add(new THREE.BoxGeometry(2.7,1.5,2),wood,0,.75,0);
  const roof=new THREE.Shape();roof.moveTo(-1.85,0);roof.lineTo(0,1.45);roof.lineTo(1.85,0);roof.lineTo(1.62,-.16);roof.lineTo(-1.62,-.16);
  const rg=new THREE.ExtrudeGeometry(roof,{depth:2.6,bevelEnabled:false});rg.translate(0,1.55,-1.3);ch.add(new THREE.Mesh(rg,snow));
  add(new THREE.BoxGeometry(.5,.55,.06),win,-.72,.85,1.01);add(new THREE.BoxGeometry(.5,.55,.06),win,.72,.85,1.01);add(new THREE.BoxGeometry(.5,.95,.06),mat('#3f2316'),0,.48,1.01);
  add(new THREE.BoxGeometry(.34,.9,.34),mat('#6f6470'),.85,2.7,-.2);add(new THREE.BoxGeometry(.42,.14,.42),snow,.85,3.2,-.2);
  scene.add(ch);W.chalet=ch;
  // La Tata Somba, maison-forteresse de l'Atacora, là où naît l'harmattan béninois
  const c=cv(256),x=c.getContext('2d');x.fillStyle='#b2653a';x.fillRect(0,0,256,256);
  for(let j=0;j<32;j++){x.strokeStyle=j%2?'rgba(80,30,12,.38)':'rgba(255,205,150,.24)';x.lineWidth=2.4;x.beginPath();for(let i=0;i<=256;i+=8)x.lineTo(i,j*8+4+Math.sin(i*.06+j)*2);x.stroke();}
  const ct=new THREE.CanvasTexture(c);ct.wrapS=ct.wrapT=THREE.RepeatWrapping;
  const clay=mat('#ffffff',{map:ct}),straw=mat('#d3a251'),dark=mat('#2b1009'),ta=new THREE.Group();
  const put=(g,m,px,py,pz,ry)=>{const o=new THREE.Mesh(g,m);o.position.set(px,py,pz);if(ry)o.rotation.y=ry;ta.add(o);return o;};
  const tower=new THREE.CylinderGeometry(.74,.95,2.3,18),low=new THREE.CylinderGeometry(.62,.8,1.7,16);
  put(tower,clay,-1.65,1.15,.1);put(tower,clay,1.65,1.15,.1);put(low,clay,-.72,.85,-1.1);put(low,clay,.8,.85,-1.1);
  put(new THREE.CylinderGeometry(1.35,1.5,1.6,20),clay,0,.8,-.25);
  const cone=new THREE.ConeGeometry(1.08,1.25,18);put(cone,straw,-1.65,2.88,.1);put(cone,straw,1.65,2.88,.1);
  put(new THREE.CylinderGeometry(.3,.38,.9,12),clay,.1,2,-.4);put(new THREE.ConeGeometry(.52,.6,14),straw,.1,2.72,-.4);
  put(new THREE.BoxGeometry(.62,1,.22),dark,0,.5,1.16);put(new THREE.BoxGeometry(.42,.78,.24),unlit({color:'#ff9c3a'}),0,.4,1.17);
  [-1.65,1.65].forEach(q=>put(new THREE.CylinderGeometry(.09,.09,.2,8).rotateX(Math.PI/2),dark,q,1.35,.9));
  ta.add(blob(3.4,2.6,.5));ta.visible=false;scene.add(ta);W.tata=ta;
}
const elastic=k=>k<=0?0:k>=1?1:1-Math.pow(2,-9*k)*Math.cos(k*9.4);
const M4={m:null,q:null,p:null,s:null,e:null};
/* Tout le décor est une fonction pure du front : on peut le faire avancer ou reculer */
function setFront(f){
  W.front=f;U.uFront.value=f;
  const o=U.uOrigin.value,dist=(x,z)=>Math.hypot(x-o.x,z-o.z);
  if(!M4.m){M4.m=new THREE.Matrix4();M4.q=new THREE.Quaternion();M4.p=new THREE.Vector3();M4.s=new THREE.Vector3();M4.e=new THREE.Euler();}
  if(W.firs){
    W.firList.forEach((t,i)=>{
      const k=1-smooth(0,3.5,f-dist(t.x,t.z));
      M4.e.set(0,t.ry,(1-k)*.5);M4.q.setFromEuler(M4.e);M4.p.set(t.x,t.y-(1-k)*2.4*t.s,t.z);M4.s.setScalar(Math.max(.0001,t.s*(.35+.65*k)*(k>.01?1:0)));
      M4.m.compose(M4.p,M4.q,M4.s);W.firs.setMatrixAt(i,M4.m);
    });
    W.firs.instanceMatrix.needsUpdate=true;W.firs.visible=f<60;
  }
  W.palms.forEach(p=>{
    const k=clamp((f-dist(p.g.position.x,p.g.position.z))/11,0,1);p.k=k;p.g.visible=k>.002;
    if(!p.g.visible)return;
    p.t.scale.set(lerp(.5,1,smooth(0,.4,k)),Math.max(.001,elastic(k)),lerp(.5,1,smooth(0,.4,k)));
    p.c.position.y=4.25*elastic(k);p.c.scale.set(Math.max(.001,elastic(clamp(k*1.5-.42,0,1))),lerp(2,1,smooth(.2,.9,k))*Math.max(.001,smooth(.1,.6,k)),Math.max(.001,elastic(clamp(k*1.5-.42,0,1))));
    p.s.material.opacity=.3*k;
  });
  if(W.chalet&&W.tata){
    const hk=smooth(0,5,f-dist(W.tata.position.x,W.tata.position.z)+1);
    W.chalet.visible=hk<.5;W.chalet.scale.set(1,Math.max(.001,1-hk*2),1);W.chalet.position.y=W.houseY-hk*1.2;
    const tk=elastic(clamp((hk-.35)/.65,0,1));W.tata.visible=hk>.36;W.tata.scale.set(lerp(.7,1,tk)*W.houseS,Math.max(.001,tk)*W.houseS,lerp(.7,1,tk)*W.houseS);
  }
}

/* ---------- Lumière : neige, harmattan, minuit ---------- */
const MOOD={};
function mood(){
  if(!MOOD.hs){const q=(a,b,c)=>[col(a),col(b),col(c)];
    MOOD.hor=q('#b3c1e4','#fbd798','#7a2f22');MOOD.hs=q('#e3ecff','#ffe2b0','#8079c4');MOOD.hg=q('#9fb0d4','#c0602f','#6a2c1c');MOOD.sn=q('#fff6ea','#ffd597','#a5a6ea');MOOD.t=col('#fff');}
  const mix3=(a,out)=>out.copy(a[0]).lerp(a[1],W.warm).lerp(a[2],W.night);
  mix3(MOOD.hor,U.uHor.value);scene.fog.color.copy(U.uHor.value);renderer.setClearColor(U.uHor.value,1);
  mix3(MOOD.hs,hemi.color);mix3(MOOD.hg,hemi.groundColor);mix3(MOOD.sn,sun.color);
  hemi.intensity=lerp(lerp(.74,.72,W.warm),.6,W.night);sun.intensity=lerp(lerp(.62,.74,W.warm),.36,W.night);
  sun.position.set(lerp(-4,5,W.warm),8,6.5);
  scene.fog.near=lerp(20,15,W.warm);scene.fog.far=lerp(78,60,W.warm);U.uFog.value.set(scene.fog.near,scene.fog.far);
  U.uSkyC.value.copy(hemi.color).multiplyScalar(hemi.intensity);U.uGndC.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity);U.uSunC.value.copy(sun.color).multiplyScalar(sun.intensity);
  U.uSunD.value.copy(sun.position).normalize();
  const l=W.lamp+W.night*.55;lamp.intensity=l*.95+W.beat*.25+W.stageK*.25;U.uLamp.value=l;
  // Les matières peintes subissent l'assombrissement de la scène d'ouverture, comme les lumières d'origine.
  const k1=1-.35*W.stageK,k2=1-.4*W.stageK;
  U.uSkyL.value.copy(U.uSkyC.value).multiplyScalar(k1);U.uGndL.value.copy(U.uGndC.value).multiplyScalar(k1);U.uSunL.value.copy(U.uSunC.value).multiplyScalar(k2);U.uLampL.value=lamp.intensity;
  U.uWarm.value=W.warm;U.uNight.value=W.night;
}

/* ---------- Cadre : téléphone debout ou grand écran ---------- */
const SPOTS={
  wide:{palms:[[-6.3,-4.4,1.2,2.6],[-9.2,-9,1.55,.4],[-4.3,-11,1.35,2.2],[10.4,-6.6,1.45,.3],[4.6,-14,1.4,3.6],[13,-14,1.7,1],[-13.5,-15,1.7,.2],[-11.5,-2.6,1.3,2.9],[12.8,-1.4,1.25,.2],[.6,-19,1.6,1.4]],house:[6.7,-8.6,1.2],guard:[-2.75,0,1.75,.42]},
  tall:{palms:[[-2.75,-4.6,1.05,2.9],[3.1,-5.6,1.2,.2],[-4.9,-10,1.5,.5],[5.7,-12.5,1.6,.2],[-1.7,-14,1.35,2.4],[1.3,-17,1.5,.7],[-7.5,-15,1.7,.2],[7.8,-7,1.4,.6],[-7,-4,1.3,2.8],[9,-16,1.7,1]],house:[3.15,-12.5,1.05],guard:[-1.18,0,2.75,.26]}
};
function fitRenderer(){
  const w=Math.max(1,window.innerWidth),h=Math.max(1,window.innerHeight);
  if(W.lw===w&&W.lh===h&&W.ldpr===W.dpr)return;
  W.lw=w;W.lh=h;W.ldpr=W.dpr;
  renderer.setPixelRatio(W.dpr);renderer.setSize(w,h,false);
}
function layout(){
  const w=Math.max(1,window.innerWidth),h=Math.max(1,window.innerHeight),a=w/h;W.portrait=a<.85;
  // On ne redimensionne le tampon de rendu que si la fenêtre ou la définition ont vraiment changé.
  fitRenderer();
  cam.aspect=a;cam.updateProjectionMatrix();
  U.uPx.value=h*W.dpr/(2*Math.tan(cam.fov*Math.PI/360));
  view.baseR=W.portrait?clamp(6.35/a,12.6,16.5):clamp(12.6/a+3.6,10.7,13.5);view.baseY=W.portrait?2.45:2.72;
  U.uSunX.value=W.portrait?.115:.36;
  const sp=W.portrait?SPOTS.tall:SPOTS.wide;
  W.palms.forEach((p,i)=>{const q=sp.palms[i];p.g.position.set(q[0],relief(q[0],q[1]),q[1]);p.g.scale.setScalar(q[2]);p.g.rotation.y=q[3];});
  W.houseY=relief(sp.house[0],sp.house[1]);W.houseS=sp.house[2];
  if(W.chalet&&W.tata)[W.chalet,W.tata].forEach(o=>{o.position.set(sp.house[0],W.houseY,sp.house[1]);o.rotation.y=-.32;});if(W.chalet)W.chalet.scale.setScalar(1);
  W.spot=sp;
  U.uOrigin.value.set(sp.guard[0]+.25,0,sp.guard[2]+.5);
  if(W.onLayout)W.onLayout();
  setFront(W.front);
}

/* ============================================================
   SAPIN : des feuilles de pagne, une guirlande, des boules-villes.
   Vert et givré sous la neige, tissé dès que l'onde le traverse.
   ============================================================ */
const G_BODY=`
uniform float uGrow,uBeat,uTwist;
vec2 rot2(vec2 v,float a){float c=cos(a),s=sin(a);return vec2(v.x*c-v.y*s,v.x*s+v.y*c);}
vec3 bodyMove(vec3 p){
  float gx=mix(.25,1.,uGrow);p*=vec3(gx,mix(.35,1.,uGrow),gx);
  p*=vec3(1.-uBeat*.09,1.+uBeat*.1,1.-uBeat*.09);
  p.xz=rot2(p.xz,uTwist*p.y*.1);p.x+=uTwist*.011*p.y*p.y;return p;
}
float morphK(float seed,float u){float m=clamp(u*1.5-seed*.5,0.,1.);return m*m*(3.-2.*m);}
vec3 swirl(vec3 p,float m,vec4 s){float b=sin(m*3.14159);p.xz=rot2(p.xz,b*(2.2+s.y*1.6))*(1.+b*(.45+s.z*.5));p.y+=b*(s.z-.4)*1.7;return p;}
`;
const T_BASE=.62,T_H=4.75;
const coneR=yn=>1.98*Math.pow(Math.max(0,1-yn),.86);
const STAR_C=[0,3.05],STAR_R=2.4,STAR_I=1.02;
const starPt=i=>{const a=-Math.PI/2+Math.PI+i*Math.PI/5,q=i%2?STAR_I:STAR_R;return [Math.sin(i*Math.PI/5)*q,Math.cos(i*Math.PI/5)*q+STAR_C[1],a];};

const SAMPLE={
  tree(i,N,r){
    const u=(i+r())/N,yn=1-Math.sqrt(u),f=(yn*7)%1,R=coneR(yn)*(1.08-.44*f)+.05,k=.42+.58*Math.pow(r(),.45),q=R*k,a=i*2.399963+r()*.4,tip=yn>.93?1.3:0;
    return {x:Math.cos(a)*q,y:T_BASE+yn*T_H-q*.1,z:Math.sin(a)*q,s:.86+r()*.42,dx:Math.cos(a)*.95,dy:-.32-.24*r()+tip,dz:Math.sin(a)*.95,p:Math.floor(r()*8),ao:clamp((k-.42)/.58,0,1)};
  },
  star(i,N,r){
    const t=Math.floor(r()*10),a=starPt(t),b=starPt((t+1)%10),q=Math.sqrt(r()),v=r(),bx=a[0]*(1-v)+b[0]*v,by=(a[1]-STAR_C[1])*(1-v)+(b[1]-STAR_C[1])*v,x=bx*q,y=by*q,sg=r()>.5?1:-1,z=sg*(.7*Math.pow(1-q,.8)+.03),L=Math.hypot(bx,by)||1;
    return {x,y:y+STAR_C[1],z,s:.82+r()*.32,dx:bx/L*.75+(r()-.5)*.3,dy:by/L*.75+(r()-.5)*.3,dz:sg*.62,p:[3,1,6,3,7][Math.floor(t/2)],ao:.45+.55*q};
  },
  gift(i,N,r){
    const e=r(),H=1.52,y0=.38,y1=3;
    if(e<.13){const sd=r()>.5?1:-1,a=r()*TAU,l=.52+.1*r(),x=sd*(.62+Math.cos(a)*l),y=y1+.5+Math.sin(a)*l*.62;return {x,y,z:(r()-.5)*.42,s:.8+r()*.3,dx:Math.cos(a)*sd,dy:Math.sin(a),dz:(r()-.5)*.9,p:3,ao:.95};}
    const top=e>.84,face=Math.floor(r()*4),u=(r()*2-1),v=r();let x,y,z,n,p;
    if(top){x=(r()*2-1)*(H+.1);z=(r()*2-1)*(H+.1);y=y1;n=[0,1,0];p=Math.min(Math.abs(x),Math.abs(z))<.26?3:0;}
    else{const lid=v>.8,w=lid?H+.12:H;y=lerp(y0,y1,v);const a=face*Math.PI/2;n=[Math.sin(a),0,Math.cos(a)];x=n[0]*w+Math.cos(a)*u*w;z=n[2]*w-Math.sin(a)*u*w;p=Math.abs(u*w)<.26?3:(lid?5:0);}
    const q=r()*TAU,tx=[n[2],0,-n[0]];const cx=Math.cos(q),sy=Math.sin(q);
    const d=top?[cx*.95,.42,sy*.95]:[n[0]*.42+tx[0]*cx*.9,sy*.9,n[2]*.42+tx[2]*cx*.9];
    return {x,y,z,s:.82+r()*.3,dx:d[0],dy:d[1],dz:d[2],p,ao:.72+r()*.28};
  },
  map(i,N,r){
    let lon,lat,g=0;do{lon=.77+r()*3.05;lat=6.14+r()*6.1;}while(!inBenin(lon,lat)&&++g<60);
    const m=mapXY(lon,lat),sg=r()>.5?1:-1,q=r()*TAU;
    return {x:m[0],y:m[1],z:sg*(.1+r()*.16),s:.62+r()*.26,dx:Math.cos(q)*.85,dy:Math.sin(q)*.85,dz:sg*.5,p:lon<2.02?2:(lat>9.25?3:1),ao:.72+r()*.28};
  }
};
/* La guirlande : hélice, contour d'étoile, arêtes du cadeau, frontière du Bénin */
function alongPath(pts,t){
  let L=0;const d=[];for(let i=1;i<pts.length;i++){const q=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1],(pts[i][2]||0)-(pts[i-1][2]||0));d.push(q);L+=q;}
  let s=t*L;for(let i=0;i<d.length;i++){if(s<=d[i]||i===d.length-1){const k=d[i]?clamp(s/d[i],0,1):0;return [0,1,2].map(a=>lerp(pts[i][a]||0,pts[i+1][a]||0,k));}s-=d[i];}
  return pts[0];
}
const GARLAND={
  tree(t){const a=t*7.5*TAU,q=coneR(t)*1.03+.07;return [Math.cos(a)*q,T_BASE+.1+t*(T_H-.1)-q*.1+Math.sin(a*3)*.05,Math.sin(a)*q];},
  star(t){const P=[];for(let i=0;i<=10;i++){const q=starPt(i%10);P.push([q[0]*1.03,(q[1]-STAR_C[1])*1.03+STAR_C[1],0]);}return alongPath(P,t);},
  gift(t){
    const h=1.62,a=.36,b=3.06,s=Math.floor(t*4)%4,u=(t*4)%1,L=[[[-h,b,h],[h,b,h],[h,b,-h],[-h,b,-h],[-h,b,h]],[[-h,a,h],[h,a,h],[h,a,-h],[-h,a,-h],[-h,a,h]],[[-.24,a,h],[-.24,b,h],[-.24,b,-h],[-.24,a,-h]],[[h,a,.24],[h,b,.24],[-h,b,.24],[-h,a,.24]]][s];return alongPath(L,u);
  },
  map(t){const P=BENIN.concat([BENIN[0]]).map(q=>{const m=mapXY(q[0],q[1]);return [m[0]*1.02,(m[1]-2.95)*1.015+2.95,.16];});return alongPath(P,t);}
};
const BALLS={
  tree(i){const yn=.03+i/20*.86,a=i*2.399963+.9,q=coneR(yn)*1.0+.1;return [Math.cos(a)*q,T_BASE+yn*T_H-q*.13-.05,Math.sin(a)*q,lerp(.205,.12,yn)];},
  star(i){if(i<10){const q=starPt(i);return [q[0]*1.02,(q[1]-STAR_C[1])*1.02+STAR_C[1],.06,i%2?.14:.21];}const a=(i-10)*TAU/10+.3;return [Math.sin(a)*(i%2?1.05:.62),STAR_C[1]+Math.cos(a)*(i%2?1.05:.62),i%2?-.4:.45,.13];},
  gift(i){const h=1.64;if(i<8)return [(i&1?1:-1)*h,(i&2?3.05:.4),(i&4?1:-1)*h,.17];const k=i-8,a=k/12*TAU;return [Math.sin(a)*1.15,k%2?3.2:1.7,Math.cos(a)*(k%2?1.15:1.72),k%2?.13:.15];},
  map(i){const c=CITIES[i],m=mapXY(c[0],c[1]);return [m[0],m[1],.34,i===6||i<2?.15:.115];}
};
const WISH_AT={tree:[0,2.42,1.6,.31],star:[0,3.05,.86,.36],gift:[0,1.72,1.78,.36],map:[mapXY(2.42,6.4)[0],mapXY(2.42,6.4)[1]-.02,.46,.27]};

function mkAtlas(){
  const c=cv(1024,512),x=c.getContext('2d'),kinds=[0,2,1,4,3,6,5,7];
  for(let i=0;i<8;i++){
    const t=cv(256);pagne(t.getContext('2d'),256,256,{pal:PALETTES[i],kind:kinds[i],kind2:kinds[(i+3)%8],n:7,cells:2,seed:i+5,crack:12});
    x.drawImage(t,(i%4)*256,256-Math.floor(i/4)*256);
  }
  const t=new THREE.CanvasTexture(c);t.anisotropy=4;t.generateMipmaps=true;W.atlas=t;
}
function mkTree(){
  const N=LOW?1700:LITE?2100:4000,T=W.tree=new THREE.Group();scene.add(T);W.N=N;
  W.leafT={};['tree','star','gift','map'].forEach((k,j)=>{
    const P=new Float32Array(N*4),D=new Float32Array(N*4),A=new Float32Array(N),r=rngFrom(100+j);
    for(let i=0;i<N;i++){const o=SAMPLE[k](i,N,r);P.set([o.x,o.y,o.z,o.s],i*4);D.set([o.dx,o.dy,o.dz,o.p],i*4);A[i]=o.ao;}
    W.leafT[k]={P,D,A};
  });
  const g=new THREE.InstancedBufferGeometry(),w=.27,y=.42;
  const v=[[0,0,0],[0,y,-.05],[-w,y,.05],[0,0,0],[w,y,.05],[0,y,-.05],[0,y,-.05],[0,1,.03],[-w,y,.05],[0,y,-.05],[w,y,.05],[0,1,.03]];
  const nl=[.33,0,.94],nr=[-.33,0,.94],nn=[nl,nl,nl,nr,nr,nr,nl,nl,nl,nr,nr,nr],P=[],Q=[],V=[];
  v.forEach((p,i)=>{P.push(...p);Q.push(...nn[i]);V.push(p[0]/(2*w)+.5,p[1]);});
  g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(Q,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(V,2));
  const S4=new Float32Array(N*4),r=rngFrom(9);for(let i=0;i<N*4;i++)S4[i]=r();
  const ia=(a,n)=>{const q=new THREE.InstancedBufferAttribute(a,n);q.setUsage(THREE.DynamicDrawUsage);return q;};
  const t0=W.leafT.tree;
  g.setAttribute('aP0',ia(t0.P.slice(),4));g.setAttribute('aD0',ia(t0.D.slice(),4));g.setAttribute('aP1',ia(t0.P.slice(),4));g.setAttribute('aD1',ia(t0.D.slice(),4));g.setAttribute('aSeed',ia(S4,4));g.setAttribute('aAo',ia(t0.A.slice(),1));
  g.instanceCount=N;
  const m=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:Object.assign(pick('uTime','uMorph','uGrow','uBeat','uTwist','uWind','uFront','uOrigin','uSkyC','uGndC','uSunC','uSunD','uLamp','uHor','uFog','uNight'),{uAtlas:{value:W.atlas}}),
    vertexShader:`attribute vec4 aP0,aD0,aP1,aD1,aSeed;attribute float aAo;uniform float uTime,uMorph,uWind;varying vec2 vUv;varying vec3 vN;varying float vPat,vW,vG,vAo,vS,vD;${G_BODY}${G_WORLD}
    void main(){
      float m=morphK(aSeed.x,uMorph);
      vec3 p=swirl(mix(aP0.xyz,aP1.xyz,m),m,aSeed);float sc=mix(aP0.w,aP1.w,m);
      vec3 d=normalize(mix(aD0.xyz,aD1.xyz,m)+vec3(.0001));
      float g=smoothstep(p.y*.13,p.y*.13+.24,uGrow);
      p=bodyMove(p);d.xz=rot2(d.xz,uTwist*p.y*.1);
      vec3 wd=vec3(1.,0.,0.)*mat3(modelMatrix);
      float fl=uWind*(.62+.38*sin(uTime*2.3+p.y*1.2+aSeed.y));
      d=normalize(d+(wd*1.05+vec3(0.,.42*sin(uTime*11.+aSeed.w*40.),.3*cos(uTime*9.+aSeed.z*40.)))*fl);
      p+=wd*fl*.045*p.y;
      vec3 up=abs(d.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.);
      vec3 sd=normalize(cross(d,up)),nr=cross(sd,d);
      float ro=(aSeed.w-.5)*1.5+sin(uTime*1.3+aSeed.y*30.)*.07,c=cos(ro),s=sin(ro);
      vec3 s2=sd*c+nr*s,n2=nr*c-sd*s;
      vec3 q=p+(s2*position.x+d*position.y+n2*position.z)*.4*sc*g;
      vec4 wp=modelMatrix*vec4(q,1.);
      vN=mat3(modelMatrix)*(s2*normal.x+d*normal.y+n2*normal.z);
      vUv=uv;vPat=m<.5?aD0.w:aD1.w;vAo=aAo;vS=aSeed.z;vW=worldMix(wp.xz+vec2(0.,(wp.y-1.)*.28));vG=frontGlow(wp.xz+vec2(0.,(wp.y-1.)*.28));
      vec4 mv=viewMatrix*wp;vD=-mv.z;gl_Position=projectionMatrix*mv;
    }`,
    fragmentShader:`uniform sampler2D uAtlas;uniform vec3 uSkyC,uGndC,uSunC,uSunD,uHor;uniform vec2 uFog;uniform float uTime,uLamp,uNight;varying vec2 vUv;varying vec3 vN;varying float vPat,vW,vG,vAo,vS,vD;
    void main(){
      vec3 N=normalize(gl_FrontFacing?vN:-vN);
      float pt=floor(vPat+.5);vec2 cell=vec2(mod(pt,4.),floor(pt*.25));
      vec3 cloth=texture2D(uAtlas,(cell+.03+.94*vUv)*vec2(.25,.5)).rgb;
      float hw=vUv.y<.42?vUv.y/.42*.5:(1.-vUv.y)/.58*.5,e=hw-abs(vUv.x-.5);
      cloth=mix(vec3(1.,.88,.62),cloth,smoothstep(.025,.06,e));
      vec3 fir=mix(vec3(.045,.20,.15),vec3(.17,.44,.30),vS)*(.7+.55*vUv.y);
      vec3 frost=mix(fir,vec3(.94,.97,1.),smoothstep(.05,.7,N.y*.75+vUv.y*.35+(vS-.5)*.45)*.9);
      vec3 base=mix(frost,cloth,vW);
      vec3 li=mix(uGndC,uSkyC,N.y*.5+.5)+uSunC*max(dot(N,uSunD)*.78+.22,0.);
      vec3 c=base*li*mix(.40,1.12,vAo);
      float tw=.5+.5*sin(uTime*1.9+vS*44.);
      c+=base*vec3(1.,.58,.22)*uLamp*(.2+.24*tw)*(1.15-vAo*.5);
      c+=vec3(1.,.64,.18)*vG*1.25;
      c=mix(c,uHor,smoothstep(uFog.x,uFog.y,vD));
      gl_FragColor=vec4(c,1.);
    }`});
  W.leaves=new THREE.Mesh(g,m);W.leaves.frustumCulled=false;T.add(W.leaves);

  // la guirlande
  const M=LOW?170:LITE?220:380,gg=new THREE.BufferGeometry(),r2=rngFrom(31),sd=new Float32Array(M*4);W.garT={};
  Object.keys(GARLAND).forEach(k=>{const a=new Float32Array(M*3);for(let i=0;i<M;i++)a.set(GARLAND[k](i/M),i*3);W.garT[k]=a;});
  for(let i=0;i<M*4;i++)sd[i]=r2();
  gg.setAttribute('position',new THREE.BufferAttribute(W.garT.tree.slice(),3));gg.setAttribute('aTo',new THREE.BufferAttribute(W.garT.tree.slice(),3));gg.setAttribute('aSeed',new THREE.BufferAttribute(sd,4));
  const gm=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:pick('uTime','uMorph','uGrow','uBeat','uTwist','uPx','uNight','uLamp'),
    vertexShader:`attribute vec3 aTo;attribute vec4 aSeed;uniform float uTime,uMorph,uPx,uNight;varying vec3 vC;varying float vA;${G_BODY}
    void main(){float m=morphK(aSeed.x,uMorph);vec3 p=swirl(mix(position,aTo,m),m,aSeed);float g=smoothstep(p.y*.13+.1,p.y*.13+.26,uGrow);p=bodyMove(p);
      vec4 mv=modelViewMatrix*vec4(p,1.);float tw=.5+.5*sin(uTime*(1.4+aSeed.y*2.4)+aSeed.w*6.28);
      vA=g*(.42+.58*tw+uBeat*.5);gl_PointSize=clamp(uPx*(.15+.07*tw+uNight*.05+max(uBeat,0.)*.06)/-mv.z,3.,60.);
      vC=aSeed.z<.5?vec3(1.,.76,.36):(aSeed.z<.8?vec3(1.,.93,.74):vec3(1.,.46,.18));gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`varying vec3 vC;varying float vA;void main(){float d=length(gl_PointCoord-.5)*2.;float h=max(0.,1.-d);float a=h*h*.6+(1.-smoothstep(.12,.3,d));gl_FragColor=vec4(mix(vC,vec3(1.,.98,.9),1.-smoothstep(.05,.3,d))*a*vA,1.);}`});
  W.gar=new THREE.Points(gg,gm);W.gar.frustumCulled=false;W.gar.renderOrder=4;T.add(W.gar);

  // les boules : une par ville
  const sg=new THREE.SphereGeometry(1,LITE?18:24,LITE?12:16),cap=new THREE.CylinderGeometry(.22,.24,.2,10).translate(0,1.05,0),gold=paintMat({color:'#d8a23e',spec:'#fff0c4',shin:70,emissive:'#4a2a06'});
  W.gold=gold;
  const mats=[],bgw=LITE?384:512,bgh=LITE?192:256;for(let i=0;i<6;i++){const c=cv(bgw,bgh);pagne(c.getContext('2d'),bgw,bgh,{pal:PALETTES[[0,1,2,4,5,6][i]],kind:[0,1,2,3,4,6][i],kind2:[4,6,0,1,2,3][i],n:6+i%3,cells:LITE?6:8,seed:40+i});mats.push(ballMat(new THREE.CanvasTexture(c),['#c3242a','#e8eef8','#d9a13a','#a81d24','#2f7a5a','#c9d4ea'][i]));}
  W.balls=[];
  for(let i=0;i<20;i++){const b=new THREE.Mesh(sg,mats[i%6]);b.add(new THREE.Mesh(cap,gold));const p=BALLS.tree(i);b.userData={a:p.slice(),b:p.slice(),d:(i*.37)%1,s:[0,(i*.61)%1,(i*.23)%1,0]};b.rotation.y=i;T.add(b);W.balls.push(b);}
  // la boule du visiteur
  W.wishCv=cv(LITE?512:768,LITE?256:384);W.wishTex=new THREE.CanvasTexture(W.wishCv);W.wishTex.anisotropy=4;
  const wb=W.wish=new THREE.Mesh(sg,ballMat(W.wishTex,'#c3242a',true));wb.add(new THREE.Mesh(cap,gold));wb.visible=false;wb.userData={mode:'none',a:WISH_AT.tree.slice(),b:WISH_AT.tree.slice(),d:.2,s:[0,.3,.4,0],pop:0};scene.add(wb);

  // le tronc et l'étoile du sommet
  W.trunk=new THREE.Mesh(new THREE.CylinderGeometry(.15,.24,.95,12).translate(0,.42,0),mat('#5a3320'));T.add(W.trunk);
  const sh=new THREE.Shape();for(let i=0;i<16;i++){const a=i/16*TAU,q=i%2?.17:(i%4?.36:.54);i?sh.lineTo(Math.sin(a)*q,Math.cos(a)*q):sh.moveTo(0,q);}
  const eg=new THREE.ExtrudeGeometry(sh,{depth:.07,bevelEnabled:true,bevelThickness:.05,bevelSize:.035,bevelSegments:2});eg.translate(0,0,-.035);
  W.top=new THREE.Mesh(eg,paintMat({color:'#f5b93a',spec:'#fff6d8',shin:90,emissive:'#a85a0a'}));
  const gc=cv(128),gx=gc.getContext('2d'),gr=gx.createRadialGradient(64,64,0,64,64,64);gr.addColorStop(0,'rgba(255,214,130,1)');gr.addColorStop(.25,'rgba(255,176,70,.5)');gr.addColorStop(1,'rgba(255,140,30,0)');gx.fillStyle=gr;gx.fillRect(0,0,128,128);W.glowTex=new THREE.CanvasTexture(gc);
  W.topGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:W.glowTex,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,fog:false,opacity:.7}));W.topGlow.scale.setScalar(2.4);W.top.add(W.topGlow);
  W.top.position.y=5.72;T.add(W.top);
  W.topK=1;W.treeShade=blob(2.6,2.6,.42);scene.add(W.treeShade);
}
function ballMat(map,snowCol,always){
  return new THREE.ShaderMaterial({uniforms:Object.assign(pick('uFront','uOrigin','uSkyC','uGndC','uSunC','uSunD','uHor','uLamp','uNight'),{uMap:{value:map},uCol:{value:col(snowCol)},uAll:{value:always?1:0}}),
    vertexShader:`varying vec2 vUv;varying vec3 vN,vP;varying float vW,vG;${G_WORLD}void main(){vec4 wp=modelMatrix*vec4(position,1.);vP=wp.xyz;vUv=uv;vN=mat3(modelMatrix)*normal;vec2 q=wp.xz+vec2(0.,(wp.y-1.)*.28);vW=worldMix(q);vG=frontGlow(q);gl_Position=projectionMatrix*viewMatrix*wp;}`,
    fragmentShader:`uniform sampler2D uMap;uniform vec3 uCol,uSkyC,uGndC,uSunC,uSunD,uHor;uniform float uAll,uLamp,uNight;varying vec2 vUv;varying vec3 vN,vP;varying float vW,vG;
    void main(){vec3 N=normalize(vN),V=normalize(cameraPosition-vP);vec3 b=mix(uCol,texture2D(uMap,vUv).rgb,max(vW,uAll));
      vec3 li=mix(uGndC,uSkyC,N.y*.5+.5)+uSunC*max(dot(N,uSunD)*.8+.2,0.);
      vec3 K=normalize(vec3(-.35,.55,.8));float sp=pow(max(dot(reflect(-K,N),V),0.),46.)*.75+pow(max(dot(reflect(-uSunD,N),V),0.),16.)*.18;
      float fr=pow(1.-max(dot(N,V),0.),3.);
      vec3 c=b*li*1.12+b*vec3(1.,.6,.25)*uLamp*.24+vec3(1.,.95,.84)*sp+uHor*fr*.38+vec3(1.,.64,.18)*vG;
      gl_FragColor=vec4(c,1.);}`});
}
const mCPU=(seed,u)=>{const m=clamp(u*1.5-seed*.5,0,1);return m*m*(3-2*m);};
/* La même danse que dans le shader, pour les boules */
function bodyCPU(p){
  const gx=lerp(.25,1,W.grow);p.x*=gx*(1-W.beat*.09);p.z*=gx*(1-W.beat*.09);p.y*=lerp(.35,1,W.grow)*(1+W.beat*.1);
  const a=W.twist*p.y*.1,c=Math.cos(a),s=Math.sin(a),x=p.x*c-p.z*s,z=p.x*s+p.z*c;p.x=x+W.twist*.011*p.y*p.y;p.z=z;return p;
}
function placeBall(b){
  const d=b.userData,m=mCPU(d.d,W.morph),A=d.a,B=d.b,k=Math.sin(m*Math.PI),an=k*(2.2+d.s[1]*1.6),x=lerp(A[0],B[0],m),z=lerp(A[2],B[2],m),q=1+k*(.45+d.s[2]*.5);
  b.position.set((x*Math.cos(an)-z*Math.sin(an))*q,lerp(A[1],B[1],m)+k*(d.s[2]-.4)*1.7,(x*Math.sin(an)+z*Math.cos(an))*q);
  const g=smooth(b.position.y*.13+.08,b.position.y*.13+.3,W.grow);bodyCPU(b.position);
  b.scale.setScalar(Math.max(.0001,lerp(A[3],B[3],m)*g*(1+W.beat*.16+(d.pop||0))));
  b.rotation.z=Math.sin(W.time*1.6+d.d*9)*(.05+W.wind*.35)+W.twist*.06;
}
function morphTo(kind){
  if(S.shape===kind||!W.leafT[kind])return false;
  S.shape=kind;
  const g=W.leaves.geometry.attributes,P0=g.aP0.array,D0=g.aD0.array,P1=g.aP1.array,D1=g.aD1.array,sd=g.aSeed.array,T=W.leafT[kind];
  for(let i=0;i<W.N;i++){const m=mCPU(sd[i*4],W.morph),j=i*4;for(let k=0;k<4;k++){P0[j+k]=lerp(P0[j+k],P1[j+k],m);D0[j+k]=k===3?(m<.5?D0[j+k]:D1[j+k]):lerp(D0[j+k],D1[j+k],m);}}
  P1.set(T.P);D1.set(T.D);g.aAo.array.set(T.A);[g.aP0,g.aD0,g.aP1,g.aD1,g.aAo].forEach(a=>{a.needsUpdate=true;});
  const q=W.gar.geometry.attributes,a0=q.position.array,a1=q.aTo.array,s2=q.aSeed.array;
  for(let i=0;i<a0.length/3;i++){const m=mCPU(s2[i*4],W.morph);for(let k=0;k<3;k++)a0[i*3+k]=lerp(a0[i*3+k],a1[i*3+k],m);}
  a1.set(W.garT[kind]);q.position.needsUpdate=q.aTo.needsUpdate=true;
  W.balls.concat([W.wish]).forEach((b,i)=>{const d=b.userData,m=mCPU(d.d,W.morph);d.a=d.a.map((v,k)=>lerp(v,d.b[k],m));d.b=(b===W.wish?WISH_AT[kind]:BALLS[kind](i)).slice();});
  W.morph=0;gsap.killTweensOf(W,'morph,topK');
  gsap.to(W,{morph:1,duration:CALM?.8:2.4,ease:'power1.inOut'});
  gsap.to(W,{topK:kind==='tree'?1:0,duration:.7,delay:kind==='tree'?1.3:0,ease:kind==='tree'?'back.out(2)':'power2.in'});
  return true;
}
/* Un coup de tam-tam : le sapin saute, se tord d'un côté puis de l'autre */
function kick(v,side){W.beatV+=(CALM?4:10)*v;W.twistSide=side||-W.twistSide;W.twistV+=W.twistSide*13*v;}

/* ============================================================
   GARDIEN : un aîné en boubou, barbe blanche, gobi et corail.
   Ses deux bras sont résolus par cinématique inverse : quand on
   entend le tam-tam, ses mains sont vraiment sur la peau.
   ============================================================ */
const ARM_A=.46,ARM_B=.45;
let vA,vB,vC,vD,DOWN;
function mkGuardian(){
  vA=new THREE.Vector3();vB=new THREE.Vector3();vC=new THREE.Vector3();vD=new THREE.Vector3();DOWN=new THREE.Vector3(0,-1,0);
  const G=W.guard=new THREE.Group();G.userData={talk:0,point:0,nod:0,bob:0};scene.add(G);
  const pal=['#1a2f80','#fbe9bd','#ec951f','#c23c1c'];

  // le boubou
  const gw=LITE?512:1024,gh=gw/2,c=cv(gw,gh),x=c.getContext('2d');pagne(x,gw,gh,{pal,kind:0,kind2:2,n:8,cells:LITE?6:8,seed:3,crack:24});
  x.save();x.scale(gw/1024,gh/512);x.fillStyle='#e9a52c';x.fillRect(0,474,1024,38);x.fillStyle='#8c2a12';x.fillRect(0,482,1024,5);x.fillRect(0,496,1024,5);
  // le plastron brodé au fil d'or
  x.save();x.translate(512,0);
  const U0=(w,h)=>{x.beginPath();x.moveTo(-w,-6);x.lineTo(-w,h*.55);x.quadraticCurveTo(-w,h,0,h*1.08);x.quadraticCurveTo(w,h,w,h*.55);x.lineTo(w,-6);};
  U0(98,196);x.fillStyle='#101c55';x.fill();
  [[98,196,6],[86,180,2.5],[60,150,5],[48,134,2],[24,104,4]].forEach(q=>{U0(q[0],q[1]);x.strokeStyle='#f6bd45';x.lineWidth=q[2];x.stroke();});
  x.lineWidth=2.6;x.strokeStyle='#ffd978';
  for(let i=0;i<9;i++)[-1,1].forEach(s=>{const y=22+i*16,w=73-Math.max(0,i-5)*9;x.beginPath();x.arc(s*w,y,5.4,0,TAU);x.stroke();});
  for(let i=0;i<3;i++){x.beginPath();x.arc(0,168-i*22,8-i*1.6,0,TAU);x.stroke();}
  x.restore();
  x.restore();
  const cloth=new THREE.CanvasTexture(c);cloth.wrapS=cloth.wrapT=THREE.RepeatWrapping;cloth.anisotropy=4;
  const pr=[[.58,.04],[.67,.1],[.62,.5],[.545,.95],[.475,1.3],[.41,1.5],[.26,1.66],[.12,1.755],[.1,1.8]].map(p=>new THREE.Vector2(p[0],p[1]));
  const lg=new THREE.LatheGeometry(new THREE.SplineCurve(pr).getSpacedPoints(30),64,Math.PI,TAU),lp=lg.attributes.position;
  for(let i=0;i<lp.count;i++){const X=lp.getX(i),Y=lp.getY(i),Z=lp.getZ(i),a=Math.atan2(X,Z),k=1+clamp(1.2-Y,0,1)*(.045*Math.sin(a*11)+.03*Math.sin(a*5+1));lp.setXYZ(i,X*k,Y,Z*k*.76);}
  lg.computeVertexNormals();
  const clothM=mat('#ffffff',{map:cloth});
  const bodyM=new THREE.Mesh(lg,clothM);G.add(bodyM);W.robe=bodyM;
  const skin=paintMat({color:'#6b3d26',spec:'#5a3520',shin:22}),white=mat('#fbf6ec'),dark=mat('#1c0e08');
  const put=(p,g,m,X,Y,Z,sx,sy,sz)=>{const o=new THREE.Mesh(g,m);o.position.set(X,Y,Z);if(sx)o.scale.set(sx,sy,sz);p.add(o);return o;};
  const ball=new THREE.SphereGeometry(1,28,20),small=new THREE.SphereGeometry(1,12,10);

  put(G,new THREE.CylinderGeometry(.072,.09,.2,14),skin,0,1.83,.015);
  // collier : perles d'or et de corail, deux matières unies (même programme que le reste)
  [[.175,1.735,.05],[.215,1.69,.07]].forEach((q,i)=>{
    const gold=[],red=[],n=26+i*5;for(let k=0;k<n;k++){const a=k/n*TAU;(k%7===0?gold:red).push({g:new THREE.IcosahedronGeometry(.0225,0).translate(Math.sin(a)*q[0],Math.cos(a)*-.035,Math.cos(a)*q[0]*.86)});}
    [[gold,'#f2c14e'],[red,'#d23a20']].forEach(([parts,color])=>{if(!parts.length)return;const m=new THREE.Mesh(fuse(parts),mat(color));m.position.set(0,q[1],q[2]);G.add(m);});
  });
  [-.2,.2].forEach(q=>put(G,small,mat('#5a2d16'),q,.05,.42,.09,.05,.15));

  // la tête
  const H=W.head=new THREE.Group();H.position.set(0,2.03,.03);G.add(H);
  put(H,ball,skin,0,0,0,.185,.222,.196);put(H,ball,skin,0,-.075,.03,.158,.135,.165);
  [-1,1].forEach(s=>{put(H,small,skin,s*.184,-.005,-.005,.03,.05,.034);put(H,small,skin,s*.085,-.045,.135,.052,.044,.045);});
  put(H,small,skin,0,-.028,.192,.04,.03,.034);put(H,small,skin,0,.012,.186,.02,.045,.02);
  const E=W.eyes=new THREE.Group();E.position.set(0,.036,0);H.add(E);
  [-1,1].forEach(s=>{put(E,small,white,s*.074,0,.163,.031,.02,.02);put(E,small,dark,s*.072,0,.178,.0145,.0165,.01);put(E,small,unlit({color:'#ffffff'}),s*.072+.005,.007,.187,.004,.004,.003);
    const b=put(H,small,white,s*.076,.088,.168,.044,.0115,.018);b.rotation.z=-s*.16;b.rotation.y=s*.3;});
  W.mouth=put(H,small,mat('#4a1712'),0,-.104,.176,.036,.009,.016);
  const bd=[[],[],[]],r=rngFrom(8),tones=['#fbf6ec','#f3eee2','#e6dfd2'];
  const puff=(X,Y,Z,q)=>{const t=r();bd[t<.45?0:t<.78?1:2].push({g:new THREE.IcosahedronGeometry(q,1).translate(X,Y,Z)});};
  for(let i=0;i<=12;i++){const a=(i/12-.5)*2.7;puff(Math.sin(a)*.158,-.115-Math.cos(a)*.03,.035+Math.cos(a)*.118,.036+r()*.008);}
  for(let i=0;i<=9;i++){const a=(i/9-.5)*2.2;puff(Math.sin(a)*.128,-.17-Math.cos(a)*.022,.04+Math.cos(a)*.108,.038+r()*.01);}
  for(let i=0;i<=5;i++){const a=(i/5-.5)*1.7;puff(Math.sin(a)*.082,-.222-Math.cos(a)*.024,.05+Math.cos(a)*.092,.036+r()*.01);}
  [-1,1].forEach(s=>{for(let i=0;i<4;i++)puff(s*(.014+i*.022),-.073-i*i*.0035,.187-i*.006,.0185-i*.0018);});
  bd.forEach((parts,i)=>{if(parts.length)H.add(new THREE.Mesh(fuse(parts),mat(tones[i])));});
  // le gobi, penché comme il se doit
  const hw=LITE?256:512,hh=hw/2,hc=cv(hw,hh),hx=hc.getContext('2d');pagne(hx,hw,hh,{pal:PALETTES[1],kind:4,kind2:2,n:6,cells:LITE?4:8,seed:21,crack:10});
  hx.save();hx.scale(hw/512,hh/256);hx.fillStyle='#f2b638';hx.fillRect(0,214,512,42);hx.fillStyle='#8c2410';for(let i=0;i<32;i++)hx.fillRect(i*16+3,230,9,9);hx.restore();
  const ht=new THREE.CanvasTexture(hc),hat=new THREE.Group();hat.position.set(0,.125,-.012);hat.rotation.set(-.1,0,-.13);H.add(hat);
  const hm=mat('#ffffff',{map:ht}),hg=new THREE.CylinderGeometry(.172,.198,.2,30,4,true),hp=hg.attributes.position;
  for(let i=0;i<hp.count;i++){const k=(hp.getY(i)+.1)/.2;hp.setX(i,hp.getX(i)+k*k*.05);}hg.computeVertexNormals();
  put(hat,hg,hm,0,.1,0);put(hat,ball,hm,.05,.196,0,.173,.052,.173);

  // le tam-tam
  const D=W.drum=new THREE.Group();D.position.set(0,0,.66);G.add(D);
  const dw=LITE?256:512,dc=cv(dw),dx=dc.getContext('2d');dx.save();dx.scale(dw/512,dw/512);
  dx.fillStyle='#7a3b1a';dx.fillRect(0,0,512,512);
  for(let i=0;i<60;i++){dx.strokeStyle=i%2?'rgba(50,18,6,.35)':'rgba(220,140,80,.2)';dx.lineWidth=2;dx.beginPath();dx.moveTo(r()*512,0);dx.lineTo(r()*512,512);dx.stroke();}
  dx.strokeStyle='#f3dcae';dx.lineWidth=7;dx.lineJoin='round';dx.beginPath();for(let i=0;i<=24;i++)dx.lineTo(i*512/24,i%2?190:24);dx.stroke();
  dx.fillStyle='#d9912b';dx.fillRect(0,300,512,16);dx.fillStyle='#1d3a7a';dx.fillRect(0,322,512,10);for(let i=0;i<16;i++){dx.fillStyle='#f3dcae';dx.beginPath();dx.moveTo(i*32,392);dx.lineTo(i*32+16,350);dx.lineTo(i*32+32,392);dx.fill();}
  dx.restore();
  const dt=new THREE.CanvasTexture(dc),dg=new THREE.LatheGeometry(new THREE.SplineCurve([[.2,0],[.17,.08],[.132,.28],[.13,.42],[.19,.62],[.262,.8],[.285,.92],[.276,1]].map(p=>new THREE.Vector2(p[0],p[1]))).getSpacedPoints(22),36);
  D.add(new THREE.Mesh(dg,mat('#ffffff',{map:dt})));
  const sc=cv(256),sx=sc.getContext('2d'),sg=sx.createRadialGradient(128,128,8,128,128,128);sg.addColorStop(0,'#6b3d1f');sg.addColorStop(.3,'#8f5b30');sg.addColorStop(.34,'#ecd3a0');sg.addColorStop(.85,'#f3dfb4');sg.addColorStop(1,'#c99e62');sx.fillStyle=sg;sx.fillRect(0,0,256,256);
  W.skinTop=new THREE.Mesh(new THREE.CircleGeometry(.274,36).rotateX(-Math.PI/2),mat('#ffffff',{map:new THREE.CanvasTexture(sc)}));W.skinTop.position.y=1.004;D.add(W.skinTop);
  const rope=mat('#e9cf97');[.985,.875].forEach((y,i)=>{const t=new THREE.Mesh(new THREE.TorusGeometry(.284+i*.002,.017,8,36).rotateX(Math.PI/2),rope);t.position.y=y;D.add(t);});

  // les bras (manches simples face, doublure sombre au poignet pour boucher l'ouverture)
  const slv=cloth.clone();slv.needsUpdate=true;slv.repeat.set(.5,.42);const slM=mat('#ffffff',{map:slv});
  const sgm=new THREE.CylinderGeometry(.115,.225,.5,20,3,true).translate(0,-.24,0),fg=new THREE.CylinderGeometry(.045,.038,ARM_B,12).translate(0,-ARM_B/2,0);
  const capG=new THREE.CircleGeometry(.222,20).rotateX(Math.PI/2),capM=mat('#141b45');
  W.arms=[-1,1].map(s=>{
    const sl=new THREE.Mesh(sgm,slM),f=new THREE.Mesh(fg,skin);put(sl,ball,slM,0,-.005,0,.125,.12,.12);
    const cap=new THREE.Mesh(capG,capM);cap.position.y=-.482;sl.add(cap);
    const h=put(f,small,skin,0,-ARM_B-.02,0,.05,.065,.034);put(f,small,skin,s*-.035,-ARM_B+.012,.02,.016,.038,.016);
    G.add(sl,f);return {s,S:new THREE.Vector3(s*.36,1.5,.03),sl,f,h,lift:.05,T:new THREE.Vector3()};
  });
  G.add(blob(1.15,1,.5));
  W.guardHit=new THREE.Mesh(new THREE.BoxGeometry(1.5,2.5,1.7),unlit({color:'#000000'}));W.guardHit.position.set(0,1.25,.3);W.guardHit.visible=false;G.add(W.guardHit);
}
function solveArm(a){
  const T=a.T;vA.copy(T).sub(a.S);const d=Math.min(vA.length(),ARM_A+ARM_B-.006);vA.normalize();
  const x=(ARM_A*ARM_A-ARM_B*ARM_B+d*d)/(2*d),h=Math.sqrt(Math.max(0,ARM_A*ARM_A-x*x));
  vB.set(a.s*.85,-.65,-.3);vB.addScaledVector(vA,-vB.dot(vA)).normalize();
  vC.copy(a.S).addScaledVector(vA,x).addScaledVector(vB,h);
  vD.copy(vC).sub(a.S).normalize();a.sl.position.copy(a.S);a.sl.quaternion.setFromUnitVectors(DOWN,vD);
  vD.copy(a.S).addScaledVector(vA,d).sub(vC).normalize();a.f.position.copy(vC);a.f.quaternion.setFromUnitVectors(DOWN,vD);
}
function animGuardian(dt){
  const G=W.guard,u=G.userData,t=W.time;
  u.talk=Math.max(0,u.talk-dt);
  const br=Math.sin(t*1.5)*.006;W.robe.scale.set(1+br,1,1+br);
  G.position.y=Math.abs(Math.sin(u.bob*Math.PI))*.07;G.rotation.z=Math.sin(u.bob*Math.PI)*.035+W.wind*.02*Math.sin(t*2.6);
  W.head.rotation.set(.05+u.nod*.24+(u.talk>0?Math.sin(t*6.2)*.035:0),Math.sin(t*.5)*.1+u.point*.32,Math.sin(t*.8)*.03);
  const ph=t%4.3,bl=ph<.13?Math.abs(ph-.065)/.065:1;W.eyes.scale.y=Math.max(.08,bl);
  const m=u.talk>0?.5+.5*Math.sin(t*17)*Math.sin(t*7.3):0;W.mouth.scale.set(.036-m*.008,.009+Math.max(0,m)*.022,.016);
  W.arms.forEach((a,i)=>{
    a.T.set(a.s*(.14+a.lift*.34),1.055+a.lift,.66-a.lift*.42);
    if(i===1&&u.point>.001){vA.set(.82,1.72+Math.sin(t*2.4)*.035,.4);a.T.lerp(vA,u.point);}
    solveArm(a);
  });
}
/* La main frappe à l'instant du son, puis rebondit */
function strike(i,v){
  const a=W.arms[i],u=W.guard.userData;gsap.killTweensOf(a);a.lift=0;
  gsap.timeline().to(a,{lift:.2+.2*v,duration:.13,ease:'power2.out'}).to(a,{lift:.05,duration:.36,ease:'power2.inOut'});
  gsap.killTweensOf(u,'nod');u.nod=1;gsap.to(u,{nod:0,duration:.3,ease:'power2.out'});
  gsap.fromTo(W.skinTop.scale,{x:.94,z:.94},{x:1,z:1,duration:.35,ease:'elastic.out(1.2,.35)'});
}

/* ============================================================
   LE RIDEAU EN PAGNE et son cordon
   ============================================================ */
function mkStage(){
  const st=W.stage=new THREE.Group();scene.add(st);W.open={value:0};W.pull=0;
  const c=cv(LITE?512:1024);pagne(c.getContext('2d'),c.width,c.width,{pal:PALETTES[1],kind:0,kind2:1,n:8,cells:4,seed:2,crack:LITE?20:46});
  const tx=new THREE.CanvasTexture(c);tx.wrapS=tx.wrapT=THREE.RepeatWrapping;tx.anisotropy=8;
  const g=new THREE.PlaneGeometry(1,1,LITE?70:120,14);g.translate(.5,.5,0);
  W.panels=[-1,1].map(s=>{
    const m=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{uTime:U.uTime,uOpen:W.open,uSide:{value:s},uHalf:{value:4},uH:{value:5.4},uMap:{value:tx},uFolds:{value:7}},
      vertexShader:`uniform float uTime,uOpen,uSide,uHalf,uH,uFolds;varying vec2 vUv,vT;varying float vS,vB;varying vec3 vP;
      void main(){float u=position.x,y=position.y,op=uOpen*(.965+.035*y);
        float X=mix(op*1.04-.004,1.03+uOpen*.12,u)*uHalf*uSide;
        float ph=u*6.2831*uFolds+uSide*.8+sin(y*2.4+uSide)*.35;
        float amp=mix(.06,.17,uOpen)*(1.05-.35*y);
        float z=sin(ph)*amp+sin(u*5.+y*2.2+uTime*1.15)*.035*(1.-y*.8);
        vec3 p=vec3(X+cos(ph*.5+uTime*.8)*.02*(1.-y),y*uH+.012+.016*cos(ph)*(1.-y),z);
        vS=cos(ph)*uSide;vB=sin(ph);vUv=vec2(u,y);vT=vec2(uSide*u*uHalf,y*uH)/2.1;
        vec4 w=modelMatrix*vec4(p,1.);vP=p;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader:`uniform sampler2D uMap;uniform float uOpen,uHalf,uH;varying vec2 vUv,vT;varying float vS,vB;varying vec3 vP;
      void main(){vec3 c=texture2D(uMap,vT).rgb;
        float y=vUv.y*uH,x=vUv.x*uHalf;
        float hem=1.-smoothstep(.2,.21,y),lip=1.-smoothstep(.1,.105,x);
        vec3 gold=mix(vec3(.93,.62,.16),vec3(1.,.83,.44),.5+.5*sin((x+y)*90.));
        c=mix(c,gold,max(hem,lip));
        float line=2.-smoothstep(.004,.012,abs(y-.2))-smoothstep(.003,.008,abs(x-.1));c=mix(c,vec3(.36,.08,.04),clamp(line,0.,1.));
        float sh=.70-.30*vS*(.75+.35*uOpen)+.16*vB;c*=sh;
        vec2 q=(vP.xy-vec2(0.,2.))/vec2(max(uHalf*.95,2.),2.9);c*=mix(1.16,.42,clamp(dot(q,q),0.,1.));
        gl_FragColor=vec4(c,1.);}`});
    const o=new THREE.Mesh(g,m);o.frustumCulled=false;st.add(o);return o;
  });
  // le lambrequin
  // le lambrequin : une seule tuile de pagne, l'atlas complet viendra avec le décor
  const vc=cv(256);pagne(vc.getContext('2d'),256,256,{pal:PALETTES[0],kind:0,kind2:4,n:7,cells:2,seed:5,crack:12});
  const vm=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{uMap:{value:new THREE.CanvasTexture(vc)},uN:{value:7},uTime:U.uTime},
    vertexShader:`varying vec2 vUv;uniform float uTime;void main(){vUv=uv;vec3 p=position;p.z+=sin(uv.x*60.+uTime)*.012;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader:`uniform sampler2D uMap;uniform float uN;varying vec2 vUv;void main(){float a=abs(sin(vUv.x*3.14159*uN)),e=.42-.34*a;if(vUv.y<e)discard;
      vec2 t=vec2(fract(vUv.x*uN),fract(vUv.y))* .96+.02;vec3 c=texture2D(uMap,t).rgb*(.55+.55*a);
      float d=vUv.y-e;c=mix(vec3(1.,.74,.28)*(.7+.3*sin(vUv.x*900.)),c,smoothstep(.085,.095,d));c*=.62+.5*(1.-vUv.y);gl_FragColor=vec4(c,1.);}`});
  W.valance=new THREE.Mesh(new THREE.PlaneGeometry(1,1,40,1),vm);W.valance.frustumCulled=false;st.add(W.valance);
  // le plancher
  W.floor=new THREE.Mesh(new THREE.PlaneGeometry(40,14).rotateX(-Math.PI/2).translate(0,0,7),unlit({color:'#431a10',transparent:true,fog:false}));W.floor.position.y=.01;st.add(W.floor);
  // le cordon
  const cd=W.cord=new THREE.Group();st.add(cd);
  const rc=cv(32,64),rx=rc.getContext('2d');rx.fillStyle='#e8a52f';rx.fillRect(0,0,32,64);rx.strokeStyle='#8a3512';rx.lineWidth=6;for(let i=-2;i<4;i++){rx.beginPath();rx.moveTo(-4,i*32+32);rx.lineTo(36,i*32);rx.stroke();}
  const rt=new THREE.CanvasTexture(rc);rt.wrapS=rt.wrapT=THREE.RepeatWrapping;rt.repeat.set(1,46);
  const add=(ge,m,y)=>{const o=new THREE.Mesh(ge,m);o.position.y=y;cd.add(o);return o;};
  add(new THREE.CylinderGeometry(.022,.022,6,10),paintMat({color:'#ffffff',map:rt}),3.12);
  const gold=mat('#f2b033'),red=mat('#c23a1a');add(new THREE.SphereGeometry(.075,18,14),gold,.1);add(new THREE.SphereGeometry(.052,16,12),red,-.005);
  const tg=new THREE.CylinderGeometry(.055,.105,.34,26,1),tp=tg.attributes.position;for(let i=0;i<tp.count;i++)if(i%2){tp.setX(i,tp.getX(i)*.82);tp.setZ(i,tp.getZ(i)*.82);}tg.computeVertexNormals();add(tg,gold,-.21);
  add(new THREE.TorusGeometry(.06,.014,8,22).rotateX(Math.PI/2),red,-.075);
}
function stageLayout(){
  const Dg=W.portrait?6.5:5.05,Dc=Dg+1.05,hw=Dc*Math.tan(cam.fov*Math.PI/360)*cam.aspect,hh=Dc*Math.tan(cam.fov*Math.PI/360);
  W.stage.position.set(0,0,view.baseR-Dc);
  W.panels.forEach(p=>{p.material.uniforms.uHalf.value=hw*1.12;p.material.uniforms.uFolds.value=Math.max(4,Math.round(hw*2.1));});
  W.valance.scale.set(hw*2.3,.95,1);W.valance.userData.y=1.72+hh-.3;W.valance.position.set(0,W.valance.userData.y,.32);W.valance.material.uniforms.uN.value=W.portrait?4:9;
  W.cord.userData={x:W.portrait?.76:1.5,y:W.portrait?2.05:1.95};W.cord.position.set(W.cord.userData.x,W.cord.userData.y,.75);
  W.stageGuard=[W.portrait?-.45:-1.55,0,view.baseR-Dg,W.portrait?.16:.3];
  if(!W.opened)U.uCut.value=view.baseR-Dc-.35;
}
W.onLayout=()=>{
  if(W.stage)stageLayout();
  const g=(S.step==='load'||S.step==='curtain')?W.stageGuard:W.spot.guard;
  if(g&&!S.busy){W.guard.position.set(g[0],0,g[2]);W.guard.rotation.y=g[3];}
};

/* ============================================================
   MINUIT : lanternes, feux d'artifice, prénom dans le ciel, carte
   ============================================================ */
const FIRE=[['#ffcf5a','#ff6a26'],['#fff3cf','#ffb02e'],['#ff5b38','#ffd978'],['#5fdba6','#ffe59a'],['#8fb0ff','#fff0c8'],['#ff9ad0','#ffc04a']];
function mkFete(){
  // les vingt-cinq lanternes du chargement, avec leurs numéros
  const c=cv(1280),x=c.getContext('2d'),q=256;
  for(let i=0;i<25;i++){
    const X=(i%5)*q,Y=Math.floor(i/5)*q,g=x.createLinearGradient(0,Y,0,Y+q);g.addColorStop(0,'#ff9d2e');g.addColorStop(.55,'#ffd06a');g.addColorStop(1,'#fff0b8');
    x.fillStyle=g;x.fillRect(X,Y,q,q);x.fillStyle='#b23a12';x.fillRect(X,Y+8,q,14);x.fillRect(X,Y+q-24,q,14);
    for(let k=0;k<8;k++){x.beginPath();x.moveTo(X+k*32,Y+58);x.lineTo(X+k*32+16,Y+32);x.lineTo(X+k*32+32,Y+58);x.fill();x.beginPath();x.moveTo(X+k*32,Y+q-60);x.lineTo(X+k*32+16,Y+q-34);x.lineTo(X+k*32+32,Y+q-60);x.fill();}
    x.fillStyle='#7a2008';x.strokeStyle='#7a2008';x.lineWidth=3;x.font='400 118px Italiana, serif';x.textAlign='center';x.textBaseline='middle';x.fillText(i+1,X+q/2,Y+q/2+6);x.strokeText(i+1,X+q/2,Y+q/2+6);
  }
  const tx=new THREE.CanvasTexture(c),r=rngFrom(2025),O=new Float32Array(100),I=new Float32Array(25);tx.generateMipmaps=false;tx.minFilter=THREE.LinearFilter;
  for(let i=0;i<25;i++){const s=i%2?1:-1;O.set([s*(1.3+r()*6.2),-1.5-r()*8.5,i*.42+r()*.3,.62+r()*.42],i*4);I[i]=i;}
  W.uL={value:0};W.uSpread={value:1};
  const G_LAN=`attribute vec4 aO;attribute float aI;uniform float uL,uSpread,uTime;varying float vK;
    vec3 lanPos(){float t=max(0.,uL-aO.z),y=mod(t*aO.w,17.);vK=smoothstep(0.,1.4,y)*(1.-smoothstep(14.,17.,y))*step(.001,uL-aO.z);return vec3(aO.x*uSpread+sin(t*.5+aI)*.4,y-.3,aO.y+cos(t*.4+aI*2.)*.35);}`;
  const lg=new THREE.LatheGeometry([[.13,-.28],[.215,-.22],[.255,0],[.225,.2],[.13,.28]].map(p=>new THREE.Vector2(p[0],p[1])),12,Math.PI,TAU);
  const g=new THREE.InstancedBufferGeometry();g.index=lg.index;g.setAttribute('position',lg.attributes.position);g.setAttribute('uv',lg.attributes.uv);
  g.setAttribute('aO',new THREE.InstancedBufferAttribute(O,4));g.setAttribute('aI',new THREE.InstancedBufferAttribute(I,1));g.instanceCount=25;
  const un={uL:W.uL,uSpread:W.uSpread,uTime:U.uTime,uPx:U.uPx};
  W.lanterns=new THREE.Mesh(g,new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:Object.assign({uMap:{value:tx}},un),
    vertexShader:G_LAN+`varying vec2 vUv,vCell;void main(){vec3 o=lanPos();float a=sin(uTime*.6+aI)*.5,c=cos(a),s=sin(a);vec3 p=position*1.15*vK;p=vec3(p.x*c-p.z*s,p.y,p.x*s+p.z*c);vUv=uv;vCell=vec2(mod(aI,5.),4.-floor(aI/5.+.001));gl_Position=projectionMatrix*viewMatrix*vec4(o+p,1.);}`,
    fragmentShader:`uniform sampler2D uMap;varying vec2 vUv,vCell;varying float vK;void main(){vec2 t=vec2(fract(vUv.x*2.+.5),vUv.y)*.98+.01;gl_FragColor=vec4(texture2D(uMap,(floor(vCell+.5)+t)/5.).rgb*(gl_FrontFacing?1.04:1.2),1.);}`}));
  W.lanterns.frustumCulled=false;W.lanterns.visible=false;scene.add(W.lanterns);
  const pg=new THREE.BufferGeometry();pg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(75),3));pg.setAttribute('aO',new THREE.BufferAttribute(O,4));pg.setAttribute('aI',new THREE.BufferAttribute(I,1));
  W.lanGlow=new THREE.Points(pg,new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:un,
    vertexShader:G_LAN+`uniform float uPx;void main(){vec4 mv=viewMatrix*vec4(lanPos(),1.);gl_PointSize=min(uPx*2.3*vK/-mv.z,300.);gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`varying float vK;void main(){float d=max(0.,1.-length(gl_PointCoord-.5)*2.);gl_FragColor=vec4(vec3(1.,.55,.18)*d*d*.5*vK,1.);}`}));
  W.lanGlow.frustumCulled=false;W.lanGlow.visible=false;W.lanGlow.renderOrder=5;scene.add(W.lanGlow);

  // les bouquets
  const n=LOW?120:LITE?150:260,shape=fn=>{const a=new Float32Array(n*3),s=new Float32Array(n*3);for(let i=0;i<n;i++){a.set(fn(i),i*3);s.set([r(),r(),r()],i*3);}return {a,s};};
  const sph=()=>{const u=r()*2-1,a=r()*TAU,k=Math.sqrt(1-u*u);return [Math.cos(a)*k,u,Math.sin(a)*k];};
  W.fireShapes={
    ball:shape(()=>{const d=sph(),k=.82+r()*.2;return d.map(v=>v*k);}),
    flower:shape(i=>{const a=i/n*TAU*3,k=.55+.45*Math.abs(Math.cos(a*2.5));return [Math.sin(a)*k,Math.cos(a)*k,(r()-.5)*.2];}),
    twin:shape(i=>{const d=sph(),k=i%3?1:.45;return d.map(v=>v*k);}),
    benin:shape(i=>{const m=i%5?GARLAND.map(i/n):(()=>{const v=CITIES[i%20],q2=mapXY(v[0],v[1]);return [q2[0],q2[1],0];})();return [m[0]/2.6,(m[1]-2.95)/2.6,0];})
  };
  W.fires=[];
  for(let i=0;i<(LITE?6:8);i++){
    const fg=new THREE.BufferGeometry();fg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3));fg.setAttribute('aS',new THREE.BufferAttribute(new Float32Array(n*3),3));
    const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{uT:{value:9},uR:{value:2},uLife:{value:2.2},uPx:U.uPx,uA:{value:col('#fff')},uB:{value:col('#fff')}},
      vertexShader:`attribute vec3 aS;uniform float uT,uR,uLife,uPx;varying float vA,vM;void main(){vec3 p;float k;
        if(uT<0.){p=vec3((aS.x-.5)*.1,uT*(10.+aS.y*4.),(aS.z-.5)*.1);vA=step(aS.x,.28)*(1.-aS.y*.8);k=.075;}
        else{float e=1.-exp(-uT*3.1);p=position*uR*e*(.94+aS.x*.12);p.y-=uT*uT*.3;float q=clamp(uT/uLife,0.,1.);vA=(1.-q)*(1.-q)*(.6+.4*sin(uT*30.+aS.y*60.)*q+.4*(1.-q));k=.135*(1.-q*.55);}
        vM=aS.z;vec4 mv=viewMatrix*(modelMatrix*vec4(0.,0.,0.,1.)+vec4(p,0.));gl_PointSize=clamp(uPx*k/-mv.z,2.,40.);gl_Position=projectionMatrix*mv;}`,
      fragmentShader:`uniform vec3 uA,uB;uniform float uT;varying float vA,vM;void main(){float d=length(gl_PointCoord-.5)*2.,h=max(0.,1.-d);vec3 c=mix(uA,uB,smoothstep(.2,.8,vM+uT*.2));c=mix(c,vec3(1.,.97,.88),(1.-smoothstep(0.,.35,d))*.8);gl_FragColor=vec4(c*(h*h*.8+(1.-smoothstep(.1,.32,d)))*vA*1.25,1.);}`});
    const o=new THREE.Points(fg,m);o.frustumCulled=false;o.visible=false;o.renderOrder=7;scene.add(o);W.fires.push(o);
  }
  W.fireI=0;

  // le prénom dans le ciel
  const M=W.nameN=LOW?1100:LITE?1400:2200,ng=new THREE.BufferGeometry(),F=new Float32Array(M*3),S3=new Float32Array(M*3);
  for(let i=0;i<M;i++){const a=r()*TAU,h=r()*7,k=1.6+r()*1.6+h*.14;F.set([Math.cos(a)*k,h,Math.sin(a)*k],i*3);S3.set([r(),r(),r()],i*3);}
  ng.setAttribute('position',new THREE.BufferAttribute(F,3));ng.setAttribute('aTo',new THREE.BufferAttribute(new Float32Array(M*3),3));ng.setAttribute('aS',new THREE.BufferAttribute(S3,3));
  W.nameK={value:0};
  W.skyName=new THREE.Points(ng,new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{uK:W.nameK,uTime:U.uTime,uPx:U.uPx},
    vertexShader:`attribute vec3 aTo,aS;uniform float uK,uTime,uPx;varying float vA,vC;void main(){
      float m=smoothstep(aS.x*.55,aS.x*.55+.45,uK),b=sin(m*3.14159);vec3 f=position;float a=uTime*1.4+aS.y*2.+b*3.,c=cos(a),s=sin(a);f=vec3(f.x*c-f.z*s,f.y+b*1.6,f.x*s+f.z*c);
      vec3 p=mix(f,aTo,m);p+=vec3(sin(uTime*1.7+aS.y*40.),cos(uTime*1.5+aS.z*40.),0.)*.014;
      vec4 mv=modelViewMatrix*vec4(p,1.);float tw=.5+.5*sin(uTime*(2.+aS.z*4.)+aS.y*60.);
      vA=smoothstep(0.,.12,uK)*mix(.35,.6+.4*tw,m);vC=aS.z;gl_PointSize=clamp(uPx*(.05+.045*aS.y*aS.y+.012*tw)/-mv.z,2.2,22.);gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`varying float vA,vC;void main(){float d=length(gl_PointCoord-.5)*2.,h=max(0.,1.-d);gl_FragColor=vec4(mix(vec3(1.,.72,.28),vec3(1.,.94,.74),vC)*(h*h+(1.-smoothstep(.2,.5,d))*.7)*vA,1.);}`}));
  W.skyName.frustumCulled=false;W.skyName.visible=false;W.skyName.renderOrder=7;scene.add(W.skyName);
}
/* Un bouquet part du sol et s'ouvre 0,65 s plus tard : l'ouverture tombe sur le temps */
function launch(o){
  ensureFete();
  const f=W.fires[W.fireI++%W.fires.length],s=W.fireShapes[o.shape||'ball'],g=f.geometry.attributes,u=f.material.uniforms,c=o.col||FIRE[Math.floor(Math.random()*FIRE.length)];
  g.position.array.set(s.a);g.aS.array.set(s.s);g.position.needsUpdate=g.aS.needsUpdate=true;
  f.position.set(o.x,o.y,o.z);u.uR.value=o.r||2.2;u.uLife.value=o.life||2.1;u.uA.value.set(c[0]);u.uB.value.set(c[1]);
  gsap.killTweensOf(u.uT);u.uT.value=o.now?0:-.65;f.visible=true;
  gsap.to(u.uT,{value:u.uLife.value,duration:u.uLife.value+(o.now?0:.65),ease:'none',onComplete:()=>{f.visible=false;}});
}
function skyBurst(shape){
  const sp=W.portrait?2.5:6.2,a=view.az,x=(Math.random()*2-1)*sp,z=-5-Math.random()*4,y=W.portrait?5.6+Math.random()*4.6:5.2+Math.random()*4;
  launch({x:x*Math.cos(a)+z*Math.sin(a),y,z:-x*Math.sin(a)+z*Math.cos(a),r:(shape==='benin'?2.5:1.5)+Math.random()*.9,shape:shape||['ball','twin','flower','ball'][Math.floor(Math.random()*4)],life:shape==='benin'?3:2.1});
}
function writeSky(name){
  const c=cv(1100,280),x=c.getContext('2d');let fs=190;x.font='400 '+fs+'px Italiana, serif';
  const tw=x.measureText(name).width;if(tw>1020){fs*=1020/tw;x.font='400 '+fs+'px Italiana, serif';}
  x.textAlign='center';x.textBaseline='middle';x.fillStyle=x.strokeStyle='#fff';x.lineWidth=fs*.035;x.lineJoin='round';x.fillText(name,550,140);x.strokeText(name,550,140);
  const d=x.getImageData(0,0,1100,280).data,pts=[];let lo=1100,hi=0;
  for(let j=0;j<280;j+=2)for(let i=0;i<1100;i+=2)if(d[(j*1100+i)*4+3]>120){pts.push([i,j]);if(i<lo)lo=i;if(i>hi)hi=i;}
  if(!pts.length)return;
  const z=-4,dist=view.baseR*1.2-z,vw=2*dist*Math.tan(cam.fov*Math.PI/360)*cam.aspect,k=W.portrait?Math.min(vw*.86/(hi-lo),1/62):Math.min(1/70,vw*.7/(hi-lo),12.2/(hi-lo)),cy=W.portrait?8.35:8.5,a=W.skyName.geometry.attributes.aTo;
  for(let i=0;i<W.nameN;i++){const p=pts[Math.floor(Math.random()*pts.length)];a.setXYZ(i,(p[0]+Math.random()*2-550)*k,(140-p[1]-Math.random()*2)*k+cy,z+(Math.random()-.5)*.12);}
  a.needsUpdate=true;
}

/* ---------- La carte ---------- */
function rrect(c,x,y,w,h){c.beginPath();c.rect(x,y,w,h);}
function fitText(c,t,x,y,size,max,fam){let s=size;c.font='400 '+s+'px '+fam;const w=c.measureText(t).width;if(w>max){s*=max/w;c.font='400 '+s+'px '+fam;}c.fillText(t,x,y);return s;}
function makeCard(name,shot){
  const C=cv(1080,1440),c=C.getContext('2d'),o=weave(name),F1="'Monsieur La Doulaise', cursive",F2='Italiana, serif';
  pagne(c,1080,1440,Object.assign({},o,{cells:7,crack:60}));
  c.fillStyle='rgba(20,6,0,.35)';rrect(c,60,64,968,1324);c.fill();
  c.fillStyle='#fcf2da';rrect(c,54,54,972,1332);c.fill();
  c.strokeStyle='#b9421e';c.lineWidth=3;c.setLineDash([15,10]);rrect(c,72,72,936,1296);c.stroke();c.setLineDash([]);
  const x=94,y=94,w=892,h=850;
  c.save();rrect(c,x,y,w,h);c.clip();
  if(shot)c.drawImage(shot,x,y,w,h);
  else{
    const g=c.createLinearGradient(0,y,0,y+h);g.addColorStop(0,'#10143a');g.addColorStop(.62,'#8a3a26');g.addColorStop(.8,'#f0a24a');c.fillStyle=g;c.fillRect(x,y,w,h);c.fillStyle='#8d3216';c.fillRect(x,y+h*.82,w,h);
    const b=cv(1024,512);paintBall(b,name);c.save();c.beginPath();c.arc(540,520,250,0,TAU);c.clip();c.drawImage(b,0,0,512,512,290,270,500,500);const s=c.createRadialGradient(460,430,20,540,520,260);s.addColorStop(0,'rgba(255,250,230,.55)');s.addColorStop(.4,'rgba(255,250,230,0)');s.addColorStop(1,'rgba(20,4,0,.55)');c.fillStyle=s;c.fillRect(290,270,500,500);c.restore();
  }
  c.restore();c.strokeStyle='#2a0f04';c.lineWidth=4;rrect(c,x,y,w,h);c.stroke();
  // le timbre du Bénin
  c.save();c.translate(874,212);c.rotate(.07);c.fillStyle='#fffaf0';c.shadowColor='rgba(20,6,0,.45)';c.shadowBlur=16;c.shadowOffsetY=5;c.fillRect(-74,-94,148,188);c.shadowColor='transparent';
  c.fillStyle='#2a0f04';for(let i=0;i<=9;i++){disc(c,5,'#8a3a26',-74+i*16.4,-94);disc(c,5,'#8a3a26',-74+i*16.4,94);}for(let i=1;i<11;i++){disc(c,5,'#8a3a26',-74,-94+i*17.1);disc(c,5,'#8a3a26',74,-94+i*17.1);}
  c.fillStyle='#f3ddb0';c.fillRect(-60,-80,120,160);
  c.save();c.beginPath();BENIN.forEach((p,i)=>{const X=(p[0]-2.285)*20,Y=-(p[1]-9.19)*20-10;i?c.lineTo(X,Y):c.moveTo(X,Y);});c.closePath();c.clip();c.fillStyle='#0b7a4b';c.fillRect(-60,-90,55,180);c.fillStyle='#f8c62f';c.fillRect(-5,-90,70,80);c.fillStyle='#d23423';c.fillRect(-5,-10,70,90);c.restore();
  c.fillStyle='#5a1c0a';c.textAlign='center';c.textBaseline='alphabetic';c.font='400 23px '+F2;c.fillText('BÉNIN',0,72);c.restore();
  c.save();c.translate(772,300);c.rotate(-.22);c.strokeStyle='rgba(255,240,210,.85)';c.fillStyle='rgba(255,240,210,.92)';c.lineWidth=3;[62,46].forEach(q=>{c.beginPath();c.arc(0,0,q,0,TAU);c.stroke();});c.textAlign='center';c.font='400 23px '+F2;c.fillText('MINUIT',0,-4);c.font='400 21px '+F2;c.fillText('25.12',0,21);c.restore();
  // les mots
  c.textAlign='center';c.textBaseline='alphabetic';c.lineJoin='round';
  c.font='400 214px '+F1;const jw=c.measureText('Joyeux Noël').width;c.font='400 '+Math.round(214*Math.min(1.25,880/Math.max(1,jw)))+'px '+F1;c.strokeStyle='#fcf2da';c.lineWidth=20;c.strokeText('Joyeux Noël',540,1020);c.fillStyle='#a82a14';c.fillText('Joyeux Noël',540,1020);
  c.fillStyle='#2a0f04';fitText(c,name,540,1146,104,820,F2);
  c.fillStyle='#4a2312';fitText(c,'a fait danser le sapin, levé l’harmattan',540,1204,38,850,F2);fitText(c,'et accroché son pagne au cœur du Bénin.',540,1250,38,850,F2);
  // le rythme du visiteur, noté en perles
  const R=(S.rhythm&&S.rhythm.t.length>1)?S.rhythm:{t:[0,.4,.6,1,1.4,1.6,1.8,2.2],k:['bass','tone','tone','bass','slap','tone','tone','bass']},L=R.t[R.t.length-1]||1;
  c.strokeStyle='#b9421e';c.lineWidth=3;c.beginPath();c.moveTo(240,1316);c.lineTo(840,1316);c.stroke();
  R.t.forEach((t,i)=>{const X=250+t/L*580,b=R.k[i]==='bass'?17:R.k[i]==='tone'?12:8;disc(c,b,'#fcf2da',X,1316);disc(c,b-1.5,R.k[i]==='bass'?'#a82a14':R.k[i]==='tone'?'#e3981f':'#1a2f80',X,1316);});
  return C;
}
/* La scène est photographiée au format de la carte, sans que l'écran ne clignote */
function shoot(){
  const w=892,h=850,k=U.uPx.value,p=cam.position.clone(),q=cam.quaternion.clone();
  const out=cv(w,h);
  try{
    renderer.setPixelRatio(1);renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();U.uPx.value=h/(2*Math.tan(cam.fov*Math.PI/360));
    cam.position.set(Math.sin(view.az)*13.4,4.1,Math.cos(view.az)*13.4);cam.lookAt(0,3.75,0);cam.updateMatrixWorld();
    renderer.render(scene,cam);out.getContext('2d').drawImage(renderer.domElement,0,0,w,h);
  }finally{
    renderer.setPixelRatio(W.dpr);renderer.setSize(Math.max(1,window.innerWidth),Math.max(1,window.innerHeight),false);cam.aspect=Math.max(1,window.innerWidth)/Math.max(1,window.innerHeight);cam.updateProjectionMatrix();U.uPx.value=k;
    cam.position.copy(p);cam.quaternion.copy(q);cam.updateMatrixWorld();renderer.render(scene,cam);
  }
  return out;
}

/* ============================================================
   PARCOURS : la voix du gardien, les gestes, les trois missions
   ============================================================ */
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const nextFrame=()=>new Promise(r=>requestAnimationFrame(()=>r()));
// Rend la main au navigateur sans attendre la prochaine image : la tâche suivante est un vrai
// créneau séparé, ce qui garde le fil principal réactif même quand le rendu logiciel est lent.
const yieldTask=()=>new Promise(r=>{if(!window.MessageChannel){setTimeout(r,0);return;}const c=new MessageChannel();c.port1.onmessage=()=>{c.port1.close();r();};c.port2.postMessage(0);});
const speech=$('#speech'),dock=$('#dock'),ctaB=$('#cta');
let sayT=0,sayId=0,ctaFn=null;
function say(text,hold){
  clearTimeout(sayT);const id=++sayId;
  const put=()=>{if(id!==sayId)return;speech.textContent=text;speech.classList.add('show');if(W.guard)W.guard.userData.talk=Math.min(3.6,text.length*.055);};
  if(speech.classList.contains('show')&&speech.textContent!==text){speech.classList.remove('show');setTimeout(put,240);}else put();
  sayT=setTimeout(()=>{if(id===sayId)speech.classList.remove('show');},hold||2600+text.length*64);
}
function quiet(){++sayId;clearTimeout(sayT);speech.classList.remove('show');}
function setStep(s){S.step=s;body.dataset.step=s;}
function cta(label,fn){ctaFn=fn;$('span',ctaB).textContent=label;ctaB.classList.add('show');}
function ctaOff(){ctaFn=null;ctaB.classList.remove('show');}
const showDock=b=>dock.classList.toggle('show',b);
function syncWorld(){
  const h=S.world>.5;$('#world').setAttribute('aria-checked',String(h));$('#world').setAttribute('aria-label',h?'Harmattan, revenir à la neige':'Neige, passer à l’harmattan');
  $('meta[name="theme-color"]').setAttribute('content',h?'#7a2f1a':'#8fa9cf');
}
/* L'onde : dans un sens le Bénin, dans l'autre la carte postale */
function toWorld(w){
  S.world=w;syncWorld();gsap.killTweensOf(W,'front,warm');
  const d=w?4.6:3.6;
  gsap.to(W,{front:w?FRONT_BENIN:FRONT_SNOW,duration:d,ease:w?'power2.in':'power2.out',onUpdate:()=>setFront(W.front)});
  gsap.to(W,{warm:w,duration:d*.92,ease:'power1.inOut'});
}

/* ---------- 1. Chargement : une lanterne par étape réelle ---------- */
const LAN_SVG=n=>`<svg viewBox="0 0 60 92"><circle class="halo" cx="30" cy="48" r="62" fill="url(#lanHalo)"/><path class="cap" d="M29 0h2v13h-2zM20 13h20l3 9H17z"/><path class="body" d="M15 22Q30 17 45 22Q54 45 45 70Q30 76 15 70Q6 45 15 22Z"/><path class="cut" d="M16 29l4.7-5 4.7 5 4.6-5 4.6 5 4.7-5 4.7 5zM16 65l4.7 5 4.7-5 4.6 5 4.6-5 4.7 5 4.7-5z"/><path class="cap" d="M20 73h20l-2 5H22zM29 78h2v12h-2zM25 79h1.6v8H25zM33.400 79H35v8h-1.600z"/><text x="30" y="54">${n}</text></svg>`;
function hang(){
  const box=$('#lanterns'),w=window.innerWidth,h=window.innerHeight,p=w/h<.95,rows=p?[5,5,5,5,5]:[8,9,8],gap=p?h*.122:h*(h<520?.17:.195),y0=p?h*.012:h*.02,size=p?Math.min(w*.125,h*.072):clamp(Math.min(w*.044,h*.105),24,70);
  if(!box.children.length)for(let i=1;i<=25;i++){const d=document.createElement('div');d.className='lan';d.innerHTML=LAN_SVG(i);d.style.setProperty('--d',(-i*.73)+'s');box.appendChild(d);}
  let k=0,paths='';
  rows.forEach((n,r)=>{
    const y=y0+r*gap,sag=p?h*.022:h*.05;paths+=`<path d="M-10 ${y}Q${w/2} ${y+sag*2} ${w+10} ${y}"/>`;
    for(let i=0;i<n;i++){const t=(i+.5)/n,el=box.children[k++];el.style.setProperty('--w',size+'px');el.style.left=t*w+'px';el.style.top=y+4*sag*t*(1-t)-1+'px';}
  });
  const s=$('#loader .strings');s.setAttribute('viewBox',`0 0 ${w} ${h}`);s.innerHTML='<defs><radialGradient id="lanHalo"><stop offset="0" stop-color="#ffb84a" stop-opacity=".62"/><stop offset=".5" stop-color="#ff8a2a" stop-opacity=".2"/><stop offset="1" stop-color="#ff7a1a" stop-opacity="0"/></radialGradient></defs>'+paths;
}
function light(i){
  const l=$('#lanterns').children[i];if(l)l.classList.add('on');
  const n=i+1,c=$('#loader .count');$('#count').textContent=n;c.setAttribute('aria-valuenow',n);c.setAttribute('aria-valuetext',n+' lanterne'+(n>1?'s':'')+' allumée'+(n>1?'s':'')+' sur 25');
}
let feteReady=false,worldP=null,worldKicked=false;
function ensureFete(){if(!feteReady&&renderer&&W.tree){feteReady=true;mkFete();}}
function idleWarm(){
  if(dead)return;
  try{
    ensureFete();
    if(!W.wishPainted){paintBall(W.wishCv,'');W.wishTex.needsUpdate=true;W.wishPainted=true;}
  }catch(e){/* le rideau reste utilisable même si un décor tardif échoue */}
}
/* Le décor (ciel, sol, sapin, forêt, poussière, fête) n'est pas nécessaire pour ouvrir la page :
   on ne construit que le rideau d'abord, puis on tresse le reste par petites touches, au premier
   geste du visiteur (écrire son prénom, toucher l'écran) ou après un court temps de lecture. */
const worldSlice=()=>new Promise(r=>setTimeout(r,36));
function buildWorld(){
  if(worldP)return worldP;
  worldP=(async()=>{
    const steps=[
      ()=>{mkSky();mkGround();},
      ()=>renderer.compile(scene,cam),
      ()=>{mkAtlas();mkTree();},
      ()=>renderer.compile(scene,cam),
      ()=>{mkFirs();mkPalms();mkHouses();},
      ()=>renderer.compile(scene,cam),
      ()=>mkDust(),
      ()=>{ensureFete();idleWarm();},
      ()=>{renderer.compile(scene,cam);layout();}
    ];
    try{
      for(const fn of steps){if(dead)return;fn();await worldSlice();}
    }catch(e){try{fallback();}catch(_){}throw e;}
  })();
  return worldP;
}
function kickWorld(){if(worldKicked||dead)return;worldKicked=true;buildWorld().catch(()=>{});}
async function load(){
  const fonts=document.fonts?Promise.race([Promise.all([document.fonts.load('40px Italiana','Noël 123'),document.fonts.load("40px 'Monsieur La Doulaise'",'Joyeux Noël')]).catch(()=>{}),wait(1200)]):Promise.resolve();
  // On laisse le rideau de lanternes s'afficher avant de construire la scène 3D.
  await nextFrame();
  let lit=0;
  const lightUp=n=>{while(lit<n)light(lit++);};
  // Premier écran : le rideau, le gardien et son tam-tam, strictement ce qu'il faut pour entrer.
  const steps=[
    [1,()=>fonts],
    [2,()=>{mkRenderer();fitRenderer();}],
    [8,mkGuardian],
    [7,mkStage],
    [2,()=>{layout();view.R=view.baseR;view.tY=1.72;mood();}],
    [4,()=>{renderer.compile(scene,cam);moveCamera(0);renderer.render(scene,cam);}],
    [1,()=>{}]
  ];
  for(const [n,fn] of steps){
    await fn();
    lightUp(lit+n);
    // On ne force plus 25 attentes artificielles : on rend simplement la main entre les étapes.
    await yieldTask();
  }
  lightUp(25);
}

/* ---------- 2. Le rideau ---------- */
/* Le prénom se donne avant le cordon : il suit ensuite la boule, le ciel et la carte */
const cord={off:0};
const guestI=$('#guest'),welcomeB=$('#welcome');
function readGuest(speak){
  const n=cleanName(guestI.value);
  S.name=n;guestI.value=n;
  if(S.step==='curtain')nameI.value=n;
  if(speak&&S.step==='curtain'&&W.guard)say(n?'Merci '+n+'. Tire le cordon doré.':'Écris ton prénom, puis tire le cordon doré.',6500);
  return n;
}
guestI.addEventListener('input',()=>{S.name=cleanName(guestI.value);});
guestI.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();guestI.blur();readGuest(true);}});
guestI.addEventListener('blur',()=>readGuest(false));
function setPull(p){
  p=clamp(p,0,1);if(p<=W.pull)return;
  if(Math.floor(p*20)>Math.floor(W.pull*20))Son.creak(p);
  W.pull=p;W.open.value=p*p*(3-2*p)*.84;W.grow=p*.97;
  if(p>.38&&!W.saidMore){W.saidMore=true;say('Encore. Il pousse avec toi.',2800);}
  if(p>=.995&&!W.opened){W.opened=true;reveal();}
}
function curtain(){
  setStep('curtain');$('#ui').inert=false;$('#scene').inert=false;welcomeB.classList.add('show');
  const n=readGuest();
  say(n?'Mikwabo, '+n+'. Derrière ce pagne, un sapin attend. Tire le cordon.':'Mikwabo. Derrière ce pagne, un sapin attend. Tire le cordon.',9000);
  gsap.to(W.guard.userData,{point:1,duration:1.1,delay:.7,ease:'power2.out'});
  setTimeout(kickWorld,4000);
  cta('Tirer le cordon',()=>{
    kickWorld();ctaOff();Son.unlock();welcomeB.classList.remove('show');readGuest();const o={p:W.pull};
    gsap.to(o,{p:1,duration:CALM?1.6:3.6,ease:'power1.inOut',onUpdate:()=>{cord.off=.62*Math.abs(Math.sin(o.p*Math.PI*3));setPull(o.p);},onComplete:()=>{gsap.to(cord,{off:0,duration:.4});}});
  });
}
async function reveal(){
  S.busy=true;ctaOff();body.classList.remove('pulling');welcomeB.classList.remove('show');readGuest();W.wantMusic=true;if(!Son.playing)Son.start();
  kickWorld();
  gsap.to(U.uCut,{value:14,duration:1.8,delay:.35,ease:'power1.in'});gsap.to(W,{stageK:0,duration:2.4,ease:'power2.inOut'});
  const u=W.guard.userData,g=W.spot.guard;
  gsap.killTweensOf(u);gsap.to(u,{point:0,duration:.6});
  gsap.to(W.open,{value:1,duration:1.9,ease:'power2.inOut'});gsap.to(W,{grow:1,duration:1.9,ease:'power2.out'});
  gsap.to(W.valance.position,{y:'+=1.8',duration:1.6,ease:'power2.in'});gsap.to(W.cord.position,{y:'+=5',duration:1.8,ease:'power2.in'});
  gsap.to(W.floor.material,{opacity:0,duration:1.5,delay:.5});
  gsap.to(view,{R:view.baseR,tY:view.baseY,el:view.baseEl,duration:3,ease:'power2.inOut'});
  gsap.to(W.guard.position,{x:g[0],z:g[2],duration:2.8,ease:'power1.inOut'});gsap.to(W.guard.rotation,{y:g[3],duration:2.8,ease:'power1.inOut'});
  gsap.fromTo(u,{bob:0},{bob:6,duration:2.8,ease:'none',onComplete:()=>{u.bob=0;}});
  await wait(3000);
  if(worldP){try{await worldP;}catch(_){return;}}
  if(dead)return;
  W.stage.visible=false;S.busy=false;setStep('snow');W.onLayout();
  gsap.fromTo('#postcard',{autoAlpha:0,scale:1.12},{autoAlpha:1,scale:1,duration:1.1,ease:'power3.out'});
  await wait(700);say('De la neige\u00a0? Pas chez nous\u00a0!',9000);showDock(true);
  await wait(1500);if(S.step==='snow'&&!S.busy)cta('Toucher le gardien',turn);
}

/* ---------- 3. Le coup de théâtre ---------- */
async function turn(){
  if(S.busy||S.step!=='snow')return;
  S.busy=true;ctaOff();quiet();closeShapes();Son.unlock();Son.hush();
  const A=W.arms;gsap.killTweensOf(A);gsap.to(A,{lift:.36,duration:.3,ease:'power2.out'});
  await wait(420);strike(0,.4);Son.hit('tone',.85);kick(.25);
  await wait(250);strike(1,.4);Son.hit('tone',.85);kick(.25);
  await wait(300);gsap.killTweensOf(A);gsap.to(A,{lift:.74,duration:.5,ease:'power2.out'});
  await wait(680);
  strike(0,1);strike(1,1);Son.hit('bass',1);Son.boom(1);view.shake=CALM?0:1;kick(1.15);
  gsap.to('#postcard',{scale:1.7,autoAlpha:0,duration:1,ease:'power3.out'});
  toWorld(1);W.gust=1;gsap.to(W,{gust:0,duration:3.2,delay:2.2,ease:'power1.inOut'});
  await wait(1500);kick(.8);
  await wait(1300);Son.drop();
  await wait(1700);
  S.busy=false;setStep('missions');say('Voilà. Décembre au Bénin\u00a0: vent du nord, poussière d’or et terre rouge.',6200);
  await wait(6600);
  if(S.step==='missions'&&!S.panel&&!Object.values(S.done).some(Boolean))say('Pour que minuit vienne, donne-moi trois choses\u00a0: ton rythme, ton souffle et ton prénom.',8000);
}

/* ---------- 4. Les missions ---------- */
const ENTER={},LEAVE={};
function openPanel(id){
  if(S.busy)return;if(S.panel)closePanel();
  S.back=$('[data-mission="'+id+'"]')||null;
  closeShapes();quiet();ctaOff();S.panel=id;showDock(false);$('#panel-'+id).classList.add('show');if(ENTER[id])ENTER[id]();
}
function closePanel(){
  if(!S.panel)return;const id=S.panel,panel=$('#panel-'+id),back=S.back;S.panel=null;S.back=null;panel.classList.remove('show');
  const a=document.activeElement;if(a&&a!==body&&panel.contains(a))a.blur();
  if(LEAVE[id])LEAVE[id]();if(!S.busy)showDock(true);
  if(back&&!S.busy&&$('#dock').classList.contains('show'))back.focus({preventScroll:true});
}
const REMIND={drum:'ton rythme',breath:'ton souffle',wish:'ton prénom'};
async function complete(id,line){
  const again=S.done[id];S.done[id]=true;
  const b=$('[data-mission="'+id+'"]');b.classList.add('done');b.setAttribute('aria-label',$('span',b).textContent+', mission accomplie');
  Son.chime();
  const all=S.done.drum&&S.done.breath&&S.done.wish;
  if(all&&!S.midnightSeen){S.midnightSeen=true;S.busy=true;}
  await wait(900);if(S.panel===id)closePanel();
  const left=Object.keys(REMIND).filter(k=>!S.done[k]).map(k=>REMIND[k]);
  say(line+(left.length&&!again?' Il me manque encore '+left.join(' et ')+'.':''),6200);
  if(all&&S.busy){showDock(false);await wait(3400);midnight();}
  else if(S.step==='midnight'){if(id==='drum')rhythmShow(1);if(id==='wish')nameUp();}
}

/* Tam-tam : le visiteur propose, le gardien répond */
const beads=$('#beads'),pad=$('#pad');for(let i=0;i<8;i++)beads.appendChild(document.createElement('i'));
let taps=[],kinds=[],padOn=false,padAlt=0;
ENTER.drum=()=>{taps=[];kinds=[];padOn=true;Son.duck(.18);$$('i',beads).forEach(b=>b.className='');$('#drum-text').textContent='Frappe huit fois. Le sapin danse avec toi.';if(!LITE)pad.focus({preventScroll:true});};
LEAVE.drum=()=>{padOn=false;Son.duck(1);};
function hitPad(kind){
  if(!padOn)return;
  Son.unlock();padAlt^=1;const k=kind||(taps.length%4===0?'bass':padAlt?'tone':'slap');
  Son.hit(k,1);strike(padAlt,.8);kick(k==='bass'?1.05:.8,padAlt?1:-1);
  pad.classList.remove('hit');void pad.offsetWidth;pad.classList.add('hit');setTimeout(()=>pad.classList.remove('hit'),130);
  taps.push(performance.now());kinds.push(k);const b=beads.children[taps.length-1];if(b)b.classList.add('on');
  if(taps.length>=8)answer();
}
async function answer(){
  padOn=false;let t=0;const T=[0];for(let i=1;i<8;i++){t+=clamp((taps[i]-taps[i-1])/1000,.09,1.1);T.push(+t.toFixed(3));}
  S.rhythm={t:T,k:kinds.slice()};
  await wait(420);if(S.panel!=='drum')return;
  $('#drum-text').textContent='À moi. Écoute, c’est le tien.';await wait(780);
  for(let i=0;i<8;i++){
    if(i)await wait((T[i]-T[i-1])*1000);if(S.panel!=='drum')return;
    Son.hit(S.rhythm.k[i],1);strike(i%2,1);kick(1,i%2?1:-1);const b=beads.children[i];b.classList.add('play');setTimeout(()=>b.classList.remove('play'),190);
  }
  await wait(500);if(S.panel==='drum')complete('drum','Je garde ton rythme pour minuit.');
}
pad.addEventListener('pointerdown',e=>{
  if(!padOn)return;e.preventDefault();const r=pad.getBoundingClientRect(),d=Math.hypot(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)/(r.width/2);
  hitPad(d<.38?'bass':d<.72?'tone':'slap');
});
pad.addEventListener('click',e=>{if(e.detail===0)hitPad();});

/* Souffle : micro ou bouton, c'est le même vent */
const breath={prog:0,lvl:0,hold:false,done:true},mic={on:false,ctx:null,st:null,an:null,buf:null,base:.02,n:0};
const gauge=$('#gauge span'),blowB=$('#blow');
ENTER.breath=()=>{
  if(!gauge.style.background){const gc=cv(240,120);pagne(gc.getContext('2d'),240,120,{pal:PALETTES[3],kind:6,kind2:2,n:7,cells:4,seed:6,crack:4});gauge.style.background='url('+gc.toDataURL()+') 0 0/120px 60px';}
  breath.prog=0;breath.done=false;breath.hold=false;gauge.style.clipPath='inset(0 100% 0 0)';$('#gauge').setAttribute('aria-valuenow','0');Son.duck(.3);
  const pol=document.permissionsPolicy||document.featurePolicy,barred=!!(pol&&pol.allowsFeature&&!pol.allowsFeature('microphone'));
  const ok=!barred&&!!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia);$('#mic').hidden=!ok;$('#breath-text').textContent=ok?'Souffle vers ton micro, ou garde le bouton appuyé.':'Garde le bouton appuyé pour souffler.';};
LEAVE.breath=()=>{breath.done=true;breath.hold=false;closeMic();Son.duck(1);if(!breath.won)W.whirlT=0;breath.won=false;};
async function openMic(){
  if(mic.on)return;$('#breath-text').textContent='J’attends ton autorisation. Le bouton marche aussi.';
  try{
    const st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
    if(S.panel!=='breath'){st.getTracks().forEach(t=>t.stop());return;}
    const AC=window.AudioContext||window.webkitAudioContext;mic.ctx=new AC();if(mic.ctx.state==='suspended')await mic.ctx.resume();
    mic.st=st;mic.an=mic.ctx.createAnalyser();mic.an.fftSize=1024;mic.buf=new Uint8Array(1024);mic.ctx.createMediaStreamSource(st).connect(mic.an);mic.base=.02;mic.n=0;mic.on=true;
    Son.duck(0);$('#mic').hidden=true;$('#breath-text').textContent='Je t’écoute. Souffle, longuement.';
  }catch(e){closeMic();if(S.panel==='breath'){$('#mic').hidden=true;$('#breath-text').textContent='Pas de micro, pas de souci. Garde le bouton appuyé.';}}
}
function closeMic(){if(mic.st)mic.st.getTracks().forEach(t=>t.stop());if(mic.ctx&&mic.ctx.state!=='closed'){const p=mic.ctx.close();if(p&&p.catch)p.catch(()=>{});}mic.on=false;mic.st=mic.ctx=mic.an=null;}
function micLevel(){
  if(!mic.on||!mic.an)return 0;mic.an.getByteTimeDomainData(mic.buf);let s=0;for(let i=0;i<1024;i++){const v=(mic.buf[i]-128)/128;s+=v*v;}
  const r=Math.sqrt(s/1024);if(mic.n<24){mic.n++;mic.base=lerp(mic.base,Math.min(r,.06),.12);return 0;}
  return clamp((r-Math.max(.03,mic.base*1.8))/.13,0,1);
}
function tickBreath(dt){
  const on=S.panel==='breath'&&!breath.done,l=on?Math.max(breath.hold?1:0,micLevel()):0;
  breath.lvl+=(l-breath.lvl)*Math.min(1,dt*6);
  if(!on)return;
  breath.prog=clamp(breath.prog+dt*breath.lvl*.36,0,1);gauge.style.clipPath='inset(0 '+((1-breath.prog)*100).toFixed(1)+'% 0 0)';
  W.whirlT=clamp(breath.prog*.9+breath.lvl*.35,0,1);
  if(breath.prog>=1){
    breath.done=true;breath.won=true;breath.hold=false;$('#gauge').setAttribute('aria-valuenow','100');W.gust=1;W.whirlT=1;kick(.5);
    $('#breath-text').textContent='Il est debout. Regarde-le tourner.';gsap.killTweensOf(W,'gust');gsap.to(W,{gust:0,duration:3,delay:1.8});setTimeout(()=>{if(S.step!=='midnight'||!S.busy)W.whirlT=0;},4200);
    complete('breath','L’harmattan est levé. On l’a jusqu’en février.');
  }
}
const holdOn=e=>{e.preventDefault();Son.unlock();breath.hold=true;blowB.classList.add('held');},holdOff=()=>{breath.hold=false;blowB.classList.remove('held');};
blowB.addEventListener('pointerdown',e=>{if(e.pointerId!=null&&blowB.setPointerCapture){try{blowB.setPointerCapture(e.pointerId);}catch(_){/* pointeur déjà relâché */}}holdOn(e);});
['pointerup','pointercancel','lostpointercapture'].forEach(n=>blowB.addEventListener(n,holdOff));
blowB.addEventListener('contextmenu',e=>e.preventDefault());
let puffT=0;blowB.addEventListener('click',e=>{if(e.detail!==0)return;holdOn(e);clearTimeout(puffT);puffT=setTimeout(holdOff,1200);});
$('#mic').addEventListener('click',openMic);

/* Vœu : la boule est là, devant toi, et se retisse à chaque lettre */
const nameI=$('#name');
const cleanName=v=>{const s=Array.from(v.replace(/\s+/g,' ').trim()).slice(0,14).join('').trim();return s?s.charAt(0).toLocaleUpperCase('fr')+s.slice(1):'';};
function reweave(){paintBall(W.wishCv,cleanName(nameI.value));W.wishTex.needsUpdate=true;const d=W.wish.userData;gsap.killTweensOf(d,'pop');d.pop=.13;gsap.to(d,{pop:0,duration:.6,ease:'elastic.out(1.1,.4)'});}
ENTER.wish=()=>{const w=W.wish,d=w.userData;if(!nameI.value.trim()&&S.name)nameI.value=S.name;gsap.killTweensOf(d);scene.add(w);d.mode='hand';d.pop=-.98;w.visible=true;paintBall(W.wishCv,cleanName(nameI.value));W.wishTex.needsUpdate=true;gsap.to(d,{pop:0,duration:.8,ease:'back.out(1.6)'});if(!LITE)setTimeout(()=>{if(S.panel==='wish')nameI.focus({preventScroll:true});},350);};
LEAVE.wish=()=>{const d=W.wish.userData;if(d.mode!=='hand')return;if(S.done.wish){paintBall(W.wishCv,S.name);W.wishTex.needsUpdate=true;hook();}else{d.mode='none';W.wish.visible=false;}};
nameI.addEventListener('input',()=>{Son.unlock();Son.pluck(nameI.value.length);reweave();});
function hook(){const w=W.wish,d=w.userData;W.tree.add(w);d.mode='tree';d.pop=0;d.a=WISH_AT[S.shape].slice();d.b=d.a.slice();w.quaternion.set(0,0,0,1);}
$('#panel-wish').addEventListener('submit',async e=>{
  e.preventDefault();if(S.panel!=='wish')return;const d=W.wish.userData;if(d.mode!=='hand')return;
  const typed=cleanName(nameI.value);Son.unlock();S.name=typed||'Noël';nameI.value=typed;paintBall(W.wishCv,S.name);W.wishTex.needsUpdate=true;
  d.from=W.wish.position.clone();d.q=W.wish.quaternion.clone();d.f=0;d.mode='fly';W.spinHold=true;S.busy=true;closePanel();
  await new Promise(r=>gsap.to(d,{f:1,duration:2.5,ease:'power2.inOut',onComplete:r}));
  hook();d.pop=.5;gsap.to(d,{pop:0,duration:1.1,ease:'elastic.out(1,.35)'});kick(.7);S.busy=false;showDock(true);
  const p=new THREE.Vector3();W.wish.getWorldPosition(p);launch({x:p.x,y:p.y,z:p.z,r:1,shape:'twin',now:true,life:1.3,col:FIRE[0]});setTimeout(()=>{W.spinHold=false;},3200);
  complete('wish',typed?typed+', aucune autre boule ne ressemble à la tienne.':'Sans prénom\u00a0? Alors elle s’appellera Noël.');
});
function tickWish(){
  const w=W.wish,d=w.userData;if(d.mode==='none')return;
  if(d.mode==='tree'){placeBall(w);w.rotation.y=0;return;}
  if(d.mode==='hand'){vA.set(0,W.portrait?.74:.4,-4.5);cam.localToWorld(vA);w.position.copy(vA);w.quaternion.copy(cam.quaternion);w.rotateY(Math.sin(W.time*1.05)*.5);w.scale.setScalar(Math.max(.001,.6*(1+d.pop)));return;}
  const s=WISH_AT[S.shape],f=d.f;vB.set(s[0],s[1],s[2]);bodyCPU(vB);W.tree.updateMatrixWorld();W.tree.localToWorld(vB);
  vC.copy(d.from).add(vB).multiplyScalar(.5);vC.x+=1.5;vC.y+=1.9;const a=(1-f)*(1-f),b=2*f*(1-f),c=f*f;
  w.position.set(d.from.x*a+vC.x*b+vB.x*c,d.from.y*a+vC.y*b+vB.y*c,d.from.z*a+vC.z*b+vB.z*c);
  w.quaternion.copy(d.q).slerp(W.tree.quaternion,f);w.rotateY(f*(1-f)*9);w.scale.setScalar(lerp(.6,s[3],f));
}

/* ---------- 5. Minuit : ton rythme, ton souffle, ton prénom ---------- */
let showId=0;
async function rhythmShow(loops){
  const id=++showId,R=S.rhythm||{t:[0,.41,.61,1.01,1.42,1.62,1.82,2.23],k:['bass','tone','tone','bass','slap','tone','tone','bass']},L=R.t[R.t.length-1]+Math.max(.45,R.t[1]||.45);
  let lastB=-9;
  for(let q=0;q<loops;q++){
    R.t.forEach((t,i)=>{
      const at=q*L+t;if(at-lastB>.27){lastB=at;setTimeout(()=>{if(id===showId)skyBurst(q===loops-1&&i===R.t.length-1?'benin':null);},at*1000);}
      setTimeout(()=>{if(id!==showId)return;Son.hit(R.k[i],.85);Son.boom(R.k[i]==='bass'?.6:.32);strike(i%2,.9);kick(R.k[i]==='bass'?.8:.5,i%2?1:-1);},at*1000+650);
    });
  }
  await wait(loops*L*1000+700);
}
function nameUp(){
  ensureFete();
  writeSky(S.name||'Noël');W.skyName.visible=true;gsap.killTweensOf(W.nameK);W.nameK.value=0;gsap.to(W.nameK,{value:1,duration:5,ease:'power1.inOut'});
  W.whirlT=1;setTimeout(()=>{W.whirlT=0;},3400);
}
async function midnight(){
  S.busy=true;ensureFete();if(S.panel)closePanel();showDock(false);closeShapes();setStep('midnight');
  if(S.world<.5)toWorld(1);if(S.shape!=='tree')setShape('tree',true);
  view.azT=0;view.elT=0;Son.duck(.15);say('Ton rythme, ton souffle, ton prénom. Écoute, il est minuit.',6000);
  gsap.to(W,{night:1,lamp:1,duration:5.4,ease:'power1.inOut'});
  gsap.to(view,{R:view.baseR*1.2,tY:view.baseY+.85,duration:5.4,ease:'power2.inOut'});
  await wait(700);Son.bell();view.shake=CALM?0:.25;await wait(1700);Son.bell();
  W.uL.value=0;W.lanterns.visible=W.lanGlow.visible=true;W.lanOn=true;
  await wait(1700);Son.bell();await wait(900);
  Son.duck(.8);nameUp();const show=rhythmShow(S.rhythm&&S.rhythm.t[7]>3.2?2:3);
  await Promise.all([show,wait(6800)]);await wait(1600);
  Son.duck(1);S.busy=false;addCardButton();openCard();
}
function addCardButton(){
  if($('[data-mission="card"]'))return;
  const b=document.createElement('button');b.type='button';b.className='mission cloth';b.dataset.mission='card';b.innerHTML='<svg class="lucide" aria-hidden="true" focusable="false"><use href="#i-mail"></use></svg><span>Carte</span>';b.addEventListener('click',openCard);
  $('#missions').appendChild(b);$('#missions').style.gridTemplateColumns=window.innerWidth>=900?'repeat(4,auto)':'repeat(4,1fr)';
}
const card={blob:null,url:''};let cardJob=0;
function openCard(){
  if(S.busy)return;const job=++cardJob,panel=$('#panel-card'),h2=$('h2',panel),img=$('#card-img'),note=$('#card-note'),saveB=$('#card-save'),sendB=$('#card-send');
  $('#send-alt').hidden=true;panel.setAttribute('aria-busy','true');h2.textContent='Ta carte se prépare…';
  if(card.url){URL.revokeObjectURL(card.url);card.url='';}card.blob=null;
  img.hidden=true;img.removeAttribute('src');note.hidden=false;note.textContent='Ta carte se fabrique…';saveB.disabled=sendB.disabled=true;
  const fail=()=>{if(job!==cardJob)return;panel.setAttribute('aria-busy','false');h2.textContent='Ta carte n’a pas pu être créée';note.hidden=false;note.textContent='Un souci est survenu. Ferme ce panneau puis rouvre la carte pour réessayer.';};
  const ready=b=>{
    if(job!==cardJob)return;if(!b){fail();return;}
    card.blob=b;card.url=URL.createObjectURL(b);
    const show=()=>{if(job!==cardJob)return;img.alt='Carte de Noël personnalisée'+(S.name?' au nom de '+S.name:'');img.hidden=false;note.hidden=true;h2.textContent='Ta carte est prête';panel.setAttribute('aria-busy','false');saveB.disabled=sendB.disabled=false;};
    img.onerror=fail;img.src=card.url;
    // on attend que l'image soit décodée pour l'afficher d'un coup, sans cadre vide
    if(img.decode)img.decode().then(show,()=>{if(job!==cardJob)return;if(img.naturalWidth)show();else fail();});
    else img.onload=show;
  };
  openPanel('card');
  // on laisse le panneau s'afficher avant de tisser la carte (le calcul peut être lent sur un petit appareil)
  setTimeout(()=>{
    if(job!==cardJob)return;let C;try{C=makeCard(S.name||'Noël',shoot());}catch(err){fail();return;}
    try{C.toBlob(ready,'image/png');}catch(err){ready(null);}
  },70);
}
LEAVE.card=()=>{if(!S.told){S.told=true;setTimeout(()=>{if(!S.panel&&!S.photo)say('Touche mon tam-tam, je rejoue ton rythme dans le ciel.',6000);},700);}};
const fileName=()=>'noel-sous-l-harmattan-'+((S.name||'noel').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'carte')+'.png';
function save(url,name){const a=document.createElement('a');a.href=url;a.download=name;body.appendChild(a);a.click();a.remove();}
$('#card-save').addEventListener('click',()=>{if(!card.url||!card.blob)return;save(card.url,fileName());const s=$('#card-save span');s.textContent='Carte téléchargée';setTimeout(()=>{s.textContent='Télécharger';},2400);});
$('#card-send').addEventListener('click',async()=>{
  if(!card.blob)return;
  const here=/^https?:/.test(location.href)?' '+location.href:'',text='Joyeux Noël du Bénin, de la part de '+(S.name||'Noël')+'. Un sapin en pagne, l’harmattan et des feux d’artifice.'+here;
  let file=null;try{file=new File([card.blob],fileName(),{type:'image/png'});}catch(e){file=null;}
  if(file&&navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:'Noël sous l’harmattan',text});return;}catch(e){if(e&&e.name==='AbortError')return;}}
  $('#send-wa').href='https://wa.me/?text='+encodeURIComponent(text);$('#send-mail').href='mailto:?subject='+encodeURIComponent('Joyeux Noël du Bénin')+'&body='+encodeURIComponent(text);
  $('#panel-card h2').textContent='Télécharge-la, puis joins-la';$('#send-alt').hidden=false;
});

/* ---------- La barre de commandes ---------- */
const shapesB=$('#shapes'),shapeBtn=$('#btn-shape');
function closeShapes(){shapesB.classList.remove('open');shapeBtn.setAttribute('aria-expanded','false');}
const SHAPE_SAY={tree:'Te revoilà, mon sapin.',star:'Une étoile taillée dans du pagne.',gift:'Un cadeau. On n’arrive jamais les mains vides.',map:'Le Bénin, de Cotonou à Malanville. Chaque boule est une ville.'};
function setShape(k,mute){
  if(!morphTo(k))return;$$('[data-shape]').forEach(b=>{const on=b.dataset.shape===k;b.classList.toggle('sel',on);b.setAttribute('aria-pressed',String(on));});
  const i=$('[data-shape="'+k+'"] svg');if(i){const n=i.cloneNode(true),o=$('svg',shapeBtn);if(o)o.replaceWith(n);}
  if(!mute){Son.chime();if(S.step==='missions'||S.step==='midnight')say(SHAPE_SAY[k],4600);}
}
$$('[data-shape]').forEach(b=>b.addEventListener('click',()=>{setShape(b.dataset.shape);closeShapes();}));
shapeBtn.addEventListener('click',()=>{const o=!shapesB.classList.contains('open');shapesB.classList.toggle('open',o);shapeBtn.setAttribute('aria-expanded',String(o));});
$('#btn-play').addEventListener('click',e=>{const on=Son.toggle(),b=e.currentTarget;S.paused=!on;b.classList.toggle('is-alt',!on);b.setAttribute('aria-label',on?'Mettre la musique en pause':'Reprendre la musique');});
$('#btn-mute').addEventListener('click',e=>{const m=!Son.muted,b=e.currentTarget;Son.mute(m);b.classList.toggle('is-alt',m);b.setAttribute('aria-pressed',String(m));b.setAttribute('aria-label',m?'Remettre le son':'Couper le son');});
$('#btn-spin').addEventListener('click',e=>{S.spin=!S.spin;e.currentTarget.setAttribute('aria-pressed',String(S.spin));});
$('#btn-spin').setAttribute('aria-pressed',String(S.spin));
$('#world').addEventListener('click',()=>{
  if(S.busy)return;if(S.step==='snow'){turn();return;}
  const w=S.world>.5?0:1;strike(0,1);strike(1,1);Son.hit('bass',1);kick(.9);toWorld(w);
  say(w?'La terre rouge. On respire mieux.':'Encore cette neige\u00a0? Je garde mon tam-tam tout près.',4600);
});
let hintT=0;
function photo(on){
  S.photo=on;body.classList.toggle('photo',on);$('#btn-photo').setAttribute('aria-pressed',String(on));const h=$('#photo-hint');clearTimeout(hintT);h.classList.toggle('show',on);
  if(on){closeShapes();quiet();hintT=setTimeout(()=>h.classList.remove('show'),2400);$('#scene').focus({preventScroll:true});}
}
$('#btn-photo').addEventListener('click',()=>photo(true));
$$('.close').forEach(b=>b.addEventListener('click',closePanel));
$$('[data-mission]').forEach(b=>b.addEventListener('click',()=>openPanel(b.dataset.mission)));
ctaB.addEventListener('click',()=>{const f=ctaFn;if(f)f();});

/* ---------- Les gestes ---------- */
const canvas=$('#scene'),ptr={on:false,id:null,x:0,y:0,sx:0,sy:0,t:0,base:0,moved:0};
let ray=null,ndc=null;
function aim(e){if(!ray){ray=new THREE.Raycaster();ndc=new THREE.Vector2();}ndc.set(e.clientX/window.innerWidth*2-1,1-e.clientY/window.innerHeight*2);ray.setFromCamera(ndc,cam);}
const hitGuard=()=>ray.intersectObject(W.guardHit,false).length>0;
canvas.addEventListener('pointerdown',e=>{
  if(ptr.on||S.step==='load')return;ptr.on=true;ptr.id=e.pointerId;ptr.x=ptr.sx=e.clientX;ptr.y=ptr.sy=e.clientY;ptr.t=performance.now();ptr.moved=0;ptr.base=W.pull;closeShapes();
  try{canvas.setPointerCapture(e.pointerId);}catch(_){/* rien à capturer */}
  if(S.step==='curtain'){body.classList.add('pulling');gsap.killTweensOf(cord);}
});
canvas.addEventListener('pointermove',e=>{
  if(!ptr.on){if(e.pointerType==='mouse'&&W.guardHit&&!S.busy&&S.step!=='load'&&S.step!=='curtain'){aim(e);body.classList.toggle('hover-hit',hitGuard()||(S.step!=='snow'&&ray.intersectObjects(W.balls,false).length>0));}return;}
  if(e.pointerId!==ptr.id)return;
  const dx=e.clientX-ptr.x,dy=e.clientY-ptr.y;ptr.x=e.clientX;ptr.y=e.clientY;ptr.moved+=Math.abs(dx)+Math.abs(dy);
  if(S.step==='curtain'){if(W.opened)return;const k=clamp((e.clientY-ptr.sy)/(window.innerHeight*.36),0,1);cord.off=k*.95;setPull(ptr.base+k*.58);return;}
  view.azT=clamp(view.azT-dx*.0052,-.85,.85);view.elT=clamp((view.elT||0)+dy*.0022,-.1,.34);W.spinV=clamp((W.spinV||0)+dx*.012,-2.4,2.4);
});
function release(e){
  if(!ptr.on||(e&&e.pointerId!==ptr.id))return;ptr.on=false;body.classList.remove('pulling');
  if(S.step==='curtain'){gsap.to(cord,{off:0,duration:.9,ease:'elastic.out(1,.45)'});return;}
  if(e&&e.type==='pointerup'&&ptr.moved<9&&performance.now()-ptr.t<450)tap(e);
}
canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);
function tap(e){
  if(S.photo){photo(false);return;}
  if(S.busy)return;aim(e);
  if(S.step==='snow'){if(hitGuard())turn();else say('Par ici. C’est moi qu’il faut toucher.',3200);return;}
  if(S.panel==='drum'&&hitGuard()){hitPad();return;}
  if(S.panel&&S.panel!=='card')return;
  const h=ray.intersectObjects(W.balls,false)[0];
  if(h){const d=h.object.userData;Son.pluck(W.balls.indexOf(h.object));gsap.killTweensOf(d,'pop');d.pop=.55;gsap.to(d,{pop:0,duration:.9,ease:'elastic.out(1,.35)'});return;}
  if(hitGuard()){if(S.step==='midnight')rhythmShow(1);else{padAlt^=1;strike(padAlt,.9);Son.hit(padAlt?'bass':'tone',1);kick(.8);}}
}
window.addEventListener('keydown',e=>{
  if(S.step==='load')return;
  if(e.target===guestI){if(e.key==='Escape')guestI.blur();return;}
  if(S.photo){if(e.key==='Escape'||e.key==='Enter'||e.key===' '){e.preventDefault();photo(false);}}
  else if(e.key==='Escape'){if(S.panel)closePanel();else closeShapes();}
  if(e.target===nameI)return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){view.azT=clamp(view.azT+(e.key==='ArrowLeft'?-.14:.14),-.85,.85);}
  else if(e.key==='ArrowDown'&&S.step==='curtain'&&!W.opened){Son.unlock();cord.off=.6;gsap.to(cord,{off:0,duration:.6});setPull(W.pull+.14);}
  else if(e.key===' '&&S.panel==='drum'&&e.target!==pad&&!e.repeat&&(e.target===body||e.target===canvas)){e.preventDefault();hitPad();}
});
/* Le son se débloque au premier geste reconnu par le navigateur */
['pointerup','touchend','keydown','click'].forEach(n=>window.addEventListener(n,e=>{
  if(S.step==='load'||document.hidden)return;Son.unlock();
  if(W.wantMusic&&!Son.playing&&!S.paused&&!(e.target&&e.target.closest&&e.target.closest('#btn-play')))Son.start();
},{passive:true}));
document.addEventListener('visibilitychange',()=>{Son.sleep(document.hidden);if(document.hidden)holdOff();});
let rz=0;
window.addEventListener('resize',()=>{cancelAnimationFrame(rz);rz=requestAnimationFrame(()=>{
  if(S.step==='load')hang();if(!W.guard||!W.stage)return;const r=view.R/view.baseR,ty=view.tY-view.baseY,inStage=S.step==='load'||S.step==='curtain';layout();if(!S.busy){view.R=view.baseR*(inStage?1:r);view.tY=inStage?1.72:view.baseY+ty;}
  if(S.step==='midnight'&&S.name)writeSky(S.name);});});
if(window.visualViewport){const vv=window.visualViewport,kb=()=>{const a=document.activeElement,k=a===nameI||a===guestI?Math.max(0,window.innerHeight-vv.height-vv.offsetTop):0;document.documentElement.style.setProperty('--kb',k+'px');};vv.addEventListener('resize',kb);vv.addEventListener('scroll',kb);nameI.addEventListener('blur',()=>setTimeout(kb,60));guestI.addEventListener('blur',()=>setTimeout(kb,60));}

/* ---------- La boucle ---------- */
function moveCamera(dt){
  view.az+=(view.azT-view.az)*Math.min(1,dt*4.2);view.elO=(view.elO||0)+((view.elT||0)-(view.elO||0))*Math.min(1,dt*4.2);view.shake*=Math.pow(.03,dt);
  const az=view.az+(CALM?0:Math.sin(W.time*.17)*lerp(.03,.012,W.stageK)),el=view.el+view.elO*(1-W.stageK),R=view.R,s=view.shake*.13;
  cam.position.set(Math.sin(az)*Math.cos(el)*R+(Math.random()-.5)*s,Math.max(.4,view.tY+Math.sin(el)*R+(Math.random()-.5)*s),Math.cos(az)*Math.cos(el)*R);
  cam.lookAt(0,view.tY,0);cam.updateMatrixWorld();
}
const near=(a,t)=>{let d=(t-a)%TAU;if(d>Math.PI)d-=TAU;if(d<-Math.PI)d+=TAU;return d;};
const bars=$$('#eq i'),barV=[0,0,0,0,0],barS=['','','','',''];let barsLive=false;
let last=0,windT=0,burstT=3,perfT=0,perfN=0,perfCool=0;
function setDpr(v){
  v=Math.round(v*100)/100;if(v===W.dpr)return;
  W.dpr=W.ldpr=v;renderer.setPixelRatio(v); // setPixelRatio redimensionne déjà le tampon avec les dimensions courantes
  U.uPx.value=window.innerHeight*v/(2*Math.tan(cam.fov*Math.PI/360));
}
W.whirlT=0;W.gust=0;W.spinV=0;W.stageK=1;
function frame(now){
  if(dead)return;requestAnimationFrame(frame);
  const raw=(now-last)/1000;last=now;if(document.hidden)return;
  const dt=clamp(raw||.016,.001,.05);W.time+=dt;
  // Si l'appareil peine, on allège d'abord la définition (jamais la fluidité).
  if(raw<.25&&raw>0&&S.step!=='load'){
    perfT+=raw;perfN++;perfCool-=raw;
    if(perfN>=18||perfT>.9||(perfN>=3&&perfT/perfN>.05)){
      const avg=perfT/perfN;perfT=0;perfN=0;
      if(perfCool<=0){
        if(avg>.024&&W.dpr>.76){setDpr(Math.max(.75,W.dpr*(avg>.042?.78:.9)));perfCool=avg>.042?.35:.8;}
        else if(avg<.0174&&W.dpr<W.maxDpr){setDpr(Math.min(W.maxDpr,W.dpr+.25));perfCool=1.6;}
      }
    }
  }
  tickBreath(dt);
  W.beatV+=(-W.beat*150-W.beatV*8.5)*dt;W.beat=clamp(W.beat+W.beatV*dt,-1.1,1.25);
  W.twistV+=(-W.twist*62-W.twistV*4.6)*dt;W.twist=clamp(W.twist+W.twistV*dt,-1.9,1.9);
  const wt=lerp(.05,.17,W.warm)+Math.max(breath.lvl,W.gust)*.85+W.whirl*.25;W.wind+=(wt-W.wind)*Math.min(1,dt*3);
  W.whirl+=(W.whirlT-W.whirl)*Math.min(1,dt*2);W.whirlA+=dt*(.25+W.whirl*2.3);
  W.fall+=dt*lerp(.95,.05,W.warm);W.drift+=dt*(lerp(.1,.85,W.warm)+W.wind*4.2);
  windT-=dt;if(windT<0){windT=.13;Son.wind(clamp(W.wind*1.05-.06+W.whirl*.2,0,1));}
  if(W.spinHold)W.spinA+=near(W.spinA,view.az)*Math.min(1,dt*3.4);
  else if(S.shape==='map'||S.shape==='star')W.spinA+=near(W.spinA,view.az+(S.spin?Math.sin(W.time*.5)*.52:0))*Math.min(1,dt*2.4)+W.spinV*dt;
  else W.spinA+=((S.spin?.24:0)+W.spinV)*dt;
  W.spinV*=Math.pow(.1,dt);
  if(W.tree){W.tree.rotation.y=W.spinA;W.tree.position.y=Math.max(0,W.beat)*.24;}
  U.uTime.value=W.time;U.uWind.value=W.wind;U.uWhirl.value=W.whirl;U.uWhirlA.value=W.whirlA;U.uFall.value=W.fall;U.uDrift.value=W.drift;U.uMorph.value=W.morph;U.uGrow.value=W.grow;U.uBeat.value=W.beat;U.uTwist.value=W.twist;
  mood();lamp.position.set(lerp(.4,.9,W.stageK),lerp(2.6,3,W.stageK),lerp(3.6,W.stageGuard[2]+2.6,W.stageK));U.uLampP.value.copy(lamp.position);
  moveCamera(dt);if(W.balls)W.balls.forEach(placeBall);if(W.wish)tickWish();animGuardian(dt);
  if(W.top){
    const tk=Math.max(.0001,W.topK*smooth(.8,1,W.grow));W.top.scale.setScalar(tk);W.top.position.set(W.twist*.34,5.72*lerp(.35,1,W.grow)*(1+W.beat*.1),0);W.top.rotation.y=W.time*.5;W.top.rotation.z=-W.twist*.12;W.topGlow.material.opacity=.45+.2*Math.sin(W.time*2.2)+W.night*.25;
    W.trunk.scale.setScalar(Math.max(.0001,W.grow*W.topK));W.treeShade.material.opacity=.42*W.grow;
  }
  W.palms.forEach(p=>{if(!p.g.visible)return;p.c.rotation.z=Math.sin(W.time*1.2+p.ph)*.045-W.wind*.3;p.c.rotation.x=Math.cos(W.time*.9+p.ph)*.04;p.g.rotation.z=-W.wind*.05*(1+Math.sin(W.time*2+p.ph)*.5);});
  if(W.stage.visible){W.cord.position.y=(W.opened?W.cord.position.y:W.cord.userData.y-cord.off);W.cord.rotation.z=Math.sin(W.time*1.7)*(cord.off>.02?.008:.022);}
  if(W.lanOn)W.uL.value+=dt;if(W.uSpread)W.uSpread.value=W.portrait?.47:1;if(W.skyName)W.skyName.rotation.y=view.az;
  if(S.step==='midnight'&&!S.busy&&!CALM){burstT-=dt;if(burstT<0){burstT=2.6+Math.random()*2.6;skyBurst();setTimeout(()=>Son.boom(.2),650);}}
  // Equalizer : aucune écriture DOM quand la barre est cachée, et seulement si la hauteur change vraiment.
  if(dock.classList.contains('show')){
    const lv=Son.levels(),on=!!lv;
    for(let i=0;i<5;i++){
      const v=on?lv[i]:.12;barV[i]+=(v-barV[i])*Math.min(1,dt*(v>barV[i]?26:9));
      const s=(.12+barV[i]*.88).toFixed(2);if(s!==barS[i]){barS[i]=s;bars[i].style.transform='scaleY('+s+')';}
    }
    barsLive=true;
  }else if(barsLive){for(let i=0;i<5;i++){barS[i]='.12';bars[i].style.transform='scaleY(.12)';barV[i]=0;}barsLive=false;}
  renderer.render(scene,cam);
}

/* ---------- Sans 3D, la carte reste offerte ---------- */
let dead=false;
function fallback(){
  if(dead)return;dead=true;try{Son.sleep(true);}catch(_){/* pas de son à endormir */}
  $('#loader').hidden=true;$('#ui').hidden=true;$('#photo-hint').classList.remove('show');$('#postcard').style.display='none';$('#fallback').hidden=false;
  const btn=$('#fb-make'),inp=$('#fb-name'),out=$('#fb-img');
  const end=t=>{btn.disabled=false;btn.textContent=t||'Télécharger ma carte';};
  const go=()=>{
    if(btn.disabled)return;const n=cleanName(inp.value)||'Noël';S.name=n;inp.value=cleanName(inp.value);btn.disabled=true;btn.textContent='Ta carte se fabrique…';
    try{
      makeCard(n,null).toBlob(b=>{
        if(!b){end('Réessayer');return;}
        const u=URL.createObjectURL(b);out.src=u;out.alt='Carte de Noël personnalisée au nom de '+n;
        const reveal=()=>{if(!out.naturalWidth){end('Réessayer');return;}out.hidden=false;save(u,fileName());end();};
        if(out.decode)out.decode().then(reveal,reveal);else out.onload=reveal;
      },'image/png');
    }catch(err){end('Réessayer');}
  };
  btn.addEventListener('click',go);
  inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();go();}});
}
function hasGL(){try{const c=document.createElement('canvas');return !!(window.WebGLRenderingContext&&(c.getContext('webgl2')||c.getContext('webgl')));}catch(e){return false;}}
$('#scene').addEventListener('webglcontextlost',e=>{e.preventDefault();fallback();},false);

(async()=>{
  hang();
  if(typeof THREE==='undefined'){fallback();return;}
  try{await load();}catch(e){fallback();return;}
  // Le décor suivra le premier geste (écrire son prénom, toucher l'écran) ou, à défaut, un court instant de lecture.
  ['pointerdown','keydown','touchstart','input'].forEach(t=>window.addEventListener(t,kickWorld,{capture:true,passive:true}));
  requestAnimationFrame(t=>{last=t;frame(t);});
  await wait(CALM?0:40);
  const loader=$('#loader');loader.classList.add('leaving');
  gsap.to('#loader .title',{y:24,autoAlpha:0,duration:.45,ease:'power2.in'});
  loader.style.pointerEvents='none';
  gsap.to('#lanterns',{y:()=>-window.innerHeight*.85,duration:.85,ease:'power2.in'});
  gsap.to('#loader .strings',{autoAlpha:0,duration:.35});
  gsap.to(loader,{opacity:0,duration:.65,delay:.32});
  setTimeout(curtain,CALM?180:420);setTimeout(()=>{loader.hidden=true;},CALM?420:1040);
})();

})();
