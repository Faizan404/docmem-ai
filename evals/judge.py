"""LLM-as-judge for what code can't check: made-up or missing facts in free text.

Uses the cheap model. It sees the transcript and the note's prose (complaint,
findings, assessment, plan) and lists unsupported statements and important
facts the note left out. Prescriptions are already scored by code.
"""

import json

from app.config import get_settings  # noqa: E402
from app.llm.client import get_llm  # noqa: E402
from app.llm.strict_schema import strict_schema  # noqa: E402
from pydantic import BaseModel  # noqa: E402

from evals.budget import budget

EST_TOKENS = 2_400
JUDGE_VERSION = "judge-v2"  # v1 saw only the prose, not the prescription or alerts

SYSTEM = """\
You check clinical notes against the consultation transcript they came from. \
The transcript is Roman Urdu mixed with English.

List:
1. unsupported: statements in the note that the transcript does not support \
(invented symptoms, findings, history, diagnoses stated as certain, or plans).
   A reasonable clinical summary of what was said IS supported. A working \
diagnosis that follows directly from the stated complaints is supported.
2. missing: important clinical facts that were said but are absent from the whole \
note, including its prescription list and alerts (key symptoms, durations, \
findings, tests ordered). Ignore greetings and small talk. Prescription details \
listed under Prescription count as documented.

Be strict but fair. Return empty lists if the note is faithful and complete.
"""


class Unsupported(BaseModel):
    statement: str
    reason: str


class Verdict(BaseModel):
    unsupported: list[Unsupported]
    missing: list[str]


SCHEMA = strict_schema(Verdict)


def prose(note: dict) -> str:
    dx = "; ".join(d["diagnosis"] for d in note.get("assessment", [])) or "(none)"
    rx = [
        "  - "
        + ", ".join(
            str(v)
            for v in [
                r.get("brand") or r["generic"],
                r.get("generic"),
                r.get("strength"),
                r.get("dose"),
                r.get("frequency"),
                r.get("duration"),
            ]
            if v
        )
        for r in note.get("prescription", [])
    ]
    alerts = [f"  - {a['severity']}: {a['message']}" for a in note.get("alerts", [])]
    return "\n".join(
        [
            f"Complaint: {note.get('subjective') or '(none)'}",
            f"Findings: {note.get('objective') or '(none)'}",
            f"Assessment: {dx}",
            f"Tests: {', '.join(note.get('investigations', [])) or '(none)'}",
            f"Plan: {note.get('plan') or '(none)'}",
            "Prescription:",
            *(rx or ["  (none)"]),
            "Alerts shown to the doctor:",
            *(alerts or ["  (none)"]),
        ]
    )


async def judge(case_id: str, transcript: str, note: dict) -> dict:
    settings = get_settings()
    model = settings.judge_model
    await budget.acquire(model, EST_TOKENS)
    kwargs = {"name": "judge_note", "metadata": {"case": case_id}} if settings.tracing_enabled else {}
    resp = await get_llm().chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": SYSTEM},
            {
                "role": "user",
                "content": f"<transcript>\n{transcript}\n</transcript>\n\n<note>\n{prose(note)}\n</note>",
            },
        ],
        response_format={
            "type": "json_schema",
            "json_schema": {"name": "verdict", "schema": SCHEMA, "strict": True},
        },
        temperature=0,
        reasoning_effort="low",
        **kwargs,
    )
    budget.record(model, EST_TOKENS, resp.usage.total_tokens if resp.usage else None)
    return Verdict.model_validate(json.loads(resp.choices[0].message.content or "{}")).model_dump()
