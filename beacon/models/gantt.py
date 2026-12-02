"""Server-side SVG Gantt chart of the 36-month work programme.

Rendering on the server keeps the chart crisp, printable and readable without
JavaScript. Colours follow the work-package colours in content/project.py.
"""
from __future__ import annotations

from html import escape

LABEL_WIDTH = 250
MONTH_WIDTH = 22
ROW_HEIGHT = 54
TOP = 56
BOTTOM = 46


def gantt_svg(work_packages: list[dict], investigators: dict[str, str], months: int = 36) -> str:
    """Return an accessible SVG string for the work programme."""
    width = LABEL_WIDTH + months * MONTH_WIDTH + 24
    height = TOP + ROW_HEIGHT * len(work_packages) + BOTTOM
    x0 = LABEL_WIDTH

    def mx(month: float) -> float:
        return x0 + month * MONTH_WIDTH

    parts = [
        f'<svg class="gantt" viewBox="0 0 {width} {height}" role="img" aria-labelledby="gantt-title gantt-desc" '
        f'xmlns="http://www.w3.org/2000/svg">',
        '<title id="gantt-title">BEACON work programme, months 1 to 36</title>',
        '<desc id="gantt-desc">WP1 runs months 1 to 12. WP2 and WP3 run in parallel from month 7 to 30. '
        'WP4 runs months 25 to 36. Diamonds mark deliverables.</desc>',
    ]
    # Year bands and month grid
    for year in range(months // 12):
        x = mx(year * 12)
        cls = "gantt-year gantt-year-alt" if year % 2 else "gantt-year"
        parts.append(f'<rect class="{cls}" x="{x}" y="{TOP - 30}" width="{12 * MONTH_WIDTH}" height="{height - TOP - BOTTOM + 30}"/>')
        parts.append(f'<text class="gantt-year-label" x="{x + 6 * MONTH_WIDTH}" y="{TOP - 36}" text-anchor="middle">Year {year + 1}</text>')
    for m in range(0, months + 1, 6):
        x = mx(m)
        parts.append(f'<line class="gantt-grid" x1="{x}" y1="{TOP - 22}" x2="{x}" y2="{height - BOTTOM + 6}"/>')
        parts.append(f'<text class="gantt-tick" x="{x}" y="{height - BOTTOM + 24}" text-anchor="middle">M{m}</text>')

    for i, wp in enumerate(work_packages):
        y = TOP + i * ROW_HEIGHT
        lead = investigators.get(wp["lead"], "All investigators")
        parts.append(f'<g class="gantt-row" data-wp="{escape(wp["id"])}">')
        parts.append(f'<text class="gantt-wp" x="0" y="{y + 22}">{escape(wp["id"])}</text>')
        parts.append(f'<text class="gantt-wp-title" x="46" y="{y + 22}">{escape(wp.get("short") or _short(wp["title"], 26))}</text>')
        parts.append(f'<text class="gantt-lead" x="46" y="{y + 40}">Lead: {escape(lead)}</text>')
        bx, bw = mx(wp["start"] - 1), (wp["end"] - wp["start"] + 1) * MONTH_WIDTH
        parts.append(
            f'<rect class="gantt-bar" x="{bx}" y="{y + 10}" width="{bw}" height="24" rx="3" fill="{escape(wp["color"])}">'
            f'<title>{escape(wp["id"])}: months {wp["start"]} to {wp["end"]}</title></rect>'
        )
        parts.append(f'<text class="gantt-bar-label" x="{bx + 8}" y="{y + 27}">M{wp["start"]}-M{wp["end"]}</text>')
        for code, title, month in wp["deliverables"]:
            cx, cy = mx(month), y + 22
            parts.append(
                f'<path class="gantt-deliverable" d="M{cx} {cy - 9} L{cx + 9} {cy} L{cx} {cy + 9} L{cx - 9} {cy} Z">'
                f'<title>{escape(code)}: {escape(title)} (month {month})</title></path>'
            )
            parts.append(f'<text class="gantt-dlabel" x="{cx}" y="{y + 50}" text-anchor="middle">{escape(code)}</text>')
        parts.append('</g>')

    # Bracket showing that WP2 and WP3 are parallel and equally weighted
    ids = [wp["id"] for wp in work_packages]
    if "WP2" in ids and "WP3" in ids:
        y2 = TOP + ids.index("WP2") * ROW_HEIGHT + 8
        y3 = TOP + ids.index("WP3") * ROW_HEIGHT + 36
        xb = mx(30) + 14
        parts.append(f'<path class="gantt-bracket" d="M{xb} {y2} h8 V{y3} h-8"/>')
        parts.append(f'<text class="gantt-bracket-label" x="{xb + 14}" y="{(y2 + y3) / 2 - 4}">Parallel,</text>')
        parts.append(f'<text class="gantt-bracket-label" x="{xb + 14}" y="{(y2 + y3) / 2 + 12}">equal weight</text>')
    parts.append("</svg>")
    return "".join(parts)


def _short(text: str, limit: int) -> str:
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"
