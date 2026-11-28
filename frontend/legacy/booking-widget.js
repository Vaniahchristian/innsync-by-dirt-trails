/* InnSync booking widget: put a live availability search and booking form on your hotel website.
   <div id="innsync-booking"></div>
   <script src="https://YOUR-SITE/booking-widget.js" data-endpoint="https://PROJECT.supabase.co/functions/v1" data-key="ANON_KEY"></script>
   Bookings made here go through the same availability check as every other channel, so rooms are never double-sold. */
(function () {
  var s = document.currentScript, ep = (s.getAttribute("data-endpoint") || "").replace(/\/$/, ""), key = s.getAttribute("data-key") || "";
  var root = document.getElementById(s.getAttribute("data-target") || "innsync-booking");
  if (!root || !ep) return;
  var H = { "Content-Type": "application/json" }; if (key) { H.apikey = key; H.Authorization = "Bearer " + key; }
  var css = document.createElement("style");
  css.textContent = ".isb{font:14px system-ui,sans-serif;max-width:520px;border:1px solid #dfe5ef;border-radius:12px;padding:16px;background:#fff;color:#14213d}.isb *{box-sizing:border-box}.isb h3{margin:0 0 10px;font-size:16px}.isb label{display:block;font-size:12px;color:#6b7690;margin-bottom:8px}.isb input{width:100%;padding:8px;border:1px solid #dfe5ef;border-radius:8px;font:inherit}.isb .r{display:grid;grid-template-columns:1fr 1fr;gap:8px}.isb button{background:#1b5be0;color:#fff;border:0;border-radius:8px;padding:9px 14px;font:inherit;font-weight:700;cursor:pointer}.isb button.g{background:#eef2fa;color:#14213d}.isb .room{display:flex;justify-content:space-between;align-items:center;gap:8px;border:1px solid #dfe5ef;border-radius:10px;padding:10px;margin:8px 0}.isb .m{color:#6b7690;font-size:12px}.isb .ok{color:#0f7f55}.isb .no{color:#c42a40}.isb .hp{position:absolute;left:-9999px}";
  document.head.appendChild(css);
  var box = document.createElement("div"); box.className = "isb"; root.appendChild(box);
  var today = new Date().toISOString().slice(0, 10), st = { from: today, to: "", guests: 1, rooms: [], pick: null };
  function el(t, props, kids) { var e = document.createElement(t); Object.keys(props || {}).forEach(function (k) { if (k === "text") e.textContent = props[k]; else if (k === "on") Object.keys(props.on).forEach(function (ev) { e.addEventListener(ev, props.on[ev]); }); else e.setAttribute(k, props[k]); }); (kids || []).forEach(function (c) { e.appendChild(c); }); return e; }
  function money(n) { return "UGX " + Number(n).toLocaleString("en-US"); }
  function clear() { while (box.firstChild) box.removeChild(box.firstChild); }
  function msg(text, cls) { return el("p", { "class": "m " + (cls || ""), text: text }); }
  function search() {
    clear(); box.appendChild(el("h3", { text: "Book your stay" }));
    var from = el("input", { type: "date", min: today, value: st.from }), to = el("input", { type: "date", min: today, value: st.to }), g = el("input", { type: "number", min: 1, max: 10, value: st.guests });
    box.appendChild(el("div", { "class": "r" }, [el("label", { text: "Check-in" }, [from]), el("label", { text: "Check-out" }, [to])]));
    box.appendChild(el("label", { text: "Guests" }, [g]));
    var out = el("div"); box.appendChild(el("button", { text: "Check availability", on: { click: function () {
      st.from = from.value; st.to = to.value; st.guests = g.value; out.textContent = "";
      if (!st.from || !st.to || st.to <= st.from) { out.appendChild(msg("Choose a check-out date after check-in.", "no")); return; }
      fetch(ep + "/availability?from=" + st.from + "&to=" + st.to, { headers: H }).then(function (r) { return r.json(); }).then(function (d) {
        if (d.error) { out.appendChild(msg("Could not check availability. Please try again.", "no")); return; }
        st.rooms = d.rooms; out.textContent = "";
        d.rooms.forEach(function (r) {
          var row = el("div", { "class": "room" }, [el("div", {}, [el("b", { text: r.room_type }), el("div", { "class": "m", text: r.available > 0 ? money(r.total_price) + " for " + d.nights + " night(s) · " + r.available + " left" : "Sold out for these dates" })])]);
          if (r.available > 0) row.appendChild(el("button", { text: "Book", on: { click: function () { st.pick = r; details(); } } }));
          out.appendChild(row); });
      }).catch(function () { out.appendChild(msg("Could not reach the booking service.", "no")); }); } } }));
    box.appendChild(out);
  }
  function details() {
    clear(); box.appendChild(el("h3", { text: st.pick.room_type + " · " + st.from + " to " + st.to }));
    var n = el("input", { placeholder: "Full name" }), ph = el("input", { placeholder: "Phone" }), em = el("input", { type: "email", placeholder: "Email" }), hp = el("input", { "class": "hp", name: "website", tabindex: "-1", autocomplete: "off" });
    box.appendChild(el("label", { text: "Name" }, [n])); box.appendChild(el("label", { text: "Phone" }, [ph])); box.appendChild(el("label", { text: "Email" }, [em])); box.appendChild(hp);
    var out = el("div");
    box.appendChild(el("div", { "class": "r" }, [el("button", { "class": "g", text: "Back", on: { click: search } }), el("button", { text: "Confirm booking", on: { click: function () {
      out.textContent = "";
      fetch(ep + "/book", { method: "POST", headers: H, body: JSON.stringify({ room: st.pick.room_type, check_in: st.from, check_out: st.to, guest: n.value, guests: Number(st.guests) || 1, phone: ph.value, email: em.value, website: hp.value }) })
        .then(function (r) { return r.json().then(function (d) { return { s: r.status, d: d }; }); }).then(function (x) {
          if (x.d.ok) { clear(); box.appendChild(el("h3", { text: "Thank you, your room is held" })); box.appendChild(msg("Booking reference " + x.d.ref + ". Total " + money(x.d.amount) + ". We will contact you to confirm payment.", "ok")); }
          else if (x.s === 409) out.appendChild(msg("Sorry, that room was just taken. Please go back and choose another.", "no"));
          else out.appendChild(msg("Please check your details and try again.", "no")); })
        .catch(function () { out.appendChild(msg("Could not reach the booking service.", "no")); }); } } })]));
    box.appendChild(out);
  }
  search();
})();
