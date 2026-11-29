import type { Alert, ClinicalNote, Prescription } from "@docmem/shared-types";

/**
 * Sample consultations in Roman Urdu + English, with the note the drafting
 * service is expected to produce. Used by the mock client until the FastAPI
 * drafting endpoint exists, and reused later as golden eval cases.
 */

export interface SampleConsultation {
  id: string;
  title: string;
  summary: string;
  transcript: string;
  build: (transcript: string) => ClinicalNote;
}

function span(transcript: string, text: string) {
  const start = transcript.indexOf(text);
  if (start === -1) throw new Error(`Span not found in sample: ${text}`);
  return { start, end: start + text.length, text };
}

function rx(
  transcript: string,
  id: string,
  quote: string,
  fields: Omit<Prescription, "id" | "sourceSpan">,
): Prescription {
  return { id, ...fields, sourceSpan: span(transcript, quote) };
}

function alert(a: Omit<Alert, "resolved">): Alert {
  return { ...a, resolved: false };
}

export const SAMPLE_CONSULTATIONS: SampleConsultation[] = [
  {
    id: "fever",
    title: "Fever, three days",
    summary: "Fever with body ache. Paracetamol and an antibiotic prescribed.",
    transcript: [
      "Doctor: Assalam o alaikum. Batayein, kya masla hai?",
      "Patient: Doctor sahab, bukhar hai aur jism mein dard hai.",
      "Doctor: Bukhar kitne din se hai?",
      "Patient: Teen din se. Raat ko zyada hota hai.",
      "Doctor: Khansi ya gala kharab?",
      "Patient: Nahi, khansi nahi hai.",
      "Doctor: Theek hai. CBC karwa lein. Panadol 500 do goli din mein teen dafa, khane ke baad. Aur ye Augmentin 625 paanch din.",
      "Patient: Theek hai doctor sahab.",
    ].join("\n"),
    build: (t) => ({
      subjective: "Fever for 3 days, worse at night, with body ache. No cough or sore throat.",
      objective: null,
      assessment: [{ diagnosis: "Acute febrile illness", icd10: "R50.9", confidence: 0.82 }],
      investigations: ["CBC"],
      plan: "CBC. Symptomatic treatment and antibiotic course. Review with report.",
      prescription: [
        rx(t, "rx-1", "Panadol 500 do goli din mein teen dafa, khane ke baad", {
          generic: "Paracetamol",
          brand: "Panadol",
          strength: "500 mg",
          dose: "2 tablets",
          frequency: "TDS",
          duration: null,
          route: "Oral",
        }),
        rx(t, "rx-2", "Augmentin 625 paanch din", {
          generic: "Amoxicillin + Clavulanic acid",
          brand: "Augmentin",
          strength: "625 mg",
          dose: "1 tablet",
          frequency: null,
          duration: "5 days",
          route: "Oral",
        }),
      ],
      alerts: [
        alert({
          id: "al-1",
          severity: "critical",
          type: "allergy",
          message:
            "Penicillin allergy is recorded for this patient. Augmentin contains amoxicillin, a penicillin.",
          prescriptionId: "rx-2",
        }),
        alert({
          id: "al-2",
          severity: "warning",
          type: "missing_info",
          message: "How often Augmentin should be taken was not said. It is usually twice a day (BD).",
          prescriptionId: "rx-2",
        }),
        alert({
          id: "al-3",
          severity: "warning",
          type: "missing_info",
          message: "No duration was given for Panadol.",
          prescriptionId: "rx-1",
        }),
      ],
    }),
  },
  {
    id: "diabetes",
    title: "Diabetes follow-up",
    summary: "Raised sugar and dizziness. Metformin continued, BP medicine added.",
    transcript: [
      "Doctor: Sugar ki report laaye hain?",
      "Patient: Ji, HbA1c 8.2 aya hai.",
      "Doctor: Dawai baqaidagi se le rahe hain?",
      "Patient: Ji, Metformin subah shaam. Lekin kabhi kabhi chakkar aate hain.",
      "Doctor: BP check kiya, 150 by 95 hai. Metformin 500 wohi continue karein, subah shaam khane ke saath.",
      "Doctor: Aur Norvasc 5 mg roz raat ko ek goli, ek mahina. Do hafte baad BP dobara check karwayein.",
      "Patient: Theek hai.",
    ].join("\n"),
    build: (t) => ({
      subjective: "Known diabetic on Metformin, taking it regularly. Occasional dizziness.",
      objective: "BP 150/95. HbA1c 8.2%.",
      assessment: [
        { diagnosis: "Type 2 diabetes mellitus, suboptimal control", icd10: "E11.65", confidence: 0.88 },
        { diagnosis: "Essential hypertension", icd10: "I10", confidence: 0.79 },
      ],
      investigations: ["BP recheck in 2 weeks"],
      plan: "Continue Metformin. Start Amlodipine. Recheck BP in two weeks.",
      prescription: [
        rx(t, "rx-1", "Metformin 500 wohi continue karein, subah shaam khane ke saath", {
          generic: "Metformin",
          brand: null,
          strength: "500 mg",
          dose: "1 tablet",
          frequency: "BD",
          duration: "Ongoing",
          route: "Oral",
        }),
        rx(t, "rx-2", "Norvasc 5 mg roz raat ko ek goli, ek mahina", {
          generic: "Amlodipine",
          brand: "Norvasc",
          strength: "5 mg",
          dose: "1 tablet",
          frequency: "OD (night)",
          duration: "1 month",
          route: "Oral",
        }),
      ],
      alerts: [
        alert({
          id: "al-1",
          severity: "info",
          type: "dose",
          message: "Amlodipine can add to dizziness. Consider telling the patient to stand up slowly.",
          prescriptionId: "rx-2",
        }),
      ],
    }),
  },
];

export function findSample(transcript: string): SampleConsultation | undefined {
  const normalized = transcript.trim();
  return SAMPLE_CONSULTATIONS.find((s) => s.transcript.trim() === normalized);
}
