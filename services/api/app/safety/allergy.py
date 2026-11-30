"""Deterministic allergy check.

A small, explicit rule table, not an LLM: an allergy miss is the most dangerous
error the product can make, so it must not depend on model judgement. The full
Safety agent (interactions, dose limits, drug database via MCP) is Week 3.
"""

from dataclasses import dataclass

# Allergy name (as doctors record it) -> drug class label and its members (generic names).
# Ordered so the alert always names the same member. Specific names come before
# "penicillin" itself, which also matches inside "benzylpenicillin".
ALLERGY_CLASSES: dict[str, tuple[str, tuple[str, ...]]] = {
    "penicillin": (
        "penicillin",
        (
            "amoxicillin",
            "ampicillin",
            "co-amoxiclav",
            "flucloxacillin",
            "cloxacillin",
            "piperacillin",
            "benzylpenicillin",
            "phenoxymethylpenicillin",
            "penicillin",
        ),
    ),
    "sulfa": ("sulfonamide", ("sulfamethoxazole", "co-trimoxazole", "sulfasalazine", "sulfadiazine")),
    "nsaid": ("NSAID", ("ibuprofen", "diclofenac", "naproxen", "aspirin", "mefenamic acid", "ketorolac")),
    "aspirin": ("NSAID", ("aspirin", "acetylsalicylic acid")),
}

ALIASES = {"sulpha": "sulfa", "sulfonamide": "sulfa", "nsaids": "nsaid", "penicillins": "penicillin"}


@dataclass
class AllergyHit:
    allergy: str
    member: str
    drug_class: str


def check_allergy(generic: str, allergies: list[str]) -> AllergyHit | None:
    name = generic.lower()
    for raw in allergies:
        key = ALIASES.get(raw.strip().lower(), raw.strip().lower())
        drug_class, members = ALLERGY_CLASSES.get(key, (raw.strip(), (key,)))
        for member in members:
            if member and member in name:
                return AllergyHit(allergy=raw.strip(), member=member, drug_class=drug_class)
    return None
