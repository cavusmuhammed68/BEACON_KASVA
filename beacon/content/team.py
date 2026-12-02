"""Investigators, institutions and collaboration record.

Track-record items are taken from the team's SAT-Guard application to UKRI
(2024) and the 2026 BEACON strawman; update titles and grants here when they
change.
"""
from __future__ import annotations

INSTITUTIONS = [
    {"name": "Northumbria University", "city": "Newcastle upon Tyne", "role": "WP1 and WP3 lead; outage-risk twin, co-planning, laboratory demonstration"},
    {"name": "Durham University", "city": "Durham", "role": "WP2 lead; 6G and satellite-terrestrial networks, power and communications co-simulation"},
]

INVESTIGATORS = [
    {
        "key": "jiang",
        "name": "Professor Jing Jiang",
        "short": "Jiang",
        "institution": "Northumbria University",
        "beacon_role": "Leads WP1: outage-risk twin and EaR",
        "expertise": [
            "Data-driven energy scheduling and AI for smart grids",
            "Digital twins for decentralised energy systems",
            "Edge, fog and cloud AI resource allocation for 6G",
        ],
        "record": [
            "Northumbria PI on UKRI VPP-WARD (EP/Y005376/1) and EU TESTBED2 (grant 872172)",
            "Co-lead of the EPSRC SAT-Guard project on satellite-aided grid resilience",
        ],
        "initials": "JJ",
    },
    {
        "key": "sun",
        "name": "Professor Hongjian Sun",
        "short": "Sun",
        "institution": "Durham University",
        "beacon_role": "Leads WP2: certified outage-mode AI control",
        "expertise": [
            "Smart grids and virtual power plants",
            "6G and integrated satellite-terrestrial networks",
            "Power and ICT co-simulation testbeds",
        ],
        "record": [
            "Project lead of the EPSRC SAT-Guard project",
            "PI of UKRI VPP-WARD (EP/Y005376/1, £1.8M) and EU TESTBED2 (grant 872172, €1.4M)",
            "Co-lead of the DSIT/EPSRC communications hub CHEDDAR (EP/Y037421/1, EP/X040518/1)",
        ],
        "initials": "HS",
    },
    {
        "key": "allahham",
        "name": "Dr Adib Allahham",
        "short": "Allahham",
        "institution": "Northumbria University",
        "beacon_role": "Leads WP3: multi-operator, multi-vector backup co-planning",
        "expertise": [
            "Electricity distribution networks and smart grids",
            "Multi-vector energy systems including hydrogen",
            "Laboratory demonstration of energy technologies",
        ],
        "record": [
            "Assistant Professor, School of Engineering, Physics and Mathematics",
            "Co-author with Jiang and Sun on climate-aware digital twins (Applied Energy, 2026)",
        ],
        "initials": "AA",
    },
]

# Who brings what to which work package: "lead", "core" or "" (no role).
EXPERTISE_MATRIX = {
    "work_packages": ["WP1", "WP2", "WP3", "WP4"],
    "rows": [
        {"key": "jiang", "roles": {"WP1": "lead", "WP2": "core", "WP3": "core", "WP4": "lead"}},
        {"key": "sun", "roles": {"WP1": "core", "WP2": "lead", "WP3": "", "WP4": "lead"}},
        {"key": "allahham", "roles": {"WP1": "core", "WP2": "", "WP3": "lead", "WP4": "lead"}},
    ],
}

TRACK_RECORD = [
    {"name": "VPP-WARD", "funder": "UKRI EPSRC", "id": "EP/Y005376/1", "topic": "AI for net zero with virtual power plants", "link": "Durham and Northumbria"},
    {"name": "TESTBED2", "funder": "EU Horizon 2020", "id": "872172", "topic": "ICT in power grids", "link": "Durham and Northumbria"},
    {"name": "SAT-Guard", "funder": "UKRI EPSRC", "id": "2025 to 2027", "topic": "Satellite-aided resilience of energy services under climate hazards", "link": "Durham and Northumbria"},
]

JOINT_OUTPUTS = [
    {
        "authors": "M. Cavus, J. Jiang, A. Allahham and H. Sun",
        "title": "A physics-informed machine learning framework for climate-aware digital twins in decentralised energy systems",
        "venue": "Applied Energy, vol. 416, art. 128013, 2026",
        "doi": "10.1016/j.apenergy.2026.128013",
    }
]

COLLABORATION = [
    "One shared digital twin and code base across all four work packages, owned jointly.",
    "Monthly work-package lead meetings and a quarterly advisory board with industry partners.",
    "WP2 and WP3 run in parallel with equal resources: one researcher each, 24 months each.",
    "Every result is replayed on real storm data and the 5G testbed in WP4 before it is published.",
]
