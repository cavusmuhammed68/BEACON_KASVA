"""Industry engagement content: sector value, engagement options, letter checklist."""
from __future__ import annotations

SECTORS = [
    {
        "key": "mno",
        "name": "Mobile network operators",
        "gain": "An open EaR toolkit that evidences the per-site risk assessments Ofcom now expects, outage-mode control tested on a 5G testbed, and a co-planning protocol that never exposes your site data.",
        "ask": "Aggregated site and backup data under NDA, advisory board seat, review of controller trials.",
    },
    {
        "key": "dno",
        "name": "Distribution network operators",
        "gain": "Telecom-aware restoration priorities: which feeders keep emergency access alive, and where shared mobile generators do the most good during a storm.",
        "ask": "Historical outage records, feeder maps for one licence area, a storm replay workshop.",
    },
    {
        "key": "energy",
        "name": "Battery, fuel-cell and hydrogen suppliers",
        "gain": "Independent laboratory validation of hybrid backup units under realistic outage profiles, and a planning model that shows where each technology pays off.",
        "ask": "A demonstration unit or technical data, engineer time for laboratory tests.",
    },
    {
        "key": "tech",
        "name": "Testbed and digital infrastructure partners",
        "gain": "Early access to outage-mode controllers and digital-twin tools, joint publications and demonstrations.",
        "ask": "Testbed time, equipment loans, neutral data brokering.",
    },
    {
        "key": "public",
        "name": "Regulators and public bodies",
        "gain": "A transparent, open model of emergency-access risk to inform guidance on backup power and coordination between operators.",
        "ask": "Observer seat on the advisory board, feedback on guidance drafts.",
    },
]

ENGAGEMENT = [
    {"name": "Advisory board", "detail": "Two to three meetings a year, about one day of staff time each."},
    {"name": "Data under agreement", "detail": "Aggregated or anonymised data shared under NDA, used only for BEACON research."},
    {"name": "Testbed and equipment", "detail": "Access to test facilities, equipment loans or demonstration units."},
    {"name": "Staff time", "detail": "Engineers or analysts joining workshops, trials or co-supervision."},
]

LETTER_CHECKLIST = [
    "Printed on company letterhead, dated, and signed by someone who can commit the stated support.",
    "Says why the problem matters to your organisation in your own words.",
    "Lists each contribution with its type, duration and an estimated value in pounds.",
    "Explains how you would use BEACON's outputs.",
    "Fits on no more than two sides of A4.",
]
