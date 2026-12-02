"""Programme content: research question, contributions, work packages, risks.

Text mirrors the two-page BEACON outline. Month numbers refer to a 36-month
programme. Colours are the work-package colours used across the site and in
the architecture figure.
"""
from __future__ import annotations

PROJECT = {
    "acronym": "BEACON",
    "title": "Backup-Energy-Aware Coverage for Outage-resilient Networks",
    "strapline": "AI digital twins and multi-operator planning to keep UK 999 access alive in power cuts",
    "duration_months": 36,
    "status": "Proposal in preparation for an EPSRC standard research grant",
    "budget": "About £1M full economic cost",
    "institutions": ["Northumbria University", "Durham University"],
    "research_question": (
        "When the grid fails, how can the UK's mobile networks keep 999 access alive for the "
        "longest time at the lowest cost, by deciding where to place which backup energy, how to "
        "reconfigure the radio network in outage mode, and how competing operators should "
        "coordinate, under uncertain, correlated power-cut risk and with a quantified guarantee?"
    ),
    "guarantee": "999 access for at least T hours with probability at least 1-α",
}

# The four contributions are BEACON's own: they carry no citations by design.
CONTRIBUTIONS = [
    {
        "key": "ear",
        "title": "Emergency-Access-at-Risk (EaR)",
        "wp": "WP1",
        "text": (
            "A tail-risk measure (VaR and CVaR) of how many people could lose 999 access, hour by "
            "hour, as correlated grid outages drain mast batteries. It extends population-level "
            "resilience metrics with time-resolved backup depletion."
        ),
    },
    {
        "key": "coplan",
        "title": "Multi-operator backup co-planning",
        "wp": "WP3",
        "text": (
            "Network-wide, risk-constrained planning of where to place which backup energy, from "
            "lithium-ion to fuel-cell and hydrogen hybrids, across competing operators. A "
            "privacy-preserving protocol means no operator has to reveal its site data."
        ),
    },
    {
        "key": "control",
        "title": "Certified outage-mode control",
        "wp": "WP2",
        "text": (
            "Learning-based radio reconfiguration that stretches battery life during an outage, "
            "wrapped in runtime assurance so that an emergency-access floor holds even when the "
            "outage lasts longer than forecast."
        ),
    },
    {
        "key": "twin",
        "title": "Outage-risk digital twin",
        "wp": "WP1",
        "text": (
            "A DNO-linked twin that turns outage records, weather and mast-feeder maps into "
            "calibrated, spatially correlated outage-duration forecasts for every mast."
        ),
    },
]

OBJECTIVES = [
    ("O1", "Build the outage-risk twin and the EaR metric from DNO and weather data."),
    ("O2", "Develop certified outage-mode radio control."),
    ("O3", "Develop risk-constrained, privacy-preserving multi-operator, multi-vector backup co-planning."),
    ("O4", "Validate the joint system on a 5G testbed with hardware-in-the-loop backup units."),
    ("O5", "Release an open EaR toolkit and guidance for Ofcom, operators and DNOs."),
]

# A real sequence (hours into an outage), so numbered markers are meaningful here.
CASCADE = [
    {
        "marker": "Hour 0",
        "title": "Mains power fails at many masts at once",
        "text": (
            "Storms cut whole feeders. Outages are spatially correlated, so neighbouring masts of "
            "different operators often lose mains together."
        ),
        "refs": [],
        "tone": "grid",
    },
    {
        "marker": "Hour 1",
        "title": "Most masts are already on borrowed time",
        "text": "Only about 20% of UK mobile sites hold at least one hour of battery backup.",
        "refs": [1],
        "tone": "amber",
    },
    {
        "marker": "Hour 6",
        "title": "Coverage holes open",
        "text": (
            "About 5% of sites hold six hours or more. Where every operator's mast in an area has "
            "gone dark, nobody there can reach 999."
        ),
        "refs": [1],
        "tone": "signal",
    },
    {
        "marker": "31 Jan 2027",
        "title": "Landlines stop being a fallback",
        "text": (
            "The copper telephone network closes. Digital landlines need mains power or a "
            "battery, so reliance on mobile networks in a power cut keeps rising."
        ),
        "refs": [2],
        "tone": "ink",
    },
]

WORK_PACKAGES = [
    {
        "id": "WP1",
        "title": "Outage-risk twin and EaR",
        "short": "Outage-risk twin and EaR",
        "lead": "jiang",
        "start": 1,
        "end": 12,
        "color": "#2F5D9F",
        "summary": "Turns grid, weather and mast data into correlated outage forecasts and the EaR metric.",
        "tasks": [
            ("T1.1", "Correlated outage-duration model: hierarchical Bayesian survival model (alternative: spatio-temporal graph neural network) on DNO and Ofgem outage records and Met Office data."),
            ("T1.2", "Mast-feeder assignment: probabilistic mapping from open mast locations and DNO asset maps, with the mapping uncertainty carried into EaR."),
            ("T1.3", "999 reachability maps per operator from open coverage data, including emergency roaming."),
            ("T1.4", "EaR by Monte Carlo simulation with importance sampling for tail events."),
        ],
        "deliverables": [("D1.1", "EaR tool, version 1", 12)],
    },
    {
        "id": "WP2",
        "title": "Certified outage-mode AI control",
        "short": "Outage-mode AI control",
        "lead": "sun",
        "start": 7,
        "end": 30,
        "color": "#3C7A4F",
        "summary": "Stretches battery life through radio reconfiguration without losing an emergency-access floor.",
        "tasks": [
            ("T2.1", "RAN power model calibrated on an open-source 5G testbed (srsRAN or OpenAirInterface) with power metering."),
            ("T2.2", "Graph reinforcement-learning controller: layer and carrier shutdown, power and tilt, handover to neighbours and an emergency-only mode; baselines are rule-based sleep and model predictive control."),
            ("T2.3", "Runtime assurance: digital-twin what-if analysis plus a conformal-calibrated coverage floor, falling back to a rule-based emergency mode when uncertainty is high."),
            ("T2.4", "Fallback layer: capacity of satellite direct-to-device links for 999 voice and SMS."),
        ],
        "deliverables": [("D2.1", "Journal paper", 20), ("D2.2", "Controller and hardware-in-the-loop results", 30)],
    },
    {
        "id": "WP3",
        "title": "Multi-operator, multi-vector backup co-planning",
        "short": "Backup co-planning",
        "lead": "allahham",
        "start": 7,
        "end": 30,
        "color": "#3C7A4F",
        "summary": "Decides where to place which backup energy across operators, against the EaR target.",
        "tasks": [
            ("T3.1", "Backup technology models and laboratory tests: lithium-ion, fuel-cell and hydrogen hybrids, long-duration storage; cost, life and emissions."),
            ("T3.2", "Two-stage stochastic mixed-integer programme minimising cost subject to an EaR (CVaR) limit (alternative: greedy submodular selection)."),
            ("T3.3", "Privacy-preserving coordination: operators share only aggregated or obfuscated site data (ADMM with differential privacy), benchmarked against a centralised plan."),
            ("T3.4", "Restoration priority: feeder priority for critical masts and shared mobile-generator dispatch with DNO data."),
        ],
        "deliverables": [("D3.1", "Journal paper", 20), ("D3.2", "Planning tool and hybrid-unit demonstration", 30)],
    },
    {
        "id": "WP4",
        "title": "Validation and guidance",
        "short": "Validation and guidance",
        "lead": "all",
        "start": 25,
        "end": 36,
        "color": "#C2652A",
        "summary": "Tests the joint plan and controller on real storm data and a 5G testbed, then publishes the toolkit.",
        "tasks": [
            ("T4.1", "Replay a storm outage cluster (for example Storm Arwen) with DNO records."),
            ("T4.2", "Joint plan and controller test on a 5G standalone testbed with a battery emulator (power and communications co-simulation)."),
            ("T4.3", "Open EaR toolkit and guidance for Ofcom, operators and DNOs."),
        ],
        "deliverables": [("D4.1", "Validation report", 32), ("D4.2", "Toolkit and guidance", 36)],
    },
]

RISKS = [
    ("Access to operator site data", "Scenarios from published Ofcom statistics and synthetic sites; data shared under NDA and in aggregated form; Digital Catapult as a neutral broker."),
    ("Coverage of DNO outage data", "Ofgem statistics, weather data and synthetic completion, with the remaining uncertainty reported through EaR."),
    ("Safety of the learned controller", "Runtime assurance with a rule-based fallback (T2.3); every controller is verified on the testbed before any field claim."),
    ("Regulatory change", "A modular risk target, so fixed-hours or risk-based rules plug into the same planner."),
]

DATA_STATEMENT = (
    "BEACON uses no personal data. Operator site data stay under non-disclosure agreements and are "
    "used only in aggregated or obfuscated form; the co-planning protocol is designed so that no "
    "operator sees another operator's sites."
)

# Gap analysis. Ratings: 2 = addressed, 1 = partly addressed, 0 = not addressed.
# Based on a structured search (IEEE Xplore, arXiv, Crossref; November 2026) and the
# papers' published abstracts.
POSITIONING = {
    "columns": [
        ("grid", "Grid-outage risk"),
        ("multi", "Multiple operators"),
        ("emergency", "Emergency-access objective"),
        ("tail", "Tail-risk measure"),
        ("planning", "Backup planning"),
        ("control", "Outage-mode control"),
        ("guarantee", "Guarantee"),
    ],
    "rows": [
        {"ref": 4, "label": "Tower-level backup sharing", "scores": {"multi": 2, "planning": 2, "emergency": 1}},
        {"ref": 5, "label": "Battery allocation from outage traces", "scores": {"grid": 1, "planning": 2}},
        {"ref": 6, "label": "Backup allocation with reliability limits", "scores": {"planning": 2, "guarantee": 1}},
        {"ref": 7, "label": "Network-level power reserves", "scores": {"grid": 1, "planning": 2}},
        {"ref": 8, "label": "Rule-based disaster operation", "scores": {"emergency": 2, "control": 2}},
        {"ref": 9, "label": "RL layer management in O-RAN", "scores": {"control": 2}},
        {"ref": 10, "label": "National-roaming resilience", "scores": {"multi": 2, "emergency": 1, "grid": 1}},
        {"ref": 11, "label": "Digital twin for multi-hazard risk", "scores": {"grid": 1}},
        {"ref": 12, "label": "Safe RL for O-RAN energy", "scores": {"tail": 1, "control": 1, "guarantee": 1}},
    ],
    "beacon": {"grid": 2, "multi": 2, "emergency": 2, "tail": 2, "planning": 2, "control": 2, "guarantee": 2},
}
