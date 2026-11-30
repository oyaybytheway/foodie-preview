#!/usr/bin/env python3
"""Foodie twice-monthly refresh helper (free sources only, no API keys).

What it does:
  1. Prunes whats-new.js entries older than 12 months.
  2. For every curated Brandon/Valrico restaurant and geocoded extra in index.html, checks
     a) the restaurant website still answers (HTTP), and
     b) OpenStreetMap/Nominatim still lists a place with that name near the saved spot.
     Anything that fails is a CLOSURE CANDIDATE (not proof of closure).
  3. Writes a report to tools/refresh-report.md.

The agent running the refresh then web-checks each candidate. Only a source that says
"permanently closed" counts. Confirmed closures are added to closed-places.js (with the
source URL) and removed from index.html / whats-new.js. New openings (last 12 months,
sourced) are added to whats-new.js. Commit to a branch; publishing to main needs Oyay's OK.
Usage: python3 tools/refresh_places.py
"""
import datetime, json, re, time, urllib.parse, urllib.request, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
UA = {"User-Agent": "FoodieRefresh/1.0 (oyaybytheway.github.io/foodie)"}

def get(url, timeout=12):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.status, r.read()

def prune_whats_new(today):
    p = ROOT / "whats-new.js"
    src = p.read_text()
    cutoff = (today - datetime.timedelta(days=365)).isoformat()
    kept, dropped = [], []
    out = []
    for line in src.splitlines():
        m = re.search(r'opened: "(\d{4}-\d{2}-\d{2})"', line)
        if m and m.group(1) < cutoff:
            dropped.append(re.search(r'name: "([^"]+)"', line).group(1)); continue
        if m: kept.append(re.search(r'name: "([^"]+)"', line).group(1))
        out.append(line)
    if dropped:
        p.write_text("\n".join(out) + "\n")
    return kept, dropped

def curated_places():
    html = (ROOT / "index.html").read_text()
    rows = []
    for m in re.finditer(r'\{ (?:id: \d+, )?name: "((?:[^"\\]|\\.)*)".*?\}', html):
        line = m.group(0)
        lat = re.search(r'lat: (-?\d+\.\d+)', line); lng = re.search(r'lng: (-?\d+\.\d+)', line)
        web = re.search(r'website: "([^"]*)"', line)
        if not (lat and lng) or "source: \"static\"" in line: continue
        rows.append({"name": m.group(1), "lat": float(lat.group(1)), "lng": float(lng.group(1)),
                     "website": web.group(1) if web else ""})
    return rows

def osm_present(name, lat, lng):
    d = 0.01
    vb = f"{lng-d},{lat+d},{lng+d},{lat-d}"
    q = urllib.parse.quote(re.sub(r"[^\w\s'&]", " ", name))
    try:
        _, body = get(f"https://nominatim.openstreetmap.org/search?q={q}&format=json&limit=5&viewbox={vb}&bounded=1")
        return len(json.loads(body)) > 0
    except Exception:
        return None
    finally:
        time.sleep(1.1)  # Nominatim policy: 1 request/second

def site_ok(url):
    if not url: return None
    try:
        status, _ = get(url, timeout=10)
        return status < 400
    except Exception as e:
        code = getattr(e, "code", None)
        return False if code in (404, 410) else None  # 403/timeouts = unknown, not closed

def main():
    today = datetime.date.today()
    kept, dropped = prune_whats_new(today)
    rows = curated_places()
    cands = []
    for r in rows:
        osm = osm_present(r["name"], r["lat"], r["lng"])
        web = site_ok(r["website"])
        # Website gone (404/410) = strong signal. Not on OSM AND no working website = weak
        # signal (OSM coverage is patchy, so OSM alone is not enough).
        if web is False or (osm is False and web is not True):
            cands.append({**r, "osm": osm, "web": web, "strength": "STRONG" if web is False else "weak"})
    rep = [f"# Foodie refresh report {today.isoformat()}", "",
           f"Checked {len(rows)} curated/extra places.",
           f"What's New kept: {', '.join(kept) or 'none'}; dropped (older than 12 months): {', '.join(dropped) or 'none'}", "",
           "## Closure candidates (web-check each; only 'permanently closed' with a source counts)"]
    for c in cands:
        rep.append(f"- [{c['strength']}] {c['name']} ({c['lat']}, {c['lng']}) · OSM listed nearby: {c['osm']} · website OK: {c['web']} · {c['website']}")
    if not cands: rep.append("- none")
    rep += ["", "## Also do each run",
            "- Search news for closures in Brandon/Valrico/Riverview/Seffner (e.g. 'closed permanently Brandon FL restaurant') and add confirmed ones to closed-places.js.",
            "- Search for openings in the last 12 months (Osprey Observer, Patch, Tampa Bay Times, WTSP) and add sourced ones to whats-new.js.",
            "- Re-verify KIDS_DEALS in index.html (drop ended deals)."]
    (ROOT / "tools" / "refresh-report.md").write_text("\n".join(rep) + "\n")
    print("\n".join(rep))

if __name__ == "__main__":
    main()
