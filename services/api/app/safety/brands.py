"""Brand -> generic lookup from data/drugs/brands.csv.

The model must not be trusted to know Pakistani brand names: in evals it turned
"Risek" (omeprazole) into "Risedronate", a different drug. When the brand is in
the dictionary, code sets the generic. When it isn't, the doctor is asked to
check the generic name. This is the first piece of the Week 3 drug lookup tool.
"""

import csv
import re
from functools import lru_cache
from pathlib import Path

BRANDS_CSV = Path(__file__).resolve().parents[4] / "data" / "drugs" / "brands.csv"

# Words that describe the form, not the brand: "Augmentin syrup" -> "augmentin".
FORM_WORDS = (
    r"\b(syrup|susp(ension)?|tab(let)?s?|cap(sule)?s?|inhaler|eye|ear|drops?|cream|ointment|gel"
    r"|ds|xr|sr|forte|injection|inj)\b"
)


@lru_cache
def _table() -> dict[str, str]:
    with BRANDS_CSV.open() as f:
        return {row["brand"].lower(): row["generic"] for row in csv.DictReader(f)}


def normalise_brand(name: str) -> str:
    s = re.sub(FORM_WORDS, " ", name.lower())
    s = re.sub(r"[\d.]+\s*(mg|mcg|g|ml)?", " ", s)
    return " ".join(s.split())


def generic_for(name: str | None) -> str | None:
    """Generic name for a brand as spoken, or None if the brand isn't known."""
    if not name:
        return None
    return _table().get(normalise_brand(name))
