"""Code-side rules: spans, missing info, allergy alerts, strict schema. No LLM calls."""

from app.drafting.llm_schema import LLMDiagnosis, LLMDraft, LLMPrescription
from app.drafting.service import ground
from app.drafting.spans import locate
from app.llm.strict_schema import strict_schema
from app.safety.allergy import check_allergy
from app.schemas.note import PatientContext

TRANSCRIPT = (
    "Doctor: Bukhar kitne din se hai?\n"
    "Patient: Teen din se.\n"
    "Doctor: Panadol 500 do goli din mein teen dafa, khane ke baad. Aur ye Augmentin 625 paanch din."
)


def rx(**overrides) -> LLMPrescription:
    base = dict(
        generic="Paracetamol",
        brand="Panadol",
        strength="500 mg",
        dose="2 tablets",
        frequency="TDS",
        duration="3 days",
        route="Oral",
        quote="Panadol 500 do goli din mein teen dafa",
    )
    return LLMPrescription(**{**base, **overrides})


def draft(*items: LLMPrescription) -> LLMDraft:
    return LLMDraft(
        subjective="Fever for 3 days.",
        objective=None,
        assessment=[LLMDiagnosis(diagnosis="Acute febrile illness", icd10="R50.9", confidence=0.8)],
        investigations=[],
        plan=None,
        prescription=list(items),
    )


# --- spans -------------------------------------------------------------------


def test_exact_quote_maps_to_offsets():
    span, score = locate(TRANSCRIPT, "Augmentin 625 paanch din")
    assert TRANSCRIPT[span.start : span.end] == "Augmentin 625 paanch din"
    assert score == 100


def test_case_differences_still_match():
    span, _ = locate(TRANSCRIPT, "panadol 500 DO GOLI")
    assert TRANSCRIPT[span.start : span.end] == "Panadol 500 do goli"


def test_small_copy_errors_match_fuzzily():
    found = locate(TRANSCRIPT, "Augmentin 625 panch din")
    assert found is not None
    assert "Augmentin 625" in found[0].text


def test_invented_quote_is_not_found():
    assert locate(TRANSCRIPT, "Brufen 400 subah shaam") is None


# --- alerts ------------------------------------------------------------------


def test_missing_fields_are_flagged_not_filled():
    note = ground(
        draft(
            rx(
                generic="Amoxicillin + Clavulanic acid",
                brand="Augmentin",
                strength="625 mg",
                dose="1 tablet",
                frequency=None,
                duration="5 days",
                quote="Augmentin 625 paanch din",
            )
        ),
        TRANSCRIPT,
        PatientContext(),
    )
    assert note.prescription[0].frequency is None
    [alert] = note.alerts
    assert alert.type == "missing_info"
    assert alert.message == "Augmentin: how often to take it was not said. Please confirm."


def test_quote_not_in_transcript_is_flagged():
    note = ground(draft(rx(quote="Panadol 1000 roz")), TRANSCRIPT, PatientContext())
    assert [a.type for a in note.alerts] == ["unsupported_claim"]


def test_allergy_conflict_is_critical_and_listed_first():
    note = ground(
        draft(
            rx(
                generic="Amoxicillin + Clavulanic acid",
                brand="Augmentin",
                strength="625 mg",
                dose="1 tablet",
                frequency=None,
                duration="5 days",
                quote="Augmentin 625 paanch din",
            )
        ),
        TRANSCRIPT,
        PatientContext(allergies=["Penicillin"]),
    )
    assert note.alerts[0].severity == "critical"
    assert note.alerts[0].type == "allergy"
    assert "amoxicillin, a penicillin" in note.alerts[0].message
    assert [a.id for a in note.alerts] == ["al-1", "al-2"]


def test_no_allergy_on_record_means_no_allergy_alert():
    assert check_allergy("Amoxicillin + Clavulanic acid", []) is None
    assert check_allergy("Paracetamol", ["Penicillin"]) is None


def test_camel_case_on_the_wire():
    note = ground(draft(rx()), TRANSCRIPT, PatientContext())
    body = note.model_dump(by_alias=True)
    assert "sourceSpan" in body["prescription"][0]


# --- strict schema -------------------------------------------------------------


def test_strict_schema_requires_every_field_and_has_no_refs():
    schema = strict_schema(LLMDraft)
    assert "$defs" not in schema and "$ref" not in str(schema)
    item = schema["properties"]["prescription"]["items"]
    assert item["additionalProperties"] is False
    assert set(item["required"]) == set(item["properties"])


# --- brand dictionary --------------------------------------------------------


def test_known_brand_overrides_a_wrong_generic():
    note = ground(
        draft(rx(generic="Risedronate", brand="Risek", quote="Panadol 500 do goli din mein teen dafa")),
        TRANSCRIPT,
        PatientContext(),
    )
    assert note.prescription[0].generic == "Omeprazole"


def test_brand_written_in_the_generic_field_is_fixed():
    note = ground(draft(rx(generic="Rigix", brand=None)), TRANSCRIPT, PatientContext())
    assert (note.prescription[0].brand, note.prescription[0].generic) == ("Rigix", "Cetirizine")


def test_unknown_brand_asks_doctor_to_confirm_generic():
    note = ground(draft(rx(generic="Something", brand="Zzzbrand")), TRANSCRIPT, PatientContext())
    assert any("isn't in the drug list" in a.message for a in note.alerts)


def test_form_words_are_ignored_in_brand_lookup():
    from app.safety.brands import generic_for

    assert generic_for("Augmentin syrup") == "Amoxicillin + Clavulanic acid"
    assert generic_for("Septran DS") == "Co-trimoxazole"
    assert generic_for("Tobrex eye drops") == "Tobramycin"
