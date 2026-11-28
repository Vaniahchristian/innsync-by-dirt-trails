const P=["All Platforms","Booking.com","Expedia","Rasaven","Trip.com","Website","Walk-in"];
const C={"Booking.com":["B.","#0a3d91","#1b5be0"],"Expedia":["E","#f2b400","#f2b400"],"Rasaven":["R","#0e8f83","#0e8f83"],"Trip.com":["T","#2577e3","#2577e3"],"Website":["W","#475569","#64748b"],"Walk-in":["FD","#7c4dd8","#7c4dd8"]};
const S={"Booking.com":[6,3,4],"Expedia":[5,2,3],"Rasaven":[5,2,3],"Trip.com":[4,2,2],"Website":[3,2,2],"Walk-in":[0,0,2]};
const M=[["Booking.com", "u", "Need a room ASAP – arriving today", "\"I need a room for tonight. Is it available?\"", "5m ago"], ["Trip.com", "u", "Late arrival tonight", "\"We land after midnight. Can someone check us in?\"", "12m ago"], ["Rasaven", "u", "Payment problem", "\"My payment failed. Please confirm my booking.\"", "18m ago"], ["Booking.com", "c", "Room features question", "\"Do the rooms have a lake view?\"", "25m ago"], ["Expedia", "c", "Check-in and check-out times", "\"What are your check-in and check-out times?\"", "32m ago"], ["Website", "c", "Availability next weekend", "\"Is the Junior Lake Suite available next weekend?\"", "45m ago"]];
const B=[["10:30 AM", "Sarah Williams", "Booking.com", "Classic Room"], ["11:15 AM", "James Brown", "Trip.com", "Classic Suite"], ["02:00 PM", "Emily Carter", "Rasaven", "Junior Lake Suite"], ["03:45 PM", "David Kim", "Expedia", "Classic Room"], ["05:20 PM", "Maria Lopez", "Website", "Classic Lake Suite"]];
let sel=P[0],tab="u";const $=id=>document.getElementById(id);
const lg=n=>`<span class="lg" style="background:${C[n][1]}">${C[n][0]}</span>`;
const ok=n=>sel===P[0]||n===sel;
function draw(){
$("sel").innerHTML=P.map(p=>`<button class="${p===sel?"on":""}" data-p="${p}">${p}</button>`).join("");
$("plats").innerHTML=Object.keys(S).filter(ok).map(n=>`<div class="plat"><div class="pt">${lg(n)}<div><b>${n}</b><small>● Demo data</small></div></div><div class="row">New inquiries<b>${S[n][0]}</b></div><div class="row">Pending bookings<b>${S[n][1]}</b></div><div class="row">Total bookings (today)<b>${S[n][2]}</b></div><button class="view" style="background:${C[n][2]}">View</button></div>`).join("");
const vis=M.filter(m=>ok(m[0]));const cnt=f=>vis.filter(m=>f==="a"||m[1]===f).length;
const tb=$("tabs").children;tb[0].textContent=`Urgent (${cnt("u")})`;tb[1].textContent=`Consultations (${cnt("c")})`;tb[2].textContent=`All (${cnt("a")})`;
$("msgs").innerHTML=vis.filter(m=>tab==="a"||m[1]===tab).slice(0,6).map(m=>`<div class="msg">${lg(m[0])}<div><strong>${m[0]}</strong><span class="tag ${m[1]==="u"?"tu":"tc"}">${m[1]==="u"?"URGENT":"CONSULTATION"}</span><h4>${m[2]}</h4><p>${m[3]}</p></div><time>${m[4]}</time></div>`).join("")||'<p class="cap">No messages for this view.</p>';
$("bk").innerHTML=B.filter(b=>ok(b[2])).slice(0,6).map(b=>`<div class="bg"><time>${b[0]}</time><div><b>${b[1]}</b><small>${b[2]}<br>${b[3]}</small></div><span class="cf">● Confirmed</span></div>`).join("")||'<p class="cap">No bookings for this platform today.</p>';
}
$("sel").onclick=e=>{if(e.target.dataset.p){sel=e.target.dataset.p;draw()}};
$("tabs").onclick=e=>{if(e.target.dataset.f){tab=e.target.dataset.f;[...tb].forEach(b=>b.classList.toggle("on",b===e.target));draw()}};
const d=new Date(),y=d.getFullYear(),mo=d.getMonth();
$("now").textContent=d.toLocaleString("en-GB",{weekday:"short",day:"numeric",month:"short",year:"numeric"})+" · "+d.toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"});
$("cm").textContent=d.toLocaleString("en-GB",{month:"long",year:"numeric"});
let h="Mo Tu We Th Fr Sa Su".split(" ").map(x=>`<span class="h">${x}</span>`).join("");
const f=(new Date(y,mo,1).getDay()+6)%7,n=new Date(y,mo+1,0).getDate();
for(let i=0;i<f;i++)h+="<span></span>";
for(let i=1;i<=n;i++)h+=`<span class="${i===d.getDate()?"t":i%3===0?"d":""}">${i}</span>`;
$("cal").innerHTML=h;draw();


/* ===== Light / dark mode ===== */
let THEME="auto";try{THEME=localStorage.getItem("innsync-theme")||"auto"}catch(e){}
const MQ=matchMedia("(prefers-color-scheme: dark)");
function applyTheme(){const dk=THEME==="dark"||(THEME==="auto"&&MQ.matches);document.documentElement.dataset.theme=dk?"dark":"light";const b=document.getElementById("thm");b.textContent=dk?"☀":"🌙";const l=dk?"Switch to light mode":"Switch to dark mode";b.title=l;b.setAttribute("aria-label",l)}
function setTheme(t){THEME=t;try{localStorage.setItem("innsync-theme",t)}catch(e){}applyTheme();if(cur==="settings")render()}
MQ.addEventListener("change",applyTheme);
document.getElementById("thm").onclick=()=>setTheme(document.documentElement.dataset.theme==="dark"?"light":"dark");
applyTheme();
/* ===== Data layer: Supabase REST when configured, otherwise local demo data ===== */
const SB=Object.assign({url:"",key:""},window.INNSYNC_CONFIG||{}); // set url and key in config.js
let LIVE=!!(SB.url&&SB.key),DATA={bookings:[],messages:[],activity:[],endpoints:[],outbox:[],payments:[],chat:[],syncs:[],chinv:[],engines:[]};
const HD=()=>({apikey:SB.key,Authorization:"Bearer "+SB.key,"Content-Type":"application/json"});
const DB={
 async load(){if(!LIVE){if(!DATA.bookings.length)DATA=demoData();return}
  const g=t=>fetch(`${SB.url}/rest/v1/${t}`,{headers:HD()}).then(r=>{if(!r.ok)throw new Error(t.split("?")[0]+" "+r.status);return r.json()});
  const[b,m,a,ep,ob,rt,pm,tm,sj,ci,eg]=await Promise.all([g("bookings?select=*&order=created_at.desc"),g("messages?select=*&order=received_at.desc"),g("activity?select=*&order=created_at.desc&limit=200"),g("endpoints?select=id,key,name,url,events,active").catch(()=>[]),g("outbox?select=*&order=created_at.desc&limit=100").catch(()=>[]),g("room_units?select=*").catch(()=>[]),g("payments?select=*").catch(()=>[]),g("team_messages?select=*&order=created_at.asc").catch(()=>[]),g("sync_jobs?select=*&order=created_at.desc&limit=60").catch(()=>[]),g("channel_inventory?select=*").catch(()=>[]),g("booking_engines?select=id,name,url,method,created_at").catch(()=>[])]);DATA={bookings:b,messages:m,activity:a,endpoints:ep,outbox:ob,payments:pm,chat:tm,syncs:sj,chinv:ci,engines:eg};if(rt.length)UNITS.splice(0,UNITS.length,...rt.map(u=>({id:u.id,type:u.room_type})))},
 patch(t,id,o){if(LIVE)fetch(`${SB.url}/rest/v1/${t}?id=eq.${encodeURIComponent(id)}`,{method:"PATCH",headers:HD(),body:JSON.stringify(o)}).catch(()=>{})},
 log(platform,type,text){const r={platform,type,text,created_at:new Date().toISOString()};DATA.activity.unshift(Object.assign({id:Date.now()},r));if(LIVE)fetch(`${SB.url}/rest/v1/activity`,{method:"POST",headers:HD(),body:JSON.stringify(r)}).catch(()=>{})}
};
const ago=iso=>{const m=Math.max(1,Math.round((Date.now()-new Date(iso))/6e4));return m<60?m+"m ago":m<1440?Math.round(m/60)+"h ago":Math.round(m/1440)+"d ago"};
const fd=s=>new Date(s+"T00:00:00").toLocaleDateString("en-GB",{day:"2-digit",month:"short"});
const sum=L=>L.reduce((a,b)=>a+Number(b.amount),0);
const UG=n=>"UGX "+Number(n).toLocaleString("en-US");

/* ===== Feed the main dashboard from the data ===== */
function sync(){
 const T0=new Date();T0.setHours(0,0,0,0);const T=T0.getTime(),open=DATA.messages.filter(m=>m.status==="open");
 PL.forEach(p=>{const bp=DATA.bookings.filter(b=>b.platform===p);S[p]=[open.filter(m=>m.platform===p).length,bp.filter(b=>b.status==="Pending").length,bp.filter(b=>new Date(b.created_at)>=T).length]});
 M.length=0;open.slice().sort((a,b)=>new Date(b.received_at)-new Date(a.received_at)).forEach(m=>M.push([m.platform,m.kind,m.subject,'"'+m.body+'"',ago(m.received_at)]));
 B.length=0;DATA.bookings.filter(b=>b.status==="Confirmed"&&b.check_in===dstr(T)).sort((a,b)=>(a.eta||"").localeCompare(b.eta||"")).forEach(b=>B.push([b.eta,b.guest,b.platform,b.room]));
 const kc=document.querySelectorAll(".kp .kc"),n=DATA.bookings.filter(b=>new Date(b.created_at)>=T).length,yd=DATA.bookings.filter(b=>{const t=+new Date(b.created_at);return t>=T-864e5&&t<T}).length;
 kc[0].querySelector("b").textContent=n;kc[0].querySelector("span").textContent=(n>=yd?"▲ ":"▼ ")+Math.abs(n-yd)+" vs. yesterday";
 kc[1].querySelector("b").textContent=open.length;kc[1].querySelector("span").textContent="▲ "+open.filter(m=>m.kind==="u").length+" urgent";
 syncInventory();draw()}

/* ===== Navigation ===== */
const V=$("view"),R={},NV=["dash","bookings","messages","rooms","calendar","guests","cash","chat","integrations","reports","api","settings"];
document.body.insertAdjacentHTML("beforeend",'<div id="toast"></div>');
function toast(s){const t=$("toast");t.textContent=s;t.style.display="block";clearTimeout(toast.k);toast.k=setTimeout(()=>t.style.display="none",3000)}
document.querySelectorAll("aside a").forEach((a,i)=>a.dataset.v=NV[i]);
let cur="dash";
function render(){V.innerHTML=R[cur]()}
function go(v){cur=v;document.querySelectorAll("aside a").forEach(a=>a.classList.toggle("on",a.dataset.v===v));const D=v==="dash";document.querySelector(".grid").style.display=D?"":"none";$("sel").style.display=D?"":"none";V.style.display=D?"none":"block";if(!D)render();scrollTo(0,0)}
document.querySelector("aside").onclick=e=>{const a=e.target.closest("a");if(a)go(a.dataset.v)};
document.querySelector(".grid").onclick=e=>{const b=e.target.closest("button.view,button.all,.hd a,.rm");if(!b)return;const t=b.textContent;
 if(b.classList.contains("view")){af=b.closest(".plat").querySelector(".pt b").textContent;go("integrations")}else go(b.classList.contains("all")?"messages":b.classList.contains("rm")?"rooms":/calendar/i.test(t)?"calendar":"bookings")};

/* ===== Views ===== */
const STS=["All","Pending","Confirmed","Checked In","Checked Out","Cancelled"];
const stc=s=>({Confirmed:"sC",Pending:"sP",Cancelled:"sX"}[s]||"sI");
const pSel=(a,v)=>`<select data-a="${a}">${["All",...PL].map(x=>`<option ${x===v?"selected":""}>${x}</option>`).join("")}</select>`;
const GR=["linear-gradient(135deg,#8a6f55,#d7c4a3)","linear-gradient(135deg,#6b5a4a,#caa97b)","linear-gradient(135deg,#3f5a6b,#9fb7c2)","linear-gradient(135deg,#7a5a3f,#e0c9a0)"];
const FT={"Booking.com":"Reservations, availability and rates, guest messages where the API allows","Expedia":"Reservations, rates, availability, modifications and cancellations","Rasaven":"Bookings and inventory through Rasaven's API or channel-manager access (access to be confirmed with Rasaven)","Trip.com":"Bookings and inventory through Trip.com's approved connectivity partner or API","Website":"Direct bookings from your own website through the InnSync widget or any booking engine that can send webhooks","Walk-in":"Created at the front desk; uses the same availability check as every other channel"};
const EV={"booking.created":"var(--green)","booking.confirmed":"var(--green)","booking.updated":"var(--blue)","booking.rejected":"var(--red)","payment.received":"var(--green)","booking.cancelled":"var(--red)","message.received":"var(--amber)","message.reply":"var(--blue)","sync.success":"var(--blue)","sync.failed":"var(--red)","rate.updated":"var(--blue)","availability.updated":"var(--blue)"};
const IN={};PL.forEach(p=>IN[p]=true);
let bf="All",bpf="All",bs=null,mf="All",mpf="All",ms=null,cd=d.getDate(),gq="",rr=7,af="All";
const byC=(a,b)=>new Date(b.created_at)-new Date(a.created_at),byR=(a,b)=>new Date(b.received_at)-new Date(a.received_at);

R.bookings=()=>{const L=DATA.bookings.filter(b=>(bf==="All"||b.status===bf)&&(bpf==="All"||b.platform===bpf)).sort(byC),s=DATA.bookings.find(b=>b.id===bs);
return `<h2 class="big">Reservations</h2><div class="act" style="margin-bottom:8px"><button class="btn" data-a="gorooms">+ Walk-in booking</button></div><div class="chips">${STS.map(f=>`<button data-a="bf" data-v="${f}" class="${f===bf?"on":""}">${f}</button>`).join("")}${pSel("bp",bpf)}</div><p class="cap">Showing ${L.length} of ${DATA.bookings.length} reservations</p><div class="two"><div class="card scr"><table class="t"><tr><th>Ref</th><th>Guest</th><th>Source</th><th>Room</th><th>Unit</th><th>Stay</th><th>Status</th></tr>${L.map(b=>`<tr data-a="bs" data-v="${b.id}" class="${b.id===bs?"on":""}"><td>${b.id}</td><td>${b.guest}</td><td>${b.platform}</td><td>${b.room}</td><td>${b.room_unit||"—"}</td><td>${fd(b.check_in)} – ${fd(b.check_out)}</td><td><span class="st ${stc(b.status)}">${b.status}</span></td></tr>`).join("")||'<tr><td class="cap">No reservations in this filter.</td></tr>'}</table></div><div class="card">${s?`<h2>${s.id} · ${s.guest}</h2><div class="row">Source<b>${s.platform}</b></div><div class="row">Room<b>${s.room}</b></div><div class="row">Room unit<b>${s.room_unit||"—"}</b></div><div class="row">Stay<b>${fd(s.check_in)} – ${fd(s.check_out)}</b></div><div class="row">Guests<b>${s.guests}</b></div><div class="row">Gross booking value<b>${UG(s.amount)}</b></div><div class="row">Payment<b>${s.payment}</b></div><p class="cap">Booking value is not money received.</p><div class="act">${["Confirmed","Checked In","Checked Out","Cancelled"].filter(x=>x!==s.status).map(x=>`<button class="btn ${x==="Cancelled"?"r":""}" data-a="bst" data-v="${x}">${x==="Confirmed"?"Confirm":x==="Cancelled"?"Cancel":x}</button>`).join("")}</div>`:'<p class="cap">Select a reservation to see details and actions.</p>'}</div></div>`};

R.messages=()=>{const L=DATA.messages.filter(m=>(mpf==="All"||m.platform===mpf)&&(mf==="All"||(mf==="Resolved"?m.status==="resolved":m.status==="open"&&(mf==="Urgent"?m.kind==="u":m.kind==="c")))).sort(byR),m=DATA.messages.find(x=>x.id===ms)||L[0];
return `<h2 class="big">Messages &amp; Inquiries</h2><div class="chips">${["All","Urgent","Consultations","Resolved"].map(f=>`<button data-a="mf" data-v="${f}" class="${f===mf?"on":""}">${f}</button>`).join("")}${pSel("mp",mpf)}</div><div class="two"><div class="card scr">${L.map(x=>`<div class="msg" data-a="ms" data-v="${x.id}" style="cursor:pointer;${m&&x.id===m.id?"background:var(--sel)":""}">${lg(x.platform)}<div><strong>${x.platform}</strong><span class="tag ${x.kind==="u"?"tu":"tc"}">${x.kind==="u"?"URGENT":"CONSULTATION"}</span>${x.status==="resolved"?'<span class="tag sC">RESOLVED</span>':""}<h4>${x.subject}</h4><p>${x.assignee}</p></div><time>${ago(x.received_at)}</time></div>`).join("")||'<p class="cap">No messages.</p>'}</div><div class="card">${m?`<h2>${m.platform} · ${m.subject}</h2><p class="cap">Related booking: ${m.booking_id||"—"}</p>${m.thread.map(t=>`<p class="bub ${t[0]}">${t[1]}</p>`).join("")}<textarea id="rp" rows="3" style="width:100%" placeholder="Write a reply…"></textarea><div class="act" style="margin-top:8px"><button class="btn g" data-a="sug">✦ AI suggest</button><button class="btn" data-a="snd">Send</button><button class="btn g" data-a="res">${m.status==="resolved"?"Reopen":"Mark resolved"}</button><select data-a="asg">${["Unassigned","Front Desk","Manager"].map(o=>`<option ${o===m.assignee?"selected":""}>${o}</option>`).join("")}</select></div><p class="cap" style="margin-top:8px">Prototype: replies are saved to the database but not sent to any OTA. Real AI suggestions would never state availability or prices without a live check.</p>`:'<p class="cap">Select a message.</p>'}</div></div>`};

R.rooms=()=>viewRooms();

R.calendar=()=>{const nd=new Date(y,mo+1,0).getDate(),f0=(new Date(y,mo,1).getDay()+6)%7,A=DATA.bookings.filter(b=>b.status!=="Cancelled"),ds=i=>dstr(new Date(y,mo,i));let g="Mo Tu We Th Fr Sa Su".split(" ").map(x=>`<span class="hh">${x}</span>`).join("");
for(let i=0;i<f0;i++)g+='<span class="hh"></span>';
for(let i=1;i<=nd;i++){const c=A.filter(b=>b.check_in===ds(i)).length;g+=`<span data-a="cd" data-v="${i}" class="${i===cd?"t":""}">${i}<small>${c?c+" in":""}</small></span>`}
const D=ds(cd),ar=A.filter(b=>b.check_in===D),dp=A.filter(b=>b.check_out===D),oc=A.filter(b=>b.check_in<=D&&b.check_out>D).length;
return `<h2 class="big">Booking calendar · ${d.toLocaleString("en-GB",{month:"long",year:"numeric"})}</h2><div class="two"><div class="card"><div class="bigcal">${g}</div></div><div class="card"><h2>${cd} ${d.toLocaleString("en-GB",{month:"long"})}</h2><div class="row">Arrivals<b>${ar.length}</b></div><div class="row">Departures<b>${dp.length}</b></div><div class="row">Stays in progress<b>${oc}</b></div><div class="scr" style="max-height:260px;margin-top:8px">${ar.map(b=>`<div class="bg"><time>${b.eta||""}</time><div><b>${b.guest}</b><small>${b.platform} · ${b.room}</small></div><span class="st ${stc(b.status)}">${b.status}</span></div>`).join("")||'<p class="cap">No arrivals.</p>'}</div></div></div>`};

R.guests=()=>{const L=[...new Set(DATA.bookings.map(b=>b.guest))].filter(g=>g.toLowerCase().includes(gq.toLowerCase())).sort();
return `<h2 class="big">Guests</h2><input id="gq" data-a="gq" placeholder="Search guests…" value="${gq}" style="margin-bottom:10px;width:260px"><div class="card scr"><table class="t"><tr><th>Guest</th><th>Latest booking</th><th>Source</th><th>Stays</th></tr>${L.map(g=>{const b=DATA.bookings.filter(x=>x.guest===g).sort(byC);return `<tr><td>${g}</td><td>${b[0].id} · ${b[0].room}</td><td>${b[0].platform}</td><td>${b.length}</td></tr>`}).join("")||'<tr><td class="cap">No guests found.</td></tr>'}</table></div>`};

R.integrations=()=>viewIntegrations();

R.reports=()=>{const lim=Date.now()-rr*864e5,L=DATA.bookings.filter(b=>new Date(b.created_at)>=lim),A=L.filter(b=>b.status!=="Cancelled"),by={};PL.forEach(p=>by[p]=L.filter(b=>b.platform===p).length);const mx=Math.max(1,...Object.values(by)),gross=sum(A),paid=sum(A.filter(b=>b.payment==="Paid"));
return `<h2 class="big">Reports</h2><div class="chips">${[7,30].map(k=>`<button data-a="rr" data-v="${k}" class="${k===rr?"on":""}">Last ${k} days</button>`).join("")}</div><div class="two"><div class="card"><h2>Reservations by source</h2>${PL.map(n=>`<div class="row" style="align-items:center;gap:8px;margin:7px 0"><span style="width:105px">${n}</span><div style="flex:1"><div class="hbar" style="width:${by[n]/mx*100}%;background:${C[n][2]}"></div></div><b>${by[n]}</b></div>`).join("")}</div><div class="card"><h2>Key metrics</h2><div class="row">Reservations received<b>${L.length}</b></div><div class="row">Cancellation rate<b>${L.length?Math.round(L.filter(b=>b.status==="Cancelled").length/L.length*100):0}%</b></div><div class="row">Gross booking value<b>${UG(gross)}</b></div><div class="row">Marked as paid<b>${UG(paid)}</b></div><div class="row">Not yet paid<b>${UG(gross-paid)}</b></div><div class="row">Open urgent messages<b>${DATA.messages.filter(m=>m.kind==="u"&&m.status==="open").length}</b></div><p class="cap">Booking value is not revenue received. Actual revenue needs real payment and payout data.</p></div></div>`};

const ST={auto:false,mfa:true,alerts:true};
R.settings=()=>`<h2 class="big">Settings</h2><div class="two"><div class="card"><h2>Hotel profile</h2><p class="cap">Demo values</p><div class="act" style="flex-direction:column;align-items:stretch"><input value="Demo Hotel" aria-label="Hotel name"><input value="Check-in 14:00" aria-label="Check-in"><input value="Check-out 11:00" aria-label="Check-out"></div></div><div class="card"><h2>Preferences</h2><div class="tg">Role (demo)<select data-a="role">${["Manager","Finance","Front Desk"].map(r=>`<option ${r===ROLE?"selected":""}>${r}</option>`).join("")}</select></div><div class="tg">Data source<b>${LIVE?"Supabase":"Demo (local)"}</b></div>${[["auto","Automatic AI replies"],["mfa","Multi-factor authentication"],["alerts","Account security alerts"]].map(([k,l])=>`<label class="tg">${l}<input type="checkbox" data-a="tg" data-v="${k}" ${ST[k]?"checked":""}></label>`).join("")}<div class="tg">Theme<select data-a="th">${["Auto","Light","Dark"].map(o=>`<option ${o.toLowerCase()===THEME?"selected":""}>${o}</option>`).join("")}</select></div></div></div>`;

/* ===== Integration layer: outbound webhooks (outbox), inbound events, connector contract ===== */
let ox=0,ns=null,sx=null;const seen=new Set();
const EVT=["booking.created","booking.status_changed","availability.changed","message.received","message.replied","payment.received"];
const rid=()=>Math.random().toString(36).slice(2,10);
const esc=s=>String(s==null?"":s).replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]));
function demoData(){const g=genSeed(new Date());g.outbox=[];g.endpoints=[
 {id:"ep1",key:"pms",name:"Hotel PMS (demo)",url:"https://pms.example.com/hooks/innsync",events:[...EVT],active:true},
 {id:"ep2",key:"accounts",name:"Accounting (demo)",url:"https://accounts.example.com/webhooks/bookings",events:["booking.created","booking.status_changed","payment.received"],active:true,flaky:true},
 {id:"ep3",key:"housekeeping",name:"Housekeeping app (demo)",url:"https://hk.example.com/innsync",events:["booking.status_changed","availability.changed"],active:true}];return g}
DB.post=(t,row)=>LIVE?fetch(`${SB.url}/rest/v1/${t}`,{method:"POST",headers:HD(),body:JSON.stringify(row)}).catch(()=>{}):0;
DB.del=(t,id)=>LIVE?fetch(`${SB.url}/rest/v1/${t}?id=eq.${encodeURIComponent(id)}`,{method:"DELETE",headers:HD()}).catch(()=>{}):0;
function emit(type,data,only){
 const env={id:"evt_"+rid(),type,created:new Date().toISOString(),hotel:"demo-hotel",source:(data&&data.origin)||"innsync",data};
 if(LIVE)return env; /* live mode: Postgres triggers write the outbox rows */
 DATA.endpoints.filter(e=>only?e.id===only:e.active&&e.events.includes(type)&&e.key!==(data&&data.origin)).forEach(e=>{
  const o={id:"ox_"+(++ox),endpoint_id:e.id,event_type:type,payload:env,status:"pending",attempts:0,last_error:null,created_at:env.created};
  DATA.outbox.unshift(o);DATA.outbox.length=Math.min(DATA.outbox.length,100);setTimeout(()=>attempt(o,e),900)});
 if(cur==="api")render();return env}
function attempt(o,e){o.attempts++;
 if(e.flaky&&o.attempts===1){o.status="retrying";o.last_error="503 Service Unavailable";setTimeout(()=>attempt(o,e),3500)}
 else{o.status="delivered";o.last_error=null;o.delivered_at=new Date().toISOString()}
 if(cur==="api"&&!/INPUT|TEXTAREA/.test(document.activeElement.tagName))render()}
function inbound(env){
 if(seen.has(env.id))return"duplicate";seen.add(env.id);const d0=env.data,src=env.source||"external";
 if(env.type==="booking.upsert"){const b=DATA.bookings.find(x=>x.id===d0.id);
  if(b){const fr=b.status;
   if(fr==="Cancelled"&&d0.status&&d0.status!=="Cancelled"){const u=freeUnit(b.room,b.check_in,b.check_out,b.id);if(!u){DB.log(b.platform,"booking.rejected",`${src}: could not reinstate ${b.id}, no room free`);return"rejected"}b.room_unit=u.id}
   Object.assign(b,d0);DB.log(b.platform,"booking.updated",`${src}: booking ${b.id} updated${d0.status?" ("+d0.status+")":""}`);
   if(d0.status&&d0.status!==fr){emit("booking.status_changed",{booking_id:b.id,platform:b.platform,from:fr,to:d0.status,origin:src});if(d0.status==="Cancelled"||fr==="Cancelled")afterInventory(b,d0.status==="Cancelled"?"cancelled":"reinstated")}}
  else{createBooking(Object.assign({platform:"Website",guests:1},d0)).then(()=>{if(cur!=="dash")render()});return"queued"}}
 else if(env.type==="message.received"){DATA.messages.unshift(Object.assign({id:"IN-"+rid(),booking_id:null,kind:"c",status:"open",assignee:"Unassigned",thread:[["g",d0.body||""]],received_at:new Date().toISOString()},d0));
  DB.log(d0.platform||"All channels","message.received",`${src}: new message "${d0.subject||""}"`);emit("message.received",{message_id:"IN",platform:d0.platform,subject:d0.subject,origin:src})}
 else return"unsupported";
 sync();if(cur!=="dash")render();return"applied"}
window.InnSync={version:"0.3",emit,inbound};

const stO=s=>({delivered:"sC",pending:"sP",retrying:"sP",failed:"sX"}[s]||"sI");
R.api=()=>{const eps=DATA.endpoints,ob=DATA.outbox.slice(0,25),so=DATA.outbox.find(o=>o.id===sx);
return `<h2 class="big">API &amp; Webhooks</h2><p class="cap">${LIVE?"Changes are fanned out by database triggers and delivered by the dispatch-outbox function.":"Demo: deliveries are simulated and nothing leaves this page."} Any system that can receive an HTTPS POST can be connected, and any system that can send one can change InnSync.</p>
<div class="card"><h2 style="margin-bottom:8px">Connected systems</h2><div style="overflow-x:auto"><table class="t"><tr><th>System</th><th>URL</th><th>Events</th><th></th></tr>${eps.map(e=>`<tr><td><b>${esc(e.name)}</b><br><span class="st ${e.active?"sC":"sP"}">${e.active?"Active":"Paused"}</span></td><td>${esc(e.url)}</td><td>${e.events.length} of ${EVT.length}</td><td><div class="act"><button class="btn g" data-a="ept" data-v="${e.id}">Send test</button><button class="btn g" data-a="epp" data-v="${e.id}">${e.active?"Pause":"Resume"}</button><button class="btn r" data-a="epd" data-v="${e.id}">Remove</button></div></td></tr>`).join("")||'<tr><td class="cap">No systems connected yet.</td></tr>'}</table></div>
<h2 style="margin:14px 0 6px;font-size:13px">Add a system</h2><div class="act"><input id="en" placeholder="Name, e.g. Hotel PMS"><input id="eu" placeholder="https://example.com/webhook" style="min-width:240px"></div><div class="chips" style="margin-top:8px">${EVT.map(x=>`<label class="cap"><input type="checkbox" class="evc" value="${x}" checked> ${x}</label>`).join(" ")}</div><button class="btn" data-a="epa">Create endpoint</button>${ns?`<p class="cap" style="margin-top:8px">Signing secret (shown once): <code>${ns}</code></p>`:""}</div>
<div class="two" style="margin-top:12px"><div class="card"><h2 style="margin-bottom:8px">Delivery log</h2><div class="scr" style="max-height:300px"><table class="t"><tr><th>Event</th><th>System</th><th>Status</th><th>Tries</th></tr>${ob.map(o=>`<tr data-a="ox" data-v="${o.id}" class="${o.id===sx?"on":""}"><td>${o.event_type}</td><td>${esc((eps.find(e=>e.id===o.endpoint_id)||{}).name||"—")}</td><td><span class="st ${stO(o.status)}">${o.status}</span></td><td>${o.attempts}</td></tr>`).join("")||'<tr><td class="cap">No deliveries yet. Confirm a booking or change room availability.</td></tr>'}</table></div>${so?`<p class="cap" style="margin-top:8px">Payload sent${so.last_error?" · last error: "+esc(so.last_error):""}</p><pre class="code">${esc(JSON.stringify(so.payload,null,2))}</pre>`:'<p class="cap" style="margin-top:8px">Select a delivery to see the exact payload.</p>'}</div>
<div class="card"><h2 style="margin-bottom:8px">Inbound events</h2><p class="cap">Other systems change InnSync by sending signed events. Try two, then watch the delivery log and activity feed:</p><div class="act"><button class="btn g" data-a="sim1">PMS: guest checked in</button><button class="btn g" data-a="sim2">Rasaven: new booking</button></div><pre class="code" style="margin-top:8px">POST /functions/v1/inbound-webhook
X-InnSync-Signature: t=1731500000,v1=…
{"id":"in_123","type":"booking.upsert","source":"pms",
 "data":{"id":"BDC-2001","status":"Checked In"}}</pre><p class="cap">Event ids are idempotent, so retries are safe. The source system is not notified of its own change.</p></div></div>
<div class="two" style="margin-top:12px"><div class="card"><h2 style="margin-bottom:8px">Event catalog</h2><table class="t"><tr><th>Direction</th><th>Event</th></tr><tr><td>InnSync → your systems</td><td>booking.created, booking.status_changed, availability.changed, message.received, message.replied, payment.received</td></tr><tr><td>Your systems → InnSync</td><td>booking.upsert (new, changed or cancelled bookings), message.received</td></tr></table></div>
<div class="card"><h2 style="margin-bottom:8px">Connector contract</h2><pre class="code">connector = {
  id, name,
  pull(since)  // read reservations and messages from the platform
  push(change) // send availability, rates or booking changes out
  verify()     // test the connection and report status
}</pre><p class="cap">Adding a platform means adding one connector. The rest of InnSync stays unchanged. OTAs still require their own approved API access.</p></div></div>`};

/* ===== Roles, team chat and cash flow (Manager and Finance) ===== */
const CH=[["mgr","Manager ↔ Finance",["Manager","Finance"]],["ops","Daily operations",["Manager","Finance","Front Desk"]]];
const WHO={Manager:"Daniel Okello",Finance:"Ruth Nakato","Front Desk":"Esther Mbabazi"};
let ROLE="Manager",chs="mgr",cfm=0,cff="All",rep=false;const lastRead={};
const chv=()=>CH.filter(c=>c[2].includes(ROLE));
const unread=c=>DATA.chat.filter(m=>m.channel===c&&m.role!==ROLE&&+new Date(m.created_at)>(lastRead[c]||0)).length;
function navBadge(){const a=document.querySelector('aside a[data-v="chat"]');if(!a)return;const n=chv().reduce((s,c)=>s+(cur==="chat"&&c[0]===chs?0:unread(c[0])),0);a.innerHTML='<i>✎</i>Team Chat'+(n?`<span class="bdg">${n}</span>`:"")}
function setRole(r){ROLE=r;if(!chv().find(c=>c[0]===chs))chs=chv()[0][0];navBadge();render()}
function postMsg(ch,sender,role,text){const m={id:"CM-"+rid(),channel:ch,sender,role,text,created_at:new Date().toISOString()};DATA.chat.push(m);DB.post("team_messages",m);return m}
const refs=t=>t.replace(/\b(?:BDC|TRI|ABB|EXP|HCM|GHA)-\d{4}\b/g,'<a class="ref" data-a="cref" data-v="$&">$&</a>');
function doSend(){const i=$("cmsg"),x=i&&i.value.trim();if(!x)return;postMsg(chs,WHO[ROLE],ROLE,x);render();$("cmsg").focus();
 if(!LIVE&&chs==="mgr"){const o=ROLE==="Manager"?"Finance":"Manager",L=ROLE==="Manager"?["Thanks, I will reconcile that today.","Noted. I will check the payout and update you.","Received. I will include it in the monthly report."]:["Approved, please go ahead.","Thanks Ruth. Let's go through it at the 3pm check-in.","Good catch. Please follow up with the platform."];
  setTimeout(()=>{postMsg("mgr",WHO[o],o,L[Math.floor(Math.random()*L.length)]);if(cur==="chat"&&chs==="mgr"&&ROLE!==o){render()}navBadge()},2500)}}

R.chat=()=>{const vc=chv();if(!vc.find(c=>c[0]===chs))chs=vc[0][0];lastRead[chs]=Date.now();
 const L=DATA.chat.filter(m=>m.channel===chs).sort((a,b)=>new Date(a.created_at)-new Date(b.created_at)),cn=(CH.find(c=>c[0]===chs)||[])[1];
 setTimeout(()=>{navBadge();const l=$("chlog");if(l)l.scrollTop=l.scrollHeight},0);
 return `<h2 class="big">Team chat</h2><div class="act" style="margin-bottom:10px"><span class="cap" style="margin:0">Chatting as</span><select data-a="role">${["Manager","Finance","Front Desk"].map(r=>`<option ${r===ROLE?"selected":""}>${r}</option>`).join("")}</select><span class="cap" style="margin:0">${WHO[ROLE]} · demo roles; in production this follows the signed-in user${LIVE?"":" · teammate replies are simulated"}</span></div><div class="two" style="grid-template-columns:.55fr 1.45fr"><div class="card">${vc.map(c=>{const u=unread(c[0]);return `<div class="rm" data-a="ch" data-v="${c[0]}" style="cursor:pointer;${c[0]===chs?"background:var(--sel);border-radius:8px;padding-left:8px":""}"><b>${c[1]}</b>${u&&c[0]!==chs?`<span class="bdg" style="margin:0">${u}</span>`:""}</div>`}).join("")}<p class="cap" style="margin-top:8px">Messages stay inside InnSync. Type a booking reference such as BDC-2003 to link it.</p></div><div class="card"><h2>${cn}</h2><div class="chat" id="chlog">${L.map(m=>`<div class="cm ${m.role===ROLE?"me":""}"><small>${esc(m.sender)} · ${esc(m.role)} · ${ago(m.created_at)}</small><p>${refs(esc(m.text))}</p></div>`).join("")||'<p class="cap">No messages yet.</p>'}</div><div class="act" style="margin-top:8px"><input id="cmsg" placeholder="Write a message…" style="flex:1;min-width:160px"><button class="btn" data-a="csend">Send</button></div></div></div>`};

/* ---- cash flow ---- */
function cfData(){const s=+new Date(y,mo-cfm,1),e=+new Date(y,mo-cfm+1,1),P0=DATA.payments,inR=p=>{const t=+new Date(p.paid_at);return t>=s&&t<e},
 rc=P0.filter(p=>p.status==="received"&&inR(p)),rf=P0.filter(p=>p.status==="refunded"&&inR(p)),pn=P0.filter(p=>p.status==="pending");
 return{s,e,rc,rf,pn,inflow:sum(rc),ref:sum(rf),pend:sum(pn)}}
const grp=(L,k)=>{const o={};L.forEach(p=>o[p[k]]=(o[p[k]]||0)+Number(p.amount));return Object.entries(o).sort((a,b)=>b[1]-a[1])};
const mName=s=>new Date(s).toLocaleString("en-GB",{month:"long",year:"numeric"});
function csv(){const c=cfData(),q=v=>'"'+String(v).replace(/"/g,'""')+'"',rows=[["InnSync monthly cash report",mName(c.s)],["Cash received (UGX)",c.inflow],["Refunds (UGX)",c.ref],["Net inflow (UGX)",c.inflow-c.ref],["Expected, not yet received (UGX)",c.pend],[],["Date","Payment","Booking","Platform","Method","Status","Amount (UGX)"]];
 [...c.rc,...c.rf].sort((a,b)=>new Date(a.paid_at)-new Date(b.paid_at)).forEach(p=>rows.push([dstr(p.paid_at),p.id,p.booking_id,p.platform,p.method,p.status,p.amount]));
 return rows.map(r=>r.map(q).join(",")).join("\n")}
const hb=(L,mx,col)=>L.map(([n,v])=>`<div class="row" style="align-items:center;gap:8px;margin:6px 0"><span style="width:110px">${n}</span><div style="flex:1"><div class="hbar" style="width:${v/mx*100}%;background:${col(n)}"></div></div><b>${UG(v)}</b></div>`).join("")||'<p class="cap">No payments in this month.</p>';
R.cash=()=>{
 if(ROLE==="Front Desk")return `<h2 class="big">Cash flow</h2><div class="card"><p>Cash flow is limited to the Manager and Finance roles.</p><p class="cap">In production this is enforced by database rules, not only by hiding the screen. Switch role in Settings or Team chat to preview.</p></div>`;
 const c=cfData(),days=new Date(y,mo-cfm+1,0).getDate(),dly=Array(days).fill(0);c.rc.forEach(p=>dly[new Date(p.paid_at).getDate()-1]+=Number(p.amount));
 const mx=Math.max(1,...dly),mt=grp(c.rc,"method"),pt=grp(c.rc,"platform"),mm=Math.max(1,...mt.map(x=>x[1])),mp=Math.max(1,...pt.map(x=>x[1])),
 all=[...c.rc,...c.rf,...c.pn].filter(p=>cff==="All"||p.status===cff.toLowerCase()).sort((a,b)=>new Date(b.paid_at||b.due_at)-new Date(a.paid_at||a.due_at)).slice(0,25),
 kp=(l,v,cl)=>`<div class="card"><small class="cap">${l}</small><div style="font-size:19px;font-weight:800;color:${cl||"var(--ink)"}">${UG(v)}</div></div>`,ms=mName(c.s);
 return `<h2 class="big">Cash flow · ${ms}</h2><div class="chips"><button data-a="cfm" data-v="0" class="${cfm===0?"on":""}">This month</button><button data-a="cfm" data-v="1" class="${cfm===1?"on":""}">Last month</button></div>
<div class="kg">${kp("Cash received",c.inflow,"var(--green)")}${kp("Refunds",c.ref,"var(--red)")}${kp("Net inflow",c.inflow-c.ref)}${kp("Expected, not yet received",c.pend,"var(--amber)")}</div>
<div class="two"><div class="card"><h2>Daily cash received</h2><div class="bars">${dly.map((v,i)=>`<i title="${i+1}: ${UG(v)}" style="height:${v/mx*100}%"></i>`).join("")}</div><div class="row"><span>1</span><span>${days}</span></div></div>
<div class="card"><h2>By payment method</h2>${hb(mt,mm,()=>"var(--blue)")}<h2 style="margin-top:10px">By platform</h2>${hb(pt,mp,n=>C[n][2])}</div></div>
<div class="card" style="margin-top:12px"><h2 style="margin-bottom:8px">Transactions</h2><div class="chips">${["All","Received","Pending","Refunded"].map(f=>`<button data-a="cff" data-v="${f}" class="${f===cff?"on":""}">${f}</button>`).join("")}</div><div class="scr" style="max-height:340px"><table class="t"><tr><th>Date</th><th>Payment</th><th>Booking</th><th>Platform</th><th>Method</th><th>Amount</th><th>Status</th><th></th></tr>${all.map(p=>`<tr><td>${fd(dstr(p.paid_at||p.due_at))}</td><td>${p.id}</td><td><a class="ref" data-a="cref" data-v="${p.booking_id}">${p.booking_id}</a></td><td>${p.platform}</td><td>${p.method}</td><td>${UG(p.amount)}</td><td><span class="st ${p.status==="received"?"sC":p.status==="pending"?"sP":"sX"}">${p.status==="pending"?"expected":p.status}</span></td><td>${p.status==="pending"?(ROLE==="Finance"?`<button class="btn g" data-a="pr" data-v="${p.id}">Mark received</button>`:'<span class="cap">Finance confirms</span>'):""}</td></tr>`).join("")||'<tr><td class="cap">No transactions.</td></tr>'}</table></div></div>
<div class="card" style="margin-top:12px"><h2 style="margin-bottom:8px">Monthly report</h2><div class="act"><button class="btn" data-a="rep">Generate report for ${ms}</button></div>${rep?`<div class="row" style="margin-top:10px">Cash received<b>${UG(c.inflow)}</b></div><div class="row">Refunds<b>${UG(c.ref)}</b></div><div class="row">Net inflow<b>${UG(c.inflow-c.ref)}</b></div><div class="row">Expected, not yet received<b>${UG(c.pend)}</b></div><div class="row">Payments received<b>${c.rc.length}</b></div><textarea readonly rows="7" style="width:100%;margin-top:8px;font:11px ui-monospace,Menlo,monospace">${esc(csv())}</textarea><div class="act" style="margin-top:8px"><button class="btn g" data-a="dl">Download CSV</button><button class="btn g" data-a="rpc">Post summary to Manager ↔ Finance chat</button></div><p class="cap" style="margin-top:6px">Downloads can be blocked in the online preview; copy the text above if nothing saves. Received money is counted only when marked received. Booking value is not cash.</p>`:""}</div>`};

/* ===== Events ===== */
V.onclick=e=>{if(/^(SELECT|INPUT|TEXTAREA)$/.test(e.target.tagName))return;const t=e.target.closest("[data-a]");if(!t)return;const a=t.dataset.a,v=t.dataset.v,
 B0=()=>DATA.bookings.find(b=>b.id===bs),M0=()=>DATA.messages.find(x=>x.id===ms)||DATA.messages.filter(m=>(mpf==="All"||m.platform===mpf)).sort(byR)[0];
 if(a==="bf")bf=v;else if(a==="bs")bs=v;
 else if(a==="bst"){const b=B0(),fr=b.status;if(fr==="Cancelled"&&v!=="Cancelled"){const fu=freeUnit(b.room,b.check_in,b.check_out,b.id);if(!fu){toast("Cannot reinstate: no "+b.room+" is free for those dates. Double booking prevented.");return}b.room_unit=fu.id}b.status=v;if(v==="Cancelled"||fr==="Cancelled")afterInventory(b,v==="Cancelled"?"cancelled":"reinstated");emit("booking.status_changed",{booking_id:b.id,platform:b.platform,from:fr,to:v});DB.patch("bookings",b.id,fr==="Cancelled"&&v!=="Cancelled"?{status:v,room_unit:b.room_unit}:{status:v});DB.log(b.platform,"booking.updated",`Staff set ${b.id} to ${v} (recorded here, not sent to ${b.platform})`);toast("Saved. Subscribed systems were notified; no OTA is connected, so nothing was sent to it.")}
 else if(a==="mf")mf=v;
 else if(a==="ms")ms=v;
 else if(a==="sug"){$("rp").value=M0().kind==="u"?"Thank you for contacting us. We are checking our live availability and will confirm shortly.":"Thank you for your question. I will share the details from our approved hotel information shortly.";return}
 else if(a==="snd"){const x=$("rp").value.trim(),m=M0();if(!x)return;m.thread.push(["h",x]);emit("message.replied",{message_id:m.id,platform:m.platform,booking_id:m.booking_id,text:x});DB.patch("messages",m.id,{thread:m.thread});DB.log(m.platform,"message.reply","Staff reply saved for “"+m.subject+"” (not sent to the OTA)");toast("Reply saved – not sent to any OTA.")}
 else if(a==="res"){const m=M0();m.status=m.status==="resolved"?"open":"resolved";DB.patch("messages",m.id,{status:m.status});sync()}
 else if(INV_ACTIONS.has(a)){if(invAction(a,v)===false)return}
 else if(a==="cd")cd=+v;
 else if(a==="cc"){IN[v]=true;DB.log(v,"sync.success","Account connected (simulated)")}
 else if(a==="ct"){DB.log(v,"sync.success","Connection test passed (simulated)");toast("Simulated test passed for "+v)}
 else if(a==="dc"){IN[v]=false;DB.log(v,"sync.failed","Account disconnected (simulated)")}
 else if(a==="af")af=v;
 else if(a==="va"){af=v;render();$("feed").scrollIntoView({behavior:"smooth"});return}
 else if(a==="rr")rr=+v;
 else if(a==="ept"){const e=DATA.endpoints.find(x=>x.id===v);if(LIVE)DB.post("outbox",{endpoint_id:v,event_type:"test.ping",payload:{id:"evt_"+rid(),type:"test.ping",created:new Date().toISOString(),data:{message:"Hello from InnSync"}},idempotency_key:"test:"+rid(),status:"pending"});else emit("test.ping",{message:"Hello from InnSync"},v);toast("Test event queued for "+e.name)}
 else if(a==="epp"){const e=DATA.endpoints.find(x=>x.id===v);e.active=!e.active;DB.patch("endpoints",v,{active:e.active})}
 else if(a==="epd"){DATA.endpoints=DATA.endpoints.filter(x=>x.id!==v);DB.del("endpoints",v)}
 else if(a==="epa"){const nm=$("en").value.trim(),u=$("eu").value.trim(),ev=[...document.querySelectorAll(".evc:checked")].map(x=>x.value);
  if(!nm||!/^https:\/\//.test(u)||!ev.length){toast("Enter a name, an https:// URL and at least one event.");return}
  const sec="whsec_"+[...crypto.getRandomValues(new Uint8Array(24))].map(x=>x.toString(16).padStart(2,"0")).join(""),ep={id:LIVE?crypto.randomUUID():"ep_"+rid(),key:nm.toLowerCase().replace(/[^a-z0-9]+/g,"-"),name:nm,url:u,events:ev,active:true};
  DATA.endpoints.push(ep);DB.post("endpoints",Object.assign({secret:sec},ep));ns=sec}
 else if(a==="ox")sx=v;
 else if(a==="cfm"){cfm=+v;rep=false}
 else if(a==="cff")cff=v;
 else if(a==="rep")rep=true;
 else if(a==="dl"){try{const k=document.createElement("a");k.href=URL.createObjectURL(new Blob([csv()],{type:"text/csv"}));k.download="innsync-cash-report-"+dstr(cfData().s).slice(0,7)+".csv";document.body.appendChild(k);k.click();k.remove();toast("If nothing downloaded, copy the report text instead.")}catch(x){toast("Download is blocked here. Copy the report text instead.")}return}
 else if(a==="rpc"){const c=cfData();postMsg("mgr",WHO[ROLE],ROLE,`Monthly cash report for ${mName(c.s)}: received ${UG(c.inflow)}, refunds ${UG(c.ref)}, net ${UG(c.inflow-c.ref)}, ${UG(c.pend)} still expected.`);toast("Summary posted to the Manager ↔ Finance chat.");navBadge()}
 else if(a==="pr"){const p=DATA.payments.find(x=>x.id===v);p.status="received";p.paid_at=new Date().toISOString();DB.patch("payments",p.id,{status:"received",paid_at:p.paid_at});const bk=DATA.bookings.find(x=>x.id===p.booking_id);if(bk){bk.payment="Paid";DB.patch("bookings",bk.id,{payment:"Paid"})}
  emit("payment.received",{payment_id:p.id,booking_id:p.booking_id,platform:p.platform,amount:p.amount,method:p.method});DB.log(p.platform,"payment.received",`Payment ${p.id} of ${UG(p.amount)} marked received (${p.method})`);postMsg("mgr","InnSync","system",`${WHO[ROLE]} marked ${p.id} (${p.booking_id}, ${UG(p.amount)}) as received.`);toast("Marked received. Subscribed systems and the team chat were updated.")}
 else if(a==="ch")chs=v;
 else if(a==="csend"){doSend();return}
 else if(a==="cref"){bs=v;bf="All";bpf="All";go("bookings");return}
 else if(a==="sim1"){if(LIVE){toast("Simulation is demo-only. Send a signed event to inbound-webhook instead.");return}
  const b=DATA.bookings.find(x=>x.status==="Confirmed"&&x.check_in===dstr(Date.now()))||DATA.bookings.find(x=>x.status==="Confirmed");
  const r=inbound({id:"in_"+rid(),type:"booking.upsert",source:"pms",data:{id:b.id,platform:b.platform,status:"Checked In"}});toast(`PMS event ${r}: ${b.id} is now Checked In. Other subscribed systems were notified.`)}
 render()};
V.onchange=e=>{const t=e.target,a=t.dataset.a;
 if(a==="bp"){bpf=t.value;render()}else if(a==="mp"){mpf=t.value;render()}
 else if(a==="asg"){const m=DATA.messages.find(x=>x.id===ms)||DATA.messages[0];m.assignee=t.value;DB.patch("messages",m.id,{assignee:t.value});render()}
 else if(a==="tg"){ST[t.dataset.v]=t.checked;toast("Saved (prototype)")}
 else if(a==="th")setTheme(t.value.toLowerCase());else if(a==="role")setRole(t.value)};
V.onkeydown=e=>{if(e.key==="Enter"&&e.target.id==="cmsg"){e.preventDefault();doSend()}};
V.oninput=e=>{if(e.target.dataset.a==="gq"){gq=e.target.value;render();const i=$("gq");i.focus();i.setSelectionRange(gq.length,gq.length)}};

/* ===== Live activity: poll Supabase, or simulate events in demo mode ===== */
let nb=0;
function tick(){
 if(LIVE){DB.load().then(()=>{sync();softRender()}).catch(()=>{});return}
 const p=PL.filter(x=>x!=="Walk-in")[Math.floor(Math.random()*5)],now=new Date().toISOString();
 if(Math.random()<.45){const u=Math.random()<.5,sub=u?"Need a room ASAP – arriving today":"Check-in and check-out times?",body=u?"Is a room available for tonight?":"What time is check-in?";
  DATA.messages.unshift({id:"LIVE-"+(++nb),platform:p,booking_id:null,kind:u?"u":"c",subject:sub,body,status:"open",assignee:"Unassigned",thread:[["g",body]],received_at:now});
  emit("message.received",{message_id:"LIVE-"+nb,platform:p,subject:sub});DB.log(p,"message.received","New message: "+sub);if(u)toast("New urgent message on "+p+" (simulated)")}
 else simIncoming();
 sync();softRender()}

(async()=>{
 try{await DB.load()}catch(e){LIVE=false;DATA=demoData();toast("Supabase unavailable ("+e.message+") – showing demo data")}
 sync();navBadge();
 document.querySelector(".demo").innerHTML=LIVE?"<strong>Connected to Supabase.</strong> Bookings, messages and activity are read from your database. OTA connections are not live yet, so the rows are seeded sample data.":"<strong>Prototype mode.</strong> About 22 sample bookings per booking platform, with urgent messages, a live activity feed and a room-by-room inventory, are generated demonstration data. Supabase is not configured in this copy.";
 const fs=document.querySelector("footer span");fs.innerHTML="<i></i>"+(LIVE?"Supabase connected":"Demo data – Supabase not configured");if(LIVE)fs.querySelector("i").style.background="var(--green)";
 setInterval(tick,LIVE?10000:8000)})();
