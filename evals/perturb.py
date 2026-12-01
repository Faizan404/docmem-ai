"""Build the "hard" set: messier speech with the same meaning, so the same answer key.

    uv run --project services/api python -m evals.perturb

No LLM involved. For each v1 case, code rewrites how each prescription is said:
one wording change (English mixed in, or real-world spelling) plus one structure
change (duration first, split across sentences, a self-correction, or the
patient interrupting to ask how long). Nothing that was unsaid is ever added,
so every gold value still holds. Output: data/synthetic/v2-hard/<case>.json
"""

import json
import random
import re

from evals import ROOT
from evals.specs import CASES, Rx

SRC = ROOT / "data" / "synthetic" / "v1"
OUT = ROOT / "data" / "synthetic" / "v2-hard"

EN_FREQ = {
    "OD": "once a day",
    "BD": "twice a day",
    "TDS": "three times a day",
    "QID": "four times a day",
    "HS": "at night before sleeping",
    "PRN": "when needed",
}
SPELLING = [
    ("paanch", "panch"),
    ("goli", "golee"),
    ("dafa", "dafaa"),
    ("subah shaam", "subha sham"),
    ("raat", "rat"),
    ("zaroorat", "zarurat"),
    ("mahina", "maheena"),
    ("chamach", "chamcha"),
    ("chaudah", "chodah"),
    ("hafta", "hafte"),
]


def wording(rx: Rx, style: str) -> dict[str, str | None]:
    """The spoken parts of a prescription in a given wording style."""
    dose = rx.dose and rx.dose[1]
    freq = rx.frequency and rx.frequency[1]
    dur = rx.duration and rx.duration[1]
    if style == "english":
        dose = rx.dose and rx.dose[0]  # canonical values are plain English: "2 tablets", "5 ml"
        freq = rx.frequency and EN_FREQ[rx.frequency[0]]
        dur = rx.duration and ("continue rakhein" if rx.duration[0] == "Ongoing" else rx.duration[0])
    elif style == "spelling":

        def respell(s: str | None) -> str | None:
            if not s:
                return s
            for a, b in SPELLING:
                s = re.sub(rf"\b{a}\b", b, s)
            return s

        dose, freq, dur = respell(dose), respell(freq), respell(dur)
    return {"dose": dose, "freq": freq, "dur": dur}


def join(*parts: str | None, sep: str = " ") -> str:
    return sep.join(p for p in parts if p)


def restructure(rx: Rx, w: dict, style: str) -> tuple[str, list[str]]:
    """New doctor wording, plus any extra lines to insert after it."""
    core = join(w["dose"], w["freq"])
    timing = rx.timing
    if style == "reorder" and w["dur"] and rx.duration[0] != "Ongoing":
        return join(f"{w['dur']} tak {rx.spoken}", core) + (f", {timing}" if timing else ""), []
    if style == "split":
        second = join(core, timing, w["dur"], sep=", ") or "jaise bataya"
        return f"{rx.spoken} likh raha hoon. {second[0].upper()}{second[1:]}.", []
    if style == "correction":
        m = re.search(r"\d+(?:\.\d+)?", rx.spoken)
        if m and rx.strength:
            wrong = rx.spoken.replace(m.group(), str(int(float(m.group()) * 2)), 1)
            return f"{wrong}... nahi, {join(rx.spoken, core)}" + "".join(f", {t}" for t in [timing, w["dur"]] if t), []
    if style == "interrupt" and w["dur"]:
        ask = "Kab tak leni hai?" if rx.duration[0] == "Ongoing" else "Kitne din leni hai?"
        answer = f"{w['dur'][0].upper()}{w['dur'][1:]}."
        return join(rx.spoken, core) + (f", {timing}" if timing else ""), [f"Patient: {ask}", f"Doctor: {answer}"]
    # Fallback: same structure with a conversational lead-in.
    return "Acha, toh " + join(rx.spoken, core) + "".join(f", {t}" for t in [timing, w["dur"]] if t), []


def perturb_case(case_id: str) -> dict:
    spec = next(c for c in CASES if c.id == case_id)
    data = json.loads((SRC / f"{case_id}.json").read_text())
    rng = random.Random(f"hard-{case_id}")
    lines = data["transcript"].split("\n")
    changes = []
    interrupted = False
    for rx in spec.rx:
        word_style = rng.choice(["english", "spelling"])
        options = ["reorder", "split", "correction"] + ([] if interrupted else ["interrupt"])
        struct_style = rng.choice(options)
        new_text, extra = restructure(rx, wording(rx, word_style), struct_style)
        interrupted = interrupted or bool(extra)
        idx = next(i for i, line in enumerate(lines) if line.startswith("Doctor:") and rx.phrase in line)
        lines[idx] = lines[idx].replace(rx.phrase, new_text, 1)
        lines[idx + 1 : idx + 1] = extra
        changes.append(
            {
                "drug": rx.spoken,
                "wording": word_style,
                "structure": struct_style if (struct_style != "interrupt" or extra) else "lead-in",
            }
        )
    return {**data, "id": f"h{case_id}", "transcript": "\n".join(lines), "source": case_id, "perturbations": changes}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for case in CASES:
        hard = perturb_case(case.id)
        (OUT / f"{hard['id']}.json").write_text(json.dumps(hard, indent=2, ensure_ascii=False) + "\n")
    print(f"Wrote {len(CASES)} hard cases to {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
