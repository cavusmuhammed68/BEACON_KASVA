"""JSON API used by the EaR Lab and by anyone who wants the numbers behind the site."""
from __future__ import annotations

from flask import Blueprint, current_app, jsonify, request

from ..content import WORK_PACKAGES
from ..models.ear import EaRParams, simulate
from ..models.scenarios import NAMED_SCENARIOS, named_scenario
from ..services.live_outages import get_live

bp = Blueprint("api", __name__)


@bp.get("/health")
def health():
    return jsonify(status="ok")


@bp.route("/ear", methods=["GET", "POST"])
def ear():
    """Run the EaR model. Accepts JSON (POST) or query parameters (GET)."""
    payload = request.get_json(silent=True) if request.method == "POST" else request.args
    params = EaRParams.from_mapping(payload)
    limit = current_app.config["EAR_MAX_SAMPLES"]
    if params.samples > limit:
        params = EaRParams.from_mapping({**params.__dict__, "samples": limit})
    return jsonify(simulate(params))


@bp.get("/ear/scenarios")
def scenarios():
    return jsonify({key: spec["label"] for key, spec in NAMED_SCENARIOS.items()})


@bp.get("/ear/scenarios/<name>")
def scenario(name: str):
    if name not in NAMED_SCENARIOS:
        return jsonify(error=f"Unknown scenario '{name}'. Use /api/ear/scenarios for the list."), 404
    return jsonify(simulate(named_scenario(name)))


@bp.get("/live-outages")
def live_outages():
    """Live power cuts from three DNO open data portals, cached for five minutes."""
    response = jsonify(get_live(use_network=current_app.config.get("LIVE_DATA", False)))
    response.headers["Cache-Control"] = "no-store"
    return response


@bp.get("/work-packages")
def work_packages():
    return jsonify(WORK_PACKAGES)
