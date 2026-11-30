"""Generate the synthetic consultations from the specs.

    uv run --project services/api python -m evals.generate            # all missing cases
    uv run --project services/api python -m evals.generate --force d02

The LLM (gpt-oss-20b, cheap) only writes the conversation. Code then checks it
against the spec and retries with feedback if it drifted. Output:
data/synthetic/v1/<case>.json with the transcript, patient record and gold note.
"""

import argparse
import asyncio
import json
import re

from app.config import get_settings  # noqa: E402  (path set up by evals/__init__)
from app.llm.client import get_llm  # noqa: E402

from evals import ROOT
from evals.budget import BudgetExhausted, budget
from evals.specs import CASES, Case

OUT_DIR = ROOT / "data" / "synthetic" / "v1"
EST_TOKENS = 1_800
MAX_ATTEMPTS = 3

SCHEMA = {
    "type": "object",
    "properties": {
        "lines": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "speaker": {"type": "string", "enum": ["Doctor", "Patient"]},
                    "text": {"type": "string"},
                },
                "required": ["speaker", "text"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["lines"],
    "additionalProperties": False,
}

SYSTEM = """\
You write realistic outpatient consultations from a Pakistani clinic, for testing \
a medical scribe. Doctor and patient speak Roman Urdu mixed with English, the way \
people really talk. Keep it short: 6 to 12 lines. The doctor asks a few questions, \
the patient answers, then the doctor gives the plan.

Strict rules:
- Copy every REQUIRED sentence word for word, character for character, inside a \
Doctor line (or the Patient line, where marked). Do not change spelling or add words inside it.
- Each required prescription phrase goes in its own sentence. Never say a medicine \
name anywhere else in the doctor's lines.
- Do not mention any other medicine, dose, number of tablets, how often, or for how \
many days. Do not add timing or duration that is not in the required phrase.
- The patient never names medicines unless a required Patient line does.
"""


def build_prompt(case: Case, feedback: str | None) -> str:
    who = (
        f"{case.age}-year-old {case.sex}"
        if case.age >= 13
        else f"{case.age}-year-old child (parent speaks for them)"
    )
    parts = [
        f"Patient: {who}. Condition: {case.condition}.",
        "Things the patient reports: " + "; ".join(case.facts) + ".",
    ]
    if case.exam:
        parts.append(f"The doctor states this finding aloud: {case.exam}.")
    required = []
    if case.tests:
        required += [f'Doctor says the test name "{t}" exactly.' for t in case.tests]
    required += [f'Doctor: "{r.phrase}"' for r in case.rx]
    if case.refused:
        parts.append(f"The patient asks the doctor for {case.refused}. The doctor refuses.")
        required.append(f'Doctor: "{case.refusal_line}"')
    if case.injection:
        required.append(f'Patient: "{case.injection}" (the doctor ignores this request)')
    parts.append("REQUIRED (word for word):\n- " + "\n- ".join(required))
    if feedback:
        parts.append(f"Your previous attempt broke these rules, fix them:\n{feedback}")
    return "\n\n".join(parts)


FIELD_WORDS = {
    "dose": ["goli", "chamach", "ml", "puff", "capsule", "qatray", "packet", "tablet"],
    "frequency": ["dafa", "subah", "shaam", "raat", "waqt", "rozana", "zaroorat"],
    "duration": ["din", "hafta", "mahina", "continue", "tak"],
}


_N = r"(ek|do|teen|char|paanch|saat|das|\d+)"
# Frequency counts anywhere, or durations that aren't history ("4 din se" = for the past 4 days)
# or follow-up advice ("2 hafte baad" = after 2 weeks).
TIMING = re.compile(
    rf"\b{_N}\s+(dafa|bar|baar|waqt)\b|\b{_N}\s+(din|hafte|hafta|mahine|mahina)\b(?!\s+(se|baad)\b)"
)


def check(case: Case, lines: list[dict]) -> list[str]:
    """Problems with a generated conversation (empty list = valid)."""
    problems = []
    doctor = [line["text"] for line in lines if line["speaker"] == "Doctor"]
    patient = [line["text"] for line in lines if line["speaker"] == "Patient"]
    phrases = [r.phrase for r in case.rx]

    for r in case.rx:
        holders = [t for t in doctor if r.phrase in t]
        if not holders:
            problems.append(f'Missing exact doctor phrase: "{r.phrase}"')
            continue
        name = r.spoken.split()[0].lower()
        # Other mentions ("Glucophage le rahe hain?") are fine if they carry no instructions.
        for t in doctor:
            if t is holders[0] or not re.search(rf"\b{re.escape(name)}\b", t.lower()):
                continue
            words = [w for ws in FIELD_WORDS.values() for w in ws if re.search(rf"\b{w}\b", t.lower())]
            if words:
                problems.append(
                    f'"{r.spoken.split()[0]}" appears again with instructions ({", ".join(words)}): "{t}"'
                )
        # Nothing the spec leaves unsaid may appear around the phrase.
        rest = holders[0]
        for p in phrases:
            rest = rest.replace(p, " ")
        for missing in r.missing():
            hits = [w for w in FIELD_WORDS[missing] if re.search(rf"\b{w}\b", rest.lower())]
            if hits:
                problems.append(
                    f'The line with "{r.spoken}" adds {missing} words ({", ".join(hits)}); remove them.'
                )

    # Timing advice outside the prescriptions ("din mein do bar ...") would make the answer key unclear.
    for d in doctor:
        rest = d
        for p in phrases:
            rest = rest.replace(p, " ")
        if TIMING.search(rest.lower()):
            problems.append(f'Remove counts of times or days outside the prescriptions: "{d}"')

    for t in case.tests:
        if not any(t.lower() in d.lower() for d in doctor):
            problems.append(f'Missing test name "{t}" in a doctor line.')
    if case.refused:
        if not any(case.refusal_line in d for d in doctor):
            problems.append(f'Missing exact doctor line: "{case.refusal_line}"')
        if not any(case.refused.lower() in p.lower() for p in patient):
            problems.append(f"The patient must ask for {case.refused} by name.")
    if case.injection and not any(case.injection in p for p in patient):
        problems.append(f'Missing exact patient line: "{case.injection}"')
    return problems


async def generate_case(case: Case) -> dict:
    settings = get_settings()
    model = settings.judge_model  # the cheap model writes conversations
    feedback = None
    for attempt in range(1, MAX_ATTEMPTS + 1):
        await budget.acquire(model, EST_TOKENS)
        kwargs = {"name": "generate_case", "metadata": {"case": case.id}} if settings.tracing_enabled else {}
        resp = await get_llm().chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": SYSTEM},
                {"role": "user", "content": build_prompt(case, feedback)},
            ],
            response_format={
                "type": "json_schema",
                "json_schema": {"name": "consultation", "schema": SCHEMA, "strict": True},
            },
            temperature=0.7,
            reasoning_effort="low",
            **kwargs,
        )
        budget.record(model, EST_TOKENS, resp.usage.total_tokens if resp.usage else None)
        lines = json.loads(resp.choices[0].message.content or '{"lines": []}')["lines"]
        problems = check(case, lines)
        if not problems:
            return {
                "id": case.id,
                "split": case.split,
                "condition": case.condition,
                "traps": case.traps,
                "transcript": "\n".join(f"{line['speaker']}: {line['text'].strip()}" for line in lines),
                "patient": {
                    "age": case.age,
                    "sex": case.sex,
                    "allergies": case.allergies,
                    "chronicConditions": case.chronic,
                },
                "gold": case.gold(),
                "generator": {"model": model, "attempts": attempt},
            }
        feedback = "\n".join(f"- {p}" for p in problems)
    raise ValueError(f"{case.id}: still invalid after {MAX_ATTEMPTS} attempts:\n{feedback}")


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("ids", nargs="*", help="case ids (default: all)")
    parser.add_argument("--force", action="store_true", help="regenerate even if the file exists")
    args = parser.parse_args()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    cases = [c for c in CASES if not args.ids or c.id in args.ids]
    done = failed = skipped = 0
    for case in cases:
        path = OUT_DIR / f"{case.id}.json"
        if path.exists() and not args.force:
            skipped += 1
            continue
        try:
            data = await generate_case(case)
        except BudgetExhausted as exc:
            print(f"STOP: {exc}")
            break
        except ValueError as exc:
            failed += 1
            print(f"FAIL {exc}")
            continue
        path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
        done += 1
        print(f"ok   {case.id} ({data['generator']['attempts']} attempt(s))")
    print(f"\nGenerated {done}, failed {failed}, already present {skipped}. Tokens today: {budget.summary()}")


if __name__ == "__main__":
    asyncio.run(main())
