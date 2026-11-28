# Clicks through every tab and the main flows in a headless browser, then checks that no room was double-booked.
# Usage: python3 tools/smoke-test.py $(pwd)/frontend/index.html   (needs: pip install playwright && playwright install chromium)
import sys
from playwright.sync_api import sync_playwright
path=sys.argv[1]
OVERLAP="""(()=>{const a=DATA.bookings.filter(b=>b.status!=='Cancelled'&&b.room_unit);let bad=0;
for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++)if(a[i].room_unit===a[j].room_unit&&a[i].check_in<a[j].check_out&&a[j].check_in<a[i].check_out)bad++;return bad})()"""
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1400,"height":900})
    errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.on("console",lambda m:errs.append("console:"+m.text) if m.type=="error" else None)
    pg.goto("file://"+path); pg.wait_for_timeout(600)
    print("platform pills:",pg.eval_on_selector_all("#sel button","e=>e.map(x=>x.textContent).join(' | ')"))
    print("bookings per platform:",pg.evaluate("Object.fromEntries(PL.map(p=>[p,DATA.bookings.filter(b=>b.platform===p).length]))"))
    tabs=pg.eval_on_selector_all("aside a","els=>els.map(e=>e.dataset.v)")
    for t in tabs:
        pg.click(f'aside a[data-v="{t}"]'); pg.wait_for_timeout(120)
        print(" tab",t, pg.eval_on_selector("#view","e=>e.innerText.length") if t!="dash" else "-")
    # rooms: walk-in, double-booking test
    pg.click('aside a[data-v="rooms"]')
    before=pg.evaluate("DATA.bookings.length")
    pg.fill('#wg','Walk In Guest'); pg.click('[data-a=wi]'); pg.wait_for_timeout(300)
    print("walk-in:",pg.inner_text('#view p:has-text("Booked"), #view p:has-text("Rejected")')[:110])
    pg.click('[data-a=dbt]'); pg.wait_for_timeout(500)
    print("double-booking test rows:",pg.eval_on_selector_all('#view table.t:has(th:text("Request from")) tr td:nth-child(2)',"e=>e.map(x=>x.innerText.split(' ')[0]).join(',')"))
    print("overlaps after tests:",pg.evaluate(OVERLAP))
    # a fully booked type must reject a walk-in
    pg.evaluate("""(()=>{const t=todayS();ROOMS.forEach(([type])=>{unitsOf(type).forEach(u=>{if(!DATA.bookings.some(b=>activeB(b)&&b.room_unit===u.id&&b.check_in<=t&&t<b.check_out))DATA.bookings.push({id:'X-'+u.id,platform:'Walk-in',guest:'x',room:type,room_unit:u.id,check_in:t,check_out:dadd(t,1),status:'Checked In',amount:1,payment:'Paid',created_at:new Date().toISOString()})})})})()""")
    pg.click('aside a[data-v="bookings"]'); pg.click('aside a[data-v="rooms"]'); pg.fill('#wg','Too Late'); pg.click('[data-a=wi]'); pg.wait_for_timeout(300)
    print("full house walk-in:",pg.inner_text('#view p:has-text("Rejected"), #view p:has-text("Booked")')[:80])
    pg.evaluate("DATA.bookings=DATA.bookings.filter(b=>!String(b.id).startsWith('X-'))")
    # cancel and reinstate
    pg.click('aside a[data-v="bookings"]'); pg.select_option('select[data-a=bp]','Booking.com'); pg.click('tr[data-a=bs]:has-text("Confirmed")')
    pg.click('[data-a=bst][data-v=Cancelled]'); pg.wait_for_timeout(100); pg.click('[data-a=bst][data-v=Confirmed]'); pg.wait_for_timeout(100)
    # accounts: reconciliation, engines
    pg.click('aside a[data-v="integrations"]'); pg.wait_for_timeout(200)
    print("drift rows:",pg.evaluate("drift().length")); pg.click('[data-a=resync]'); pg.wait_for_timeout(1800)
    print("drift after resync:",pg.evaluate("drift().length"))
    pg.fill('#ngn','Main site'); pg.fill('#ngu','https://www.example.com'); pg.select_option('#ngm','webhook'); pg.click('[data-a=engadd]')
    print("engine config shown:",pg.locator('pre.code:has-text("whsec_")').count()==1)
    pg.click('[data-a=engtest]'); pg.wait_for_timeout(300)
    # api tab simulated inbound, cash, chat, theme
    pg.click('aside a[data-v="api"]'); pg.click('[data-a=sim1]'); pg.click('[data-a=sim2]'); pg.wait_for_timeout(4200)
    print("deliveries:",pg.locator('tr[data-a=ox]').count())
    pg.click('aside a[data-v="cash"]'); pg.click('[data-a=rep]'); pg.click('[data-a=rpc]')
    pg.click('aside a[data-v="chat"]'); pg.fill('#cmsg','Check BDC-2003'); pg.click('[data-a=csend]'); pg.wait_for_timeout(2800)
    pg.click('aside a[data-v="dash"]'); pg.click('#thm'); pg.wait_for_timeout(8500)   # let the simulated feed run a few ticks
    print("final overlaps:",pg.evaluate(OVERLAP),"| occupied tonight:",pg.inner_text(".kp .kc:nth-child(3) b"))
    pg.screenshot(path="/tmp/dash.png"); print("ERRORS",errs); b.close()
