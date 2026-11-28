# Tests the Supabase (live) code path against a mocked PostgREST API, including create_booking() accept and reject (HTTP 409).
# Usage: python3 tools/live-mock-test.py $(pwd)/frontend/index.html   (needs: pip install playwright && playwright install chromium)
import json,sys,subprocess,os
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
M=json.loads(subprocess.check_output(["node","-e","const g=require('"+ROOT+"/frontend/gen.js');const G=g.genSeed(new Date());console.log(JSON.stringify({bookings:G.bookings,messages:G.messages,activity:G.activity,payments:G.payments,team_messages:G.chat,room_units:g.UNITS.map(u=>({id:u.id,room_type:u.type})),sync_jobs:G.syncs,channel_inventory:G.chinv,booking_engines:G.engines,endpoints:[{id:'11111111-1111-1111-1111-111111111111',key:'pms',name:'Live PMS',url:'https://pms.example.com/h',events:['booking.status_changed'],active:true}],outbox:[]}))"]))
calls=[]; rpc=[0]
def handle(route):
    r=route.request; hdr={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"*"}
    if r.method=="OPTIONS": return route.fulfill(status=204,headers=hdr)
    path=r.url.split('/rest/v1/')[1]; t=path.split('?')[0]
    if t=="rpc/create_booking":
        rpc[0]+=1; calls.append(("RPC",t,(r.post_data or "")[:90]))
        if rpc[0]>1: return route.fulfill(status=409,headers=hdr,content_type="application/json",body=json.dumps({"message":"no_availability"}))
        body=json.loads(r.post_data); row={"id":"WLK-3000","platform":body["p_platform"],"guest":body["p_guest"],"room":body["p_room"],"room_unit":"CR-199","check_in":body["p_check_in"],"check_out":body["p_check_out"],"guests":1,"amount":120000,"status":body["p_status"],"payment":body["p_payment"],"eta":"15:00","created_at":"2026-11-18T10:00:00Z"}
        return route.fulfill(status=200,headers=hdr,content_type="application/json",body=json.dumps(row))
    if r.method=="GET": return route.fulfill(status=200,headers=hdr,content_type="application/json",body=json.dumps(M.get(t,[])))
    calls.append((r.method,t,r.url.split('?')[1] if '?' in r.url else '',(r.post_data or '')[:70])); route.fulfill(status=201,headers=hdr,body="")
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1400,"height":900}); errs=[]
    pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.route("**/config.js",lambda r:r.fulfill(status=200,content_type="application/javascript",body="window.INNSYNC_CONFIG={url:'https://mock.supabase.co',key:'anon-key'}"))
    pg.route("https://mock.supabase.co/**",handle)
    pg.goto("file://"+sys.argv[1]); pg.wait_for_timeout(800)
    print("banner:",pg.inner_text(".demo")[:40],"| footer:",pg.inner_text("footer span").strip())
    pg.click('aside a[data-v="rooms"]'); pg.fill('#wg','Live Walk In'); pg.click('[data-a=wi]'); pg.wait_for_timeout(300); print("walk-in 1:",pg.evaluate("wiMsg"))
    pg.fill('#wg','Second Guest'); pg.click('[data-a=wi]'); pg.wait_for_timeout(300); print("walk-in 2:",pg.evaluate("wiMsg"))
    pg.click('aside a[data-v="bookings"]'); pg.click('tr[data-a=bs]:has-text("Confirmed")'); pg.click('[data-a=bst][data-v=Cancelled]')
    pg.click('aside a[data-v="messages"]'); pg.fill('#rp','Hello guest'); pg.click('[data-a=snd]')
    pg.click('aside a[data-v="chat"]'); pg.fill('#cmsg','Live chat test'); pg.click('[data-a=csend]')
    pg.click('aside a[data-v="integrations"]'); pg.click('[data-a=resync]'); pg.wait_for_timeout(300)
    for c in calls: print(c)
    print("errors",errs); b.close()
