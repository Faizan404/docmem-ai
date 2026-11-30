"""The shape the LLM must return (strict JSON schema).

Deliberately different from the API's ClinicalNote: the model copies the exact
words it used (`quote`) and code turns them into character offsets. LLMs are
poor at counting characters but good at copying text, so each side does the
part it is reliable at. IDs and alerts are also added by code, not the model.
"""

from pydantic import BaseModel, Field


class LLMPrescription(BaseModel):
    generic: str = Field(description="International generic name, e.g. 'Paracetamol'.")
    brand: str | None = Field(
        description="Brand name as spoken, e.g. 'Panadol'. Null if only the generic was said."
    )
    strength: str | None = Field(description="e.g. '500 mg'. Null if not said.")
    dose: str | None = Field(description="Amount per intake, e.g. '2 tablets', '5 ml'. Null if not said.")
    frequency: str | None = Field(description="OD, BD, TDS, QID, HS, PRN or 'OD (night)'. Null if not said.")
    duration: str | None = Field(description="e.g. '5 days', '1 month', 'Ongoing'. Null if not said.")
    route: str | None = Field(description="e.g. 'Oral'. Null if not said or not obvious from the form.")
    quote: str = Field(
        description="The doctor's words for this item, copied character for character from the transcript."
    )


class LLMDiagnosis(BaseModel):
    diagnosis: str
    icd10: str | None = Field(description="ICD-10 code if confident, otherwise null.")
    confidence: float = Field(description="0 to 1. How strongly the transcript supports this diagnosis.")


class LLMDraft(BaseModel):
    subjective: str | None = Field(description="Patient's complaints and history, in clinical English.")
    objective: str | None = Field(description="Examination findings and results stated in the visit.")
    assessment: list[LLMDiagnosis]
    investigations: list[str] = Field(description="Tests ordered, e.g. 'CBC'.")
    plan: str | None = Field(description="Short management plan in clinical English.")
    prescription: list[LLMPrescription]
