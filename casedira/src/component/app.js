/* ===== API LAYER =====
   Set USE_MOCK=false and API_BASE to your backend. Expected JSON endpoints:
   GET  /dashboard   -> {active,completed,pending,health,weekDelta,summary}
   GET  /cases       -> [{id,client,community,cat,issue,stage,status,tone,date,progress,timeline:[{t,d}]}]
   GET  /actions     -> [{id,label,caseId,progress,late}]
   POST /cases/:id/followup-draft {lang} -> {text}
   POST /cases/:id/followups {text}      -> {ok:true}
   POST /assistant/ask {question}        -> {answer}
   POST /sync {ops:[{id,type,caseId,payload,createdAt}]} -> {results:[{id,status:'ok'|'rejected'|'conflict',reason?}]}
   Auth: set CONFIG.TOKEN. The server must ignore an op id it has already applied (idempotency). */
const CONFIG={API_BASE:'/api/v1',USE_MOCK:true,TOKEN:null};
async function request(p,o={}){const r=await fetch(CONFIG.API_BASE+p,{method:o.method||'GET',headers:{'Content-Type':'application/json',...(CONFIG.TOKEN?{Authorization:'Bearer '+CONFIG.TOKEN}:{})},body:o.body?JSON.stringify(o.body):undefined});if(!r.ok)throw new Error('Request failed ('+r.status+')');return r.json()}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const MOCK={
 dash:{active:7,completed:2,pending:6,health:54,weekDelta:'+1 this week',summary:'CaseDira has identified urgent deadlines,missing documents and stalled follow-ups across your active cases.'},
 cases:[
  {id:'NM-101',client:'Mwangi family',community:'Kilifi',cat:'Land',issue:'Land title dispute',stage:'Survey map requested',status:'Needs action',tone:'b',progress:75,timeline:[{t:'Registrar asked for certified survey map',d:'2 hours ago'},{t:'Objection filed with land office',d:'28 Nov'},{t:'Case opened at community meeting',d:'12 Oct'}]},
  {id:'NM-102',client:'Hawa Said',community:'Riverside',cat:'Water',issue:'Water access rights',stage:'Evidence gathering',status:'In progress',tone:'',progress:50,timeline:[{t:'Asked about court fee waiver',d:'Mon'},{t:'Water committee statement recorded',d:'30 Nov'}]},
  {id:'NM-103',client:'Peter Odhiambo',community:'Kisumu',cat:'Birth registration',issue:'Birth registration',stage:'Documents submitted',status:'Submitted',tone:'',progress:90,timeline:[{t:'Application lodged at civil registry',d:'3 Dec'}]},
  {id:'NM-104',client:'Grace Wanjiru',community:'Nakuru',cat:'Inheritance',issue:'Inheritance claim',stage:'Awaiting client reply',status:'Needs action',tone:'w',progress:30,timeline:[{t:'No contact for 30 days',d:'Today'},{t:'Hearing notice received',d:'Tue'}]},
  {id:'NM-105',client:'Riverside Co-op',community:'Riverside',cat:'Land',issue:'Community land rights',stage:'Hearing scheduled',status:'Ready to file',tone:'ok',progress:100,timeline:[{t:'All forms complete',d:'1 Dec'}]}],
 actions:[{id:'a1',label:'Send survey map request',caseId:'NM-101',progress:75,late:true},{id:'a3',label:'Call Grace Wanjiru',caseId:'NM-104',progress:30,late:true},{id:'a2',label:'Reply on court fees',caseId:'NM-102',progress:70},{id:'a4',label:'Confirm hearing notice',caseId:'NM-105',progress:50}],
 draft:'Dear client,\n\nThank you for your patience. We have asked the land office for the next steps and will update you by Friday. Please bring any old survey papers to our next meeting.\n\nKind regards,\nAmina Okafor, Community Paralegal'
};
const api={
 sync:async ops=>CONFIG.USE_MOCK?(await wait(1000),{results:ops.map(o=>({id:o.id,status:'ok'}))}):request('/sync',{method:'POST',body:{ops}}),
 dash:async()=>CONFIG.USE_MOCK?(await wait(500),MOCK.dash):request('/dashboard'),
 cases:async()=>CONFIG.USE_MOCK?MOCK.cases:request('/cases'),
 actions:async()=>CONFIG.USE_MOCK?MOCK.actions:request('/actions'),
 draft:async(id,lang)=>CONFIG.USE_MOCK?(await wait(900),{text:MOCK.draft}):request('/cases/'+id+'/followup-draft',{method:'POST',body:{lang}}),
 saveFollowup:async(id,text)=>CONFIG.USE_MOCK?(await wait(300),{ok:true}):request('/cases/'+id+'/followups',{method:'POST',body:{text}}),
 ask:async q=>CONFIG.USE_MOCK?(await wait(900),{answer:'Based on your open cases, Mwangi family is the most urgent: the registrar needs a certified survey map by Friday. The family keeps an older map at the chief’s office, so a visit there would resolve it.'}):request('/assistant/ask',{method:'POST',body:{question:q}})
};

/* ===== OFFLINE QUEUE =====
   Writes made offline (or failing on a weak connection) are stored on the device as ops:
   {id (client UUID), type:'followup', caseId, payload, createdAt, attempts, state:'pending'|'failed'}.
   On reconnect they are sent in order to POST /sync; failures stay visible as "Needs review". */
const QKEY='nm_queue_v1',CKEY='nm_cache_v1';
function loadQ(){try{return JSON.parse(localStorage.getItem(QKEY)||'[]')}catch(e){return[]}}
function saveQ(){try{localStorage.setItem(QKEY,JSON.stringify(S.queue))}catch(e){}}
const uid=()=>crypto.randomUUID?crypto.randomUUID():Date.now()+'-'+Math.random().toString(16).slice(2);
const S={v:'dash',cat:'All',loc:'All areas',q:'',d:null,cases:[],actions:[],loading:true,drafts:{},net:true,queue:loadQ(),syncing:false};
const online=()=>S.net&&navigator.onLine;
const $=s=>document.querySelector(s),esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const ini=n=>n.split(' ').map(w=>w[0]).slice(0,2).join('').toUpperCase();
const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('on');setTimeout(()=>t.classList.remove('on'),2400)};
function enqueue(op){S.queue.push({id:uid(),createdAt:new Date().toISOString(),attempts:0,state:'pending',...op});saveQ();render();refreshDrawer()}
function refreshDrawer(){if($('#drawer').classList.contains('on')&&S.cur&&!(document.activeElement&&document.activeElement.id==='dt'))openCase(S.cur)}
async function sync(){
  if(S.syncing||!online()||!S.queue.some(o=>o.state==='pending'))return;
  S.syncing=true;render();let ok=true;
  try{
    const res=await api.sync(S.queue.filter(o=>o.state==='pending'));
    res.results.forEach(r=>{const o=S.queue.find(x=>x.id===r.id);if(!o)return;if(r.status==='ok')S.queue=S.queue.filter(x=>x.id!==r.id);else{o.state='failed';o.reason=r.reason||'Rejected by the server';ok=false}});
    saveQ();toast(ok?'Synced. Everything is up to date.':'Synced. Some items need review.');
  }catch(e){S.queue.forEach(o=>{if(o.state==='pending')o.attempts++});saveQ();const a=S.queue[0]?S.queue[0].attempts:1;setTimeout(sync,Math.min(30000,2000*2**Math.min(a,4)))}
  S.syncing=false;render();refreshDrawer();
}
const qlist=id=>{const l=S.queue.filter(o=>o.caseId===id);return l.length?'<h3 style="font-size:17px">Waiting to sync</h3>'+l.map(o=>'<div class="qrow"><span class="pill '+(o.state==='failed'?'b':'q')+'">'+(o.state==='failed'?'Needs review':'Queued')+'</span><span>'+esc(o.payload.text.slice(0,44))+'…'+(o.reason?' ('+esc(o.reason)+')':'')+'</span><button class="btn" data-qdel="'+o.id+'">Remove</button></div>').join(''):''};

/* ===== UI ===== */
const CATS=[['All','▦'],['Land','◩'],['Water','≈'],['Inheritance','✦'],['Birth registration','☺'],['Family','❖'],['Labour','⚒']];
async function load(){render();
  try{[S.d,S.cases,S.actions]=await Promise.all([api.dash(),api.cases(),api.actions()]);try{localStorage.setItem(CKEY,JSON.stringify([S.d,S.cases,S.actions]))}catch(_){}}
  catch(e){try{[S.d,S.cases,S.actions]=JSON.parse(localStorage.getItem(CKEY))}catch(_){}toast('Could not reach the server. Showing saved data.')}
  S.d=S.d||{summary:'No saved data yet. Connect once to load your cases.'};S.cases=S.cases||[];S.actions=S.actions||[];S.loading=false;render();sync()}
function chrome(){
  const h=new Date().getHours();$('#hello').innerHTML=(h<12?'Good morning':h<18?'Good afternoon':'Good evening')+', <b>Chibuike</b>';
  const off=!online(),u=$('#uchip');u.className='user'+(off?' off':S.syncing?' sy':'');$('#ust').textContent=off?'Offline':S.syncing?'Syncing…':'Online';
  document.querySelector('[data-net]').textContent=S.net?'Simulate offline':'Go back online';
  document.querySelectorAll('.nav[data-v]').forEach(b=>{const on=b.dataset.v===S.v||(S.v==='dash'&&b.dataset.v==='cases'&&0);on?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current')});
}
function render(){chrome();const m=$('#main');
  if(S.loading){m.innerHTML='<div class="sk"></div><div class="sk" style="height:300px"></div>';return}
  if(S.v==='dash'||S.v==='cases'||S.v==='follow'){m.innerHTML=dash();return}
  if(S.v==='out'){m.innerHTML='<div class="empty"><h2>You are signed out</h2><p>Connect your sign-in service to enable this.</p><button class="btn pri" data-v="dash">Back to dashboard</button></div>';return}
  m.innerHTML='<div class="empty"><h2>'+esc(S.v.charAt(0).toUpperCase()+S.v.slice(1))+'</h2><p>This module connects once the backend is ready.<br>The dashboard and case panel are fully working.</p><button class="btn pri" data-v="dash">Back to dashboard</button></div>'}
function dash(){
  const q=S.q.toLowerCase(),rk=c=>({b:0,w:1}[c.tone]??2);
  const rows=S.cases.filter(c=>(S.cat==='All'||c.cat===S.cat)&&(S.loc==='All areas'||c.community===S.loc)&&(c.id+c.client+c.issue+c.community).toLowerCase().includes(q)).sort((a,b)=>rk(a)-rk(b));
  const late=S.actions.filter(a=>a.late),top=late[0];
  const n=S.queue.filter(o=>o.state==='pending').length,f=S.queue.filter(o=>o.state==='failed').length,off=!online();
  const banner=off?'<div class="offb"><span><b>You are offline.</b> Your cases are saved on this device. Follow-ups you write are queued and sent automatically when signal returns.</span></div>':(n||f)?'<div class="offb"><span>'+(f?f+' item needs review. ':'')+(n?n+' waiting to sync.':'')+'</span><button data-sync>Sync now</button></div>':'';
  const pend=S.actions.map(a=>{const c=S.cases.find(x=>x.id===a.caseId)||{client:'Case'};return '<button class="pi" data-open="'+a.caseId+'"><span class="ava">'+esc(ini(c.client))+'</span><span><b>'+esc(a.label)+'</b><small>'+esc(c.client)+' | '+(a.late?'Overdue':a.progress+'% done')+'</small></span><span class="ch">›</span></button>'}).join('')||'<div class="empty">No pending follow-ups. You are all caught up.</div>';
  const cards=rows.map((c,i)=>'<article class="cc"><div class="ct g'+(i%3)+'">'+esc(ini(c.client))+'<span class="pill '+c.tone+'">'+esc(c.status)+'</span></div><div class="cb"><h3>'+esc(c.client)+'</h3><p>'+esc(c.issue)+' | '+esc(c.community)+'</p><div class="track'+(c.tone==='b'?' late':'')+'"><i style="width:'+c.progress+'%"></i></div><small>'+c.progress+'% complete</small>'+(S.queue.some(o=>o.caseId===c.id)?' <span class="pill q">Waiting to sync</span>':'')+'<button class="vb" data-open="'+c.id+'">View case ›</button></div></article>').join('')||'<div class="empty" style="grid-column:1/-1">No cases match. Clear the search or choose another category.</div>';
  return '<div class="title"><h1>Dashboard</h1><button class="cta" data-toast="New case form opens here">New case</button></div>'+banner+
  '<div class="cols"><section class="hero"><h2>'+(late.length?late.length+(late.length>1?' cases need':' case needs')+' you today':'You are all caught up')+'</h2><p id="sum">'+esc(S.d.summary)+'</p><div class="hrow">'+(top?'<button class="gbtn" data-open="'+top.caseId+'">Open urgent case</button>':'')+'<form class="ask" id="askf"><input id="askq" placeholder="Ask the assistant about your cases" aria-label="Ask the assistant"><button class="gbtn">Ask</button></form></div><p class="note" style="color:#cfc7b8"></p></section>'+
  '<section class="pend"><h2>My pending follow-ups <button class="va" data-v="follow">View all</button></h2>'+pend+'</section></div>'+
  '<h2 class="sec">Case categories</h2><div class="cats">'+CATS.map(([k,g])=>'<button class="cat" data-cat="'+k+'" aria-pressed="'+(S.cat===k)+'"><span aria-hidden="true">'+g+'</span>'+k+'</button>').join('')+'</div>'+
  '<h2 class="sec">Your caseload <button class="va" data-cat="All">View all</button></h2><div class="grid">'+cards+'</div>';
}
function openCase(id){
  const c=S.cases.find(x=>x.id===id);if(!c)return;S.cur=id;const dr=S.drafts[id];
  const dw=$('#drawer');dw.innerHTML='<button class="btn" data-close>Close</button><h2>'+esc(c.client)+'</h2><div><span class="pill '+c.tone+'" style="border:1px solid var(--line)">'+esc(c.status)+'</span> <span style="color:var(--mute)">'+c.id+' · '+esc(c.issue)+' · '+esc(c.community)+'</span></div><div class="track" style="margin-top:14px"><i style="width:'+c.progress+'%"></i></div><small style="color:var(--mute)">'+c.progress+'% complete. Stage: '+esc(c.stage)+'</small><h3 style="margin-top:18px;font-size:17px">History</h3><ul class="tl">'+c.timeline.map(t=>'<li>'+esc(t.t)+'<small>'+esc(t.d)+'</small></li>').join('')+'</ul>'+qlist(id)+'<div class="acts"><button class="btn pri" data-draft>'+(dr!==undefined?'Redraft follow-up':'Draft follow-up with AI')+'</button></div>'+(dr!==undefined?'<textarea id="dt" aria-label="Follow-up text">'+esc(dr)+'</textarea><div class="acts"><button class="btn acc" data-save>Save and send</button><button class="btn" data-discard>Discard</button></div>':'');
  dw.classList.add('on');dw.setAttribute('aria-hidden','false')}
const closeCase=()=>{$('#drawer').classList.remove('on');$('#drawer').setAttribute('aria-hidden','true')};
document.addEventListener('click',async e=>{
  if(!e.target.closest('#uchip'))$('#pop').classList.remove('on');
  if(e.target.closest('#uchip')&&!e.target.closest('[data-net]'))return $('#pop').classList.toggle('on');
  const t=e.target.closest('[data-v],[data-cat],[data-open],[data-close],[data-draft],[data-save],[data-discard],[data-qdel],[data-sync],[data-net],[data-toast]');if(!t)return;
  if(t.dataset.toast)return toast(t.dataset.toast);
  if(t.dataset.v){S.v=t.dataset.v;closeCase();return render()}
  if(t.dataset.cat){S.cat=t.dataset.cat;return render()}
  if(t.dataset.open)return openCase(t.dataset.open);
  if('close' in t.dataset)return closeCase();
  if(t.dataset.qdel){S.queue=S.queue.filter(o=>o.id!==t.dataset.qdel);saveQ();render();return refreshDrawer()}
  if('sync' in t.dataset){S.queue.forEach(o=>{if(o.state==='failed')o.state='pending'});return sync()}
  if('net' in t.dataset){S.net=!S.net;$('#pop').classList.remove('on');render();if(online())sync();return}
  try{
  if('draft' in t.dataset){if(!online()){S.drafts[S.cur]=S.drafts[S.cur]||'';toast('AI drafting needs signal. Write it yourself and it will be queued.');return openCase(S.cur)}t.disabled=true;t.textContent='Drafting…';S.drafts[S.cur]=(await api.draft(S.cur,'en')).text;openCase(S.cur)}
  if('discard' in t.dataset){delete S.drafts[S.cur];openCase(S.cur)}
  if('save' in t.dataset){const text=$('#dt').value,id=S.cur;delete S.drafts[id];
    if(online()){try{await api.saveFollowup(id,text);toast('Follow-up sent')}catch(_){enqueue({type:'followup',caseId:id,payload:{text}});toast('No signal. Saved to send later.')}}
    else{enqueue({type:'followup',caseId:id,payload:{text}});toast('Offline. Saved to send when signal returns.')}openCase(id)}
  }catch(err){toast('Could not complete that. '+err.message)}
});
document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();$('#gs').focus()}
  if(e.key==='Escape')closeCase();
});
$('#gs').addEventListener('input',e=>{S.q=e.target.value;if(!['dash','cases','follow'].includes(S.v))S.v='dash';render()});
$('#loc').addEventListener('change',e=>{S.loc=e.target.value;render()});
document.addEventListener('submit',async e=>{
  if(e.target.id!=='askf')return;e.preventDefault();const q=$('#askq').value.trim();if(!q)return;
  const s=$('#sum');if(!online()){s.textContent='The assistant needs signal. Try again when you are back online.';return}
  s.textContent='Thinking…';
  try{s.textContent=(await api.ask(q)).answer}catch(err){s.textContent='Could not get an answer. '+err.message}
});
addEventListener('online',()=>{render();sync()});addEventListener('offline',render);
load();
