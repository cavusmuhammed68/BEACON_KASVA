"""Copy for the live visuals page. Each visual is tied to a work package and tasks."""
from __future__ import annotations

VISUALS = [
    {
        "id": "risk-twin",
        "wp": "WP1",
        "title": "Outage-risk twin: where 999 access is most at risk",
        "lead": "Two thousand random storms cross the same synthetic region. For every area, the map shows the chance that nobody there can reach 999 at the hour you choose. The estimate sharpens as storms accumulate.",
        "look_for": [
            "Areas where all three operators' masts sit on the same storm-exposed feeders turn red first.",
            "Switch to BEACON: the white dots are the designated masts, and the red areas shrink.",
            "The fan chart shows the spread across storms; the red line is EaR, the 95th percentile.",
        ],
        "tasks": "T1.1 correlated outage durations, T1.4 EaR by Monte Carlo",
    },
    {
        "id": "outage-control",
        "wp": "WP2",
        "title": "Outage-mode control: stretching one battery without losing the floor",
        "lead": "One mast site with three sectors and the same battery under three strategies. Watch which radio layers stay on, which homes stay covered, and how long each strategy keeps coverage above the certified floor.",
        "look_for": [
            "Always on keeps full service until the battery runs out, then everything goes dark at once.",
            "Rule-based sleep lasts longer but drops below the floor as soon as it switches to emergency-only.",
            "BEACON hands two sectors to neighbouring cells first, so it stays above the floor far longer.",
        ],
        "tasks": "T2.2 graph reinforcement-learning controller, T2.3 runtime assurance",
    },
    {
        "id": "co-planning",
        "wp": "WP3",
        "title": "Co-planning without sharing site data",
        "lead": "Three operators agree where to harden backup across eight areas. The coordinator only ever sees area totals and sends back one price per area; each operator answers privately from its own costs.",
        "look_for": [
            "Packets going up carry area totals; packets coming back carry prices.",
            "Bars settle at one unit of hardened backup per area, mostly from the operator for whom it is cheapest.",
            "Add privacy noise: the plan still converges, a little more slowly. That is the privacy trade-off WP3 will quantify.",
        ],
        "tasks": "T3.2 risk-constrained planning, T3.3 privacy-preserving coordination",
    },
    {
        "id": "storm-replay",
        "wp": "WP4",
        "title": "Storm replay: three days, two plans",
        "lead": "A synthetic multi-day storm replayed hour by hour. Compare the share of homes without mains power with the share that cannot reach 999, with today's backup and with BEACON.",
        "look_for": [
            "Loss of 999 lags loss of power by about an hour, as batteries run down.",
            "With BEACON, designated masts outlast the outage in most areas and are restored first.",
            "The summary gives the share of person-hours without 999 that BEACON avoids in this replay.",
        ],
        "tasks": "T4.1 storm replay with DNO records, T4.2 joint test on the 5G testbed",
    },
]
