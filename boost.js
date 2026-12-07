// Members-only places: Gas Finder Near You and Need a Boost?. Both are served by the Worker
// (/api/gas, /api/boost), which checks membership before returning anything.

const STATE_ABBR = { alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA", colorado: "CO", connecticut: "CT", delaware: "DE", "district of columbia": "DC", florida: "FL", georgia: "GA", hawaii: "HI", idaho: "ID", illinois: "IL", indiana: "IN", iowa: "IA", kansas: "KS", kentucky: "KY", louisiana: "LA", maine: "ME", maryland: "MD", massachusetts: "MA", michigan: "MI", minnesota: "MN", mississippi: "MS", missouri: "MO", montana: "MT", nebraska: "NE", nevada: "NV", "new hampshire": "NH", "new jersey": "NJ", "new mexico": "NM", "new york": "NY", "north carolina": "NC", "north dakota": "ND", ohio: "OH", oklahoma: "OK", oregon: "OR", pennsylvania: "PA", "rhode island": "RI", "south carolina": "SC", "south dakota": "SD", tennessee: "TN", texas: "TX", utah: "UT", vermont: "VT", virginia: "VA", washington: "WA", "west virginia": "WV", wisconsin: "WI", wyoming: "WY" };

function activeState() {
  if (typeof appliedZip !== "undefined" && appliedZip && typeof locState !== "undefined" && locState) return locState;
  const label = (typeof locLabel !== "undefined" ? locLabel : "") || "";
  const m = label.match(/,\s*([A-Z]{2})\b/);
  if (m) return m[1];
  const low = label.toLowerCase();
  for (const [name, ab] of Object.entries(STATE_ABBR)) if (low.includes(name)) return ab;
  return "";
}

function needLocationMsg(boxId) {
  document.getElementById(boxId).innerHTML = `<div class="empty">We need your location first.<br>Enter a ZIP or tap <strong>Use my location</strong> on the Restaurant Rankings page, then come back.</div>`;
}

function placeCardHTML(p, i, extra = "") {
  const addr = enrichUsAddress(p.address || "");
  const dir = directionsUrl(p.name, addr, p.lat, p.lng);
  return `<div class="result-card" data-name="${escHtml(p.name)}">
    <div class="card-top"><div class="rank">${i + 1}</div><div class="name-block"><div class="name">${escHtml(p.name)}</div><div class="meta">${escHtml(p.brand && p.brand !== p.name ? p.brand + " · " : "")}${p.dist.toFixed(1)} mi</div></div></div>
    ${extra}
    ${p.hours ? `<div class="info-row">🕐 ${escHtml(p.hours)}</div>` : ""}
    <div class="info-row">📍 <a class="dir-link" href="${escHtml(dir)}" target="_blank" rel="noopener">${escHtml(addr || "Open in maps")}</a></div>
    ${p.phone ? `<div class="info-row">📞 <a href="tel:${escHtml(String(p.phone).replace(/[^0-9+]/g, ""))}">${escHtml(p.phone)}</a></div>` : ""}
    ${p.website ? `<div class="info-row">🌐 <a href="${escHtml(p.website)}" target="_blank" rel="noopener">Website</a></div>` : ""}
    ${mapBtn(p.lat, p.lng, p.name, addr)}
  </div>`;
}

// Lowest regular-unleaded price first when any station has one; stations with no regular price go last.
// If nobody has a regular price, the incoming order is kept (OpenStreetMap lists are nearest first).
function regularFuelPrice(s) {
  const rec = (s.prices || []).find((f) => /REGULAR/i.test(String(f.type || "")));
  if (!rec || !rec.price) return null;
  const n = Number(rec.price.units || 0) + Number(rec.price.nanos || 0) / 1e9;
  return Number.isFinite(n) ? n : null;
}
function sortStationsCheapestFirst(stations) {
  const list = (stations || []).slice();
  if (!list.some((s) => regularFuelPrice(s) != null)) return list;
  return list.sort((a, b) => {
    const pa = regularFuelPrice(a);
    const pb = regularFuelPrice(b);
    if (pa == null && pb == null) return (a.dist || 0) - (b.dist || 0);
    if (pa == null) return 1;
    if (pb == null) return -1;
    return pa - pb || (a.dist || 0) - (b.dist || 0);
  });
}

// ——— Gas Finder ———
async function loadGas() {
  const box = document.getElementById("gasResults");
  document.getElementById("gasAverage").innerHTML = "";
  if (!MEMBER.active) return openJoin("gas");
  if (!userPos) return needLocationMsg("gasResults");
  box.innerHTML = `<div class="empty">Finding gas stations near ${escHtml(locLabel || "you")}…</div>`;
  const qs = new URLSearchParams({ lat: userPos.lat.toFixed(4), lng: userPos.lng.toFixed(4), radius: "5" });
  const st = activeState(); if (st) qs.set("state", st);
  const r = await api("/api/gas?" + qs);
  if (r.status === 403 || r.status === 401) return openJoin("gas");
  if (!r.ok || !r.data) { box.innerHTML = `<div class="empty">Couldn’t load gas stations right now. Please try again in a minute.</div>`; return; }
  const d = r.data;
  const avg = d.average;
  document.getElementById("gasAverage").innerHTML = avg
    ? `<div class="gas-avg"><div class="gas-avg-val">$${Number(avg.value).toFixed(2)}<span>/gal</span></div><div><strong>${escHtml(avg.label)}</strong><div class="muted">Week of ${escHtml(avg.week)} · ${escHtml(avg.source)}. An average, not the price at any one station.</div></div></div>`
    : `<div class="gas-note">Regional average price isn’t connected yet. Foodie never guesses prices.</div>`;
  const stations = sortStationsCheapestFirst(d.stations);
  if (!stations.length) { box.innerHTML = `<div class="empty">No gas stations found within 5 miles in the map data.</div>`; return; }
  const note = d.pricesAvailable ? "" : `<div class="gas-note">Stations from OpenStreetMap, nearest first. <strong>Station prices aren’t available yet</strong>: there is no free, legitimate source, and we won’t make prices up.</div>`;
  box.innerHTML = note + stations.map((s, i) => placeCardHTML(s, i, (s.prices || []).length
    ? s.prices.map(f => `<div class="info-row">⛽ ${escHtml(String(f.type).replace(/_/g, " ").toLowerCase())}: <strong>$${(Number(f.price.units || 0) + Number(f.price.nanos || 0) / 1e9).toFixed(2)}</strong> <span class="muted">· last known, Google</span></div>`).join("")
    : `<div class="info-row muted">⛽ Price: not available</div>`)).join("");
}

// ——— Need a Boost? ———
let boostCat = "coffee";
document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("boostChips")?.addEventListener("click", (e) => {
    const b = e.target.closest(".fuel-chip"); if (!b) return;
    document.querySelectorAll("#boostChips .fuel-chip").forEach(c => c.classList.remove("active"));
    b.classList.add("active"); boostCat = b.dataset.cat; loadBoost();
  });
});

async function loadBoost() {
  const box = document.getElementById("boostResults");
  if (!MEMBER.active) return openJoin("boost");
  if (!userPos) return needLocationMsg("boostResults");
  box.innerHTML = `<div class="empty">Looking for spots near ${escHtml(locLabel || "you")}…</div>`;
  const qs = new URLSearchParams({ lat: userPos.lat.toFixed(4), lng: userPos.lng.toFixed(4), radius: "5", cat: boostCat });
  const r = await api("/api/boost?" + qs);
  if (r.status === 403 || r.status === 401) return openJoin("boost");
  if (!r.ok || !r.data) { box.innerHTML = `<div class="empty">Couldn’t load spots right now. Please try again in a minute.</div>`; return; }
  const d = r.data;
  const how = `<div class="gas-note">Ranked by public star ratings and review counts (same scale as Talk of the Town). Spots with suspiciously perfect scores from very few reviews are not ranked. ${d.ratingsSource ? "" : "Ratings aren’t connected yet, so these are listed nearest first."}</div>`;
  const energyNote = boostCat === "energy" ? `<div class="gas-note">Heads up: some supplements are restricted in some states and cities, and many shops are 21+. Check your local rules.</div>` : "";
  const ranked = (d.ranked || []).map((p, i) => placeCardHTML(p, i, `<div class="rating-line"><span class="stars">${Number(p.rating).toFixed(1)} ★</span> &nbsp;·&nbsp; ${Number(p.ratingCount).toLocaleString()} ${escHtml(d.ratingsSource || "")} reviews</div>`)).join("");
  const unranked = (d.unranked || []).map((p, i) => placeCardHTML(p, (d.ranked || []).length + i, `<div class="info-row muted">⭐ ${escHtml(p.why || "no ratings yet")}</div>`)).join("");
  if (!ranked && !unranked) { box.innerHTML = how + energyNote + `<div class="empty">No ${escHtml(d.label.toLowerCase())} spots found within 5 miles in the map data.</div>`; return; }
  box.innerHTML = how + energyNote + ranked + (ranked && unranked ? `<div class="specials-note">Not ranked yet</div>` : "") + unranked;
}
