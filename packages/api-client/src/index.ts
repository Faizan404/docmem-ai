import type {
  ClinicalNote,
  Doctor,
  Patient,
  Sex,
  Visit,
} from "@docmem/shared-types";
import { findSample } from "./samples";

export { SAMPLE_CONSULTATIONS } from "./samples";
export type { SampleConsultation } from "./samples";

/**
 * The only way UI code talks to the backend. Components never call fetch
 * directly, so the React Native app can reuse this package unchanged.
 *
 * `createMockClient` keeps everything in localStorage until the FastAPI
 * service exists; `createHttpClient` will implement the same interface.
 */
export interface ApiClient {
  auth: {
    login(input: { email: string; password: string }): Promise<Doctor>;
    me(): Promise<Doctor | null>;
    logout(): Promise<void>;
    completeOnboarding(profile: {
      name: string;
      clinicName: string;
      pmdcNo: string;
    }): Promise<Doctor>;
  };
  patients: {
    list(query?: string): Promise<Patient[]>;
    get(id: string): Promise<Patient | null>;
    create(input: NewPatient): Promise<Patient>;
  };
  visits: {
    listForPatient(patientId: string): Promise<Visit[]>;
    get(id: string): Promise<Visit | null>;
    create(input: { patientId: string; consentGiven: boolean }): Promise<Visit>;
    /** Sends the transcript for drafting and returns the visit in review. */
    draft(id: string, transcript: string): Promise<Visit>;
    saveNote(id: string, note: ClinicalNote): Promise<Visit>;
    approve(id: string, note: ClinicalNote): Promise<Visit>;
  };
}

export interface NewPatient {
  name: string;
  phone: string;
  age: number | null;
  sex: Sex | null;
  allergies: string[];
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly code: "not_found" | "invalid" | "unauthorized" | "unavailable",
  ) {
    super(message);
  }
}

// ---------------------------------------------------------------------------
// Mock implementation
// ---------------------------------------------------------------------------

interface Store {
  /** The account on this device. Kept on sign-out so the profile survives. */
  doctor: Doctor | null;
  signedIn?: boolean;
  patients: Patient[];
  visits: Visit[];
}

const STORAGE_KEY = "docmem.mock.v1";

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const id = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
const now = () => new Date().toISOString();
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

function seedPatients(): Patient[] {
  return [
    {
      id: "pt_rashida",
      name: "Rashida Bibi",
      phone: "0300 1234567",
      age: 58,
      sex: "female",
      allergies: ["Penicillin"],
      chronicConditions: ["Type 2 diabetes"],
      createdAt: daysAgo(90),
      lastVisitAt: daysAgo(61),
    },
    {
      id: "pt_aslam",
      name: "Muhammad Aslam",
      phone: "0321 7654321",
      age: 46,
      sex: "male",
      allergies: [],
      chronicConditions: ["Type 2 diabetes"],
      createdAt: daysAgo(40),
      lastVisitAt: daysAgo(14),
    },
    {
      id: "pt_sana",
      name: "Sana Tariq",
      phone: "0333 5550192",
      age: 29,
      sex: "female",
      allergies: [],
      chronicConditions: [],
      createdAt: daysAgo(3),
      lastVisitAt: null,
    },
  ];
}

function load(): Store {
  if (typeof localStorage === "undefined") {
    return { doctor: null, patients: [], visits: [] };
  }
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) return JSON.parse(raw) as Store;
  return { doctor: null, patients: seedPatients(), visits: [] };
}

// Stores written before `signedIn` existed treat a saved doctor as signed in.
const isSignedIn = (s: Store) => !!s.doctor && s.signedIn !== false;

function save(store: Store) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

function emptyNote(): ClinicalNote {
  return {
    subjective: null,
    objective: null,
    assessment: [],
    investigations: [],
    plan: null,
    prescription: [],
    alerts: [
      {
        id: "al-offline",
        severity: "info",
        type: "missing_info",
        message:
          "Drafting from your own transcripts arrives with the drafting service. For now, try one of the sample consultations.",
        prescriptionId: null,
        resolved: false,
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Drafting over HTTP (FastAPI service)
// ---------------------------------------------------------------------------

/** Turns a transcript into a note. The mock uses sample answers; HTTP calls the API. */
export interface Drafter {
  draft(transcript: string, patient: Patient | undefined): Promise<ClinicalNote>;
}

export function createHttpDrafter(baseUrl: string): Drafter {
  const url = `${baseUrl.replace(/\/$/, "")}/dev/note`;
  return {
    async draft(transcript, patient) {
      let res: Response;
      try {
        res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            transcript,
            patient: patient && {
              age: patient.age,
              sex: patient.sex,
              allergies: patient.allergies,
              chronicConditions: patient.chronicConditions,
            },
          }),
        });
      } catch {
        throw new ApiError(
          "The drafting service couldn't be reached. Check that the API is running, then try again.",
          "unavailable",
        );
      }
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { detail?: unknown } | null;
        const detail = typeof body?.detail === "string" ? body.detail : null;
        throw new ApiError(
          detail ?? `Drafting failed (error ${res.status}). Try again.`,
          res.status === 422 ? "invalid" : "unavailable",
        );
      }
      const data = (await res.json()) as { note: ClinicalNote };
      return data.note;
    },
  };
}

/**
 * Mock client. Pass a `drafter` to send drafting to the real API while
 * accounts, patients and visits still live in localStorage.
 */
export function createMockClient(options: { drafter?: Drafter } = {}): ApiClient {
  const requireDoctor = (s: Store) => {
    if (!s.doctor || !isSignedIn(s)) throw new ApiError("Sign in to continue.", "unauthorized");
    return s.doctor;
  };

  return {
    auth: {
      async login({ email, password }) {
        await delay(450);
        if (!email.includes("@")) throw new ApiError("Enter a valid email address.", "invalid");
        if (password.length < 6)
          throw new ApiError("Password must be at least 6 characters.", "invalid");
        const s = load();
        if (!s.doctor || s.doctor.email !== email) {
          s.doctor = {
            id: id("dr"),
            name: "",
            email,
            clinicName: null,
            pmdcNo: null,
            onboardedAt: null,
          };
        }
        s.signedIn = true;
        save(s);
        return s.doctor;
      },
      async me() {
        const s = load();
        return isSignedIn(s) ? s.doctor : null;
      },
      async logout() {
        const s = load();
        s.signedIn = false;
        save(s);
      },
      async completeOnboarding(profile) {
        const s = load();
        const doctor = requireDoctor(s);
        Object.assign(doctor, profile, { onboardedAt: now() });
        save(s);
        return doctor;
      },
    },

    patients: {
      async list(query) {
        await delay(120);
        const s = load();
        const q = query?.trim().toLowerCase();
        const items = q
          ? s.patients.filter(
              (p) =>
                p.name.toLowerCase().includes(q) ||
                p.phone.replace(/\s/g, "").includes(q.replace(/\s/g, "")),
            )
          : s.patients;
        return [...items].sort((a, b) =>
          (b.lastVisitAt ?? b.createdAt).localeCompare(a.lastVisitAt ?? a.createdAt),
        );
      },
      async get(pid) {
        return load().patients.find((p) => p.id === pid) ?? null;
      },
      async create(input) {
        await delay(200);
        if (!input.name.trim()) throw new ApiError("Enter the patient's name.", "invalid");
        if (input.phone.replace(/\D/g, "").length < 10)
          throw new ApiError("Enter a phone number with at least 10 digits.", "invalid");
        const s = load();
        const patient: Patient = {
          id: id("pt"),
          ...input,
          name: input.name.trim(),
          chronicConditions: [],
          createdAt: now(),
          lastVisitAt: null,
        };
        s.patients.push(patient);
        save(s);
        return patient;
      },
    },

    visits: {
      async listForPatient(patientId) {
        return load()
          .visits.filter((v) => v.patientId === patientId)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      },
      async get(vid) {
        return load().visits.find((v) => v.id === vid) ?? null;
      },
      async create({ patientId, consentGiven }) {
        const s = load();
        if (!s.patients.some((p) => p.id === patientId))
          throw new ApiError("Patient not found.", "not_found");
        const visit: Visit = {
          id: id("vs"),
          patientId,
          status: "draft_input",
          consentGiven,
          transcript: "",
          note: null,
          createdAt: now(),
          approvedAt: null,
        };
        s.visits.push(visit);
        save(s);
        return visit;
      },
      async draft(vid, transcript) {
        if (!transcript.trim())
          throw new ApiError("Paste a transcript before drafting.", "invalid");
        const s = load();
        const visit = s.visits.find((v) => v.id === vid);
        if (!visit) throw new ApiError("Visit not found.", "not_found");
        const patient = s.patients.find((p) => p.id === visit.patientId);
        if (options.drafter) {
          const live = await options.drafter.draft(transcript, patient);
          // Re-read: the store may have changed while the API was drafting.
          const fresh = load();
          const v = fresh.visits.find((x) => x.id === vid);
          if (!v) throw new ApiError("Visit not found.", "not_found");
          v.transcript = transcript;
          v.note = live;
          v.status = "review";
          save(fresh);
          return v;
        }
        await delay(1600);
        const sample = findSample(transcript);
        let note = sample ? sample.build(transcript) : emptyNote();
        // Allergy alerts only apply when the allergy is on the patient's record.
        const allergies = (patient?.allergies ?? []).map((a) => a.toLowerCase());
        note = {
          ...note,
          alerts: note.alerts.filter(
            (a) => a.type !== "allergy" || allergies.includes("penicillin"),
          ),
        };
        visit.transcript = transcript;
        visit.note = note;
        visit.status = "review";
        save(s);
        return visit;
      },
      async saveNote(vid, note) {
        const s = load();
        const visit = s.visits.find((v) => v.id === vid);
        if (!visit) throw new ApiError("Visit not found.", "not_found");
        visit.note = note;
        save(s);
        return visit;
      },
      async approve(vid, note) {
        await delay(500);
        const s = load();
        const visit = s.visits.find((v) => v.id === vid);
        if (!visit) throw new ApiError("Visit not found.", "not_found");
        const open = note.alerts.filter((a) => a.severity === "critical" && !a.resolved);
        if (open.length)
          throw new ApiError("Resolve critical alerts before approving.", "invalid");
        visit.note = note;
        visit.status = "approved";
        visit.approvedAt = now();
        const patient = s.patients.find((p) => p.id === visit.patientId);
        if (patient) patient.lastVisitAt = visit.approvedAt;
        save(s);
        return visit;
      },
    },
  };
}
