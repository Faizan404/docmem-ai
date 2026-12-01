"""Transcript -> grounded ClinicalNote.

1. The LLM returns an LLMDraft under a strict JSON schema.
2. Code maps each prescription's quote to a span in the transcript.
3. Code adds the alerts: anything not said, anything it can't find in the
   transcript, and allergy conflicts. These rules never depend on the model.
"""

import json
import time
from dataclasses import dataclass

from app.config import get_settings
from app.drafting.llm_schema import LLMDraft, LLMPrescription
from app.drafting.prompt import PROMPT_VERSION, SYSTEM_PROMPT, build_user_message
from app.drafting.spans import locate
from app.llm.client import get_llm
from app.llm.strict_schema import strict_schema
from app.safety.allergy import check_allergy
from app.safety.brands import generic_for
from app.schemas.note import Alert, ClinicalNote, Diagnosis, PatientContext, Prescription, SourceSpan

DRAFT_SCHEMA = strict_schema(LLMDraft)

MISSING_LABELS = {"dose": "the dose", "frequency": "how often to take it", "duration": "the duration"}


class DraftingError(Exception):
    """The model's reply could not be turned into a note."""


@dataclass
class DraftResult:
    note: ClinicalNote
    model: str
    prompt_version: str
    latency_ms: int
    total_tokens: int | None


async def call_llm(
    transcript: str, patient: PatientContext, reasoning_effort: str | None = None
) -> tuple[LLMDraft, str, int | None]:
    settings = get_settings()
    kwargs: dict = {}
    if settings.tracing_enabled:
        # Extra fields understood by the Langfuse drop-in client.
        kwargs = {"name": "draft_note", "metadata": {"prompt_version": PROMPT_VERSION}}
    response = await get_llm().chat.completions.create(
        model=settings.draft_model,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": build_user_message(transcript, patient)},
        ],
        response_format={
            "type": "json_schema",
            "json_schema": {"name": "clinical_note", "schema": DRAFT_SCHEMA, "strict": True},
        },
        temperature=0,
        reasoning_effort=reasoning_effort or settings.draft_reasoning_effort,
        **kwargs,
    )
    content = response.choices[0].message.content or ""
    try:
        draft = LLMDraft.model_validate(json.loads(content))
    except (json.JSONDecodeError, ValueError) as exc:
        raise DraftingError("The model returned a note that could not be read.") from exc
    tokens = response.usage.total_tokens if response.usage else None
    return draft, settings.draft_model, tokens


def drug_label(rx: LLMPrescription | Prescription) -> str:
    return rx.brand or rx.generic


def missing_message(label: str, fields: list[str]) -> str:
    parts = [MISSING_LABELS[f] for f in fields]
    joined = parts[0] if len(parts) == 1 else ", ".join(parts[:-1]) + " and " + parts[-1]
    verb = "was" if len(parts) == 1 else "were"
    return f"{label}: {joined} {verb} not said. Please confirm."


def verify_names(item: LLMPrescription) -> LLMPrescription:
    """Set the generic from the brand dictionary instead of trusting the model."""
    known = generic_for(item.brand)
    if known:
        return item.model_copy(update={"generic": known})
    # The model sometimes puts the brand in the generic field ("Rigix").
    as_brand = generic_for(item.generic)
    if as_brand and not item.brand:
        return item.model_copy(update={"brand": item.generic, "generic": as_brand})
    return item


def ground(draft: LLMDraft, transcript: str, patient: PatientContext) -> ClinicalNote:
    alerts: list[Alert] = []

    def add_alert(**fields) -> None:
        alerts.append(Alert(id=f"al-{len(alerts) + 1}", **fields))

    prescriptions: list[Prescription] = []
    for i, item in enumerate(draft.prescription, start=1):
        rx_id = f"rx-{i}"
        item = verify_names(item)
        label = drug_label(item)
        found = locate(transcript, item.quote)
        if found is None:
            span = SourceSpan(start=0, end=0, text=item.quote)
            add_alert(
                severity="warning",
                type="unsupported_claim",
                message=f"Couldn't find where {label} was said in the transcript. Check it before approving.",
                prescription_id=rx_id,
            )
        else:
            span = found[0]

        rx = Prescription(
            id=rx_id,
            generic=item.generic,
            brand=item.brand,
            strength=item.strength,
            dose=item.dose,
            frequency=item.frequency,
            duration=item.duration,
            route=item.route,
            source_span=span,
        )
        prescriptions.append(rx)

        hit = check_allergy(rx.generic, patient.allergies)
        if hit:
            add_alert(
                severity="critical",
                type="allergy",
                message=(
                    f"{hit.allergy.capitalize()} allergy is recorded for this patient. "
                    f"{label} contains {hit.member}, a {hit.drug_class}."
                ),
                prescription_id=rx_id,
            )

        if item.brand and not generic_for(item.brand):
            add_alert(
                severity="info",
                type="unsupported_claim",
                message=f"{item.brand} isn't in the drug list, so its generic name wasn't checked. "
                "Confirm it.",
                prescription_id=rx_id,
            )

        missing = [f for f in ("dose", "frequency", "duration") if getattr(rx, f) is None]
        if missing:
            add_alert(
                severity="warning",
                type="missing_info",
                message=missing_message(label, missing),
                prescription_id=rx_id,
            )

    # Critical first, so the doctor sees what blocks approval at the top.
    order = {"critical": 0, "warning": 1, "info": 2}
    alerts.sort(key=lambda a: order[a.severity])
    for n, alert in enumerate(alerts, start=1):
        alert.id = f"al-{n}"

    return ClinicalNote(
        subjective=draft.subjective,
        objective=draft.objective,
        assessment=[
            Diagnosis(diagnosis=d.diagnosis, icd10=d.icd10, confidence=min(max(d.confidence, 0), 1))
            for d in draft.assessment
        ],
        investigations=draft.investigations,
        plan=draft.plan,
        prescription=prescriptions,
        alerts=alerts,
    )


async def draft_note(
    transcript: str, patient: PatientContext, reasoning_effort: str | None = None
) -> DraftResult:
    started = time.perf_counter()
    draft, model, tokens = await call_llm(transcript, patient, reasoning_effort)
    note = ground(draft, transcript, patient)
    return DraftResult(
        note=note,
        model=model,
        prompt_version=PROMPT_VERSION,
        latency_ms=round((time.perf_counter() - started) * 1000),
        total_tokens=tokens,
    )
