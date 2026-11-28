// Regenerates backend/supabase/seed.sql from the same generator the demo page uses (frontend/gen.js).
// Usage: node tools/make-seed.js [YYYY-MM-DD]   (sample dates are relative to that day; default is today)
const fs = require("fs"), path = require("path");
const { genSeed } = require("../frontend/gen.js");
const now = process.argv[2] ? new Date(process.argv[2] + "T09:00:00") : new Date();
const G = genSeed(now);
const q = s => s == null ? "null" : "'" + String(s).replace(/'/g, "''") + "'";
const rows = (t, cols, L, f) => `insert into ${t} (${cols}) values\n` + L.map(x => "(" + f(x).join(",") + ")").join(",\n") + ";\n";
let sql = `-- InnSync demo seed (sample data only), generated for ${now.toISOString().slice(0, 10)} by tools/make-seed.js.\n-- Safe to re-run: it clears the demo tables first. Run after all migrations.\n`;
sql += "truncate messages, bookings, activity, payments, team_messages, sync_jobs, channel_inventory, booking_engines restart identity cascade;\n";
sql += "alter table bookings disable trigger user; alter table messages disable trigger user; alter table payments disable trigger user; -- seed rows must not queue syncs or webhooks\n";
sql += rows("bookings", "id,platform,guest,room,room_unit,check_in,check_out,guests,amount,status,payment,eta,created_at", G.bookings,
  b => [q(b.id), q(b.platform), q(b.guest), q(b.room), q(b.room_unit), q(b.check_in), q(b.check_out), b.guests, b.amount, q(b.status), q(b.payment), q(b.eta), q(b.created_at)]);
sql += rows("messages", "id,platform,booking_id,kind,subject,body,status,assignee,thread,received_at", G.messages,
  m => [q(m.id), q(m.platform), q(m.booking_id), q(m.kind), q(m.subject), q(m.body), q(m.status), q(m.assignee), q(JSON.stringify(m.thread)) + "::jsonb", q(m.received_at)]);
sql += rows("activity", "platform,type,text,created_at", G.activity.slice().reverse(), a => [q(a.platform), q(a.type), q(a.text), q(a.created_at)]);
sql += rows("payments", "id,booking_id,platform,amount,method,status,paid_at,due_at,created_at", G.payments,
  p => [q(p.id), q(p.booking_id), q(p.platform), p.amount, q(p.method), q(p.status), q(p.paid_at), q(p.due_at), q(p.created_at)]);
sql += rows("team_messages", "id,channel,sender,role,text,created_at", G.chat, c => [q(c.id), q(c.channel), q(c.sender), q(c.role), q(c.text), q(c.created_at)]);
sql += rows("sync_jobs", "channel,room_type,start_date,end_date,reason,status,attempts,last_error,created_at,done_at", G.syncs,
  j => [q(j.channel), q(j.room_type), q(j.start_date), q(j.end_date), q(j.reason), q(j.status), j.attempts, q(j.last_error), q(j.created_at), q(j.done_at)]);
sql += rows("channel_inventory", "channel,room_type,day,available,reported_at", G.chinv, r => [q(r.channel), q(r.room_type), q(r.day), r.available, q(r.reported_at)]);
sql += rows("booking_engines", "name,url,method,created_at", G.engines, e => [q(e.name), q(e.url), q(e.method), q(e.created_at)]);
sql += "alter table bookings enable trigger user; alter table messages enable trigger user; alter table payments enable trigger user;\n";
const out = path.join(__dirname, "..", "backend", "supabase", "seed.sql");
fs.writeFileSync(out, sql);
console.log("Wrote " + out + ": " + G.bookings.length + " bookings, " + G.messages.length + " messages, " + G.activity.length + " activity, " + G.payments.length + " payments, " + G.chat.length + " chat messages, " + G.chinv.length + " channel inventory rows");
