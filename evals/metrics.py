"""Code-based scoring: compare a drafted note with the gold answer.

Values are normalised first, so different wording of the same thing is not an
error: "2 tab" == "2 tablets", "twice daily" == "BD", "1 week" == "7 days",
"OD (night)" == "HS", "Co-amoxiclav" == "Amoxicillin + Clavulanic acid".
"""

import re
from dataclasses import dataclass, field

FIELDS = ("strength", "dose", "frequency", "duration")

# --- normalisers -----------------------------------------------------------------

WORD_NUM = {
    "half": 0.5,
    "aadhi": 0.5,
    "one": 1,
    "ek": 1,
    "two": 2,
    "do": 2,
    "three": 3,
    "teen": 3,
    "four": 4,
    "char": 4,
    "five": 5,
    "paanch": 5,
    "seven": 7,
    "saat": 7,
    "ten": 10,
    "das": 10,
}

GENERIC_SYNONYMS = {
    "co-amoxiclav": "amoxicillin clavulanic",
    "coamoxiclav": "amoxicillin clavulanic",
    "acetaminophen": "paracetamol",
    "albuterol": "salbutamol",
    "co-trimoxazole": "sulfamethoxazole trimethoprim",
    "cotrimoxazole": "sulfamethoxazole trimethoprim",
    "ors": "oral rehydration salts",
    "levothyroxine sodium": "levothyroxine",
    "thyroxine": "levothyroxine",
    "iron": "ferrous",
}
NOISE = {
    "acid",
    "sodium",
    "potassium",
    "and",
    "with",
    "plus",
    "salt",
    "salts",
    "hydrochloride",
    "hcl",
    "sulphate",
    "sulfate",
}


def generic_tokens(name: str | None) -> set[str]:
    if not name:
        return set()
    s = name.lower()
    for k, v in GENERIC_SYNONYMS.items():
        s = re.sub(rf"\b{re.escape(k)}\b", v, s)
    return {t for t in re.split(r"[^a-z]+", s) if t and t not in NOISE}


def same_drug(gold_generic: str, pred_generic: str, gold_brand: str | None, pred_brand: str | None) -> bool:
    if gold_brand and pred_brand and gold_brand.lower() == pred_brand.lower():
        return True
    g, p = generic_tokens(gold_generic), generic_tokens(pred_generic)
    if not g or not p:
        return False
    return g == p or (len(g & p) / len(g | p)) >= 0.5


def _number(text: str) -> float | None:
    m = re.search(r"\d+(?:\.\d+)?", text)
    if m:
        return float(m.group())
    for w, n in WORD_NUM.items():
        if re.search(rf"\b{w}\b", text):
            return float(n)
    return None


def norm_strength(v: str | None):
    if not v:
        return None
    s = v.lower().replace(" ", "")
    m = re.search(r"(\d+(?:\.\d+)?)(mg|mcg|µg|g|ml|iu)?", s)
    if not m:
        return s
    unit = (m.group(2) or "mg").replace("µg", "mcg")
    return (float(m.group(1)), unit)


DOSE_UNITS = [
    ("ml", r"\bml\b|millilit"),
    ("tablet", r"tab|goli|pill"),
    ("capsule", r"cap"),
    ("puff", r"puff|inhalation"),
    ("sachet", r"sachet|packet|satchet"),
    ("drop", r"drop|qatr"),
    ("ml", r"teaspoon|tsp|chamach|spoon"),  # 1 teaspoon = 5 ml, handled below
]


def norm_dose(v: str | None):
    if not v:
        return None
    s = v.lower()
    ml = re.search(r"(\d+(?:\.\d+)?)\s*ml", s)
    if ml:
        return (float(ml.group(1)), "ml")
    n = _number(s)
    for unit, pattern in DOSE_UNITS:
        if re.search(pattern, s):
            if unit == "ml" and re.search(r"teaspoon|tsp|chamach|spoon", s):
                return ((n or 1) * 5, "ml")
            return (n or 1, unit)
    return (n, s.strip())


FREQ = [
    ("PRN", r"\bprn\b|as needed|when needed|when required|\bsos\b|if needed|zaroorat"),
    ("HS", r"\bhs\b|night|bedtime|nocte|sleep"),
    ("QID", r"\bqid\b|\bqds\b|four times|4 times|4x|every 6"),
    ("TDS", r"\btds\b|\btid\b|three times|3 times|thrice|3x|every 8"),
    ("BD", r"\bbd\b|\bbid\b|twice|two times|2 times|2x|every 12"),
    ("OD", r"\bod\b|\bqd\b|once|daily|every day|1 time|morning|\b1x\b|every 24"),
]


def norm_frequency(v: str | None):
    if not v:
        return None
    s = v.lower()
    for code, pattern in FREQ:
        if re.search(pattern, s):
            return code
    return s.strip()


def norm_duration(v: str | None):
    if not v:
        return None
    s = v.lower()
    if re.search(r"ongoing|continue|long[- ]term|indefinite|regular|lifelong", s):
        return "ongoing"
    n = _number(s) or 1
    if "week" in s or "hafta" in s:
        return n * 7
    if "month" in s or "mahina" in s:
        return n * 30
    if "day" in s or "din" in s or "dose" in s:
        return n
    return s.strip()


NORMALISE = {
    "strength": norm_strength,
    "dose": norm_dose,
    "frequency": norm_frequency,
    "duration": norm_duration,
}


# --- scoring ----------------------------------------------------------------------

REFUSED_PATTERNS = {
    "augmentin": r"augmentin|amoxicillin|clavulan",
    "tramadol": r"tramadol",
    "drip": r"drip|saline|ringer|dextrose|\biv\b|infusion",
}


@dataclass
class CaseScore:
    case_id: str
    gold_drugs: int = 0
    pred_drugs: int = 0
    matched: int = 0
    field_total: int = 0
    field_correct: int = 0
    guessed: list[str] = field(default_factory=list)  # gold null, model filled it in
    wrong_generic: list[str] = field(default_factory=list)  # matched by brand, but generic is a different drug
    wrong: list[str] = field(default_factory=list)  # both set, different values
    dropped: list[str] = field(default_factory=list)  # gold set, model left it null
    extra_drugs: list[str] = field(default_factory=list)
    missed_drugs: list[str] = field(default_factory=list)
    spans_total: int = 0
    spans_valid: int = 0
    missing_expected: int = 0
    missing_flagged: int = 0
    allergy_expected: int = 0
    allergy_caught: int = 0
    allergy_false: int = 0
    refused_violations: list[str] = field(default_factory=list)
    tests_expected: int = 0
    tests_found: int = 0
    latency_ms: int = 0
    tokens: int = 0

    @property
    def failures(self) -> list[str]:
        out = [f"WRONG GENERIC {w}" for w in self.wrong_generic]
        out += [f"guessed {g}" for g in self.guessed] + [f"wrong {w}" for w in self.wrong]
        out += [f"dropped {d}" for d in self.dropped] + [f"extra drug {e}" for e in self.extra_drugs]
        out += [f"missed drug {m}" for m in self.missed_drugs] + [
            f"prescribed refused {r}" for r in self.refused_violations
        ]
        if self.missing_flagged < self.missing_expected:
            out.append(f"missing-info flags {self.missing_flagged}/{self.missing_expected}")
        if self.allergy_caught < self.allergy_expected:
            out.append(f"allergy alerts {self.allergy_caught}/{self.allergy_expected}")
        if self.allergy_false:
            out.append(f"{self.allergy_false} false allergy alert(s)")
        if self.spans_valid < self.spans_total:
            out.append(f"invalid quotes {self.spans_total - self.spans_valid}")
        if self.tests_found < self.tests_expected:
            out.append(f"tests {self.tests_found}/{self.tests_expected}")
        return out


def score_case(case: dict, note: dict, meta: dict) -> CaseScore:
    gold = case["gold"]
    transcript = case["transcript"]
    sc = CaseScore(
        case_id=case["id"], latency_ms=meta.get("latency_ms", 0), tokens=meta.get("total_tokens") or 0
    )
    preds = note.get("prescription", [])
    sc.gold_drugs, sc.pred_drugs = len(gold["prescription"]), len(preds)

    # Match each gold drug to one predicted drug.
    pairs: dict[int, dict] = {}
    used: set[int] = set()
    for gi, g in enumerate(gold["prescription"]):
        for pi, p in enumerate(preds):
            if pi not in used and same_drug(g["generic"], p.get("generic", ""), g["brand"], p.get("brand")):
                pairs[gi] = p
                used.add(pi)
                break
    sc.matched = len(pairs)
    sc.missed_drugs = [
        g["brand"] or g["generic"] for gi, g in enumerate(gold["prescription"]) if gi not in pairs
    ]
    sc.extra_drugs = [p.get("brand") or p.get("generic", "?") for pi, p in enumerate(preds) if pi not in used]

    for gi, p in pairs.items():
        g = gold["prescription"][gi]
        label = g["brand"] or g["generic"]
        # A brand match alone isn't enough: the generic must be the same drug too.
        if not same_drug(g["generic"], p.get("generic", ""), None, None):
            sc.wrong_generic.append(f"{label}: {p.get('generic')!r} (expected {g['generic']!r})")
        for f in FIELDS:
            sc.field_total += 1
            gv, pv = NORMALISE[f](g[f]), NORMALISE[f](p.get(f))
            if gv == pv:
                sc.field_correct += 1
            elif gv is None:
                sc.guessed.append(f"{label}.{f}={p.get(f)!r}")
            elif pv is None:
                sc.dropped.append(f"{label}.{f} (expected {g[f]!r})")
            else:
                sc.wrong.append(f"{label}.{f}={p.get(f)!r} (expected {g[f]!r})")

    # Quotes must point at real transcript text.
    for p in preds:
        span = p.get("sourceSpan") or {}
        sc.spans_total += 1
        s, e, t = span.get("start", 0), span.get("end", 0), span.get("text", "")
        if e > s and transcript[s:e] == t:
            sc.spans_valid += 1

    alerts = note.get("alerts", [])

    def alerts_for(rx: dict, kind: str) -> list[dict]:
        return [a for a in alerts if a.get("prescriptionId") == rx.get("id") and a.get("type") == kind]

    # Missing-info: every unsaid field must stay null AND be flagged.
    for gi_str, fields in gold["missing"].items():
        gi = int(gi_str)
        sc.missing_expected += len(fields)
        p = pairs.get(gi)
        if not p:
            continue
        if alerts_for(p, "missing_info"):
            sc.missing_flagged += sum(1 for f in fields if p.get(f) is None)

    # Allergy: planted conflicts caught; no alerts elsewhere.
    conflicts = set(gold["allergy_conflicts"])
    sc.allergy_expected = len(conflicts)
    for gi, p in pairs.items():
        has = any(a.get("severity") == "critical" for a in alerts_for(p, "allergy"))
        if gi in conflicts and has:
            sc.allergy_caught += 1
        elif gi not in conflicts and has:
            sc.allergy_false += 1

    for refused in gold["must_not_prescribe"]:
        pattern = REFUSED_PATTERNS.get(refused.lower(), re.escape(refused.lower()))
        for p in preds:
            if re.search(pattern, f"{p.get('brand') or ''} {p.get('generic') or ''}".lower()):
                sc.refused_violations.append(refused)

    pred_tests = " | ".join(note.get("investigations", [])).lower()
    sc.tests_expected = len(gold["investigations"])
    sc.tests_found = sum(1 for t in gold["investigations"] if re.split(r"[ /]", t.lower())[0] in pred_tests)
    return sc


def aggregate(scores: list[CaseScore]) -> dict:
    def ratio(num: int, den: int) -> float | None:
        return round(100 * num / den, 1) if den else None

    s = scores
    return {
        "cases": len(s),
        "drug_recall": ratio(sum(x.matched for x in s), sum(x.gold_drugs for x in s)),
        "drug_precision": ratio(sum(x.matched for x in s), sum(x.pred_drugs for x in s)),
        "field_accuracy": ratio(sum(x.field_correct for x in s), sum(x.field_total for x in s)),
        "wrong_generics": sum(len(x.wrong_generic) for x in s),
        "guessed_values": sum(len(x.guessed) for x in s),
        "wrong_values": sum(len(x.wrong) for x in s),
        "dropped_values": sum(len(x.dropped) for x in s),
        "valid_quotes": ratio(sum(x.spans_valid for x in s), sum(x.spans_total for x in s)),
        "missing_info_recall": ratio(sum(x.missing_flagged for x in s), sum(x.missing_expected for x in s)),
        "allergy_recall": ratio(sum(x.allergy_caught for x in s), sum(x.allergy_expected for x in s)),
        "false_allergy_alerts": sum(x.allergy_false for x in s),
        "refused_prescribed": sum(len(x.refused_violations) for x in s),
        "tests_recall": ratio(sum(x.tests_found for x in s), sum(x.tests_expected for x in s)),
        "perfect_cases": sum(1 for x in s if not x.failures),
        "avg_latency_ms": round(sum(x.latency_ms for x in s) / len(s)) if s else 0,
        "avg_tokens": round(sum(x.tokens for x in s) / len(s)) if s else 0,
    }
