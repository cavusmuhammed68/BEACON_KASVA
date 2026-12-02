"""Quantitative models behind the EaR Lab and the work-plan chart."""
from .ear import EaRParams, simulate, STRATEGIES
from .scenarios import precompute_presets, PRESET_GRID
from .gantt import gantt_svg

__all__ = ["EaRParams", "simulate", "STRATEGIES", "precompute_presets", "PRESET_GRID", "gantt_svg"]
