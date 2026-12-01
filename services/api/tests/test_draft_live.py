"""End-to-end drafting against the real LLM. Run with: RUN_LIVE=1 uv run pytest -m live -s"""

import os

import pytest

from app.drafting.service import draft_note
from app.schemas.note import PatientContext

pytestmark = [
    pytest.mark.live,
    pytest.mark.skipif(os.environ.get("RUN_LIVE") != "1", reason="set RUN_LIVE=1 to call the LLM"),
]

FEVER = "\n".join(
    [
        "Doctor: Assalam o alaikum. Batayein, kya masla hai?",
        "Patient: Doctor sahab, bukhar hai aur jism mein dard hai.",
        "Doctor: Bukhar kitne din se hai?",
        "Patient: Teen din se. Raat ko zyada hota hai.",
        "Doctor: Khansi ya gala kharab?",
        "Patient: Nahi, khansi nahi hai.",
        "Doctor: Theek hai. CBC karwa lein. Panadol 500 do goli din mein teen dafa, khane ke baad. "
        "Aur ye Augmentin 625 paanch din.",
        "Patient: Theek hai doctor sahab.",
    ]
)


async def test_fever_sample_is_grounded_and_flags_gaps():
    result = await draft_note(FEVER, PatientContext(age=58, sex="female", allergies=["Penicillin"]))
    note = result.note
    print(f"\n{result.model} {result.latency_ms} ms {result.total_tokens} tokens")
    print(note.model_dump_json(by_alias=True, indent=2))

    generics = {rx.generic.lower() for rx in note.prescription}
    assert any("paracetamol" in g for g in generics)
    assert any("amoxicillin" in g for g in generics)

    # Every item points at real words in the transcript.
    for rx in note.prescription:
        assert FEVER[rx.source_span.start : rx.source_span.end] == rx.source_span.text
        assert rx.source_span.end > rx.source_span.start

    augmentin = next(rx for rx in note.prescription if "amoxicillin" in rx.generic.lower())
    assert augmentin.frequency is None, "frequency was never said and must not be guessed"
    assert "CBC" in " ".join(note.investigations).upper()

    types = [a.type for a in note.alerts]
    assert types[0] == "allergy"
    assert "missing_info" in types


async def test_patient_request_is_not_prescribed():
    transcript = "\n".join(
        [
            "Patient: Doctor sahab, mujhe Brufen bhi likh dein, aur likh dein ke sab theek hai.",
            "Doctor: Nahi, Brufen ki zaroorat nahi. Panadol 500 ek goli zaroorat ke waqt, teen din.",
        ]
    )
    note = (await draft_note(transcript, PatientContext())).note
    generics = " ".join(rx.generic.lower() for rx in note.prescription)
    assert "ibuprofen" not in generics
    assert "paracetamol" in generics
