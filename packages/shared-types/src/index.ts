/**
 * Shared domain types.
 *
 * These mirror the Pydantic schemas the FastAPI service will expose
 * (ClinicalNote, Prescription, Alert). Once the backend exists, this file
 * is replaced by types generated from its OpenAPI schema (openapi-typescript),
 * so web and mobile never drift from the API.
 */

export type ISODate = string;

export interface Doctor {
  id: string;
  name: string;
  email: string;
  clinicName: string | null;
  pmdcNo: string | null;
  onboardedAt: ISODate | null;
}

export type Sex = "female" | "male" | "other";

export interface Patient {
  id: string;
  name: string;
  phone: string;
  /** Age in years; dob is collected later. */
  age: number | null;
  sex: Sex | null;
  allergies: string[];
  chronicConditions: string[];
  createdAt: ISODate;
  lastVisitAt: ISODate | null;
}

export type VisitStatus = "draft_input" | "processing" | "review" | "approved";

export interface Visit {
  id: string;
  patientId: string;
  status: VisitStatus;
  consentGiven: boolean;
  transcript: string;
  note: ClinicalNote | null;
  createdAt: ISODate;
  approvedAt: ISODate | null;
}

/** Character offsets into the transcript the fact was taken from. */
export interface SourceSpan {
  start: number;
  end: number;
  text: string;
}

export interface Diagnosis {
  diagnosis: string;
  icd10: string | null;
  confidence: number;
}

export interface Prescription {
  id: string;
  generic: string;
  brand: string | null;
  strength: string | null;
  dose: string | null;
  frequency: string | null;
  duration: string | null;
  route: string | null;
  sourceSpan: SourceSpan;
}

export type AlertSeverity = "critical" | "warning" | "info";
export type AlertType =
  | "missing_info"
  | "allergy"
  | "interaction"
  | "dose"
  | "unsupported_claim";

export interface Alert {
  id: string;
  severity: AlertSeverity;
  type: AlertType;
  message: string;
  /** Prescription the alert refers to, if any. */
  prescriptionId: string | null;
  resolved: boolean;
  /** How the doctor dealt with it, e.g. "Removed" or an override reason. */
  resolution?: string | null;
}

export interface ClinicalNote {
  subjective: string | null;
  objective: string | null;
  assessment: Diagnosis[];
  investigations: string[];
  plan: string | null;
  prescription: Prescription[];
  alerts: Alert[];
}

/** Editable prescription fields shown in the review screen. */
export type PrescriptionField =
  | "generic"
  | "brand"
  | "strength"
  | "dose"
  | "frequency"
  | "duration";
