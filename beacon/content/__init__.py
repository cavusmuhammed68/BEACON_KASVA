"""Editorial content for the BEACON website.

All text, numbers and references live in these modules so that the programme
team can update the site without touching templates or code. Every factual
statement about the UK context carries a reference id from references.py.
"""
from .project import (PROJECT, CONTRIBUTIONS, OBJECTIVES, CASCADE, WORK_PACKAGES,
                      RISKS, DATA_STATEMENT, POSITIONING)
from .team import (INVESTIGATORS, INSTITUTIONS, TRACK_RECORD, JOINT_OUTPUTS,
                   EXPERTISE_MATRIX, COLLABORATION)
from .references import REFERENCES, reference_by_id
from .evidence import EVIDENCE, WHY_NOW
from .partners import SECTORS, ENGAGEMENT, LETTER_CHECKLIST
from .visuals import VISUALS

__all__ = [
    "PROJECT", "CONTRIBUTIONS", "OBJECTIVES", "CASCADE", "WORK_PACKAGES", "RISKS",
    "DATA_STATEMENT", "POSITIONING", "INVESTIGATORS", "INSTITUTIONS", "TRACK_RECORD",
    "JOINT_OUTPUTS", "EXPERTISE_MATRIX", "COLLABORATION", "REFERENCES", "reference_by_id",
    "EVIDENCE", "WHY_NOW", "SECTORS", "ENGAGEMENT", "LETTER_CHECKLIST", "VISUALS",
]
