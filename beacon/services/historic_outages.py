"""Historic outage records downloaded from DNO open data portals (CC BY 4.0).

Put the CSV files in the project's data/ folder, either by hand from the links on the
Real data page or with ``python manage.py fetch-historic`` and a free portal API key.
Each file is recognised from its column names, so the file name does not matter.

From each file we compute, weighted by customers, how long people were without power:
the share of customer interruptions lasting longer than 1, 3, 6 and 24 hours (the
battery thresholds that Ofcom reports for mast sites), the survival curve, monthly
totals and the largest exceptional events such as storms.
"""
from __future__ import annotations

import csv
import json
import re
from datetime import datetime
from pathlib import Path

from .live_outages import parse_time

HISTORIC_SOURCES = [
    {
        "key": "enwl", "dno": "SP Electricity North West", "title": "Historic Unplanned Outages",
        "domain": "electricitynorthwest.opendatasoft.com", "dataset": "unplanned-outages", "records": "314,732",
        "licence": "CC BY 4.0", "env": "BEACON_KEY_ENWL",
        "gives": "Start and restoration time, customers affected, customer minutes lost, exceptional events (storms)",
    },
    {
        "key": "ukpn", "dno": "UK Power Networks", "title": "Interruptions Incentive Scheme",
        "domain": "ukpowernetworks.opendatasoft.com", "dataset": "ukpn-iis", "records": "316,435",
        "licence": "CC BY 4.0", "env": "BEACON_KEY_UKPN",
        "gives": "Every restoration stage with start and end time and customers restored, exceptional event coding",
    },
    {
        "key": "spen-hv", "dno": "SP Energy Networks", "title": "HV Historic Faults with NaFIRS Codes",
        "domain": "spenergynetworks.opendatasoft.com", "dataset": "all-hv-faults-spd-spm", "records": "108,275",
        "licence": "CC BY 4.0", "env": "BEACON_KEY_SPEN",
        "gives": "Fault time, cause category (including weather), customers interrupted",
    },
    {
        "key": "spen-lv", "dno": "SP Energy Networks", "title": "LV Historic Faults with NaFIRS Codes",
        "domain": "spenergynetworks.opendatasoft.com", "dataset": "all-lv-faults-spd-spm", "records": "257,459",
        "licence": "CC BY 4.0", "env": "BEACON_KEY_SPEN",
        "gives": "Fault time, cause category, customers interrupted",
    },
]
for _s in HISTORIC_SOURCES:
    _s["page"] = f"https://{_s['domain']}/explore/dataset/{_s['dataset']}/"
    _s["csv"] = f"https://{_s['domain']}/api/explore/v2.1/catalog/datasets/{_s['dataset']}/exports/csv?delimiter=%2C"

THRESHOLDS = (1, 3, 6, 24)
SUMMARY_FILE = "historic_summary.json"   # results only, for hosts without the large CSV files
BIN_MIN = 5                     # five-minute bins
MAX_MIN = 7 * 24 * 60           # one week; longer interruptions share the last bin


# The portals' Export button writes column labels ("Start Date and Time") instead of field
# names ("start_date_time"). Headers are normalised and mapped back to field names.
ALIASES = {
    "start_date_and_time": "start_date_time",
    "end_date_and_time": "end_date_time",
    "number_of_customers_restored": "customers_restored",
    "exceptional_event": "ee_coding",
}
NO_VALUES = {"", "no", "n", "false", "0", "none", "null", "nan"}
YES_VALUES = {"yes", "y", "true", "1"}


def canonical(name: str) -> str:
    key = re.sub(r"[^a-z0-9]+", "_", (name or "").replace("\ufeff", "").strip().lower()).strip("_")
    return ALIASES.get(key, key)


def _detect(header: set[str]) -> str | None:
    if {"incident_date_time", "restoration_date_time", "customer_affected"} <= header:
        return "enwl"
    if {"start_date_time", "end_date_time", "customers_restored"} <= header:
        return "ukpn"
    if {"date_time_of_incidents", "customers_interrupted"} <= header:
        return "spen"
    return None


def _num(value) -> float:
    try:
        return float(str(value).replace(",", "")) if value not in (None, "") else 0.0
    except ValueError:
        return 0.0


def _open_csv(path: Path):
    handle = path.open("r", encoding="utf-8-sig", newline="")
    sample = handle.read(4096)
    handle.seek(0)
    delimiter = ";" if sample.count(";") > sample.count(",") else ","
    return handle, csv.DictReader(handle, delimiter=delimiter)


def analyse_file(path: Path) -> dict | None:
    handle, reader = _open_csv(path)
    with handle:
        columns = {canonical(name): name for name in (reader.fieldnames or [])}
        kind = _detect(set(columns))
        if not kind:
            return None

        def get(row, field):
            return row.get(columns.get(field, field))

        bins = [0.0] * (MAX_MIN // BIN_MIN + 1)
        rows = customers_total = 0
        first = last = None
        monthly: dict[str, list[float]] = {}
        events: dict[str, dict] = {}
        causes: dict[str, float] = {}
        for row in reader:
            rows += 1
            if kind == "enwl":
                start, end = parse_time(get(row, "incident_date_time")), parse_time(get(row, "restoration_date_time"))
                customers = _num(get(row, "customer_affected"))
                cml = _num(get(row, "total_customer_minutes_lost"))
                minutes = cml / customers if customers and cml else ((end - start).total_seconds() / 60 if start and end else None)
                event = (get(row, "exceptional_event_id") or "").strip()
                cause = get(row, "direct_cause_category") or ""
            elif kind == "ukpn":
                start, end = parse_time(get(row, "start_date_time")), parse_time(get(row, "end_date_time"))
                customers = _num(get(row, "customers_restored"))
                minutes = (end - start).total_seconds() / 60 if start and end else None
                event = (get(row, "ee_coding") or "").strip()
                cause = get(row, "cause_code") or ""
            else:
                start = parse_time(get(row, "date_time_of_incidents"))
                customers = _num(get(row, "customers_interrupted"))
                minutes, event = None, ""
                cause = get(row, "main_cause_category") or ""
            if customers <= 0:
                continue
            customers_total += customers
            if start:
                first = start if first is None or start < first else first
                last = start if last is None or start > last else last
                month = monthly.setdefault(start.strftime("%Y-%m"), [0, 0.0])
                month[0] += 1
                month[1] += customers
            if cause:
                causes[cause] = causes.get(cause, 0.0) + customers
            if minutes is not None and minutes >= 0:
                bins[min(int(minutes // BIN_MIN), len(bins) - 1)] += customers
                flag = event.lower()
                if flag in YES_VALUES:
                    event = f"Exceptional event, {start.date().isoformat()}" if start else "Exceptional event"
                elif flag in NO_VALUES:
                    event = ""
                if event:
                    e = events.setdefault(event, {"id": event, "customers": 0.0, "start": start, "longest_h": 0.0})
                    e["customers"] += customers
                    e["longest_h"] = max(e["longest_h"], minutes / 60)
                    if start and (e["start"] is None or start < e["start"]):
                        e["start"] = start
    timed = sum(bins)
    result = {
        "file": path.name, "kind": kind, "rows": rows, "customers": round(customers_total),
        "period": [first.date().isoformat() if first else None, last.date().isoformat() if last else None],
        "has_durations": timed > 0,
        "monthly": [[m, int(v[0]), round(v[1])] for m, v in sorted(monthly.items())],
        "causes": sorted(([k, round(v)] for k, v in causes.items()), key=lambda x: -x[1])[:8],
    }
    if timed > 0:
        def share_over(hours):
            cut = int(hours * 60 // BIN_MIN)
            return sum(bins[cut:]) / timed

        def quantile(q):
            acc = 0.0
            for i, w in enumerate(bins):
                acc += w
                if acc >= q * timed:
                    return (i + 0.5) * BIN_MIN / 60
            return MAX_MIN / 60

        result.update({
            "timed_customers": round(timed),
            "share_over": {str(h): round(share_over(h), 4) for h in THRESHOLDS},
            "median_h": round(quantile(0.5), 2), "p90_h": round(quantile(0.9), 2), "p99_h": round(quantile(0.99), 2),
            "survival": [[t / 2, round(share_over(t / 2), 4)] for t in range(0, 97)],
            "events": [{"id": e["id"], "customers": round(e["customers"]), "longest_h": round(e["longest_h"], 1),
                        "start": e["start"].date().isoformat() if e["start"] else None}
                       for e in sorted(events.values(), key=lambda e: -e["customers"])[:5]],
        })
    return result


def analyse_folder(folder: Path, cache_file: Path | None = None) -> list[dict]:
    """Analyse every CSV in the folder, reusing cached results for unchanged files."""
    folder = Path(folder)
    if not folder.is_dir():
        return []
    summary = folder / SUMMARY_FILE
    if not any(folder.glob("*.csv")) and summary.exists():
        try:
            return json.loads(summary.read_text(encoding="utf-8"))
        except ValueError:
            return []
    cache = {}
    if cache_file and cache_file.exists():
        try:
            cache = json.loads(cache_file.read_text(encoding="utf-8"))
        except ValueError:
            cache = {}
    results, fresh = [], {}
    for path in sorted(folder.glob("*.csv")):
        stat = path.stat()
        signature = f"{path.name}:{stat.st_size}:{int(stat.st_mtime)}"
        stats = cache.get(signature)
        if stats is None:
            try:
                stats = analyse_file(path)
            except (OSError, csv.Error, UnicodeDecodeError):
                stats = None
        if stats:
            stats["analysed_at"] = stats.get("analysed_at") or datetime.now().isoformat(timespec="minutes")
            source = next((s for s in HISTORIC_SOURCES if s["key"].startswith(stats["kind"])), None)
            stats["dno"] = source["dno"] if source else stats["kind"]
            results.append(stats)
            fresh[signature] = stats
    if cache_file:
        try:
            cache_file.parent.mkdir(parents=True, exist_ok=True)
            cache_file.write_text(json.dumps(fresh), encoding="utf-8")
        except OSError:
            pass
    return results


def export_summary(folder: Path, cache_file: Path | None = None) -> Path:
    """Write the analysis of every archive CSV to data/historic_summary.json (a few hundred kB)."""
    results = analyse_folder(folder, cache_file)
    target = Path(folder) / SUMMARY_FILE
    target.write_text(json.dumps(results, separators=(",", ":")), encoding="utf-8")
    return target
