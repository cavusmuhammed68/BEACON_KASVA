"""Preset scenarios for the static version of the EaR Lab.

The static site cannot run Python, so build_static.py precomputes a grid of
scenarios and the browser picks the closest one.
"""
from __future__ import annotations

from itertools import product

from .ear import EaRParams, simulate

PRESET_GRID = {
    "severity": (0.3, 0.6, 0.9),
    "correlation": (0.2, 0.5, 0.8),
    "roaming": (True, False),
}

NAMED_SCENARIOS = {
    "winter-storm": {"label": "Major winter storm", "severity": 0.8, "correlation": 0.7},
    "local-fault": {"label": "Local network fault", "severity": 0.3, "correlation": 0.2},
    "national-stress": {"label": "Prolonged national stress", "severity": 0.95, "correlation": 0.85},
}


def precompute_presets(samples: int = 400) -> list[dict]:
    """Simulate every combination in PRESET_GRID with default settings otherwise."""
    presets = []
    for severity, correlation, roaming in product(*PRESET_GRID.values()):
        params = EaRParams.from_mapping({
            "severity": severity, "correlation": correlation, "roaming": roaming, "samples": samples,
        })
        presets.append(simulate(params))
    return presets


def named_scenario(name: str) -> EaRParams:
    """Parameters for one of the named scenarios; unknown names fall back to defaults."""
    spec = NAMED_SCENARIOS.get(name, {})
    return EaRParams.from_mapping({k: v for k, v in spec.items() if k != "label"})
