/* ===== Demo data generator (also used to produce seed.sql) ===== */
const PL=["Booking.com","Expedia","Rasaven","Trip.com","Website","Walk-in"];
const OTAS=["Booking.com","Expedia","Rasaven","Trip.com"];
const PFX={"Booking.com":"BDC","Expedia":"EXP","Rasaven":"RSV","Trip.com":"TRP","Website":"WEB","Walk-in":"WLK"};
const ROOMS=[["Classic Room",120000],["Classic Suite",155000],["Classic Lake Suite",210000],["Junior Lake Suite",220000]];
const UNITS=[];[["Classic Room","CR",101,8],["Classic Suite","CS",201,4],["Classic Lake Suite","LS",301,6],["Junior Lake Suite","JL",401,6]].forEach(([t,p,s,n])=>{for(let i=0;i<n;i++)UNITS.push({id:p+"-"+(s+i),type:t})});
const dstr=t=>{const x=new Date(t);return x.getFullYear()+"-"+String(x.getMonth()+1).padStart(2,"0")+"-"+String(x.getDate()).padStart(2,"0")};
const dadd=(s,n)=>{const a=s.split("-").map(Number);return dstr(new Date(a[0],a[1]-1,a[2]+n))};
function genSeed(nowD){
const now=+nowD;let s=20261118;
const rnd=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const pick=a=>a[Math.floor(rnd()*a.length)],DAY=864e5,MIN=6e4,T0=new Date(now);T0.setHours(0,0,0,0);const T=T0.getTime(),TS=dstr(T),iso=t=>new Date(t).toISOString();
const FN=["Sarah","James","Emily","David","Maria","Peter","Aisha","Tom","Grace","John","Amina","Brian","Linda","Samuel","Ruth","Kevin","Joan","Daniel","Esther","Mark"];
const LN=["Williams","Brown","Carter","Kim","Lopez","Okello","Nambi","Becker","Mugisha","Smith","Nakato","Otieno","Chen","Kato","Ssemwogerere","Patel","Mbabazi","Garcia","Opio","Hansen"];
const ETA=["12:00","14:00","15:30","17:00","19:30","21:00"];
const U=[["Need a room ASAP – arriving today","I need a room for tonight. Is it available?"],["Late arrival tonight","We land after midnight. Can someone check us in?"],["Payment problem","My payment failed. Please confirm my booking is still valid."],["Cannot find my booking","I have a confirmation but did not get a reply. Please check."],["Airport pickup tonight","Can you arrange an airport pickup in a few hours?"]];
const C=[["Room features question","Do the rooms have a lake view?"],["Check-in and check-out times","What are your check-in and check-out times?"],["Availability next weekend","Is the Junior Lake Suite available next weekend?"],["Breakfast included?","Is breakfast included in the rate?"],["Group booking enquiry","We are 8 people. Do you offer a group rate?"],["Parking","Is there secure parking at the hotel?"]];
const TY=["booking.created","message.received","booking.confirmed","sync.success","rate.updated","sync.success","booking.created","booking.cancelled","sync.success","message.received","booking.confirmed","sync.success"];
const TYW=["booking.created","booking.created","booking.updated","payment.received","booking.created","booking.updated","payment.received","booking.created","booking.updated","payment.received","booking.created","booking.updated"];
const SPEC={};OTAS.forEach(p=>SPEC[p]=[["Confirmed",11],["Pending",3],["Checked In",2],["Checked Out",3],["Cancelled",3]]);
SPEC["Website"]=[["Confirmed",7],["Pending",3],["Checked In",1],["Checked Out",2],["Cancelled",1]];
SPEC["Walk-in"]=[["Checked In",3],["Checked Out",7]];
const occ={},bookings=[],messages=[],activity=[],payments=[];
const place=(type,ci,co)=>{const u=UNITS.filter(x=>x.type===type).find(x=>!(occ[x.id]||[]).some(r=>r[0]<co&&ci<r[1]));if(u)(occ[u.id]=occ[u.id]||[]).push([ci,co]);return u};
PL.forEach((p,pi)=>{
 const list=[];SPEC[p].forEach(([st,n])=>{for(let k=0;k<n;k++)list.push(st)});
 const order=["Checked In","Confirmed","Pending","Checked Out","Cancelled"];list.sort((a,b)=>order.indexOf(a)-order.indexOf(b));
 const bp=[];let todayArr=0,created0=0;
 list.forEach(status=>{
  for(let tr=0;tr<60;tr++){
   const[type,rate]=pick(ROOMS);let nights=1+Math.floor(rnd()*4),ci,unit=null;
   if(status==="Checked Out")ci=dadd(TS,-(nights+1+Math.floor(rnd()*6)));
   else if(status==="Checked In"){nights=Math.max(nights,2);ci=dadd(TS,-Math.floor(rnd()*(nights-1)))}
   else if(status==="Cancelled")ci=dadd(TS,1+Math.floor(rnd()*14));
   else if(status==="Confirmed"&&todayArr<1)ci=TS;
   else ci=dadd(TS,Math.floor(rnd()*15));
   const co=dadd(ci,nights);
   if(status!=="Cancelled"){const u=place(type,ci,co);if(!u)continue;unit=u.id}
   if(status==="Confirmed"&&ci===TS)todayArr++;
   const ciMs=new Date(ci+"T00:00:00").getTime();let created;
   if(p==="Walk-in")created=Math.min(ciMs+(8+rnd()*8)*36e5,now-(5+rnd()*60)*MIN);
   else if((status==="Confirmed"||status==="Pending")&&created0<3){created0++;created=T+Math.floor(rnd()*Math.max(1,(now-T)/MIN))*MIN}
   else created=Math.min(now-(1+rnd()*28)*DAY,ciMs-(1+rnd()*4)*DAY);
   const b={id:PFX[p]+"-"+(2000+bp.length),platform:p,guest:pick(FN)+" "+pick(LN),room:type,room_unit:unit,check_in:ci,check_out:co,guests:1+Math.floor(rnd()*3),amount:nights*rate,status,
    payment:p==="Walk-in"?"Paid":(status==="Checked Out"||status==="Checked In")?"Paid":status==="Cancelled"?(rnd()<.5?"Refunded":"Unpaid"):(status==="Confirmed"&&rnd()<.4)?"Paid":"Unpaid",eta:p==="Walk-in"?"Walk-in":pick(ETA),created_at:iso(created)};
   bookings.push(b);bp.push(b);
   const method=p==="Walk-in"?pick(["Cash","Mobile Money","Card"]):p==="Website"?pick(["Mobile Money","Card"]):(rnd()<.6?"OTA payout":pick(["Mobile Money","Card","Cash","Bank transfer"])),pid="PAY-"+(1000+payments.length),base={id:pid,booking_id:b.id,platform:p,amount:b.amount,method,created_at:b.created_at};
   if(b.payment==="Paid")payments.push(Object.assign(base,{status:"received",paid_at:iso(created+rnd()*(now-created)),due_at:null}));
   else if(b.payment==="Refunded")payments.push(Object.assign(base,{status:"refunded",paid_at:iso(now-rnd()*20*DAY),due_at:null}));
   else if(status==="Confirmed"||status==="Pending")payments.push(Object.assign(base,{status:"pending",paid_at:null,due_at:b.check_in}));
   break}});
 if(p!=="Walk-in"){
  const live=bp.filter(b=>b.status==="Confirmed"||b.status==="Pending");
  for(let k=0;k<8;k++){const u=k<3,[sub,body]=u?U[(k+pi)%U.length]:C[(k+pi)%C.length];
   messages.push({id:"MSG-"+PFX[p]+"-"+(k+1),platform:p,booking_id:pick(live).id,kind:u?"u":"c",subject:sub,body,status:k===7?"resolved":"open",assignee:"Unassigned",thread:[["g",body]],received_at:iso(now-(4+k*41+rnd()*25)*MIN)})}}
 (p==="Walk-in"?TYW:TY).forEach((t0,k)=>{let type=t0,b=pick(bp),text;
  if(p==="Trip.com"&&k===3){type="sync.failed";text="Availability push failed: credentials expired – retry scheduled"}
  else if(type==="booking.created")text=`New booking ${b.id} from ${b.guest} (${b.room}, unit ${b.room_unit||"—"})`;
  else if(type==="booking.confirmed"){b=bp.find(x=>x.status==="Confirmed")||b;text=`Booking ${b.id} confirmed for ${b.guest}`}
  else if(type==="booking.cancelled"){b=bp.find(x=>x.status==="Cancelled")||b;text=`Booking ${b.id} cancelled by ${b.guest}; room released`}
  else if(type==="booking.updated")text=`Front desk updated ${b.id} (${b.guest})`;
  else if(type==="payment.received")text=`Payment received for ${b.id}`;
  else if(type==="message.received")text="New message: "+pick(messages.filter(m=>m.platform===p)).subject;
  else if(type==="rate.updated")text=p==="Website"?"Rates published to the booking widget":"Rates pushed for "+pick(ROOMS)[0];
  else text=p==="Website"?"Live availability served to the booking widget":"Availability for "+pick(ROOMS)[0]+" synced with "+p;
  activity.push({platform:p,type,text,created_at:iso(now-(k*55+rnd()*40)*MIN)})});
});
activity.sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));activity.forEach((a,i)=>a.id=i+1);
const chat=[["mgr","Manager","Daniel Okello","Ruth, can you check whether the Booking.com payout for BDC-2003 has arrived?",95],["mgr","Finance","Ruth Nakato","Not yet. Booking.com usually pays out after check-out. I will confirm tomorrow.",80],["mgr","Manager","Daniel Okello","OK. Please also send me this month's cash summary before Friday.",70],["mgr","Finance","Ruth Nakato","Will do. A few mobile money payments need reconciling first, including EXP-2005.",55],["ops","Front Desk","Esther Mbabazi","The guest in EXP-2005 wants to pay by Mobile Money at arrival.",40],["ops","Manager","Daniel Okello","Fine. Please send the payment reference to Finance once they pay.",30],["mgr","Finance","Ruth Nakato","Reminder: refunds for cancelled bookings need your approval, Daniel.",12]].map((r,i)=>({id:"CM-"+(i+1),channel:r[0],role:r[1],sender:r[2],text:r[3],created_at:iso(now-r[4]*MIN)}));
const free0=(type,day)=>UNITS.filter(u=>u.type===type).length-bookings.filter(b=>b.status!=="Cancelled"&&b.room===type&&b.room_unit&&day>=b.check_in&&day<b.check_out).length;
const chinv=[];OTAS.forEach(ch=>ROOMS.forEach(([type])=>{for(let i=0;i<14;i++){const day=dadd(TS,i);let a=free0(type,day);
 if(ch==="Rasaven"&&type==="Classic Suite"&&i>=3&&i<=5)a+=1;
 if(ch==="Trip.com"&&type==="Classic Room"&&i===2)a=a>0?a-1:a+1;
 chinv.push({channel:ch,room_type:type,day,available:a,reported_at:iso(now-20*MIN)})}}));
const syncs=[];let sid=1;bookings.filter(b=>b.platform!=="Walk-in").sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)).slice(0,4).forEach(b=>OTAS.filter(c=>c!==b.platform).forEach(c=>{syncs.push({id:sid++,channel:c,room_type:b.room,start_date:b.check_in,end_date:b.check_out,reason:"INSERT "+b.id+" ("+b.platform+")",status:"done",attempts:1,last_error:null,created_at:b.created_at,done_at:iso(+new Date(b.created_at)+3000)})}));
const engines=[{id:"eng1",name:"Hotel website (InnSync widget)",url:"https://www.example-hotel.com",method:"widget",created_at:iso(now-30*DAY)}];
return{bookings,messages,activity,payments,chat,chinv,syncs,engines}}
if(typeof module!=="undefined")module.exports={genSeed,PL,OTAS,PFX,ROOMS,UNITS,dstr,dadd};
