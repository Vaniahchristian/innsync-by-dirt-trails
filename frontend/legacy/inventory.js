/* ===== Inventory engine =====
   One source of truth for rooms. Every booking, from any channel or the front desk, goes through
   createBooking(), which assigns a specific room unit or rejects the request. Then InnSync pushes the
   new availability to every other channel and checks channels against its own numbers (reconciliation).
   In live mode the same rules are enforced in Postgres (create_booking() and the no_double_booking constraint). */
const INV_ACTIONS=new Set(["wich","wi","dbt","resync","engadd","engtest","engdel","sim2","gorooms","dbtclear"]);
const activeB=b=>b.status!=="Cancelled";
const ovl=(b,ci,co)=>b.check_in<co&&ci<b.check_out;
const unitsOf=t=>UNITS.filter(u=>u.type===t);
const todayS=()=>dstr(Date.now());
function freeUnit(type,ci,co,skip){const used=new Set(DATA.bookings.filter(b=>activeB(b)&&b.id!==skip&&b.room===type&&b.room_unit&&ovl(b,ci,co)).map(b=>b.room_unit));return unitsOf(type).find(u=>!used.has(u.id))}
function avail(type,day){return unitsOf(type).length-DATA.bookings.filter(b=>activeB(b)&&b.room===type&&b.room_unit&&day>=b.check_in&&day<b.check_out).length}
function minAvail(type,ci,co){let m=1e9;for(let d=ci;d<co;d=dadd(d,1))m=Math.min(m,avail(type,d));return m}
function scarce(maxDays,positive){let best=null;ROOMS.forEach(([type])=>{for(let i=0;i<=maxDays;i++){const d=dadd(todayS(),i),a=avail(type,d);if(positive&&a<1)continue;if(!best||a<best.a)best={type,day:d,a}}});return best}
let WI={guest:"",room:"Classic Room",ci:"",n:1,g:1,pay:"Cash"},wiMsg="",dbtRes=null,engCfg=null,ibn=0;
function softRender(){if((cur==="rooms"||cur==="integrations")&&!/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName))render()}

/* ---- the single entry point for every new booking ---- */
async function createBooking(q){
 if(!(q.check_out>q.check_in))return{ok:false,reason:"invalid_dates"};
 if(LIVE){
  try{const r=await fetch(`${SB.url}/rest/v1/rpc/create_booking`,{method:"POST",headers:HD(),body:JSON.stringify({p_platform:q.platform,p_guest:q.guest,p_room:q.room,p_check_in:q.check_in,p_check_out:q.check_out,p_guests:q.guests||1,p_payment:q.payment||"Unpaid",p_status:q.status||"Confirmed"})});
   if(r.status===409){rejected(q);return{ok:false,reason:"no_availability"}}
   if(!r.ok)return{ok:false,reason:"error "+r.status};
   const b=await r.json();DATA.bookings.unshift(b);accepted(b,q);return{ok:true,booking:b}}catch(e){return{ok:false,reason:String(e)}}}
 const u=freeUnit(q.room,q.check_in,q.check_out);
 if(!u){rejected(q);return{ok:false,reason:"no_availability"}}
 const rate=(ROOMS.find(r=>r[0]===q.room)||[0,0])[1],n=Math.round((new Date(q.check_out)-new Date(q.check_in))/864e5);
 const b={id:PFX[q.platform]+"-"+(3000+(++ibn)),platform:q.platform,guest:q.guest,room:q.room,room_unit:u.id,check_in:q.check_in,check_out:q.check_out,guests:q.guests||1,amount:rate*n,status:q.status||"Confirmed",payment:q.payment||"Unpaid",eta:q.eta||"15:00",created_at:new Date().toISOString()};
 DATA.bookings.unshift(b);accepted(b,q);return{ok:true,booking:b}}
function accepted(b,q){
 emit("booking.created",{booking_id:b.id,platform:b.platform,guest:b.guest,room:b.room,unit:b.room_unit});
 DB.log(b.platform,"booking.created",`New booking ${b.id} from ${b.guest}: ${b.room}, unit ${b.room_unit}, ${fd(b.check_in)}–${fd(b.check_out)}`);
 if(q.payment==="Paid"){const p={id:"PAY-"+rid().toUpperCase(),booking_id:b.id,platform:b.platform,amount:b.amount,method:q.method||"Cash",status:"received",paid_at:new Date().toISOString(),due_at:null,created_at:new Date().toISOString()};DATA.payments.push(p);DB.post("payments",p);emit("payment.received",{payment_id:p.id,booking_id:b.id,platform:b.platform,amount:p.amount,method:p.method})}
 afterInventory(b,"new");sync()}
function rejected(q){const t=`Overbooking prevented: ${q.platform} asked for ${q.room} ${fd(q.check_in)}–${fd(q.check_out)} but none is free. Request rejected and flagged.`;DB.log(q.platform,"booking.rejected",t);postMsg("ops","InnSync","system",t);sync()}
/* after any change that frees or takes a room: tell webhook subscribers and push availability to the other channels */
function afterInventory(b,kind){emit("availability.changed",{room_type:b.room,start:b.check_in,end:b.check_out,available:Math.max(0,minAvail(b.room,b.check_in,b.check_out)),origin:b.platform});queueSync(b,kind)}
function queueSync(b,kind){if(LIVE)return; /* live mode: a database trigger creates sync_jobs and channel-sync-worker delivers them */
 OTAS.filter(c=>c!==b.platform&&IN[c]).forEach(c=>{const j={id:"sj_"+rid(),channel:c,room_type:b.room,start_date:b.check_in,end_date:b.check_out,reason:kind+" "+b.id+" ("+b.platform+")",status:"pending",attempts:0,last_error:null,created_at:new Date().toISOString(),done_at:null};
  DATA.syncs.unshift(j);DATA.syncs.length=Math.min(DATA.syncs.length,60);setTimeout(()=>runJob(j),700+Math.random()*700)})}
function runJob(j){j.attempts++;
 if(j.channel==="Trip.com"&&j.attempts===1&&Math.random()<.3){j.status="retrying";j.last_error="Timeout from channel";setTimeout(()=>runJob(j),3000)}
 else{j.status="done";j.last_error=null;j.done_at=new Date().toISOString();
  DATA.chinv.forEach(r=>{if(r.channel===j.channel&&r.room_type===j.room_type&&r.day>=j.start_date&&r.day<j.end_date)r.available=avail(r.room_type,r.day)});
  DB.log(j.channel,"sync.success",`Availability for ${j.room_type} ${fd(j.start_date)}–${fd(j.end_date)} pushed (${j.reason})`)}
 softRender()}
const drift=()=>{const t=todayS();return DATA.chinv.filter(r=>r.day>=t&&r.available!==avail(r.room_type,r.day))};
function simIncoming(){const chs=[...OTAS,"Website"].filter(c=>c==="Website"||IN[c]),ch=chs[Math.floor(Math.random()*chs.length)],sc=Math.random()<.4?scarce(3,false):null,
 type=sc?sc.type:ROOMS[Math.floor(Math.random()*ROOMS.length)][0],ci=sc?sc.day:dadd(todayS(),Math.floor(Math.random()*8)),nm=["Grace","Brian","Joan","Samuel"][Math.floor(Math.random()*4)]+" "+["Mugisha","Otieno","Chen","Patel"][Math.floor(Math.random()*4)];
 createBooking({platform:ch,guest:nm,room:type,check_in:ci,check_out:dadd(ci,1+Math.floor(Math.random()*2)),guests:2,payment:"Unpaid",status:ch==="Website"?"Pending":"Confirmed"}).then(r=>{if(!r.ok)toast("Overbooking prevented on "+ch+" (simulated)");softRender()})}

/* ---- dashboard: occupancy and room list come from the inventory ---- */
function syncInventory(){const t=todayS(),tot=UNITS.length,free=ROOMS.reduce((s,r)=>s+Math.max(0,avail(r[0],t)),0),occ=tot-free,kc=document.querySelectorAll(".kp .kc"),set=(el,v,l)=>{if(!el)return;el.querySelector("b").textContent=l;el.querySelector("span").textContent=Math.round(v/tot*100)+"%";el.querySelector(".bar i").style.width=v/tot*100+"%"};
 set(kc[2],occ,occ+" / "+tot);set(kc[3],free,String(free));
 document.querySelectorAll(".r .rm").forEach((el,i)=>{const r=ROOMS[i];if(!r)return;const a=Math.max(0,avail(r[0],t)),s=el.querySelector("small");s.className=a>0?"ok":"no";s.textContent="● "+a+" available"})}

/* ---- actions from the Rooms and Accounts screens ---- */
function readWi(){const g=id=>document.getElementById(id);if(!g("wg"))return;WI={guest:g("wg").value.trim(),room:g("wr").value,ci:g("wci").value||todayS(),n:Math.max(1,Math.min(30,+g("wn").value||1)),g:Math.max(1,+g("wgs").value||1),pay:g("wp").value}}
function invAction(a,v){
 if(a==="gorooms"){go("rooms");return false}
 if(a==="wich"){readWi();const co=dadd(WI.ci,WI.n),u=freeUnit(WI.room,WI.ci,co);wiMsg=u?`${minAvail(WI.room,WI.ci,co)} ${WI.room} room(s) free for those dates. This booking would get ${u.id}.`:`No ${WI.room} is free for those dates. Try another room type or date.`;return}
 if(a==="wi"){readWi();if(!WI.guest){toast("Enter the guest name first.");return}if(WI.ci<todayS()){toast("Check-in cannot be in the past.");return}
  const co=dadd(WI.ci,WI.n),later=WI.pay==="Pay later";
  createBooking({platform:"Walk-in",guest:WI.guest,room:WI.room,check_in:WI.ci,check_out:co,guests:WI.g,payment:later?"Unpaid":"Paid",method:WI.pay,status:WI.ci===todayS()?"Checked In":"Confirmed",eta:"Walk-in"}).then(r=>{
   wiMsg=r.ok?`Booked ${r.booking.id}: ${WI.room}, room ${r.booking.room_unit}. Every other channel is being updated automatically.`:"Rejected: no room of this type is free for those dates. Nothing was booked.";
   if(r.ok)WI.guest="";toast(r.ok?"Walk-in booked: "+r.booking.room_unit:"No room free. Double booking prevented.");render()});return false}
 if(a==="dbt"){const t=scarce(3,true)||scarce(3,false),chs=[...OTAS,"Website"].filter(c=>c==="Website"||IN[c]).sort(()=>Math.random()-.5),N=Math.min(chs.length,Math.max(0,t.a)+2),
   reqs=chs.slice(0,N).map((c,i)=>({platform:c,guest:"Test guest "+(i+1),room:t.type,check_in:t.day,check_out:dadd(t.day,1),guests:2,payment:"Unpaid",status:"Confirmed"}));
  Promise.all(reqs.map(createBooking)).then(rs=>{dbtRes={type:t.type,day:t.day,before:t.a,rows:rs.map((r,i)=>({ch:reqs[i].platform,ok:r.ok,unit:r.ok?r.booking.room_unit:"",id:r.ok?r.booking.id:""}))};toast(`${rs.filter(r=>r.ok).length} booked, ${rs.filter(r=>!r.ok).length} rejected. No double booking.`);render()});return false}
 if(a==="dbtclear"){dbtRes=null;return}
 if(a==="sim2"){if(LIVE){toast("Simulation is demo-only. Send a signed event to inbound-webhook instead.");return false}
  const t=scarce(3,false),nm=["Aisha","Peter"][Math.floor(Math.random()*2)]+" Kato";
  createBooking({platform:"Rasaven",guest:nm,room:t.type,check_in:t.day,check_out:dadd(t.day,1),guests:2,payment:"Unpaid",status:"Confirmed"}).then(r=>{toast(r.ok?`Rasaven booking ${r.booking.id} accepted into room ${r.booking.room_unit}. Other channels are being updated.`:"Rasaven request rejected: no room free. Overbooking prevented.");render()});return false}
 if(a==="resync"){const d=drift();if(!d.length){toast("Everything already matches.");return}
  if(LIVE){d.forEach(r=>DB.post("sync_jobs",{channel:r.channel,room_type:r.room_type,start_date:r.day,end_date:dadd(r.day,1),reason:"reconciliation",status:"pending"}));toast(d.length+" corrections queued for the sync worker.");return}
  d.forEach(r=>{const j={id:"sj_"+rid(),channel:r.channel,room_type:r.room_type,start_date:r.day,end_date:dadd(r.day,1),reason:"reconciliation",status:"pending",attempts:0,last_error:null,created_at:new Date().toISOString(),done_at:null};DATA.syncs.unshift(j);setTimeout(()=>runJob(j),600+Math.random()*600)});
  DB.log("All channels","sync.success","Reconciliation: "+d.length+" differences queued for correction");toast(d.length+" corrections queued.");return}
 if(a==="engadd"){const g=id=>document.getElementById(id),nm=g("ngn").value.trim(),u=g("ngu").value.trim(),m=g("ngm").value;
  if(!nm||!/^https:\/\//.test(u)){toast("Enter a name and the website address (https://…).");return false}
  const sec=m==="webhook"?"whsec_"+[...crypto.getRandomValues(new Uint8Array(24))].map(x=>x.toString(16).padStart(2,"0")).join(""):null,
   e={id:LIVE?crypto.randomUUID():"eng_"+rid(),name:nm,url:u,method:m,created_at:new Date().toISOString()};
  DATA.engines.push(e);DB.post("booking_engines",Object.assign({secret:sec},e));engCfg={e,sec};DB.log("Website","sync.success",`Booking engine "${nm}" connected (${m}). Its bookings use the same availability check.`);return}
 if(a==="engtest"){const e=DATA.engines.find(x=>x.id===v),t=scarce(5,true)||scarce(5,false);
  createBooking({platform:"Website",guest:"Test from "+e.name,room:t.type,check_in:t.day,check_out:dadd(t.day,1),guests:2,payment:"Unpaid",status:"Pending"}).then(r=>{toast(r.ok?`Test booking ${r.booking.id} accepted into room ${r.booking.room_unit} from "${e.name}".`:`Test booking from "${e.name}" rejected: no room free. Overbooking prevented.`);render()});return false}
 if(a==="engdel"){DATA.engines=DATA.engines.filter(x=>x.id!==v);DB.del("booking_engines",v);if(engCfg&&engCfg.e.id===v)engCfg=null;return}
}

/* ---- views ---- */
const wiOpt=(L,v)=>L.map(o=>`<option ${o===v?"selected":""}>${o}</option>`).join("");
function viewRooms(){
 const t=todayS(),days=Array.from({length:14},(_,i)=>dadd(t,i));if(!WI.ci)WI.ci=t;
 const board=ROOMS.map(([type,rate],ci)=>{const us=unitsOf(type),a=Math.max(0,avail(type,t));
  return `<div class="card"><div class="sw" style="width:100%;height:50px;background:${GR[ci]}"></div><h2 style="margin-top:8px">${type}</h2><p class="cap">${UG(rate)} per night · ${us.length} rooms</p><b class="${a?"ok":"no"}">${a} free tonight</b><div class="uc-wrap">${us.map(u=>{const b=DATA.bookings.find(x=>activeB(x)&&x.room_unit===u.id&&t>=x.check_in&&t<x.check_out);return `<span class="uc ${b?"occ":"free"}" title="${esc(b?`${b.id} · ${b.guest} · ${b.platform} · ${b.status}`:"Free tonight")}" ${b?`style="background:${C[b.platform][1]}"`:""}>${u.id.split("-")[1]}</span>`}).join("")}</div></div>`}).join("");
 const grid=`<div style="overflow-x:auto"><table class="t ag"><tr><th>Room type</th>${days.map(d=>`<th>${d.slice(8)}/${d.slice(5,7)}</th>`).join("")}</tr>${ROOMS.map(([type])=>`<tr><td>${type}</td>${days.map(d=>{const a=Math.max(0,avail(type,d));return `<td class="${a===0?"g0":a===1?"g1":"g2"}">${a}</td>`}).join("")}</tr>`).join("")}</table></div>`;
 const dbt=dbtRes?`<table class="t" style="margin-top:8px"><tr><th>Request from</th><th>Result</th></tr>${dbtRes.rows.map(r=>`<tr><td>${r.ch}</td><td>${r.ok?`<span class="st sC">Booked</span> ${r.id} · room ${r.unit}`:'<span class="st sX">Rejected</span> no room free, overbooking prevented'}</td></tr>`).join("")}</table><p class="cap" style="margin-top:6px">${dbtRes.type}, ${fd(dbtRes.day)}: ${dbtRes.before} free before ${dbtRes.rows.length} requests arrived at the same moment. The extra requests were rejected and the other channels were updated.</p>`:"";
 return `<h2 class="big">Rooms &amp; availability</h2><p class="cap">Every booking, from an OTA, your website or the front desk, is checked against the same list of rooms and assigned a specific room. If none is free the request is rejected, so a room can never be sold twice.</p>
<div class="cards3">${board}</div><p class="cap" style="margin:6px 0 12px">Colour on a room = the channel that holds it tonight. Hover for the guest.</p>
<div class="card"><h2 style="margin-bottom:8px">Free rooms, next 14 days</h2>${grid}</div>
<div class="two" style="margin-top:12px"><div class="card"><h2 style="margin-bottom:8px">Walk-in or manual booking</h2><div class="fg"><label class="cap">Guest name<input id="wg" value="${esc(WI.guest)}"></label><label class="cap">Room type<select id="wr">${wiOpt(ROOMS.map(r=>r[0]),WI.room)}</select></label><label class="cap">Check-in<input id="wci" type="date" min="${t}" value="${WI.ci}"></label><label class="cap">Nights<input id="wn" type="number" min="1" max="30" value="${WI.n}"></label><label class="cap">Guests<input id="wgs" type="number" min="1" value="${WI.g}"></label><label class="cap">Payment<select id="wp">${wiOpt(["Cash","Mobile Money","Card","Pay later"],WI.pay)}</select></label></div>
<div class="act" style="margin-top:10px"><button class="btn g" data-a="wich">Check availability</button><button class="btn" data-a="wi">Create booking</button></div>${wiMsg?`<p style="margin-top:8px">${esc(wiMsg)}</p>`:""}<p class="cap" style="margin-top:8px">A walk-in is treated like any other channel: it gets a room only if one is free, and every channel is then updated.</p></div>
<div class="card"><h2 style="margin-bottom:8px">Double-booking test</h2><p class="cap">Sends more requests than there are free rooms, from different channels at the same moment, for the scarcest room type in the next 3 days.</p><div class="act"><button class="btn" data-a="dbt">Run test</button>${dbtRes?'<button class="btn g" data-a="dbtclear">Clear result</button>':""}</div>${dbt}${LIVE?'<p class="cap" style="margin-top:8px">In live mode the database decides: create_booking() locks the room type and the no_double_booking constraint is the last line of defence.</p>':'<p class="cap" style="margin-top:8px">This test creates real demo bookings that hold rooms.</p>'}</div></div>`}

function viewIntegrations(){
 const A=DATA.activity.filter(a=>af==="All"||a.platform===af).slice(0,60),dr=drift(),sj=DATA.syncs.slice(0,10),ep=(LIVE?SB.url:"https://YOUR-PROJECT.supabase.co")+"/functions/v1";
 const chCard=n=>{const b=DATA.bookings.filter(x=>x.platform===n),c=IN[n],la=DATA.activity.find(a=>a.platform===n),ls=DATA.syncs.find(s=>s.channel===n&&s.status==="done"),urg=DATA.messages.filter(m=>m.platform===n&&m.kind==="u"&&m.status==="open").length,ota=OTAS.includes(n),built=!ota;
  return `<div class="card"><div class="pt">${lg(n)}<div><b style="font-size:14px">${n}</b><small style="color:${built||c?"var(--green)":"var(--mute)"}">● ${built?"Built in":c?"Connected (demo)":"Not connected"}</small></div></div><p class="cap">${FT[n]}</p><div class="row">Bookings<b>${b.length}</b></div><div class="row">Confirmed<b>${b.filter(x=>x.status==="Confirmed").length}</b></div>${n==="Walk-in"?"":`<div class="row">Open urgent messages<b class="${urg?"no":""}">${urg}</b></div>`}<div class="row">Last activity<b>${la?ago(la.created_at):"—"}</b></div>${ota?`<div class="row">Last availability push<b>${ls&&ls.done_at?ago(ls.done_at):"—"}</b></div>`:""}<div class="act" style="margin-top:8px"><button class="btn" data-a="va" data-v="${n}">View activity</button>${ota?(c?`<button class="btn g" data-a="ct" data-v="${n}">Test</button><button class="btn r" data-a="dc" data-v="${n}">Disconnect</button>`:`<button class="btn" data-a="cc" data-v="${n}">Connect</button>`):""}</div></div>`};
 const cfg=engCfg?`<div class="card" style="margin-top:10px;background:var(--sel)"><b>${esc(engCfg.e.name)} is connected.</b> ${engCfg.e.method==="widget"?`Paste this on your website where the booking form should appear:<pre class="code">&lt;div id="innsync-booking"&gt;&lt;/div&gt;
&lt;script src="https://YOUR-SITE/booking-widget.js"
  data-endpoint="${ep}"
  data-key="YOUR_ANON_KEY"&gt;&lt;/script&gt;</pre>`:engCfg.e.method==="webhook"?`Have your engine POST new, changed and cancelled bookings (signed) to:<pre class="code">${ep}/inbound-webhook
X-InnSync-Engine: ${engCfg.e.id}
Signing secret (shown once): ${engCfg.sec}</pre>`:`InnSync will poll the engine's API. This needs a connector for that engine (see docs/inventory-and-channels.md).`}<p class="cap" style="margin-top:6px">From now on, every booking from this engine is checked against live inventory, assigned a room, and pushed to the other channels automatically.</p></div>`:"";
 return `<h2 class="big">Accounts &amp; Integrations</h2><p class="cap">${LIVE?"Data is read from your Supabase project.":"Demo data held in this page."} Channel connections are simulated here: real ones need each platform's approved API access or a channel-manager partner, and InnSync never asks for OTA passwords.</p>
<div class="cards3">${PL.map(chCard).join("")}</div>
<div class="card" style="margin-top:12px"><div class="hd"><h2>Inventory sync &amp; reconciliation</h2><button class="btn ${dr.length?"":"g"}" data-a="resync">Resync ${dr.length?dr.length+" difference"+(dr.length>1?"s":""):"(all matched)"}</button></div><p class="cap">InnSync's room list is the truth. After each booking it pushes new availability to every other channel, and this check compares what each channel last reported with the truth.</p>
${dr.length?`<table class="t"><tr><th>Channel</th><th>Room type</th><th>Date</th><th>Channel says</th><th>InnSync says</th><th>Risk</th></tr>${dr.slice(0,12).map(r=>{const a=avail(r.room_type,r.day);return `<tr><td>${r.channel}</td><td>${r.room_type}</td><td>${fd(r.day)}</td><td>${r.available}</td><td>${Math.max(0,a)}</td><td><span class="st ${r.available>a?"sX":"sP"}">${r.available>a?"Overbooking risk":"Lost sales"}</span></td></tr>`}).join("")}</table>`:'<p class="ok" style="margin:6px 0"><b>● All channels match InnSync.</b></p>'}
<h2 style="margin:12px 0 6px;font-size:13px">Recent availability pushes</h2><table class="t"><tr><th>Channel</th><th>Room type</th><th>Dates</th><th>Reason</th><th>Status</th></tr>${sj.map(s=>`<tr><td>${s.channel}</td><td>${s.room_type}</td><td>${fd(s.start_date)}–${fd(s.end_date)}</td><td>${esc(s.reason)}</td><td><span class="st ${s.status==="done"?"sC":s.status==="failed"?"sX":"sP"}">${s.status}${s.last_error&&s.status!=="done"?" · "+esc(s.last_error):""}</span></td></tr>`).join("")||'<tr><td class="cap">No pushes yet. Make a booking to see one.</td></tr>'}</table></div>
<div class="card" style="margin-top:12px"><h2 style="margin-bottom:8px">Website booking engines</h2><p class="cap">Connect the booking engine on your website. Its bookings use the same availability check as every other channel, so rooms stay in step automatically.</p>
<table class="t"><tr><th>Engine</th><th>Website</th><th>Method</th><th></th></tr>${DATA.engines.map(e=>`<tr><td><b>${esc(e.name)}</b></td><td>${esc(e.url)}</td><td>${e.method==="widget"?"InnSync widget":e.method==="webhook"?"Webhook from engine":"API pull"}</td><td><div class="act"><button class="btn g" data-a="engtest" data-v="${e.id}">Send test booking</button><button class="btn r" data-a="engdel" data-v="${e.id}">Remove</button></div></td></tr>`).join("")||'<tr><td class="cap">No engines connected.</td></tr>'}</table>
<h2 style="margin:12px 0 6px;font-size:13px">Connect an engine</h2><div class="act"><input id="ngn" placeholder="Name, e.g. Main website"><input id="ngu" placeholder="https://www.yourhotel.com" style="min-width:220px"><select id="ngm"><option value="widget">InnSync booking widget</option><option value="webhook">Existing engine sends webhooks</option><option value="api">Existing engine API (poll)</option></select><button class="btn" data-a="engadd">Connect</button></div>${cfg}</div>
<div class="card" id="feed" style="margin-top:12px"><div class="hd"><h2>Account activity</h2><span class="cap" style="margin:0">● Live · ${LIVE?"refreshes every 10s":"simulated events every few seconds"}</span></div><div class="chips">${["All",...PL].map(f=>`<button data-a="af" data-v="${f}" class="${f===af?"on":""}">${f}</button>`).join("")}</div><div class="feed">${A.map(a=>`<div class="fi"><i class="dot" style="background:${EV[a.type]||"var(--mute)"}"></i><div style="flex:1"><b>${a.platform}</b> · ${esc(a.text)}<br><small class="cap">${a.type}</small></div><time class="cap">${ago(a.created_at)}</time></div>`).join("")||'<p class="cap">No activity yet.</p>'}</div></div>`}
