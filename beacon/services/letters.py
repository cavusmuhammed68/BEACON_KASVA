"""Draft letters of support for industry partners.

A partner fills in a short form; BEACON returns a draft letter as a preview, a
Word file or plain text. The partner then edits it, puts it on letterhead,
dates and signs it. The same wording is exported to JSON for the static site,
where the browser assembles the letter (see static/js/partners.js).
"""
from __future__ import annotations

import io
from typing import Any

from .security import clean_int, clean_text, valid_email

SECTOR_LABELS = {
    "mno": "a mobile network operator",
    "dno": "a distribution network operator",
    "energy": "a supplier of backup energy technology",
    "tech": "a technology and testbed organisation",
    "public": "a public body",
    "other": "an organisation with an interest in resilient communications",
}

STRINGS = {
    "letterhead": "[Place on your organisation's letterhead]",
    "date": "[Date]",
    "to": ("To: Professor Jing Jiang, Professor Hongjian Sun and Dr Adib Allahham, BEACON research team, "
           "Northumbria University and Durham University"),
    "subject": "Letter of support: BEACON, Backup-Energy-Aware Coverage for Outage-resilient Networks",
    "salutation": "Dear Professor Jiang, Professor Sun and Dr Allahham,",
    "opening": ("{organisation} is pleased to support the BEACON research programme. As {sector_label}, we "
                "have a direct interest in keeping emergency communications available through long power cuts."),
    "understanding": ("We understand that over 36 months BEACON will develop an Emergency-Access-at-Risk measure, "
                      "multi-operator backup co-planning, certified outage-mode control of radio networks and an "
                      "outage-risk digital twin, and will validate them on real storm data and a 5G testbed."),
    "offer_intro": "Subject to a collaboration agreement, {organisation} intends to contribute:",
    "advisory": "Participation in the BEACON advisory board, two to three meetings a year.",
    "data": "Data: {data_offer}, shared under a data-sharing agreement.",
    "staff": "Staff time: about {staff_days} days over the project.",
    "equipment": "Equipment or facilities: {equipment}.",
    "cash": "A cash contribution of £{cash}.",
    "no_offer": "Engagement with the project team through workshops and review of outputs.",
    "value": "We estimate the total value of our contribution at £{inkind_value} over the life of the project.",
    "benefits_default": "We expect to use BEACON's open toolkit and guidance to inform our own resilience planning.",
    "closing": "This letter confirms our support for the application and the contributions described above.",
    "signoff": "Yours sincerely,",
    "signature": "[Signature]",
}

LIMITS = {
    "organisation": 120, "contact_name": 80, "contact_role": 80, "email": 120,
    "motivation": 700, "data_offer": 240, "equipment": 240, "benefits": 700,
}


def clean_letter_form(form: Any) -> tuple[dict, dict]:
    """Return (data, errors) from a submitted form mapping."""
    data = {
        "organisation": clean_text(form.get("organisation"), LIMITS["organisation"]),
        "sector": form.get("sector") if form.get("sector") in SECTOR_LABELS else "other",
        "contact_name": clean_text(form.get("contact_name"), LIMITS["contact_name"]),
        "contact_role": clean_text(form.get("contact_role"), LIMITS["contact_role"]),
        "email": clean_text(form.get("email"), LIMITS["email"]),
        "motivation": clean_text(form.get("motivation"), LIMITS["motivation"], multiline=True),
        "advisory": str(form.get("advisory", "")).lower() in ("1", "on", "true", "yes"),
        "data_offer": clean_text(form.get("data_offer"), LIMITS["data_offer"]),
        "staff_days": clean_int(form.get("staff_days"), 0, 1000),
        "equipment": clean_text(form.get("equipment"), LIMITS["equipment"]),
        "cash": clean_int(form.get("cash"), 0, 10_000_000),
        "inkind_value": clean_int(form.get("inkind_value"), 0, 10_000_000),
        "benefits": clean_text(form.get("benefits"), LIMITS["benefits"], multiline=True),
    }
    errors = {}
    if not data["organisation"]:
        errors["organisation"] = "Enter your organisation's name."
    if not data["contact_name"]:
        errors["contact_name"] = "Enter the name of the person who will sign."
    if not data["contact_role"]:
        errors["contact_role"] = "Enter the signatory's job title."
    if data["email"] and not valid_email(data["email"]):
        errors["email"] = "Enter an email address like name@company.co.uk, or leave it blank."
    return data, errors


def _money(value: int) -> str:
    return f"{value:,}"


def letter_blocks(data: dict) -> list[dict]:
    """Ordered blocks of the letter: meta, heading, paragraph or bullets."""
    fmt = {
        "organisation": data["organisation"],
        "sector_label": SECTOR_LABELS.get(data["sector"], SECTOR_LABELS["other"]),
        "data_offer": data.get("data_offer", ""),
        "staff_days": data.get("staff_days", 0),
        "equipment": data.get("equipment", ""),
        "cash": _money(data.get("cash", 0)),
        "inkind_value": _money(data.get("inkind_value", 0)),
    }
    s = {k: v.format(**fmt) for k, v in STRINGS.items()}
    blocks = [
        {"kind": "meta", "text": s["letterhead"]},
        {"kind": "meta", "text": s["date"]},
        {"kind": "para", "text": s["to"]},
        {"kind": "heading", "text": s["subject"]},
        {"kind": "para", "text": s["salutation"]},
        {"kind": "para", "text": s["opening"]},
    ]
    if data.get("motivation"):
        blocks.append({"kind": "para", "text": data["motivation"]})
    blocks.append({"kind": "para", "text": s["understanding"]})
    offers = []
    if data.get("advisory"):
        offers.append(s["advisory"])
    if data.get("data_offer"):
        offers.append(s["data"])
    if data.get("staff_days"):
        offers.append(s["staff"])
    if data.get("equipment"):
        offers.append(s["equipment"])
    if data.get("cash"):
        offers.append(s["cash"])
    blocks.append({"kind": "para", "text": s["offer_intro"]})
    blocks.append({"kind": "bullets", "items": offers or [s["no_offer"]]})
    if data.get("inkind_value"):
        blocks.append({"kind": "para", "text": s["value"]})
    blocks.append({"kind": "para", "text": data.get("benefits") or s["benefits_default"]})
    blocks.append({"kind": "para", "text": s["closing"]})
    blocks.append({"kind": "para", "text": s["signoff"]})
    signature = [s["signature"], data["contact_name"], data["contact_role"], data["organisation"]]
    if data.get("email"):
        signature.append(data["email"])
    blocks.append({"kind": "signature", "items": signature})
    return blocks


def letter_text(blocks: list[dict]) -> str:
    lines: list[str] = []
    for block in blocks:
        if block["kind"] == "bullets":
            lines.extend(f"  - {item}" for item in block["items"])
        elif block["kind"] == "signature":
            lines.extend(block["items"])
        else:
            lines.append(block["text"])
        lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def letter_docx(blocks: list[dict]) -> bytes:
    """Word version of the letter (requires python-docx)."""
    from docx import Document
    from docx.shared import Pt, RGBColor, Cm

    document = Document()
    section = document.sections[0]
    section.left_margin = section.right_margin = Cm(2.2)
    section.top_margin = section.bottom_margin = Cm(2.0)
    style = document.styles["Normal"]
    style.font.name = "Arial"
    style.font.size = Pt(11)
    for block in blocks:
        if block["kind"] == "meta":
            run = document.add_paragraph().add_run(block["text"])
            run.italic = True
            run.font.color.rgb = RGBColor(0x6B, 0x72, 0x80)
        elif block["kind"] == "heading":
            run = document.add_paragraph().add_run(block["text"])
            run.bold = True
            run.font.size = Pt(12)
        elif block["kind"] == "bullets":
            for item in block["items"]:
                document.add_paragraph(item, style="List Bullet")
        elif block["kind"] == "signature":
            para = document.add_paragraph()
            for i, item in enumerate(block["items"]):
                run = para.add_run(item)
                if i == 0:
                    run.italic = True
                    run.font.color.rgb = RGBColor(0x6B, 0x72, 0x80)
                if i < len(block["items"]) - 1:
                    run.add_break()
        else:
            document.add_paragraph(block["text"])
    buffer = io.BytesIO()
    document.save(buffer)
    return buffer.getvalue()


def template_spec() -> dict:
    """Wording and labels for the browser-side builder on the static site."""
    return {"strings": STRINGS, "sectors": SECTOR_LABELS, "limits": LIMITS}


def safe_filename(organisation: str) -> str:
    stem = "".join(ch if ch.isalnum() else "_" for ch in organisation)[:40].strip("_") or "partner"
    return f"BEACON_letter_of_support_{stem}"
