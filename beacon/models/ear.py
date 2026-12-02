"""Emergency-Access-at-Risk (EaR): an illustrative Monte Carlo model.

The model is deliberately small and transparent so that partners can see how
each assumption moves the result. It is NOT calibrated to any operator's
network; it uses a synthetic region whose battery backup matches the national
shares Ofcom reported in February 2025 (about 20% of sites hold at least one
hour, about 5% at least six hours).

Model
-----
* A region has Z zones. Each zone has a population weight and one mast from
  each of three operators (market shares 38%, 33%, 29%).
* A storm draws, for every mast, whether it loses mains power and for how
  long. Loss of mains uses a one-factor Gaussian copula: a storm-wide factor
  (correlation rho), a zone factor and a mast factor. Durations are lognormal
  with their own correlated factors.
* A mast keeps serving while its battery lasts. It is down at hour t when the
  outage is still running at t and its (effective) autonomy is shorter than t.
* With emergency roaming, people in a zone can call 999 while ANY of the
  zone's three masts is up. Without roaming, each operator's customers need
  their own operator's mast.
* L(t) is the share of the population without 999 access at hour t.
  EaR_alpha(t) = VaR_{1-alpha}[L(t)] and the CVaR is the mean of the worst
  alpha share of storms. The guarantee "999 access for at least T hours with
  probability at least 1-alpha" holds when P(L(T) <= epsilon) >= 1-alpha.

All strategies are evaluated on the same storms (common random numbers), so
differences between them come from the strategy and not from sampling noise.
"""
from __future__ import annotations

import math
import random
from dataclasses import asdict, dataclass, fields
from functools import lru_cache
from typing import Any, Mapping

OPERATOR_SHARES = (0.38, 0.33, 0.29)
INTRA_ZONE_CORRELATION = 0.6      # share of the non-storm variance that is zone-wide
DURATION_SIGMA = 0.85             # lognormal shape of outage durations
RESTORATION_FACTOR = 0.6          # priority restoration shortens outages at designated masts
MAX_EXTRA_HOURS = 72.0            # cap on extra backup at any one mast

STRATEGIES = (
    ("baseline", "Today's backup"),
    ("uniform", "Same budget, spread evenly"),
    ("coordinated", "BEACON co-planning"),
    ("beacon", "BEACON co-planning with outage-mode control"),
)

_BOUNDS = {
    "severity": (0.0, 1.0),
    "correlation": (0.0, 0.9),
    "horizon": (6, 48),
    "alpha": (0.01, 0.2),
    "target_hours": (1, 48),
    "tolerance": (0.0, 0.5),
    "budget_hours": (0.0, 12.0),
    "stretch": (1.0, 2.5),
    "zones": (12, 96),
    "samples": (200, 2000),
    "seed": (0, 10_000_000),
}


@dataclass(frozen=True)
class EaRParams:
    """Inputs of one EaR run. Use from_mapping() to build from untrusted input."""

    severity: float = 0.6            # 0 = mild storm, 1 = extreme storm
    correlation: float = 0.5         # storm-wide correlation of mains loss and durations
    horizon: int = 24                # hours simulated after the storm hits
    alpha: float = 0.05              # tail level: EaR is the (1 - alpha) quantile
    target_hours: int = 6            # T in the guarantee
    tolerance: float = 0.05          # epsilon: acceptable share of people without 999
    roaming: bool = True             # emergency roaming between operators
    budget_hours: float = 2.0        # extra battery hours per mast, on average
    stretch: float = 1.3             # battery-life stretch from outage-mode control
    priority_restoration: bool = True
    zones: int = 48
    samples: int = 600
    seed: int = 2026

    @classmethod
    def from_mapping(cls, data: Mapping[str, Any] | None) -> "EaRParams":
        """Parse and clamp user input; unknown keys are ignored."""
        data = dict(data or {})
        values: dict[str, Any] = {}
        for f in fields(cls):
            if f.name not in data or data[f.name] in (None, ""):
                continue
            raw = data[f.name]
            if f.type in (bool, "bool"):
                values[f.name] = raw if isinstance(raw, bool) else str(raw).lower() in ("1", "true", "yes", "on")
                continue
            try:
                num = float(raw)
            except (TypeError, ValueError):
                continue
            if math.isnan(num) or math.isinf(num):
                continue
            lo, hi = _BOUNDS[f.name]
            num = min(max(num, lo), hi)
            values[f.name] = int(round(num)) if f.type in (int, "int") else num
        params = cls(**values)
        if params.target_hours > params.horizon:
            params = cls(**{**asdict(params), "target_hours": params.horizon})
        return params

    def key(self) -> tuple:
        return tuple(asdict(self).values())


def _phi(x: float) -> float:
    """Standard normal CDF."""
    return 0.5 * (1.0 + math.erf(x / math.sqrt(2.0)))


def _baseline_autonomy(rng: random.Random) -> float:
    """Battery hours for one mast: 80% under 1 h, 15% between 1 and 6 h, 5% over 6 h."""
    u = rng.random()
    if u < 0.80:
        return 0.25 + 0.75 * rng.random()
    if u < 0.95:
        return 1.0 + 5.0 * rng.random()
    return 6.0 + 6.0 * rng.random()


@lru_cache(maxsize=32)
def build_region(zones: int, seed: int) -> tuple:
    """Synthetic region: tuple of zones (population, exposure, autonomies per operator)."""
    rng = random.Random(seed)
    region = []
    for _ in range(zones):
        population = math.exp(rng.gauss(0.0, 0.8))
        exposure = 0.6 + 0.8 * rng.random()
        autonomies = tuple(_baseline_autonomy(rng) for _ in OPERATOR_SHARES)
        region.append((population, exposure, autonomies))
    return tuple(region)


@lru_cache(maxsize=32)
def draw_storms(zones: int, seed: int, samples: int, severity: float, correlation: float) -> tuple:
    """Outage duration (hours, 0 = no outage) for every mast in every storm sample."""
    region = build_region(zones, seed)
    rng = random.Random(seed * 1009 + 17)
    rho = correlation
    a, b = math.sqrt(rho), math.sqrt(1.0 - rho)
    kz, ks = math.sqrt(INTRA_ZONE_CORRELATION), math.sqrt(1.0 - INTRA_ZONE_CORRELATION)
    p_loss = 0.05 + 0.55 * severity
    mu = math.log(1.0 + 17.0 * severity ** 1.3)
    storms = []
    for _ in range(samples):
        storm_factor, duration_factor = rng.gauss(0.0, 1.0), rng.gauss(0.0, 1.0)
        row = []
        for population, exposure, autonomies in region:
            zone_loss, zone_duration = rng.gauss(0.0, 1.0), rng.gauss(0.0, 1.0)
            p_zone = min(0.95, p_loss * exposure)
            for _site in autonomies:
                latent = a * storm_factor + b * (kz * zone_loss + ks * rng.gauss(0.0, 1.0))
                if _phi(latent) < p_zone:
                    d_latent = a * duration_factor + b * (kz * zone_duration + ks * rng.gauss(0.0, 1.0))
                    row.append(math.exp(mu + DURATION_SIGMA * d_latent))
                else:
                    rng.gauss(0.0, 1.0)  # keep the random stream aligned across masts
                    row.append(0.0)
        storms.append(tuple(row))
    return tuple(storms)


def strategy_inputs(params: EaRParams, region: tuple, key: str) -> tuple[list[float], list[float]]:
    """Effective autonomy and outage-duration multiplier for every mast under a strategy."""
    n_ops = len(OPERATOR_SHARES)
    autonomy = [a for _, _, autos in region for a in autos]
    duration_mult = [1.0] * len(autonomy)
    if key == "baseline":
        return autonomy, duration_mult
    total_budget = params.budget_hours * len(autonomy)
    if key == "uniform":
        return [a + params.budget_hours for a in autonomy], duration_mult
    # Co-planning: harden ONE designated mast per zone (the one with most backup today)
    # and size its extra backup by the zone's population and storm exposure.
    weights = [pop * exp for pop, exp, _ in region]
    weight_sum = sum(weights) or 1.0
    designated = []
    for z, (_, _, autos) in enumerate(region):
        best = max(range(n_ops), key=lambda o: autos[o])
        idx = z * n_ops + best
        extra = min(MAX_EXTRA_HOURS, total_budget * weights[z] / weight_sum)
        autonomy[idx] += extra
        designated.append(idx)
    if key == "beacon":
        autonomy = [a * params.stretch for a in autonomy]
        if params.priority_restoration:
            for idx in designated:
                duration_mult[idx] = RESTORATION_FACTOR
    return autonomy, duration_mult


def _add_interval(diff: list[float], start: float, end: float, weight: float, horizon: int) -> None:
    """Add weight to integer hours t with start < t <= end (difference array)."""
    t0 = math.floor(start) + 1
    t1 = min(horizon, math.floor(end))
    if t0 > horizon or t1 < t0:
        return
    diff[t0] += weight
    diff[t1 + 1] -= weight


def loss_paths(params: EaRParams, region: tuple, storms: tuple, autonomy: list[float],
               duration_mult: list[float]) -> list[list[float]]:
    """L(t) for t = 1..horizon in every storm sample."""
    horizon = params.horizon
    n_ops = len(OPERATOR_SHARES)
    total_population = sum(pop for pop, _, _ in region)
    paths = []
    for row in storms:
        diff = [0.0] * (horizon + 2)
        for z, (population, _, _) in enumerate(region):
            base = z * n_ops
            if params.roaming:
                start, end, all_down = 0.0, math.inf, True
                for j in range(n_ops):
                    duration = row[base + j] * duration_mult[base + j]
                    backup = autonomy[base + j]
                    if duration <= backup:          # mast never goes dark in this storm
                        all_down = False
                        break
                    start, end = max(start, backup), min(end, duration)
                if all_down and end > start:
                    _add_interval(diff, start, end, population, horizon)
            else:
                for j, share in enumerate(OPERATOR_SHARES):
                    duration = row[base + j] * duration_mult[base + j]
                    backup = autonomy[base + j]
                    if duration > backup:
                        _add_interval(diff, backup, duration, population * share, horizon)
        running, path = 0.0, []
        for t in range(1, horizon + 1):
            running += diff[t]
            path.append(max(0.0, running / total_population))
        paths.append(path)
    return paths


def tail_stats(values: list[float], alpha: float) -> tuple[float, float, float]:
    """Mean, VaR_{1-alpha} and CVaR_{1-alpha} of a sample of losses."""
    ordered = sorted(values)
    n = len(ordered)
    k = min(n - 1, max(0, math.ceil((1.0 - alpha) * n) - 1))   # smallest x with F(x) >= 1 - alpha
    worst = max(1, math.ceil(alpha * n))                         # the worst alpha share of storms
    tail = ordered[n - worst:]
    return sum(ordered) / n, ordered[k], sum(tail) / len(tail)


def histogram(values: list[float], bins: int = 20) -> list[float]:
    """Share of samples in equal-width bins on [0, 1]."""
    counts = [0] * bins
    for v in values:
        counts[min(bins - 1, int(v * bins))] += 1
    n = len(values) or 1
    return [c / n for c in counts]


def simulate(params: EaRParams) -> dict:
    """Run all strategies on the same storms and return a JSON-ready summary."""
    region = build_region(params.zones, params.seed)
    storms = draw_storms(params.zones, params.seed, params.samples,
                         round(params.severity, 4), round(params.correlation, 4))
    hours = list(range(1, params.horizon + 1))
    t_index = params.target_hours - 1
    results, losses_at_t = [], {}
    for key, label in STRATEGIES:
        autonomy, duration_mult = strategy_inputs(params, region, key)
        paths = loss_paths(params, region, storms, autonomy, duration_mult)
        means, ears, cvars = [], [], []
        for t in range(params.horizon):
            mean, var, cvar = tail_stats([p[t] for p in paths], params.alpha)
            means.append(round(mean, 5))
            ears.append(round(var, 5))
            cvars.append(round(cvar, 5))
        at_t = [p[t_index] for p in paths]
        losses_at_t[key] = at_t
        prob = sum(1 for v in at_t if v <= params.tolerance) / len(at_t)
        lost_hours = sum(sum(p) for p in paths) / len(paths)
        results.append({
            "key": key,
            "label": label,
            "mean": means,
            "ear": ears,
            "cvar": cvars,
            "guarantee": {"probability": round(prob, 4), "met": prob >= 1.0 - params.alpha},
            "expected_lost_person_hours_share": round(lost_hours / params.horizon, 5),
        })
    base = results[0]["ear"][t_index]
    best = results[-1]["ear"][t_index]
    summary = {
        "ear_at_T": {r["key"]: r["ear"][t_index] for r in results},
        "cvar_at_T": {r["key"]: r["cvar"][t_index] for r in results},
        "reduction_vs_baseline": round(1.0 - best / base, 4) if base > 0 else 0.0,
        "masts": len(region) * len(OPERATOR_SHARES),
        "zones": len(region),
    }
    return {
        "params": asdict(params),
        "hours": hours,
        "strategies": results,
        "histogram": {
            "bins": [round(i / 20, 2) for i in range(21)],
            "baseline": histogram(losses_at_t["baseline"]),
            "beacon": histogram(losses_at_t["beacon"]),
        },
        "summary": summary,
        "note": "Illustrative synthetic model. Not calibrated to any operator's network.",
    }
