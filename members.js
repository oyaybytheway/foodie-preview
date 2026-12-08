// Foodie memberships (browser side). Everything members-only comes from the Worker API after the server
// has checked the visitor's membership; nothing members-only ships in this file or in index.html.
// FOODIE_API_BASE: null = no Worker yet; "" = same-origin (/api/* on this site); "https://..." = another origin.
const API_ON = typeof FOODIE_API_BASE !== "undefined" && FOODIE_API_BASE !== null && FOODIE_API_BASE !== false;
const FOODIE_API = API_ON ? String(FOODIE_API_BASE).replace(/\/$/, "") : "";
const CHECKOUT_ON = typeof CHECKOUT_ENABLED !== "undefined" && CHECKOUT_ENABLED === true;

const MEMBER = { loaded: false, signedIn: false, active: false, plan: null, renews: null, expiresAt: null, cancelAtPeriodEnd: false, email: null };
let MEMBER_DATA = null;     // { kidsDeals, kidsOverpassNames, kidsNominatimQueries, specials, daily }
let KIDS_DEALS = [];        // compiled from MEMBER_DATA for members only
let MEMBER_SPECIALS = {};   // restaurant id -> text (members only)

const FEATURES = {
  gas: { title: "⛽ Gas Finder Near You", blurb: "See gas stations near you, plus the regional average price, so you know what to expect before you drive." },
  specials: { title: "🎉 Daily Specials", blurb: "Specials from nearby spots, refreshed every day." },
  kids: { title: "👶 Kids Deals & Eat-Free Days", blurb: "Kids-eat-free nights, kids discounts and specials, right on the restaurant cards." },
  boost: { title: "⚡ Need a Boost?", blurb: "Coffee, health and juice spots, energy shops and bars near you, ranked by real ratings with suspicious reviews filtered out." },
  catering: { title: "🍱 Catering early access", blurb: "Members get early access to Catering the moment it opens." },
  plans: { title: "💎 Foodie Membership", blurb: "Gas Finder, Daily Specials, Kids Deals, Need a Boost? and Catering early access." },
};

function toast(msg, ms = 4200) {
  const t = document.getElementById("toast");
  if (!t) return;
  // Never draw over the open menu: the toast sat on top of its Close button on phones (B6).
  const menu = document.getElementById("menuOverlay");
  if (menu && menu.classList.contains("open")) return;
  t.textContent = msg; t.classList.add("show");
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), ms);
}

async function api(path, opts = {}) {
  if (!API_ON) return { ok: false, status: 0, data: null, offline: true };
  try {
    const res = await fetch(FOODIE_API + path, {
      method: opts.method || "GET",
      credentials: "include",
      headers: opts.body ? { "Content-Type": "application/json" } : {},
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const data = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data };
  } catch (e) { return { ok: false, status: 0, data: null }; }
}

// ——— locked rows, join popup ———
function lockedRow() {
  return `<div class="info-row locked-row" onclick="openJoin('kids')">🔒 <strong>Kids deals &amp; daily specials</strong> <span class="muted">· members only · tap to join</span></div>`;
}
// One compact upsell at the top of a results list for free visitors (B4). Never shown to members.
function membersUpsellBanner() {
  if (MEMBER.active) return "";
  return `<div class="members-upsell locked-row" role="note" onclick="openJoin('kids')">🔒 <strong>Kids deals &amp; daily specials</strong> <span class="muted">· members only · tap to join</span></div>`;
}
function openFeature(name) {
  if (name === "kids") {
    if (!MEMBER.active) return openJoin("kids");
    showView("foodie");
    if (kidsMode === "off") toggleKidsSpecials();
    return;
  }
  if (!MEMBER.active) return openJoin(name);
  showView(name);
}
// Active or trialing subscription (the Worker's /api/me only reports monthly/yearly as the plan while the subscription is active).
function hasActiveSub() { return !!(MEMBER.active && (MEMBER.plan === "monthly" || MEMBER.plan === "yearly")); }
// Subscribers cannot buy a pass (the Worker answers 409 already_member), so do not offer the pass buttons to them.
function applyJoinPlans() {
  const hide = hasActiveSub();
  document.querySelectorAll("#joinModal .join-plan.pass, #joinModal .join-plan.pass1mo").forEach((b) => { b.hidden = hide; });
}
function openJoin(feature) {
  const f = FEATURES[feature] || FEATURES.plans;
  document.getElementById("joinTitle").textContent = f.title + " is for members";
  document.getElementById("joinBlurb").textContent = f.blurb;
  document.getElementById("joinMsg").textContent = "";
  applyJoinPlans();
  document.getElementById("joinModal").classList.add("open");
}
function closeJoin() { document.getElementById("joinModal").classList.remove("open"); }

async function startCheckout(plan) {
  const msgEl = document.getElementById("joinMsg");
  const say = (m) => { if (msgEl) msgEl.textContent = m; toast(m); };
  if (!API_ON || !CHECKOUT_ON) return say("Memberships are opening soon. Check back shortly!");
  const r = await api("/api/checkout", { method: "POST", body: { plan } });
  if (r.ok && r.data && r.data.url) { window.location.href = r.data.url; return; }
  if (r.status === 409 || (r.data && r.data.error === "already_member")) {
    say("You already have an active membership, so there is nothing more to buy. Manage it in My Account.");
    refreshMember();
    return;
  }
  if (r.status === 429) { say("Too many tries. Please wait a minute and try again."); return; }
  say("Couldn’t start checkout right now. Please try again.");
}

// ——— plans + account views ———
const SUPPORT_EMAIL = "support@foodieapp.app";
function supportLineHTML() {
  return `<p class="fineprint support-line">Questions or need help? <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></p>`;
}
function planCardsHTML() {
  const noPass = hasActiveSub();
  return `
    <div class="plan-grid year-options">
      <div class="plan-card">
        <div class="plan-name">Monthly (auto-renews)</div>
        <div class="plan-price">$4<span>/month</span></div>
        <div class="plan-sub">Cheaper than a cup of Starbucks!</div>
        <ul><li>$4/month, auto-renew, cancel anytime</li><li>Renews automatically every month until you cancel. Cancel anytime in My Account → Manage membership.</li><li>Full access to every members feature</li></ul>
        <button class="plan-btn" type="button" onclick="startCheckout('monthly')">Join monthly · auto-renew</button>
      </div>
      ${noPass ? "" : `<div class="plan-card">
        <div class="plan-name">1-Month Pass (no auto-renew)</div>
        <div class="plan-price">$4<span> once</span></div>
        <div class="plan-sub">One month of access, no renewal</div>
        <ul><li>$4 for one month, no renewal</li><li>Pay $4 once, one month of access, never charged again unless you buy another</li><li>Full access to every members feature</li></ul>
        <button class="plan-btn" type="button" onclick="startCheckout('pass1mo')">Buy a 1-month pass</button>
      </div>`}
      <div class="plan-card best">
        <div class="plan-ribbon">Saves $18</div>
        <div class="plan-name">Yearly (auto-renews)</div>
        <div class="plan-price">$30<span>/year</span></div>
        <div class="plan-sub">$30 a year saves you $18!</div>
        <ul><li>$30/year, auto-renew, cancel anytime</li><li>Renews automatically every year until you cancel. Cancel anytime in My Account → Manage membership.</li><li>Full access to every members feature</li></ul>
        <button class="plan-btn best" type="button" onclick="startCheckout('yearly')">Join yearly · auto-renew</button>
      </div>
      ${noPass ? "" : `<div class="plan-card">
        <div class="plan-name">12-Month Pass (no auto-renew)</div>
        <div class="plan-price">$30<span> once</span></div>
        <div class="plan-sub">Same savings, no automatic renewal</div>
        <ul><li>$30 for 12 months, no renewal</li><li>Pay $30 once, 12 months of access, never charged again unless you buy another</li><li>Full access to every members feature</li></ul>
        <button class="plan-btn" type="button" onclick="startCheckout('pass')">Buy a 12-month pass</button>
      </div>`}
    </div>`;
}
function renderPlans() {
  const box = document.getElementById("plansBox");
  const perks = [
    ["⛽", "Gas Finder Near You", "Stations near you plus the regional average gas price."],
    ["🎉", "Daily Specials", "Fresh specials from nearby spots, refreshed daily."],
    ["👶", "Kids deals &amp; eat-free days", "On every restaurant card, with sources."],
    ["⚡", "Need a Boost?", "Coffee, juice &amp; health, energy shops and bars, rated honestly."],
    ["🍱", "Catering early access", "Be first in line when Catering opens."],
  ];
  const free = `<div class="free-box"><strong>Always free:</strong> restaurant search anywhere in the US (ZIP bar and Go), rankings, map, What’s New.</div>`;
  if (MEMBER.active) {
    box.innerHTML = `<div class="plans-hero"><h2>You’re a Foodie member 🎉</h2><p>Thanks for supporting Foodie. All members features are unlocked.</p></div>` +
      `<div class="perk-list">${perks.map(p => `<div class="perk"><span>${p[0]}</span><div><strong>${p[1]}</strong><div class="muted">${p[2]}</div></div></div>`).join("")}</div>` +
      `<div class="plan-actions"><button class="plan-btn" type="button" onclick="showView('account')">My account</button></div>` + supportLineHTML();
    return;
  }
  box.innerHTML = `<div class="plans-hero"><h2>Foodie Members</h2><p>Join for only $4 a month! Cheaper than a cup of Starbucks!</p></div>` +
    `<div class="perk-list">${perks.map(p => `<div class="perk"><span>${p[0]}</span><div><strong>${p[1]}</strong><div class="muted">${p[2]}</div></div></div>`).join("")}</div>` +
    planCardsHTML() + free +
    `<p class="fineprint">Kids-eat-free nights and daily specials can add up. Savings vary by place and day. Monthly and yearly plans renew automatically until you cancel. Cancel anytime in My Account → Manage membership; you keep access until the period you already paid for ends. A 1-month or 12-month pass does not auto-renew. Secure checkout by Stripe; Foodie never sees your card.</p>` + supportLineHTML() +
    `<p class="legal-links">By joining you agree to our <a href="./terms.html">Terms</a>, <a href="./privacy.html">Privacy Policy</a>, and <a href="./refunds.html">Refund Policy</a>.</p>`;
}

function fmtDate(iso) { try { return new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }); } catch (e) { return ""; } }
function renderAccount() {
  const box = document.getElementById("accountBox");
  if (!API_ON) { box.innerHTML = `<div class="empty">Member accounts are opening soon.</div>`; return; }
  if (!MEMBER.loaded) { box.innerHTML = `<div class="empty">Loading…</div>`; return; }
  if (MEMBER.active) {
    const isPass = MEMBER.plan === "pass" || MEMBER.plan === "pass1mo";
    const plan = MEMBER.plan === "pass1mo" ? "1-Month Pass (no auto-renew)" : MEMBER.plan === "pass" ? "12-Month Pass (no auto-renew)" : MEMBER.plan === "yearly" ? "Yearly ($30/year, auto-renews)" : MEMBER.plan === "monthly" ? "Monthly ($4/month, auto-renews)" : "Member";
    const when = isPass && MEMBER.expiresAt
      ? `Your pass ends on ${fmtDate(MEMBER.expiresAt)}. It does not auto-renew. Access stops then unless you buy another.`
      : MEMBER.renews ? (MEMBER.cancelAtPeriodEnd ? `Access until ${fmtDate(MEMBER.renews)} (set to cancel)` : `Renews ${fmtDate(MEMBER.renews)}`) : "";
    const portalBtn = isPass
      ? `<button class="plan-btn" type="button" onclick="openPortal()">View receipts</button>` + (hasActiveSub() ? "" : `
         <button class="plan-btn ghost" type="button" onclick="startCheckout('pass1mo')">Buy a 1-month pass</button>
         <button class="plan-btn ghost" type="button" onclick="startCheckout('pass')">Buy a 12-month pass</button>`)
      : `<button class="plan-btn" type="button" onclick="openPortal()">Manage membership</button>`;
    const portalNote = isPass
      ? `This pass does not renew. View receipts opens Stripe’s secure page for invoices only.`
      : `Manage opens Stripe’s secure page to update your card, see invoices, or cancel.`;
    box.innerHTML = `<div class="account-card"><div class="plans-hero"><h2>Foodie member 💎</h2></div>
      <div class="info-row"><strong>Plan:</strong> ${escHtml(plan)}</div>
      ${when ? `<div class="info-row">${escHtml(when)}</div>` : ""}
      <div class="info-row muted">${escHtml(MEMBER.email || "")}</div>
      ${portalBtn}
      <button class="plan-btn ghost" type="button" onclick="signOut()">Sign out</button>
      <p class="fineprint">${portalNote}</p>${supportLineHTML()}</div>`;
    return;
  }
  if (MEMBER.signedIn) {
    box.innerHTML = `<div class="account-card"><div class="info-row">Signed in as ${escHtml(MEMBER.email || "")}. No active membership on this email.</div>${planCardsHTML()}
      <button class="plan-btn ghost" type="button" onclick="signOut()">Sign out</button>${supportLineHTML()}</div>`;
    return;
  }
  box.innerHTML = `<div class="account-card"><div class="plans-hero"><h2>Member sign-in</h2><p>Already a member? Enter the email you joined with and we’ll email you a one-time sign-in link.</p></div>
    <label class="fineprint" for="loginEmail">Email</label>
    <input class="zip-input acct-input" id="loginEmail" type="email" autocomplete="email" placeholder="you@example.com" aria-label="Email" />
    <button class="plan-btn" type="button" onclick="requestLogin()">Email me a sign-in link</button>
    <div class="join-msg" id="loginMsg" role="status"></div>
    <p class="fineprint">Just joined? You’re signed in automatically on the device you paid from.</p>
    <p class="fineprint">Not a member yet? <a href="#" onclick="showView('plans'); return false;">See membership plans</a></p>${supportLineHTML()}</div>`;
}
async function requestLogin() {
  const email = (document.getElementById("loginEmail").value || "").trim();
  const msg = document.getElementById("loginMsg");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = "Enter a valid email."; return; }
  const r = await api("/api/login", { method: "POST", body: { email } });
  if (r.ok) msg.textContent = (r.data && r.data.message) || "If that email has a membership, a link is on its way.";
  else if (r.status === 429) msg.textContent = "Too many tries. Please wait a few minutes.";
  else if (r.status === 503) msg.textContent = "Email sign-in isn’t available yet. If you just paid, use the same device you paid from.";
  else msg.textContent = "Couldn’t send the link right now. Please try again.";
}
async function openPortal() {
  const r = await api("/api/portal", { method: "POST", body: {} });
  if (r.ok && r.data && r.data.url) window.location.href = r.data.url;
  else toast("Couldn’t open the membership page. Please try again.");
}
async function signOut() { await api("/api/logout", { method: "POST", body: {} }); location.href = location.pathname; }

function renderCateringEarly() {
  const box = document.getElementById("cateringEarly");
  if (!box) return;
  box.innerHTML = MEMBER.active
    ? `<div class="early-card ok">✅ <strong>You have early access.</strong> Members get in first when Catering opens. We’ll show it here the moment it’s live.</div>`
    : `<div class="early-card" onclick="openJoin('catering')">🔒 <strong>Members get early access to Catering.</strong> Tap to join.</div>`;
}

// ——— member data compile ———
function compileMemberData(d) {
  MEMBER_DATA = d;
  // Deals the Worker marks hidden:true (unverified / ended) are never compiled, so they can never show.
  // locations: optional [{city, state}] limits a deal to those places (see kidsDealFor in index.html).
  KIDS_DEALS = (d.kidsDeals || []).filter((k) => k && !k.hidden).map((k) => { try { return { re: new RegExp(k.pattern, k.flags || "i"), days: k.days, text: k.text, src: k.src, locations: Array.isArray(k.locations) && k.locations.length ? k.locations : null }; } catch (e) { return null; } }).filter(Boolean);
  MEMBER_SPECIALS = {};
  for (const s of d.specials || []) MEMBER_SPECIALS[s.id] = s.text;
}
function memberSpecialFor(r) { return (r && r.id != null && MEMBER_SPECIALS[r.id]) || ""; }
function memberKidsNames() { return (MEMBER_DATA && MEMBER_DATA.kidsOverpassNames) || "$^"; }
function memberKidsQueries() { return (MEMBER_DATA && MEMBER_DATA.kidsNominatimQueries) || []; }

function renderMemberSpecials() {
  const dayName = dayNames[new Date().getDay()];
  document.getElementById("specialsDayNote").innerHTML = `<span class="day-badge">${dayName}</span> Daily specials <span class="member-pill">Members</span>`;
  const box = document.getElementById("specialsResults");
  if (!MEMBER.active || !MEMBER_DATA) { box.innerHTML = `<div class="empty">Daily Specials is for members.</div>`; return; }
  const origin = userPos || null;
  const cards = [];
  const daily = MEMBER_DATA.daily || {};
  const dailyItems = (daily.fresh ? daily.items : []).map((it) => ({ ...it, dist: origin && it.lat != null ? milesBetween(origin.lat, origin.lng, it.lat, it.lng) : null }))
    .filter((it) => it.dist == null || it.dist <= 25);
  for (const it of dailyItems) {
    cards.push(`<div class="result-card"><div class="card-top"><div class="rank">🎉</div><div class="name-block"><div class="name">${escHtml(it.name)}</div><div class="meta">Today${it.dist != null ? " · " + it.dist.toFixed(1) + " mi" : ""}</div></div></div>
      <div class="info-row">🎉 <strong>${escHtml(it.text)}</strong>${it.src ? ` <a href="${escHtml(it.src)}" target="_blank" rel="noopener">source</a>` : ""}</div></div>`);
  }
  const local = origin && milesBetween(origin.lat, origin.lng, FALLBACK.lat, FALLBACK.lng) <= 25;
  const regular = local ? restaurants.map((r) => ({ r, dist: milesBetween(origin.lat, origin.lng, r.lat, r.lng), text: memberSpecialFor(r) }))
    .filter((x) => x.text && x.dist <= 15).sort((a, b) => a.dist - b.dist).slice(0, 10) : [];
  const head = `<div class="specials-note">${daily.fresh ? "Today’s verified specials" : "No new daily specials posted yet today"}${daily.date && !daily.fresh ? " (last update " + escHtml(daily.date) + ")" : ""}</div>`;
  const reg = regular.length ? `<div class="specials-note">Regular specials at nearby spots</div>` + regular.map((x, i) => `
    <div class="result-card"><div class="card-top"><div class="rank">${i + 1}</div><div class="name-block"><div class="name">${escHtml(x.r.name)}</div><div class="meta">${escHtml(x.r.cat.join(" · "))} · ${x.dist.toFixed(1)} mi</div></div></div>
    <div class="info-row">🎉 <strong>${escHtml(x.text)}</strong></div>
    ${mapBtn(x.r.lat, x.r.lng, x.r.name, enrichUsAddress(x.r.address || ""))}</div>`).join("") : "";
  if (!cards.length && !reg) {
    box.innerHTML = head + `<div class="empty">No specials on file near ${escHtml(locLabel || "this location")} yet.<br>We only show specials we have actually verified, and we’re adding more areas. Never made up.</div>`;
    return;
  }
  box.innerHTML = head + cards.join("") + reg;
}

// ——— state load ———
async function refreshMember(opts = {}) {
  if (!API_ON) { MEMBER.loaded = true; applyMemberUI(); return; }
  const me = await api(opts.fresh ? "/api/me?fresh=1" : "/api/me");
  if (me.ok && me.data) Object.assign(MEMBER, { signedIn: !!me.data.signedIn, active: !!me.data.active, email: me.data.email || null, plan: me.data.plan || null, renews: me.data.renews || null, expiresAt: me.data.expiresAt || null, cancelAtPeriodEnd: !!me.data.cancelAtPeriodEnd });
  if (MEMBER.active) {
    const d = await api("/api/member-data");
    if (d.ok && d.data) compileMemberData(d.data); else MEMBER.active = false;
  }
  MEMBER.loaded = true;
  applyMemberUI();
}
function applyMemberUI() {
  document.body.classList.toggle("is-member", !!MEMBER.active);
  renderCateringEarly();
  applyJoinPlans();
  const act = document.querySelector(".view-section.active");
  if (act && act.id === "view-account") renderAccount();
  if (act && act.id === "view-plans") renderPlans();
}

// ——— return trips from Stripe / email links ———
async function handleReturnParams() {
  const q = new URLSearchParams(location.search);
  const clean = () => history.replaceState(null, "", location.pathname);
  if (q.get("checkout") === "success" && q.get("session_id")) {
    const id = q.get("session_id"); clean();
    toast("Finishing your membership…", 8000);
    const r = await api("/api/claim", { method: "POST", body: { session_id: id } });
    if (r.ok) { sessionStorage.setItem("foodie:welcome", "1"); location.reload(); return true; }
    toast("Payment received. If features don’t unlock in a minute, sign in from My Account.", 9000);
  } else if (q.get("checkout") === "cancel") { clean(); toast("Checkout canceled. No charge was made."); }
  else if (q.get("login")) {
    const token = q.get("login"); clean();
    const r = await api("/api/login/verify", { method: "POST", body: { token } });
    if (r.ok) { sessionStorage.setItem("foodie:welcome", "1"); location.reload(); return true; }
    toast("That sign-in link expired or was already used. Request a new one from My Account.", 7000);
  } else if (q.get("account")) { clean(); showView("account"); return "fresh"; }
  return false;
}

// ——— Add to Home Screen ———
let deferredInstall = null;
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isAndroid = () => /android/i.test(navigator.userAgent);
const a2hsDefaultPlatform = () => (isIOS() ? "ios" : isAndroid() ? "android" : "ios");
function pauseA2hsVideos() {
  ["a2hsVideoIos", "a2hsVideoAndroid"].forEach((id) => {
    const v = document.getElementById(id);
    if (v) v.pause();
  });
}
function showA2hsPlatform(platform) {
  const ios = platform === "ios";
  const tabIos = document.getElementById("a2hsTabIos");
  const tabAnd = document.getElementById("a2hsTabAndroid");
  const panelIos = document.getElementById("a2hsPanelIos");
  const panelAnd = document.getElementById("a2hsPanelAndroid");
  if (!tabIos || !tabAnd) return;
  tabIos.setAttribute("aria-selected", ios ? "true" : "false");
  tabAnd.setAttribute("aria-selected", ios ? "false" : "true");
  if (panelIos) panelIos.hidden = !ios;
  if (panelAnd) panelAnd.hidden = ios;
  const hide = document.getElementById(ios ? "a2hsVideoAndroid" : "a2hsVideoIos");
  if (hide) hide.pause();
}
function setA2hsOpen(open) {
  const body = document.getElementById("a2hsBody");
  const toggle = document.getElementById("a2hsToggle");
  const wrap = document.getElementById("installMenuItem");
  if (!body) return;
  body.hidden = !open;
  if (toggle) toggle.setAttribute("aria-expanded", open ? "true" : "false");
  if (wrap) wrap.classList.toggle("is-open", open);
  if (open) {
    showA2hsPlatform(a2hsDefaultPlatform());
    body.scrollIntoView({ block: "nearest", behavior: "smooth" });
  } else {
    pauseA2hsVideos();
  }
}
function toggleA2hsSection(event) {
  if (event) event.stopPropagation();
  if (isStandalone()) { toast("Foodie is already on your Home Screen."); return; }
  const body = document.getElementById("a2hsBody");
  if (!body) return;
  setA2hsOpen(body.hidden);
}
function openA2hsInMenu() {
  const overlay = document.getElementById("menuOverlay");
  if (overlay) overlay.classList.add("open");
  setA2hsOpen(true);
}
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferredInstall = e; maybeShowInstallBar(); });
window.addEventListener("appinstalled", () => { deferredInstall = null; document.getElementById("installBar").hidden = true; toast("Foodie added to your Home Screen. 🎉"); });
async function installApp() {
  if (isStandalone()) { toast("Foodie is already on your Home Screen."); return; }
  if (deferredInstall) {
    deferredInstall.prompt();
    try { await deferredInstall.userChoice; } catch (e) {}
    deferredInstall = null; document.getElementById("installBar").hidden = true; return;
  }
  openA2hsInMenu();
}
function closeIos() { document.getElementById("iosOverlay").classList.remove("open"); }
function dismissInstallBar() { document.getElementById("installBar").hidden = true; try { localStorage.setItem("foodie:a2hs-dismissed", String(Date.now())); } catch (e) {} }
function maybeShowInstallBar() {
  if (isStandalone()) return;
  try { if (localStorage.getItem("foodie:a2hs-dismissed")) return; } catch (e) {}
  if (!deferredInstall && !isIOS()) return;
  if (!document.querySelector("#results .result-card")) return; // offer after the first search shows results
  document.getElementById("installBar").hidden = false;
}

document.addEventListener("DOMContentLoaded", function startMembers() {
  if (isStandalone()) { const m = document.getElementById("installMenuItem"); if (m) m.style.display = "none"; }
  showA2hsPlatform(a2hsDefaultPlatform());
  const menu = document.getElementById("menuOverlay");
  if (menu) {
    new MutationObserver(() => { if (!menu.classList.contains("open")) pauseA2hsVideos(); }).observe(menu, { attributes: true, attributeFilter: ["class"] });
  }
  const results = document.getElementById("results");
  if (results) new MutationObserver(() => maybeShowInstallBar()).observe(results, { childList: true });
  handleReturnParams().then((reloading) => {
    if (reloading === true) return;
    refreshMember({ fresh: reloading === "fresh" }).then(() => { if (sessionStorage.getItem("foodie:welcome")) { sessionStorage.removeItem("foodie:welcome"); if (MEMBER.active) { toast("Welcome, member! 🎉 Everything is unlocked.", 3000); } } });
  });
});
