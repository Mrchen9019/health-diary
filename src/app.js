import * as cloud from './cloud.js';
import { FOODS } from './foods.js';
{
const $=i=>document.getElementById(i),pad=n=>String(n).padStart(2,'0'),fmt=n=>Number(n).toLocaleString('zh-TW'),
esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),
iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),par=s=>{const[a,b,c]=s.split('-').map(Number);return new Date(a,b-1,c)},
add=(s,n)=>{const d=par(s);d.setDate(d.getDate()+n);return iso(d)},today=()=>iso(new Date()),now=()=>{const d=new Date();return pad(d.getHours())+':'+pad(d.getMinutes())},
uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6),clone=o=>JSON.parse(JSON.stringify(o)),
md=s=>{const d=par(s);return d.getMonth()+1+'/'+d.getDate()},r1=n=>Math.round(n*10)/10,okDate=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&iso(par(s))===s;
// MET：各運動的代謝當量，用來估算熱量
const T=[['散步',3],['快走',4.3],['慢跑',7],['騎車',6.8],['游泳',5.8],['重訓',3.5],['瑜珈',2.5],['球類',6.5],['登山健行',5.3],['其他',4]],
KINDS=['w','x','f'],MEALS=['早餐','午餐','晚餐','點心'],   // w 喝水、x 運動、f 飲食；體重另外存 kg
DEF={ml:2000,min:30,kg:null,cups:[150,250,350,500],fav:[]},KEY='health-diary-v1';
let days={},cfg=clone(DEF),sel=today(),seen=sel,tab='day',type='快走',range=7,ready=false,undo=null,tt,edit=null;
const blank=()=>({w:[],x:[],f:[],kg:null}),day=s=>({...blank(),...days[s]}),sum=(a,k)=>a.reduce((t,e)=>t+(+e[k]||0),0),
isEmpty=d=>!d.w.length&&!d.x.length&&!d.f.length&&!d.kg,
lastKg=(s,inc=true)=>{const k=Object.keys(days).filter(d=>days[d].kg&&(inc?d<=s:d<s)).sort().pop();return k?{d:k,v:days[k].kg.v}:null},
est=(t,m)=>{const k=lastKg(sel);return k&&m>0?Math.round((T.find(a=>a[0]===t)||T[9])[1]*k.v*m/60):null};
const toast=(m,fn)=>{clearTimeout(tt);undo=fn||null;$('toast').firstElementChild.textContent=m;$('toast').lastElementChild.hidden=!fn;$('toast').hidden=false;tt=setTimeout(()=>$('toast').hidden=true,fn?7000:3500)};
$('toast').lastElementChild.onclick=()=>{const f=undo;$('toast').hidden=true;f&&f()};
const status=m=>{$('status').textContent=m||'';$('status').hidden=!m};
// ---- 儲存：沒登入時存在這台裝置；登入後存到雲端，離線也能記 ----
const okId=i=>typeof i==='string'&&/^[A-Za-z0-9]{1,40}$/.test(i);
let user=null,stop=null,pending=false,online=false,hasCloud=false;
const readLocal=()=>{try{const o=JSON.parse(localStorage.getItem(KEY)||'{}');return{days:o.days||{},cfg:o.cfg||null}}catch(e){return{days:{},cfg:null}}};
const writeLocal=()=>localStorage.setItem(KEY,JSON.stringify({days,cfg}));
const fail=e=>{console.error(e);toast(e?.code==='permission-denied'?'雲端拒絕存取，請檢查 Firestore 規則。':e?.code==='resource-exhausted'?'今天的雲端免費額度用完了，稍後會再試。':'沒有存成功，請再試一次。')};
const fromCloud=d=>{const o=blank();for(const [id,e] of Object.entries(d.e||{})){if(e&&KINDS.includes(e.k)){const {k,...v}=e;o[k].push({...v,id})}}if(d.kg)o.kg=d.kg;return o};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function push(s,a,b){const put={},del=[];for(const k of KINDS){const old=new Map(a[k].map(e=>[e.id,e]));for(const e of b[k]){const {id,...v}=e;if(!same(old.get(id),e))put[id]={k,...v};old.delete(id)}for(const id of old.keys())del.push(id)}
  const kg=same(a.kg,b.kg)?undefined:b.kg;if(!Object.keys(put).length&&!del.length&&kg===undefined)return Promise.resolve();return cloud.writeDay(s,put,del,kg)}
function change(s,fn){
  if(!ready){toast('資料還在讀取，請稍候再試。');return Promise.resolve(false)}
  const before=clone(day(s)),d=clone(before);fn(d);
  if(isEmpty(d))delete days[s];else days[s]=d;
  if(user)push(s,before,d).catch(fail);   // 離線時不等回應：先存在裝置，之後自動上傳；被拒絕時畫面會自動還原
  else try{writeLocal()}catch(e){days[s]=before;render();fail(e);return Promise.resolve(false)}
  render();return Promise.resolve(true);
}
async function saveCfg(c){if(!ready)return false;cfg=c;render();if(user)cloud.writeSettings(c).catch(fail);else try{writeLocal()}catch(e){fail(e);return false}return true}

// ---- 畫面 ----
const LEAF=[[110,150,-1],[110,132,1],[110,112,-1],[110,94,1],[110,76,-1],[110,60,1]];
$('leaves').innerHTML=LEAF.map(([x,y,s])=>'<g transform="translate('+x+' '+y+') scale('+s+' 1)"><g class="lf"><path fill="var(--leaf)" d="M0 0C10 -26 40 -30 56 -18C46 2 20 10 0 0Z"/><path fill="none" stroke="var(--moss)" stroke-width="2" stroke-linecap="round" d="M4 -2C18 -10 32 -15 46 -16"/></g></g>').join('');
function plant(p){   // 喝得越多，植物長得越高；達標會開花
  $('stem').style.strokeDashoffset=100-Math.max(14,p*100);
  document.querySelectorAll('.lf').forEach((e,i)=>e.style.transform='scale('+Math.max(i<1?.45:0,Math.min(1,p*7-i-.4))+')');
  $('bloom').style.transform='scale('+(p>=1?1:0)+')';
}
const kindOf=e=>e.k==='w'?['water','喝水',fmt(e.ml)+' ml']:e.k==='kg'?['kg','體重',e.v+' kg']:e.k==='x'?['ex',e.type,fmt(e.min)+' 分鐘']:['food',e.name,fmt(e.kcal)+' 大卡'];
const row=(e,inMeal)=>{const n=kindOf(e),sub=[e.k==='f'&&inMeal!==true?e.meal:'',e.k==='f'&&e.q&&e.q!==1?e.q+' 份':'',e.k==='x'&&e.kcal?'約 '+fmt(e.kcal)+' 大卡':'',e.note||''].filter(Boolean).join('，');
  return '<li><i style="background:var(--c-'+n[0]+')"></i><span><b>'+esc(n[1])+'</b><em>'+esc([e.t,sub].filter(Boolean).join('　'))+'</em></span><strong>'+esc(n[2])+'</strong><button data-e="'+esc(e.id)+'" data-k="'+e.k+'" aria-label="編輯或刪除'+esc(n[1])+'">編輯</button></li>'};
function render(){
  const d=day(sel),ml=sum(d.w,'ml'),mins=sum(d.x,'min'),burn=sum(d.x,'kcal'),eat=sum(d.f,'kcal'),isT=sel===today(),dt=par(sel);
  $('dayName').textContent=(isT?'今天　':'')+(dt.getFullYear()!==new Date().getFullYear()?dt.getFullYear()+' 年 ':'')+(dt.getMonth()+1)+' 月 '+dt.getDate()+' 日 週'+'日一二三四五六'[dt.getDay()];
  $('pick').value=sel;$('pick').max=today();$('next').disabled=isT;$('toToday').hidden=isT;
  $('ml1').textContent=fmt(ml);$('goal').textContent=ml>=cfg.ml?'目標 '+fmt(cfg.ml)+' ml\n今天達成了':'目標 '+fmt(cfg.ml)+' ml\n還差 '+fmt(cfg.ml-ml)+' ml';plant(Math.min(ml/cfg.ml,1));
  const cp=cfg.cups.map(c=>'<button data-ml="'+c+'" aria-label="加 '+c+' 毫升水"><b>'+c+'</b> ml</button>').join('');if($('cups').dataset.k!==cp){$('cups').innerHTML=cp;$('cups').dataset.k=cp}
  const k=lastKg(sel),pv=k&&lastKg(k.d,false),kn=[];
  if(!k)kn.push('還沒有紀錄');else{if(k.d!==sel)kn.push(md(k.d)+' 量的');if(pv){const df=r1(k.v-pv.v);kn.push(df?'比 '+md(pv.d)+(df>0?' 多 ':' 少 ')+Math.abs(df):'和 '+md(pv.d)+' 一樣')}if(cfg.kg){const df=r1(k.v-cfg.kg);kn.push(df?'離目標 '+Math.abs(df):'就在目標')}}
  $('kgFig').innerHTML=k?esc(k.v.toFixed(1))+' <small>kg</small>':'—';$('kgNote').textContent=kn.join('，')||'第一筆紀錄';$('kg').placeholder=k?k.v:'例如 60.5';
  $('exFig').innerHTML=fmt(mins)+' <small>分鐘</small>';$('exNote').textContent=(mins>=cfg.min?'達到 '+cfg.min+' 分鐘目標':'目標 '+cfg.min+' 分鐘')+(burn?'，消耗約 '+fmt(burn)+' 大卡':'');
  $('eatFig').innerHTML=fmt(eat)+' <small>大卡</small>';$('eatNote').textContent=d.f.length?'吃了 '+d.f.length+' 樣':'還沒有紀錄';
  const L=[...KINDS.flatMap(n=>d[n].map(e=>({...e,k:n}))),...(d.kg?[{...d.kg,id:'kg',k:'kg'}]:[])].sort((a,b)=>(b.t||'').localeCompare(a.t||''));
  $('logH').textContent=isT?'今天記了什麼':md(sel)+' 記了什麼';$('logEmpty').hidden=!!L.length||!ready;$('log').innerHTML=L.map(e=>row(e)).join('');
  // 飲食頁
  const mx=Math.max(eat,burn,1);$('inN').textContent=fmt(eat);$('outN').textContent=fmt(burn);$('inB').style.width=eat/mx*100+'%';$('outB').style.width=burn/mx*100+'%';
  $('outHint').hidden=!d.x.some(e=>e.kcal==null);
  $('meals').innerHTML=MEALS.map(m=>{const a=d.f.filter(e=>e.meal===m);return '<section class="card meal"><div class="mh"><h2>'+m+'</h2><span>'+(a.length?fmt(sum(a,'kcal'))+' 大卡':'')+'</span><button class="soft" data-meal="'+m+'">加入</button></div>'+(a.length?'<ul class="list">'+a.map(e=>row({...e,k:'f'},true)).join('')+'</ul>':'')+'</section>'}).join('');
  $('favs').innerHTML=(cfg.fav||[]).map((f,i)=>'<li><span><b>'+esc(f.n)+'</b><em>'+fmt(f.k)+' 大卡</em></span><button data-f="'+i+'" aria-label="移除'+esc(f.n)+'">移除</button></li>').join('');$('favEmpty').hidden=!!(cfg.fav||[]).length;
  if(tab==='trend')charts();
}
const hint=()=>{const e=est(type,+$('min').value||30);$('kcal').placeholder=e==null?'先記體重可估算':'估 '+e;document.querySelectorAll('#types button').forEach(b=>b.setAttribute('aria-pressed',b.textContent===type))};
function go2(t){tab=t;for(const v of['day','food','trend','set'])$('v-'+v).hidden=v!==t;$('dates').hidden=t==='trend'||t==='set';document.querySelectorAll('#tabs button').forEach(b=>b.dataset.t===t?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));scrollTo(0,0);render()}
$('tabs').onclick=e=>{const b=e.target.closest('button');b&&go2(b.dataset.t)};

// ---- 趨勢圖 ----
const H=190,B=158,X0=48;
function charts(){
  document.querySelectorAll('#range button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.n===range));
  const D=Array.from({length:range},(_,i)=>add(today(),i-range+1)),of=f=>D.map(s=>({s,v:f(day(s))||0}));
  const W=of(d=>sum(d.w,'ml')),X=of(d=>sum(d.x,'min')),K=of(d=>d.kg?.v),I=of(d=>sum(d.f,'kcal')),O=of(d=>sum(d.x,'kcal')),kk=K.filter(e=>e.v);
  const has=a=>a.filter(e=>e.v),av=a=>{const b=has(a);return b.length?Math.round(sum(b,'v')/b.length):0},none='這段期間還沒有紀錄',df=kk.length>1?r1(kk.at(-1).v-kk[0].v):0;
  draw('W',W,[[W,'water']],cfg.ml,' ml',av(W)?'平均一天 '+fmt(av(W))+' ml，'+W.filter(e=>e.v>=cfg.ml).length+' 天達標':none);
  draw('F',I,[[I,'food'],[O,'ex']],0,' 大卡',has(I).length||has(O).length?'平均一天吃 '+fmt(av(I))+' 大卡，運動共消耗 '+fmt(sum(O,'v'))+' 大卡':none,i=>'吃 '+fmt(I[i].v)+'、運動消耗 '+fmt(O[i].v)+' 大卡');
  draw('X',X,[[X,'ex']],cfg.min,' 分鐘',has(X).length?'共 '+fmt(sum(X,'v'))+' 分鐘，'+X.filter(e=>e.v>=cfg.min).length+' 天達標':none);
  draw('K',K,null,0,' kg',kk.length>1?md(kk[0].s)+' 到 '+md(kk.at(-1).s)+'　'+(df>0?'+':'')+df+' kg':kk.length?'再記一次就能看到變化':none);
}
function draw(id,D,sets,goal,unit,base,say){
  const s=$('c'+id),w=s.clientWidth,t=$('t'+id);if(!w)return;t.textContent=base;const n=D.length,st=(w-X0)/n,cx=i=>X0+(i+.5)*st,txt=(x,y,m,a='end')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+a+'">'+m+'</text>',ln=(y,x='')=>'<line x1="'+X0+'" x2="'+w+'" y1="'+y+'" y2="'+y+'" '+(x||'stroke="var(--line)"')+'/>';
  let o='';
  if(sets){const top=Math.max(goal,...sets.flatMap(a=>a[0].map(e=>e.v)))||0,mx=(top||1)*1.08,y=v=>B-v/mx*(B-8),m=sets.length,bw=Math.min(26/m+4,Math.max(1.2,(st-2)/m-(m>1?1:0)));
    o=ln(B)+sets.map(([a,c],j)=>a.map((e,i)=>{if(!e.v)return'';const h=B-y(e.v),r=Math.min(4,bw/2,h),x=cx(i)-(m*bw+(m-1))/2+j*(bw+1);return '<path fill="var(--c-'+c+')" d="M'+x+' '+B+'v'+-(h-r)+'q0 '+-r+' '+r+' '+-r+'h'+(bw-2*r)+'q'+r+' 0 '+r+' '+r+'v'+(h-r)+'z"/>'}).join('')).join('')+txt(X0-8,B+4,0);
    const g=goal||top;if(g)o+=(goal?ln(y(g),'stroke="var(--ink)" stroke-dasharray="3 5"'):ln(y(g)))+txt(X0-8,y(g)+4,fmt(g));
  }else{const P=D.map((e,i)=>({i,v:e.v})).filter(e=>e.v);if(!P.length)o=ln(B);else{const v=P.map(e=>e.v),lo=Math.floor(Math.min(...v)-.5),hi=Math.ceil(Math.max(...v)+.5),y=q=>B-(q-lo)/(hi-lo)*(B-12);
    o=[lo,(lo+hi)/2,hi].map(q=>ln(y(q))+txt(X0-8,y(q)+4,q)).join('')+'<polyline fill="none" stroke="var(--c-kg)" stroke-width="2.5" stroke-linejoin="round" points="'+P.map(e=>cx(e.i)+','+y(e.v)).join(' ')+'"/>'+P.filter((e,i)=>n<90||i===P.length-1).map(e=>'<circle cx="'+cx(e.i)+'" cy="'+y(e.v)+'" r="'+(n>7?3:5)+'" fill="var(--c-kg)" stroke="var(--card)" stroke-width="1.5"/>').join('')}}
  const ix=n===7?D.map((_,i)=>i):[0,.33,.66,1].map(f=>Math.round(f*(n-1)));
  s.innerHTML=o+ix.map((i,j)=>txt(cx(i),182,md(D[i].s),n===7?'middle':j===0?'start':j===3?'end':'middle')).join('')+'<line class="h" y1="6" y2="'+B+'" stroke="var(--mute)" style="opacity:0"/>';
  s.onpointermove=s.onpointerdown=e=>{const r=s.getBoundingClientRect(),i=Math.max(0,Math.min(n-1,Math.floor((e.clientX-r.left-X0)/st))),h=s.querySelector('.h');t.textContent=md(D[i].s)+'　'+(say?say(i):D[i].v?fmt(D[i].v)+unit:'沒有紀錄');h.setAttribute('x1',cx(i));h.setAttribute('x2',cx(i));h.style.opacity=1};
  s.onpointerleave=()=>{t.textContent=base;s.querySelector('.h').style.opacity=0};
}

// ---- 操作 ----
const stamp=()=>sel===today()?now():'';
const drop=(s,k,id)=>change(s,d=>{if(k==='kg')d.kg=null;else d[k]=d[k].filter(e=>e.id!==id)});
const put=(s,k,e)=>change(s,d=>{if(k==='kg')d.kg=e;else{d[k]=d[k].filter(o=>o.id!==e.id);d[k].push(e)}});
document.querySelectorAll('dialog').forEach(d=>{d.addEventListener('click',e=>{if(e.target===d||e.target.closest('[data-close]'))d.close()})});
async function water(ml){const s=sel,e={id:uid(),t:stamp(),ml};if(await put(s,'w',e))toast('加了 '+fmt(ml)+' ml',()=>drop(s,'w',e.id))}
$('cups').onclick=e=>{const b=e.target.closest('button');b&&water(+b.dataset.ml)};
$('goWater').onclick=()=>$('dWater').showModal();$('goKg').onclick=()=>$('dKg').showModal();$('goEx').onclick=()=>{hint();$('dEx').showModal()};$('goEat').onclick=()=>go2('food');
$('fWater').onsubmit=e=>{e.preventDefault();const v=Math.round(+$('ml').value);$('dWater').close();if(ready)$('ml').value='';water(v)};
$('fKg').onsubmit=async e=>{e.preventDefault();const s=sel,old=day(s).kg,v=r1(+$('kg').value);$('dKg').close();if(ready)$('kg').value='';if(await put(s,'kg',{v,t:stamp()}))toast('體重 '+v+' kg 記好了',()=>put(s,'kg',old))};
$('types').innerHTML=T.map(t=>'<button type="button">'+t[0]+'</button>').join('');$('eType').innerHTML=T.map(t=>'<option>'+t[0]+'</option>').join('');$('eMeal').innerHTML=MEALS.map(m=>'<option>'+m+'</option>').join('');
$('types').onclick=e=>{if(e.target.matches('button')){type=e.target.textContent;hint()}};$('min').oninput=hint;
$('fEx').onsubmit=async e=>{e.preventDefault();const s=sel,m=Math.round(+$('min').value),k=$('kcal').value,x={id:uid(),t:stamp(),type,min:m,kcal:k===''?est(type,m):Math.round(+k),note:$('note').value.trim()};$('dEx').close();if(ready)$('fEx').reset();if(await put(s,'x',x))toast(x.type+' '+m+' 分鐘記好了',()=>drop(s,'x',x.id))};

// ---- 飲食 ----
let meal='早餐',cat='常吃',pickF=null,qty=1;
const cats=['常吃',...Object.keys(FOODS)];
function foodList(){
  const q=$('q').value.trim();document.querySelectorAll('#cats button').forEach(b=>b.setAttribute('aria-pressed',!q&&b.textContent===cat));
  const fav=(cfg.fav||[]).map(f=>[f.n,'常吃',f.k]),all=Object.values(FOODS).flat();
  const a=q?[...fav,...all.filter(f=>!fav.some(v=>v[0]===f[0]))].filter(f=>f[0].includes(q)):cat==='常吃'?fav:FOODS[cat];
  $('foods').innerHTML=a.map(f=>'<button type="button" data-n="'+esc(f[0])+'" data-c="'+f[2]+'"><span><b>'+esc(f[0])+'</b><em>'+esc(f[1])+'</em></span><strong>'+fmt(f[2])+'</strong></button>').join('')||'<p class="empty">'+(q?'找不到「'+esc(q)+'」。':'還沒有常吃的食物。加入食物時勾選「存成常吃」，下次就會出現在這裡。')+'</p>';
}
function openFood(m){meal=m;$('q').value='';if(!(cfg.fav||[]).length&&cat==='常吃')cat=m==='早餐'?'早餐':m==='點心'?'飲料':'飯麵';$('dfT').textContent='加到'+m;step(0);foodList();$('dFood').showModal()}
const step=n=>{$('fs1').hidden=!!n;$('fs2').hidden=!n};
const total=()=>{$('qN').textContent=qty;$('fTot').textContent='共 '+fmt(Math.round((+$('fk').value||0)*qty))+' 大卡'};
function choose(n,k){pickF=n;qty=1;$('fn').value=n;$('fk').value=k;$('fsave').checked=false;$('favRow').hidden=(cfg.fav||[]).some(f=>f.n===n);total();step(1)}
$('cats').innerHTML=cats.map(c=>'<button type="button">'+c+'</button>').join('');
$('cats').onclick=e=>{if(e.target.matches('button')){cat=e.target.textContent;$('q').value='';foodList();$('foods').scrollTop=0}};$('q').oninput=foodList;
$('foods').onclick=e=>{const b=e.target.closest('button');b&&choose(b.dataset.n,b.dataset.c)};$('own').onclick=()=>choose($('q').value.trim(),'');$('back').onclick=()=>step(0);
$('fk').oninput=total;$('fn').oninput=()=>$('favRow').hidden=(cfg.fav||[]).some(f=>f.n===$('fn').value.trim());
$('qm').onclick=()=>{qty=Math.max(.5,qty-.5);total()};$('qp').onclick=()=>{qty=Math.min(20,qty+.5);total()};
$('fFood').onsubmit=async e=>{e.preventDefault();const s=sel,n=$('fn').value.trim(),k=Math.round(+$('fk').value),x={id:uid(),t:stamp(),name:n,kcal:Math.round(k*qty),q:qty,meal};if(!n)return;$('dFood').close();
  if(!await put(s,'f',x))return;if($('fsave').checked&&!$('favRow').hidden)await saveCfg({...cfg,fav:[...(cfg.fav||[]),{n,k}].slice(-60)});toast('加了'+n,()=>drop(s,'f',x.id))};
$('meals').onclick=e=>{const b=e.target.closest('[data-meal]');if(b)openFood(b.dataset.meal);else editRow(e)};
$('favs').onclick=async e=>{const b=e.target.closest('button');if(!b)return;const old=cfg.fav,n=old[+b.dataset.f].n;if(await saveCfg({...cfg,fav:old.filter((_,i)=>i!==+b.dataset.f)}))toast('已移除'+n,()=>saveCfg({...cfg,fav:old}))};

// ---- 編輯 ----
function editRow(e){const b=e.target.closest('[data-e]');if(!b)return;const k=b.dataset.k,s=sel,d=day(s),o=k==='kg'?d.kg:d[k].find(x=>x.id===b.dataset.e);if(!o)return;
  edit={s,k,o};$('dT').textContent='編輯'+(k==='w'?'喝水':k==='kg'?'體重':k==='x'?'運動':'飲食');$('eT').value=o.t||'';$('lType').hidden=$('lK').hidden=k!=='x';$('lN').hidden=k!=='x'&&k!=='f';$('lMeal').hidden=k!=='f';$('eNL').textContent=k==='f'?'名稱':'備註';$('eN').required=k==='f';
  const v=$('eV'),q=k==='w'?['水量 ml',1,5000,1,o.ml]:k==='kg'?['體重 kg',20,400,.1,o.v]:k==='x'?['時間（分鐘）',1,1440,1,o.min]:['熱量（大卡）',0,200000,1,o.kcal];$('eVL').textContent=q[0];v.min=q[1];v.max=q[2];v.step=q[3];v.value=q[4];
  $('eN').value=(k==='f'?o.name:o.note)||'';if(k==='x'){$('eType').value=o.type;$('eK').value=o.kcal??''}if(k==='f')$('eMeal').value=o.meal;$('dlg').showModal()}
$('log').onclick=editRow;
$('eDel').onclick=async()=>{const{s,k,o}=edit;$('dlg').close();if(await drop(s,k,o.id))toast('已刪除',()=>put(s,k,o))};
$('fEdit').onsubmit=async e=>{e.preventDefault();const{s,k,o}=edit,v=+$('eV').value,n={...o,t:$('eT').value};if(k==='w')n.ml=Math.round(v);else if(k==='kg')n.v=r1(v);else if(k==='f'){n.kcal=Math.round(v);n.name=$('eN').value.trim()||o.name;n.meal=$('eMeal').value}else{n.min=Math.round(v);n.type=$('eType').value;n.kcal=$('eK').value===''?est(n.type,n.min):+$('eK').value;n.note=$('eN').value.trim()}
  $('dlg').close();if(await put(s,k,n))toast('改好了',()=>put(s,k,o))};
const go=s=>{sel=s>today()?today():s;seen=today();render()};
$('prev').onclick=()=>go(add(sel,-1));$('next').onclick=()=>go(add(sel,1));$('toToday').onclick=()=>go(today());$('pick').onchange=e=>e.target.value&&go(e.target.value);$('pick').onclick=e=>{try{e.target.showPicker()}catch(_){}};
const roll=()=>{const t=today();if(t!==seen){if(sel===seen)sel=t;seen=t;render()}};setInterval(roll,30000);document.addEventListener('visibilitychange',roll);
$('range').onclick=e=>{if(e.target.dataset.n){range=+e.target.dataset.n;charts()}};

// ---- 設定 ----
const fillSet=()=>{if($('fSet').contains(document.activeElement))return;$('sMl').value=cfg.ml;$('sMin').value=cfg.min;$('sKg').value=cfg.kg??'';$('sCups').value=cfg.cups.join(', ')};
$('fSet').onsubmit=async e=>{e.preventDefault();if(!ready)return toast('資料還在讀取，請稍候再試。');const c=$('sCups').value.split(/[,，、\s]+/).filter(Boolean).map(Number);
  if(!c.length||c.length>6||c.some(n=>!(n>=1&&n<=5000)))return toast('杯子容量請填 1 到 6 個，介於 1 到 5000 的數字。');
  if(await saveCfg({...cfg,ml:+$('sMl').value,min:+$('sMin').value,kg:+$('sKg').value||null,cups:c.map(Math.round)}))toast('設定存好了')};
const size=v=>{document.documentElement.style.fontSize=v+'px';document.querySelectorAll('#size button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.s===String(v)));if(tab==='trend')charts()};
$('size').onclick=e=>{const v=e.target.dataset.s;if(v){size(v);try{localStorage.setItem('health-diary-size',v)}catch(_){}}};

// ---- 匯出、匯入 ----
async function save(name,data,mime){const f=new File([data],name,{type:mime});
  if(matchMedia('(pointer:coarse)').matches&&navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f]})}catch(e){if(e.name!=='AbortError')toast('沒有匯出檔案。')}return}
  const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
$('csv').onclick=()=>{const q=v=>{let s=String(v??'');if(/^[=+\-@]/.test(s))s="'"+s;return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s},R=[['日期','時間','類別','項目','數值','單位','大卡','備註']];
  Object.keys(days).sort().forEach(s=>{const d=day(s);d.w.forEach(e=>R.push([s,e.t,'喝水','喝水',e.ml,'ml','','']));if(d.kg)R.push([s,d.kg.t,'體重','體重',d.kg.v,'kg','','']);d.x.forEach(e=>R.push([s,e.t,'運動',e.type,e.min,'分鐘',e.kcal,e.note]));d.f.forEach(e=>R.push([s,e.t,'飲食',e.name,e.q||1,'份',e.kcal,e.meal]))});
  save('健康日記-'+today()+'.csv','\ufeff'+R.map(r=>r.map(q).join(',')).join('\r\n'),'text/csv')};
$('json').onclick=()=>save('健康日記備份-'+today()+'.json',JSON.stringify({app:KEY,days,cfg}),'application/json');
$('imp').onclick=()=>$('file').click();
const num=(v,a,b)=>typeof v==='number'&&v>=a&&v<=b,tm=t=>/^\d\d:\d\d$/.test(t)?t:'',arr=a=>Array.isArray(a)?a:[],idOf=x=>okId(x.id)?x.id:uid();
$('file').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;if(!ready)return toast('資料還在讀取，請稍候再試。');let o;try{o=JSON.parse(await f.text());if(o.app!==KEY||!o.days)throw 0}catch(_){return toast('這不是健康日記的備份檔。')}
  let n=0;for(const s of Object.keys(o.days).filter(okDate).sort()){const q=o.days[s]||{},N={
    w:arr(q.w).filter(x=>num(x?.ml,1,5000)).map(x=>({id:idOf(x),t:tm(x.t),ml:x.ml})),
    x:arr(q.x).filter(x=>num(x?.min,1,1440)).map(x=>({id:idOf(x),t:tm(x.t),type:String(x.type||'其他').slice(0,20),min:x.min,kcal:num(x.kcal,0,10000)?x.kcal:null,note:String(x.note||'').slice(0,60)})),
    f:arr(q.f).filter(x=>num(x?.kcal,0,200000)&&x.name).map(x=>({id:idOf(x),t:tm(x.t),name:String(x.name).slice(0,40),kcal:x.kcal,q:num(x.q,.5,20)?x.q:1,meal:MEALS.includes(x.meal)?x.meal:'點心'}))},kg=num(q.kg?.v,20,400)?{v:q.kg.v,t:tm(q.kg.t)}:null;
    if(!await change(s,d=>{for(const k of KINDS)d[k].push(...N[k].filter(i=>!d[k].some(j=>j.id===i.id)));d.kg=d.kg||kg}))return;n++}
  const g=o.cfg;if(g&&num(g.ml,200,10000)&&num(g.min,1,1440)&&arr(g.cups).length&&g.cups.length<7&&g.cups.every(c=>num(c,1,5000))){const fv=[...(cfg.fav||[])];for(const v of arr(g.fav))if(v?.n&&num(v.k,0,10000)&&!fv.some(i=>i.n===v.n))fv.push({n:String(v.n).slice(0,40),k:v.k});await saveCfg({ml:g.ml,min:g.min,kg:num(g.kg,20,400)?g.kg:null,cups:g.cups,fav:fv.slice(-60)})}
  fillSet();toast('已匯入 '+n+' 天的紀錄與設定，原有紀錄保留。')};

// ---- 帳號與同步 ----
function account(){
  const t=!hasCloud?'只存在這台裝置':!user?'登入以同步':pending?(online?'同步中…':'離線，待上傳'):online?'已同步':'離線';
  $('sync').textContent=t;$('login').hidden=!hasCloud||!!user;$('logout').hidden=!user;
  $('accText').textContent=!hasCloud?'還沒有設定雲端（config.js 是空的），紀錄只存在這台裝置。':user?user.email+' 已登入。'+(pending?'有紀錄等待上傳，連上網路會自動完成。':'紀錄會同步到你的其他裝置。'):'還沒登入，紀錄只存在這台裝置。登入時會自動合併到你的帳號。';
}
$('sync').onclick=()=>hasCloud&&!user?openAuth():(go2('set'),$('accText').scrollIntoView({block:'center'}));
const say=m=>{$('aMsg').textContent=m||'';$('aMsg').hidden=!m},openAuth=()=>{say();$('authDlg').showModal()};
$('login').onclick=openAuth;$('aX').onclick=()=>$('authDlg').close();
const ERR={'auth/invalid-credential':'Email 或密碼不對。還沒有帳號的話，請按「建立新帳號」。','auth/wrong-password':'密碼不對。','auth/user-not-found':'沒有這個帳號，請按「建立新帳號」。','auth/email-already-in-use':'這個 Email 已經有帳號，請直接登入。','auth/invalid-email':'Email 格式不對。','auth/weak-password':'密碼至少要 6 個字。','auth/network-request-failed':'連不上網路，請稍後再試。','auth/too-many-requests':'嘗試太多次了，請過一會兒再試。','auth/operation-not-allowed':'請先在 Firebase 開啟 Email／密碼登入。','auth/admin-restricted-operation':'這個 App 已關閉註冊新帳號。','auth/invalid-api-key':'config.js 的設定不對。','auth/api-key-not-valid.-please-pass-a-valid-api-key.':'config.js 的設定不對。'};
async function tryAuth(f){say('請稍候…');$('doIn').disabled=$('doUp').disabled=true;try{await f($('email').value.trim(),$('pw').value);$('pw').value='';$('authDlg').close()}catch(e){console.error(e);say(ERR[e.code]||'沒有成功（'+(e.code||'未知錯誤')+'）。')}$('doIn').disabled=$('doUp').disabled=false}
$('fAuth').onsubmit=e=>{e.preventDefault();tryAuth(cloud.signIn)};$('doUp').onclick=()=>$('fAuth').reportValidity()&&tryAuth(cloud.signUp);
$('forgot').onclick=async()=>{if(!$('email').reportValidity())return;try{await cloud.forgot($('email').value.trim());say('如果這個 Email 有帳號，重設密碼的信會寄到信箱。')}catch(e){say(ERR[e.code]||'沒有寄出，請稍後再試。')}};
$('logout').onclick=async()=>{if(pending)return toast('還有紀錄沒上傳，請連上網路、等顯示「已同步」後再登出。');stop?.();ready=false;try{await cloud.leave()}catch(e){console.error(e)}location.reload()};

function merge(){   // 登入前記在這台裝置的紀錄，合併進帳號（同一筆不會重複）
  const o=readLocal(),keys=Object.keys(o.days).filter(okDate);if(!keys.length)return;
  for(const s of keys){const l={...blank(),...o.days[s]};change(s,d=>{for(const k of KINDS)d[k].push(...l[k].filter(e=>okId(e.id)&&!d[k].some(i=>i.id===e.id)));d.kg=d.kg||l.kg})}
  try{localStorage.setItem(KEY+'-merged',JSON.stringify(o));localStorage.removeItem(KEY)}catch(e){console.error(e)}
  toast('已把這台裝置上 '+keys.length+' 天的紀錄合併到帳號。');
}
function local(){const o=readLocal();days=o.days;cfg={...DEF,...o.cfg};ready=true;render();fillSet();account()}
function onUser(u){
  stop?.();stop=null;user=u;status('');
  if(!u){pending=online=false;local();return}
  days={};ready=false;let merged=false,gotCfg=false;const first=readLocal();render();account();status('正在讀取你的紀錄…');
  stop=cloud.watch((docs,m)=>{const n={};for(const[id,d]of docs)if(okDate(id)){const o=fromCloud(d);if(!isEmpty(o))n[id]=o}
    days=n;pending=m.hasPendingWrites;online=!m.fromCache;ready=true;status('');render();account();
    if(online&&!merged){merged=true;merge()}
  },(c,m)=>{if(c)cfg={...DEF,...c};else if(first.cfg&&!gotCfg&&!m.fromCache){gotCfg=true;cloud.writeSettings({...DEF,...first.cfg}).catch(fail)}render();fillSet()},
  e=>{console.error(e);ready=false;status(e.code==='permission-denied'?'雲端拒絕存取，請確認 Firestore 規則已經貼上並發布。':'與雲端的連線中斷了，請重新開啟 App。')});
}
function install(){
  const inApp=matchMedia('(display-mode:standalone)').matches||navigator.standalone,ios=/iPhone|iPad/.test(navigator.userAgent);
  $('howto').textContent=inApp?'':ios?'安裝到 iPhone：在 Safari 點「分享」，選「加入主畫面」。裝好後從主畫面開啟，再登入一次。':'在手機瀏覽器打開這個網址，選「加入主畫面」，就能像 App 一樣使用。';
  addEventListener('beforeinstallprompt',e=>{e.preventDefault();$('install').hidden=false;$('install').onclick=()=>{e.prompt();$('install').hidden=true}});
  if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(console.error);
  navigator.storage?.persist?.().catch(()=>{});
}
function boot(){
  install();const c=typeof firebaseConfig==='undefined'?null:firebaseConfig;hasCloud=!!c?.apiKey;
  if(!hasCloud)return local();
  account();status('正在讀取…');
  try{cloud.start(c,onUser)}catch(e){console.error(e);hasCloud=false;local();status('雲端設定有誤，請檢查 config.js。紀錄先存在這台裝置。')}
}
const ro=new ResizeObserver(()=>tab==='trend'&&charts());ro.observe($('v-trend'));
let sz='17';try{sz=localStorage.getItem('health-diary-size')||sz}catch(_){}size(sz);
go2('day');fillSet();boot();
}
