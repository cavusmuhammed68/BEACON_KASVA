"""Live power cuts from the open data portals of three GB distribution network operators.

Sources (no API key needed):
  * Northern Powergrid, Live Power Cut Data (Northern Powergrid Open Data Licence v1.0)
  * UK Power Networks, Live Faults (CC BY 4.0)
  * National Grid Electricity Distribution, Live Power Cuts (NGED Connected Data portal)

Records are normalised to one schema, cached for five minutes, and fall back to the
bundled snapshot in static/data/ when a portal cannot be reached, so the page always
shows real data and says how old it is.
"""
from __future__ import annotations

import csv
import io
import json
import threading
import time
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

SOURCES = [
    {
        "key": "npg", "dno": "Northern Powergrid", "format": "json",
        "url": "https://northernpowergrid.opendatasoft.com/api/explore/v2.1/catalog/datasets/live-power-cuts-data/exports/json",
        "page": "https://northernpowergrid.opendatasoft.com/explore/dataset/live-power-cuts-data/",
        "licence": "Northern Powergrid Open Data Licence v1.0",
    },
    {
        "key": "ukpn", "dno": "UK Power Networks", "format": "json",
        "url": "https://ukpowernetworks.opendatasoft.com/api/explore/v2.1/catalog/datasets/ukpn-live-faults/exports/json",
        "page": "https://ukpowernetworks.opendatasoft.com/explore/dataset/ukpn-live-faults/",
        "licence": "CC BY 4.0",
    },
    {
        "key": "nged", "dno": "National Grid Electricity Distribution", "format": "csv",
        "url": "https://connecteddata.nationalgrid.co.uk/dataset/d6672e1e-c684-4cea-bb78-c7e5248b62a2/resource/292f788f-4339-455b-8cc0-153e14509d4d/download/power_outage_ext.csv",
        "page": "https://connecteddata.nationalgrid.co.uk/dataset/live-power-cuts",
        "licence": "NGED Connected Data portal terms",
    },
]
SNAPSHOT = Path(__file__).resolve().parent.parent / "static" / "data" / "live_outages_snapshot.json"
TTL_SECONDS = 300
STALE_HOURS = 168
_cache: dict = {"at": 0.0, "data": None}
_lock = threading.Lock()


# ---------- time handling (no tzdata needed on Windows)
def _last_sunday(year: int, month: int) -> datetime:
    day = datetime(year, month + 1, 1, tzinfo=timezone.utc) - timedelta(days=1) if month < 12 else datetime(year, 12, 31, tzinfo=timezone.utc)
    return day - timedelta(days=(day.weekday() + 1) % 7)


def uk_local_to_utc(naive: datetime) -> datetime:
    """UK clocks: GMT in winter, BST (UTC+1) from the last Sunday of March to the last Sunday of October."""
    start = _last_sunday(naive.year, 3).replace(hour=1)
    end = _last_sunday(naive.year, 10).replace(hour=1)
    as_utc = naive.replace(tzinfo=timezone.utc)
    return as_utc - timedelta(hours=1) if start <= as_utc - timedelta(hours=1) < end else as_utc


def parse_time(value) -> datetime | None:
    if not value:
        return None
    text = str(value).strip().replace("Z", "+00:00")
    try:
        dt = datetime.fromisoformat(text)
    except ValueError:
        for fmt in ("%d/%m/%Y %H:%M", "%Y-%m-%d %H:%M:%S", "%d/%m/%Y %H:%M:%S"):
            try:
                dt = datetime.strptime(text, fmt)
                break
            except ValueError:
                continue
        else:
            return None
    if not 1990 <= dt.year <= 2100:      # placeholder dates such as 0001-01-01
        return None
    return dt.astimezone(timezone.utc) if dt.tzinfo else uk_local_to_utc(dt)


def _num(value) -> int:
    try:
        return int(float(value or 0))
    except (TypeError, ValueError):
        return 0


# ---------- normalisers: one dictionary per active power cut
def _record(src, ref, lat, lon, customers, planned, status, start, etr, category, region):
    return {"source": src["key"], "dno": src["dno"], "ref": str(ref), "lat": round(float(lat), 5), "lon": round(float(lon), 5),
            "customers": customers, "planned": planned, "status": status, "category": category or "", "region": region or "",
            "start": start.isoformat() if start else None, "etr": etr.isoformat() if etr else None}


def normalise_npg(src, rows):
    out = []
    for r in rows:
        if r.get("lat") in (None, "") or r.get("lng") in (None, ""):
            continue
        status_code = r.get("incidentstatus")
        if status_code == 4:            # planned work not started yet
            continue
        planned = "planned" in (r.get("natureofoutage") or "").lower()
        customers = max(_num(r.get("totalconfirmedpowercut")), _num(r.get("totalpredictedpowercut")))
        out.append(_record(src, r.get("reference") or r.get("incidentid"), r["lat"], r["lng"], customers, planned,
                           "In progress", parse_time(r.get("loggedtime")), parse_time(r.get("estimatedtimetillresolution")),
                           r.get("natureofoutage"), r.get("area")))
    return out


def normalise_ukpn(src, rows):
    out = []
    for r in rows:
        point = r.get("geopoint") or {}
        if not point or r.get("restoreddatetime") or (r.get("powercuttype") or "") == "Restored":
            continue
        planned = (r.get("powercuttype") or "") == "Planned"
        start = parse_time(r.get("planneddate") if planned else (r.get("receiveddate") or r.get("creationdatetime")))
        customers = _num(r.get("noplannedcustomers")) if planned else _num(r.get("nocustomeraffected"))
        out.append(_record(src, r.get("incidentreference"), point.get("lat"), point.get("lon"), customers, planned,
                           "In progress", start, parse_time(r.get("estimatedrestorationdate")),
                           r.get("powercuttype"), r.get("operatingzone")))
    return out


def normalise_nged(src, rows):
    out = []
    for r in rows:
        lat, lon = r.get("Location Latitude"), r.get("Location Longitude")
        if not lat or not lon or (r.get("Status") or "").lower().startswith("restored"):
            continue
        planned = (r.get("Planned") or "").lower() == "true"
        customers = max(_num(r.get("Confirmed Off")), _num(r.get("Predicted Off")))
        out.append(_record(src, r.get("Incident ID"), lat, lon, customers, planned, r.get("Status") or "In progress",
                           parse_time(r.get("Start Time")), parse_time(r.get("ETR")), r.get("Category"), r.get("Region")))
    return out


NORMALISERS = {"npg": normalise_npg, "ukpn": normalise_ukpn, "nged": normalise_nged}


def _download(src, timeout=20):
    request = urllib.request.Request(src["url"], headers={"User-Agent": "BEACON-research-website/1.0"})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        raw = response.read().decode("utf-8-sig")
    return json.loads(raw) if src["format"] == "json" else list(csv.DictReader(io.StringIO(raw)))


def _dedupe(records):
    best = {}
    for r in records:
        key = (r["source"], r["ref"])
        if key not in best or r["customers"] > best[key]["customers"]:
            best[key] = r
    return list(best.values())


def summarise(records, now: datetime) -> dict:
    active = []
    for r in records:
        start = parse_time(r["start"])
        if start and start > now + timedelta(minutes=5):
            continue
        r = dict(r)
        r["elapsed_h"] = round(max(0.0, (now - start).total_seconds() / 3600), 2) if start else None
        active.append(r)
    # Data quality: open records with nobody off supply, or open for more than a week, are
    # almost always stale entries in the feed. They are counted and reported, not analysed.
    no_customers = [r for r in active if r["customers"] <= 0]
    stale = [r for r in active if r["customers"] > 0 and (r["elapsed_h"] or 0) > STALE_HOURS]
    active = [r for r in active if r["customers"] > 0 and (r["elapsed_h"] or 0) <= STALE_HOURS]
    unplanned = [r for r in active if not r["planned"]]
    timed = [r for r in unplanned if r["elapsed_h"] is not None]
    bins = [(0, 1, "under 1 h"), (1, 3, "1 to 3 h"), (3, 6, "3 to 6 h"), (6, 12, "6 to 12 h"), (12, 10_000, "over 12 h")]
    hist = [{"label": label, "count": sum(1 for r in timed if lo <= r["elapsed_h"] < hi)} for lo, hi, label in bins]
    longest = max(timed, key=lambda r: r["elapsed_h"], default=None)
    by_dno = {}
    for r in unplanned:
        d = by_dno.setdefault(r["dno"], {"incidents": 0, "customers": 0})
        d["incidents"] += 1
        d["customers"] += r["customers"]
    return {
        "records": sorted(active, key=lambda r: (r["planned"], -(r["elapsed_h"] or 0))),
        "summary": {
            "unplanned": len(unplanned),
            "planned": len(active) - len(unplanned),
            "customers_off": sum(r["customers"] for r in unplanned),
            "over_1h": sum(1 for r in timed if r["elapsed_h"] >= 1),
            "over_6h": sum(1 for r in timed if r["elapsed_h"] >= 6),
            "timed": len(timed),
            "longest": longest,
            "histogram": hist,
            "by_dno": by_dno,
            "excluded_no_customers": len(no_customers),
            "excluded_stale": len(stale),
        },
    }


def fetch_all(use_network: bool = True) -> dict:
    """Live data from every source, falling back to the snapshot source by source."""
    snapshot = load_snapshot()
    records, sources = [], []
    for src in SOURCES:
        status, fetched_at = "snapshot", snapshot.get("sources", {}).get(src["key"], {}).get("fetched_at")
        rows = None
        if use_network:
            try:
                rows = NORMALISERS[src["key"]](src, _download(src))
                status, fetched_at = "live", datetime.now(timezone.utc).isoformat(timespec="seconds")
            except Exception:  # portal down or offline: use the real snapshot instead
                rows = None
        if rows is None:
            rows = [r for r in snapshot.get("records", []) if r["source"] == src["key"]]
        records.extend(rows)
        sources.append({"key": src["key"], "dno": src["dno"], "status": status, "fetched_at": fetched_at,
                        "page": src["page"], "licence": src["licence"], "count": len(rows)})
    now = datetime.now(timezone.utc)
    result = summarise(_dedupe(records), now)
    result.update({"generated_at": now.isoformat(timespec="seconds"), "sources": sources})
    return result


def get_live(use_network: bool = True) -> dict:
    with _lock:
        if _cache["data"] is None or time.time() - _cache["at"] > TTL_SECONDS:
            _cache["data"] = fetch_all(use_network)
            _cache["at"] = time.time()
        return _cache["data"]


def load_snapshot() -> dict:
    try:
        return json.loads(SNAPSHOT.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {"records": [], "sources": {}}


def save_snapshot() -> dict:
    """Download all sources now and store them for offline use and the static site."""
    records, sources = [], {}
    for src in SOURCES:
        rows = NORMALISERS[src["key"]](src, _download(src))
        records.extend(rows)
        sources[src["key"]] = {"fetched_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "count": len(rows)}
    data = {"records": _dedupe(records), "sources": sources}
    SNAPSHOT.parent.mkdir(parents=True, exist_ok=True)
    SNAPSHOT.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    return data
