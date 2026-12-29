import * as cloud from './cloud.js';

const $=i=>document.getElementById(i),pad=n=>String(n).padStart(2,'0'),fmt=n=>Number(n).toLocaleString('zh-TW'),
esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),
iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),par=s=>{const[a,b,c]=s.split('-').map(Number);return new Date(a,b-1,c)},
add=(s,n)=>{const d=par(s);d.setDate(d.getDate()+n);return iso(d)},today=()=>iso(new Date()),now=()=>{const d=new Date();return pad(d.getHours())+':'+pad(d.getMinutes())},
uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6),clone=o=>JSON.parse(JSON.stringify(o)),
md=s=>{const d=par(s);return d.getMonth()+1+'/'+d.getDate()},r1=n=>Math.round(n*10)/10,okDate=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&iso(par(s))===s;
// MET：各運動的代謝當量，用來估算熱量
const T=[['散步',3],['快走',4.3],['慢跑',7],['騎車',6.8],['游泳',5.8],['重訓',3.5],['瑜珈',2.5],['球類',6.5],['登山健行',5.3],['其他',4]],
DEF={ml:2000,min:30,kg:null,cups:[150,250,350,500]},KEY='health-diary-v1';
let days={},cfg=clone(DEF),sel=today(),seen=sel,type='快走',range=7,ready=false,undo=null,tt,edit=null;
const blank=()=>({w:[],x:[],kg:null}),day=s=>({...blank(),...days[s]}),sum=(a,k)=>a.reduce((t,e)=>t+(+e[k]||0),0),
isEmpty=d=>!d.w.length&&!d.x.length&&!d.kg,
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
const fromCloud=d=>{const o=blank();for(const [id,e] of Object.entries(d.e||{})){if(e&&(e.k==='w'||e.k==='x')){const {k,...v}=e;o[k].push({...v,id})}}if(d.kg)o.kg=d.kg;return o};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function push(s,a,b){const put={},del=[];for(const k of['w','x']){const old=new Map(a[k].map(e=>[e.id,e]));for(const e of b[k]){const {id,...v}=e;if(!same(old.get(id),e))put[id]={k,...v};old.delete(id)}for(const id of old.keys())del.push(id)}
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
const mark=(c,s)=>'<i style="background:var(--c-'+c+')"></i>';
function render(){
  const d=day(sel),ml=sum(d.w,'ml'),mins=sum(d.x,'min'),kc=sum(d.x,'kcal'),p=Math.min(ml/cfg.ml,1),isT=sel===today(),dt=par(sel);
  $('dayName').textContent=(isT?'今天 ':'')+(dt.getFullYear()!==new Date().getFullYear()?dt.getFullYear()+'/':'')+md(sel)+'（'+'日一二三四五六'[dt.getDay()]+'）';
  $('pick').value=sel;$('pick').max=today();$('next').disabled=isT;$('next').style.opacity=isT?.3:1;$('toToday').hidden=isT;
  const g=ml>=cfg.ml?'達到目標 '+fmt(cfg.ml)+' ml':'目標 '+fmt(cfg.ml)+' ml，還差 '+fmt(cfg.ml-ml)+' ml';
  document.querySelectorAll('.ml').forEach(e=>e.textContent=fmt(ml));document.querySelectorAll('.goal').forEach(e=>e.textContent=g);
  $('tank').style.setProperty('--p',p*92+'%');document.querySelector('.wave').style.opacity=ml?1:0;
  const m=[.25,.5,.75,1].map(f=>'<span style="bottom:'+f*92+'%">'+fmt(Math.round(cfg.ml*f))+'</span>').join('');document.querySelectorAll('.marks').forEach(e=>e.innerHTML=m);
  const mx=Math.max(...cfg.cups),cp=cfg.cups.map(c=>{const h=14+22*c/mx;return '<button data-ml="'+c+'" aria-label="加 '+c+' 毫升水"><svg width="30" height="'+(h+2)+'" viewBox="0 0 30 '+(h+2)+'"><path d="M3 1H27L24 '+(h+1)+'H6Z" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><path d="M4.6 '+h*.35+'H25.4L23.6 '+h+'H6.4Z" fill="#8fd6fb"/></svg>'+c+' ml</button>'}).join('');
  if($('cups').dataset.k!==cp){$('cups').innerHTML=cp;$('cups').dataset.k=cp}
  const k=lastKg(sel),pv=k&&lastKg(k.d,false);
  $('kgFig').innerHTML=k?esc(k.v.toFixed(1))+'<small>kg</small>':'—';
  const kn=[];if(!k)kn.push('還沒有體重紀錄');else{if(k.d!==sel)kn.push(md(k.d)+' 量的');if(pv){const df=r1(k.v-pv.v);kn.push('比 '+md(pv.d)+(df?(df>0?' 多 ':' 少 ')+Math.abs(df)+' kg':' 沒有變化'))}if(cfg.kg){const df=r1(k.v-cfg.kg);kn.push(df?'與目標相差 '+Math.abs(df)+' kg':'就在目標體重')}}
  $('kgNote').textContent=kn.join('，');$('kg').placeholder=k?k.v:'例如 60.5';
  $('exFig').innerHTML=fmt(mins)+'<small>分鐘</small>';
  $('exNote').textContent=(mins>=cfg.min?'達到目標 '+cfg.min+' 分鐘':'目標 '+cfg.min+' 分鐘，還差 '+(cfg.min-mins)+' 分鐘')+(kc?'，約消耗 '+fmt(kc)+' kcal':'');
  document.querySelectorAll('#types button').forEach(b=>b.setAttribute('aria-pressed',b.textContent===type));hint();
  $('logH').textContent=(isT?'今天':md(sel))+'的紀錄';
  const L=[...d.w.map(e=>({...e,k:'w'})),...d.x.map(e=>({...e,k:'x'})),...(d.kg?[{...d.kg,id:'kg',k:'kg'}]:[])].sort((a,b)=>(b.t||'').localeCompare(a.t||''));
  $('logEmpty').hidden=!!L.length||!ready;
  $('log').innerHTML=L.map(e=>{const n=e.k==='w'?['water','喝水',fmt(e.ml)+' ml']:e.k==='kg'?['kg','體重',e.v+' kg']:['ex',e.type,fmt(e.min)+' 分鐘'];
    return '<li><time>'+esc(e.t||'補記')+'</time><i style="background:var(--c-'+n[0]+')"></i><span><b>'+esc(n[1])+' '+esc(n[2])+'</b> <em>'+esc([e.kcal?'約 '+fmt(e.kcal)+' kcal':'',e.note||''].filter(Boolean).join('，'))+'</em></span><span><button data-e="'+esc(e.id)+'" data-k="'+e.k+'" aria-label="編輯'+esc(n[1])+'">編輯</button><button data-d="'+esc(e.id)+'" data-k="'+e.k+'" aria-label="刪除'+esc(n[1])+'">刪除</button></span></li>'}).join('');
  charts();
}
const hint=()=>{const e=est(type,+$('min').value||30);$('kcal').placeholder=e==null?'先記體重可估算':'估 '+e};

function charts(){
  document.querySelectorAll('#range button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.n===range));
  const end=today(),D=Array.from({length:range},(_,i)=>add(end,i-range+1)),
  W=D.map(s=>({s,v:sum(day(s).w,'ml')})),X=D.map(s=>({s,v:sum(day(s).x,'min')})),K=D.map(s=>({s,v:days[s]?.kg?.v||null})),
  av=a=>{const b=a.filter(e=>e.v);return b.length?Math.round(b.reduce((t,e)=>t+e.v,0)/b.length):0},hit=(a,g)=>a.filter(e=>e.v>=g).length;
  const kk=K.filter(e=>e.v);
  bars('cW',W,cfg.ml,'--c-water');bars('cX',X,cfg.min,'--c-ex');line('cK',K);
  const base={cW:av(W)?'有記錄的日子平均 '+fmt(av(W))+' ml，'+hit(W,cfg.ml)+' 天達標':'這段期間還沒有紀錄',cX:av(X)?'共 '+fmt(X.reduce((t,e)=>t+e.v,0))+' 分鐘，'+hit(X,cfg.min)+' 天達標':'這段期間還沒有紀錄',
  cK:kk.length>1?md(kk[0].s)+' 到 '+md(kk.at(-1).s)+'：'+(r1(kk.at(-1).v-kk[0].v)>0?'+':'')+r1(kk.at(-1).v-kk[0].v)+' kg':kk.length?'再記一次就能看到變化':'這段期間還沒有紀錄'};
  [['cW','tW',W,' ml'],['cK','tK',K,' kg'],['cX','tX',X,' 分鐘']].forEach(([c,t,a,u])=>{const s=$(c),b=$(t);b.textContent=base[c];
    s.onpointermove=s.onpointerdown=e=>{const r=s.getBoundingClientRect(),i=Math.max(0,Math.min(range-1,Math.floor((e.clientX-r.left-46)/(r.width-46)*range)));b.textContent=md(a[i].s)+'：'+(a[i].v?fmt(a[i].v)+u:'沒有紀錄');
      const h=s.querySelector('.h');if(h){const x=46+(i+.5)*(r.width-46)/range;h.setAttribute('x1',x);h.setAttribute('x2',x);h.style.opacity=1}};
    s.onpointerleave=()=>{b.textContent=base[c];const h=s.querySelector('.h');if(h)h.style.opacity=0}});
}
const H=190,B=160,axis=(D,w)=>{const st=(w-46)/D.length,ix=D.length===7?D.map((_,i)=>i):[0,.33,.66,1].map(f=>Math.round(f*(D.length-1)));
  return ix.map((i,j)=>'<text x="'+(46+(i+.5)*st)+'" y="182" text-anchor="'+(D.length===7?'middle':j===0?'start':j===3?'end':'middle')+'">'+md(D[i].s)+'</text>').join('')+'<line class="h" y1="6" y2="'+B+'" stroke="var(--mute)" style="opacity:0;pointer-events:none"/>'};
function bars(id,D,goal,c){const s=$(id),w=s.clientWidth;if(!w)return;const mx=Math.max(goal,...D.map(e=>e.v))*1.08,st=(w-46)/D.length,bw=Math.min(28,Math.max(1.5,st-2)),y=v=>B-v/mx*(B-8);
  s.innerHTML='<line x1="46" x2="'+w+'" y1="'+B+'" y2="'+B+'" stroke="var(--line)"/>'+D.map((e,i)=>{if(!e.v)return'';const h=B-y(e.v),r=Math.min(4,bw/2,h),x=46+i*st+(st-bw)/2;return '<path fill="var('+c+')" d="M'+x+' '+B+'v'+-(h-r)+'q0 '+-r+' '+r+' '+-r+'h'+(bw-2*r)+'q'+r+' 0 '+r+' '+r+'v'+(h-r)+'z"/>'}).join('')+
  '<line x1="46" x2="'+w+'" y1="'+y(goal)+'" y2="'+y(goal)+'" stroke="var(--ink)" stroke-dasharray="4 4"/><text x="38" y="'+(y(goal)+4)+'" text-anchor="end">'+fmt(goal)+'</text><text x="38" y="'+(B+4)+'" text-anchor="end">0</text>'+axis(D,w)}
function line(id,D){const s=$(id),w=s.clientWidth;if(!w)return;const P=D.map((e,i)=>({i,v:e.v})).filter(e=>e.v),st=(w-46)/D.length;
  if(!P.length){s.innerHTML='<line x1="46" x2="'+w+'" y1="'+B+'" y2="'+B+'" stroke="var(--line)"/>'+axis(D,w);return}
  const v=P.map(e=>e.v);let lo=Math.floor(Math.min(...v)-.5),hi=Math.ceil(Math.max(...v)+.5);const x=i=>46+(i+.5)*st,y=n=>B-(n-lo)/(hi-lo)*(B-12),mid=(lo+hi)/2;
  s.innerHTML=[lo,mid,hi].map(n=>'<line x1="46" x2="'+w+'" y1="'+y(n)+'" y2="'+y(n)+'" stroke="var(--line)"/><text x="38" y="'+(y(n)+4)+'" text-anchor="end">'+n+'</text>').join('')+
  '<polyline fill="none" stroke="var(--c-kg)" stroke-width="2" stroke-linejoin="round" points="'+P.map(e=>x(e.i)+','+y(e.v)).join(' ')+'"/>'+P.filter((e,i)=>D.length<90||i===P.length-1).map(e=>'<circle cx="'+x(e.i)+'" cy="'+y(e.v)+'" r="'+(D.length>7?3:5)+'" fill="var(--c-kg)" stroke="var(--bg)" stroke-width="1.5"/>').join('')+axis(D,w)}

// ---- 操作 ----
const stamp=()=>sel===today()?now():'';
const drop=(s,k,id)=>change(s,d=>{if(k==='kg')d.kg=null;else d[k]=d[k].filter(e=>e.id!==id)});
const put=(s,k,e)=>change(s,d=>{if(k==='kg')d.kg=e;else{d[k]=d[k].filter(o=>o.id!==e.id);d[k].push(e)}});
async function water(ml){const s=sel,e={id:uid(),t:stamp(),ml};if(await put(s,'w',e))toast('加了 '+fmt(ml)+' ml',()=>drop(s,'w',e.id))}
$('cups').onclick=e=>{const b=e.target.closest('button');b&&water(+b.dataset.ml)};
$('fWater').onsubmit=e=>{e.preventDefault();const v=Math.round(+$('ml').value);if(ready)$('ml').value='';water(v)};
$('fKg').onsubmit=async e=>{e.preventDefault();const s=sel,old=day(s).kg,v=r1(+$('kg').value);if(ready)$('kg').value='';if(await put(s,'kg',{v,t:stamp()}))toast('體重 '+v+' kg 已儲存',()=>put(s,'kg',old))};
$('types').innerHTML=T.map(t=>'<button type="button">'+t[0]+'</button>').join('');$('eType').innerHTML=T.map(t=>'<option>'+t[0]+'</option>').join('');
$('types').onclick=e=>{if(e.target.matches('button')){type=e.target.textContent;document.querySelectorAll('#types button').forEach(b=>b.setAttribute('aria-pressed',b.textContent===type));hint()}};
$('min').oninput=hint;
$('fEx').onsubmit=async e=>{e.preventDefault();const s=sel,m=Math.round(+$('min').value),k=$('kcal').value,x={id:uid(),t:stamp(),type,min:m,kcal:k===''?est(type,m):Math.round(+k),note:$('note').value.trim()};if(ready)$('fEx').reset();if(await put(s,'x',x))toast(x.type+' '+m+' 分鐘已記錄',()=>drop(s,'x',x.id))};
$('log').onclick=async e=>{const b=e.target.closest('button');if(!b)return;const k=b.dataset.k,s=sel,d=day(s),id=b.dataset.d||b.dataset.e,o=k==='kg'?d.kg:d[k].find(x=>x.id===id);if(!o)return;
  if(b.dataset.d){if(await drop(s,k,id))toast('已刪除',()=>put(s,k,o));return}
  edit={s,k,o};$('eT').value=o.t||'';$('lType').hidden=$('lK').hidden=$('lN').hidden=k!=='x';
  const v=$('eV');[$('eVL').textContent,v.min,v.max,v.step,v.value]=k==='w'?['水量 ml',1,5000,1,o.ml]:k==='kg'?['體重 kg',20,400,.1,o.v]:['時間（分鐘）',1,1440,1,o.min];
  if(k==='x'){$('eType').value=o.type;$('eK').value=o.kcal??'';$('eN').value=o.note||''}$('dlg').showModal()};
$('eX').onclick=()=>$('dlg').close();
$('fEdit').onsubmit=async e=>{e.preventDefault();const{s,k,o}=edit,v=+$('eV').value,n={...o,t:$('eT').value};if(k==='w')n.ml=Math.round(v);else if(k==='kg')n.v=r1(v);else{n.min=Math.round(v);n.type=$('eType').value;n.kcal=$('eK').value===''?est(n.type,n.min):+$('eK').value;n.note=$('eN').value.trim()}
  $('dlg').close();if(await put(s,k,n))toast('已更新',()=>put(s,k,o))};
const go=s=>{sel=s>today()?today():s;seen=today();render()};
$('prev').onclick=()=>go(add(sel,-1));$('next').onclick=()=>go(add(sel,1));$('toToday').onclick=()=>go(today());$('pick').onchange=e=>e.target.value&&go(e.target.value);$('pick').onclick=e=>{try{e.target.showPicker()}catch(_){}};
const roll=()=>{const t=today();if(t!==seen){if(sel===seen)sel=t;seen=t;render()}};setInterval(roll,30000);document.addEventListener('visibilitychange',roll);
$('range').onclick=e=>{if(e.target.dataset.n){range=+e.target.dataset.n;charts()}};
const fillSet=()=>{if($('fSet').contains(document.activeElement))return;$('sMl').value=cfg.ml;$('sMin').value=cfg.min;$('sKg').value=cfg.kg??'';$('sCups').value=cfg.cups.join(', ')};
$('fSet').onsubmit=async e=>{e.preventDefault();if(!ready)return toast('資料還在讀取，請稍候再試。');const c=$('sCups').value.split(/[,，、\s]+/).filter(Boolean).map(Number);
  if(!c.length||c.length>6||c.some(n=>!(n>=1&&n<=5000)))return toast('杯子容量請填 1 到 6 個，介於 1 到 5000 的數字。');
  if(await saveCfg({ml:+$('sMl').value,min:+$('sMin').value,kg:+$('sKg').value||null,cups:c.map(Math.round)}))toast('設定已儲存')};

// ---- 匯出、匯入、安裝 ----
async function save(name,data,mime){const f=new File([data],name,{type:mime});
  if(matchMedia('(pointer:coarse)').matches&&navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f]})}catch(e){if(e.name!=='AbortError')toast('沒有匯出檔案。')}return}
  const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
$('csv').onclick=()=>{const q=v=>{let s=String(v??'');if(/^[=+\-@]/.test(s))s="'"+s;return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s},R=[['日期','時間','項目','數值','單位','kcal','備註']];
  Object.keys(days).sort().forEach(s=>{const d=day(s);d.w.forEach(e=>R.push([s,e.t,'喝水',e.ml,'ml','','']));if(d.kg)R.push([s,d.kg.t,'體重',d.kg.v,'kg','','']);d.x.forEach(e=>R.push([s,e.t,e.type,e.min,'分鐘',e.kcal,e.note]))});
  save('健康日記-'+today()+'.csv','\ufeff'+R.map(r=>r.map(q).join(',')).join('\r\n'),'text/csv')};
$('json').onclick=()=>save('健康日記備份-'+today()+'.json',JSON.stringify({app:KEY,days,cfg}),'application/json');
$('imp').onclick=()=>$('file').click();
const num=(v,a,b)=>typeof v==='number'&&v>=a&&v<=b,tm=t=>/^\d\d:\d\d$/.test(t)?t:'';
$('file').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;let o;try{o=JSON.parse(await f.text());if(o.app!==KEY||!o.days)throw 0}catch(_){return toast('這不是健康日記的備份檔。')}
  let n=0;for(const s of Object.keys(o.days).filter(okDate).sort()){const q=o.days[s]||{},
    w=(Array.isArray(q.w)?q.w:[]).filter(x=>num(x?.ml,1,5000)).map(x=>({id:okId(x.id)?x.id:uid(),t:tm(x.t),ml:x.ml})),
    x=(Array.isArray(q.x)?q.x:[]).filter(x=>num(x?.min,1,1440)).map(x=>({id:okId(x.id)?x.id:uid(),t:tm(x.t),type:String(x.type||'其他').slice(0,20),min:x.min,kcal:num(x.kcal,0,10000)?x.kcal:null,note:String(x.note||'').slice(0,60)})),kg=num(q.kg?.v,20,400)?{v:q.kg.v,t:tm(q.kg.t)}:null;
    if(!await change(s,d=>{const m=(a,b)=>[...a,...b.filter(i=>!a.some(j=>j.id===i.id))];d.w=m(d.w,w);d.x=m(d.x,x);d.kg=d.kg||kg}))return;n++}
  const g=o.cfg;if(g&&num(g.ml,200,10000)&&num(g.min,1,1440)&&Array.isArray(g.cups)&&g.cups.length&&g.cups.length<7&&g.cups.every(c=>num(c,1,5000))&&!await saveCfg({ml:g.ml,min:g.min,kg:num(g.kg,20,400)?g.kg:null,cups:g.cups}))return;fillSet();
  toast('已匯入 '+n+' 天的紀錄與設定，原有紀錄保留。')};
// ---- 帳號與同步 ----
function account(){
  const t=!hasCloud?'只存在這台裝置':!user?'登入以同步':pending?(online?'同步中…':'離線，待上傳'):online?'已同步':'離線';
  $('sync').textContent=t;$('login').hidden=!hasCloud||!!user;$('logout').hidden=!user;
  $('accText').textContent=!hasCloud?'還沒有設定雲端（config.js 是空的），紀錄只存在這台裝置。':user?user.email+' 已登入。'+(pending?'有紀錄等待上傳，連上網路會自動完成。':'紀錄會同步到你的其他裝置。'):'還沒登入，紀錄只存在這台裝置。登入時會自動合併到你的帳號。';
}
$('sync').onclick=()=>hasCloud&&!user?openAuth():$('accText').scrollIntoView({block:'center',behavior:'smooth'});
const say=m=>{$('aMsg').textContent=m||'';$('aMsg').hidden=!m},openAuth=()=>{say();$('authDlg').showModal()};
$('login').onclick=openAuth;$('aX').onclick=()=>$('authDlg').close();
const ERR={'auth/invalid-credential':'Email 或密碼不對。還沒有帳號的話，請按「建立新帳號」。','auth/wrong-password':'密碼不對。','auth/user-not-found':'沒有這個帳號，請按「建立新帳號」。','auth/email-already-in-use':'這個 Email 已經有帳號，請直接登入。','auth/invalid-email':'Email 格式不對。','auth/weak-password':'密碼至少要 6 個字。','auth/network-request-failed':'連不上網路，請稍後再試。','auth/too-many-requests':'嘗試太多次了，請過一會兒再試。','auth/operation-not-allowed':'請先在 Firebase 開啟 Email／密碼登入。','auth/admin-restricted-operation':'這個 App 已關閉註冊新帳號。','auth/invalid-api-key':'config.js 的設定不對。','auth/api-key-not-valid.-please-pass-a-valid-api-key.':'config.js 的設定不對。'};
async function tryAuth(f){say('請稍候…');$('doIn').disabled=$('doUp').disabled=true;try{await f($('email').value.trim(),$('pw').value);$('pw').value='';$('authDlg').close()}catch(e){console.error(e);say(ERR[e.code]||'沒有成功（'+(e.code||'未知錯誤')+'）。')}$('doIn').disabled=$('doUp').disabled=false}
$('fAuth').onsubmit=e=>{e.preventDefault();tryAuth(cloud.signIn)};$('doUp').onclick=()=>$('fAuth').reportValidity()&&tryAuth(cloud.signUp);
$('forgot').onclick=async()=>{if(!$('email').reportValidity())return;try{await cloud.forgot($('email').value.trim());say('如果這個 Email 有帳號，重設密碼的信會寄到信箱。')}catch(e){say(ERR[e.code]||'沒有寄出，請稍後再試。')}};
$('logout').onclick=async()=>{if(pending)return toast('還有紀錄沒上傳，請連上網路、等顯示「已同步」後再登出。');stop?.();ready=false;try{await cloud.leave()}catch(e){console.error(e)}location.reload()};

function merge(){   // 登入前記在這台裝置的紀錄，合併進帳號（同一筆不會重複）
  const o=readLocal(),keys=Object.keys(o.days).filter(okDate);if(!keys.length)return;
  for(const s of keys){const l={...blank(),...o.days[s]};change(s,d=>{for(const k of['w','x'])d[k].push(...l[k].filter(e=>okId(e.id)&&!d[k].some(i=>i.id===e.id)));d.kg=d.kg||l.kg})}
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
const ro=new ResizeObserver(()=>charts());ro.observe($('cW'));
render();fillSet();boot();
