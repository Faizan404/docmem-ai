"""API schemas for the clinical note.

These mirror packages/shared-types (camelCase on the wire) so the web app can
consume responses unchanged. Later, shared-types is generated from this
service's OpenAPI schema instead of being written by hand.
"""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class ApiModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class SourceSpan(ApiModel):
    """Character offsets into the transcript the fact was taken from."""

    start: int
    end: int
    text: str


class Diagnosis(ApiModel):
    diagnosis: str
    icd10: str | None = None
    confidence: float = Field(ge=0, le=1)


class Prescription(ApiModel):
    id: str
    generic: str
    brand: str | None = None
    strength: str | None = None
    dose: str | None = None
    frequency: str | None = None
    duration: str | None = None
    route: str | None = None
    source_span: SourceSpan


AlertSeverity = Literal["critical", "warning", "info"]
AlertType = Literal["missing_info", "allergy", "interaction", "dose", "unsupported_claim"]


class Alert(ApiModel):
    id: str
    severity: AlertSeverity
    type: AlertType
    message: str
    prescription_id: str | None = None
    resolved: bool = False
    resolution: str | None = None


class ClinicalNote(ApiModel):
    subjective: str | None = None
    objective: str | None = None
    assessment: list[Diagnosis] = []
    investigations: list[str] = []
    plan: str | None = None
    prescription: list[Prescription] = []
    alerts: list[Alert] = []


class PatientContext(ApiModel):
    """What the drafting step may know about the patient beyond the transcript."""

    age: int | None = None
    sex: Literal["female", "male", "other"] | None = None
    allergies: list[str] = []
    chronic_conditions: list[str] = []


class DraftRequest(ApiModel):
    transcript: str = Field(min_length=1, max_length=50_000)
    patient: PatientContext = PatientContext()
