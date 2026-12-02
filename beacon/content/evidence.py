"""UK context figures shown on the home page. Each item cites references.py."""
from __future__ import annotations

EVIDENCE = [
    {"value": "about 20%", "label": "of UK mobile sites hold at least one hour of battery backup", "refs": [1]},
    {"value": "about 5%", "label": "hold six hours or more", "refs": [1]},
    {"value": "£0.9bn to £1.8bn", "label": "estimated cost of one hour of backup at every site", "refs": [1]},
    {"value": "31 Jan 2027", "label": "the copper telephone network closes", "refs": [2]},
]

WHY_NOW = [
    {
        "title": "Regulation has moved to risk",
        "text": "Ofcom's June 2026 guidance asks operators for risk-based, site-by-site backup decisions rather than a fixed number of hours.",
        "refs": [3],
    },
    {
        "title": "Blanket backup is expensive",
        "text": "One hour of backup at every UK site was estimated at £0.9bn to £1.8bn. Money spent where the risk to emergency access is highest goes much further.",
        "refs": [1],
    },
    {
        "title": "999 already crosses networks",
        "text": "Emergency calls can roam onto any available network, yet each operator plans its backup alone. How operators should coordinate is still an open question.",
        "refs": [1],
    },
]
