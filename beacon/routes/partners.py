"""Industry forms: draft letter of support and expression of interest."""
from __future__ import annotations

from flask import (Blueprint, Response, abort, current_app, redirect, render_template, request,
                   url_for)

from ..content import ENGAGEMENT, LETTER_CHECKLIST, SECTORS
from ..services.letters import (SECTOR_LABELS, clean_letter_form, letter_blocks, letter_docx,
                                letter_text, safe_filename)
from ..services.security import clean_text, valid_email, validate_csrf

bp = Blueprint("partners", __name__)

INTEREST_OPTIONS = [e["name"] for e in ENGAGEMENT] + ["Letter of support"]


def _page(**context):
    defaults = dict(page_id="partners", sectors=SECTORS, engagement=ENGAGEMENT, checklist=LETTER_CHECKLIST,
                    sector_labels=SECTOR_LABELS, letter_spec_json=None, form={}, errors={},
                    interest_errors={}, interest_form={})
    defaults.update(context)
    return render_template("partners.html", **defaults)


@bp.post("/letter")
def letter():
    if not validate_csrf(request.form.get("csrf")):
        abort(400)
    data, errors = clean_letter_form(request.form)
    if errors:
        return _page(form=data, errors=errors), 422
    action = request.form.get("action", "preview")
    if action == "edit":
        return _page(form=data)
    blocks = letter_blocks(data)
    filename = safe_filename(data["organisation"])
    if action == "docx":
        return Response(letter_docx(blocks),
                        mimetype="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                        headers={"Content-Disposition": f'attachment; filename="{filename}.docx"'})
    if action == "txt":
        return Response(letter_text(blocks), mimetype="text/plain; charset=utf-8",
                        headers={"Content-Disposition": f'attachment; filename="{filename}.txt"'})
    return render_template("letter_preview.html", page_id="partners", blocks=blocks, form=data)


@bp.post("/interest")
def interest():
    if not validate_csrf(request.form.get("csrf")):
        abort(400)
    form = {
        "name": clean_text(request.form.get("name"), 80),
        "organisation": clean_text(request.form.get("organisation"), 120),
        "role": clean_text(request.form.get("role"), 80),
        "email": clean_text(request.form.get("email"), 120),
        "sector": request.form.get("sector") if request.form.get("sector") in SECTOR_LABELS else "other",
        "interests": ", ".join(i for i in request.form.getlist("interests") if i in INTEREST_OPTIONS),
        "message": clean_text(request.form.get("message"), 1000, multiline=True),
    }
    errors = {}
    if not form["name"]:
        errors["name"] = "Enter your name."
    if not form["organisation"]:
        errors["organisation"] = "Enter your organisation."
    if not valid_email(form["email"]):
        errors["email"] = "Enter an email address like name@company.co.uk."
    if errors:
        return _page(interest_form=form, interest_errors=errors), 422
    current_app.extensions["interest_store"].add(form)
    return redirect(url_for("partners.thanks"))


@bp.get("/thanks")
def thanks():
    return render_template("thanks.html", page_id="partners")
