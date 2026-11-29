import { ApiError, type NewPatient } from "@docmem/api-client";
import type { ClinicalNote, Doctor, Patient, Visit } from "@docmem/shared-types";
import { createApi, fakeBaseQuery } from "@reduxjs/toolkit/query/react";
import { api as client } from "@/lib/api";

/**
 * Server state. Every endpoint delegates to the shared ApiClient (mock today,
 * HTTP once FastAPI exists), so RTK Query owns caching, loading flags and
 * invalidation while the transport stays swappable.
 */

export interface ApiErrorShape {
  message: string;
  code: ApiError["code"] | "unknown";
}

async function call<T>(fn: () => Promise<T>): Promise<{ data: T } | { error: ApiErrorShape }> {
  try {
    return { data: await fn() };
  } catch (err) {
    if (err instanceof ApiError) return { error: { message: err.message, code: err.code } };
    return { error: { message: "Something went wrong. Try again.", code: "unknown" } };
  }
}

export const docmemApi = createApi({
  reducerPath: "api",
  baseQuery: fakeBaseQuery<ApiErrorShape>(),
  tagTypes: ["Patient", "Visit"],
  endpoints: (build) => ({
    // --- auth ------------------------------------------------------------
    getMe: build.query<Doctor | null, void>({
      queryFn: () => call(() => client.auth.me()),
    }),
    login: build.mutation<Doctor, { email: string; password: string }>({
      queryFn: (input) => call(() => client.auth.login(input)),
    }),
    logout: build.mutation<null, void>({
      queryFn: () => call(async () => (await client.auth.logout(), null)),
      // A different doctor may sign in next; drop everything cached.
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        await queryFulfilled;
        dispatch(docmemApi.util.resetApiState());
      },
    }),
    completeOnboarding: build.mutation<Doctor, { name: string; clinicName: string; pmdcNo: string }>({
      queryFn: (profile) => call(() => client.auth.completeOnboarding(profile)),
    }),

    // --- patients --------------------------------------------------------
    listPatients: build.query<Patient[], string>({
      queryFn: (q) => call(() => client.patients.list(q)),
      providesTags: (result) => [
        { type: "Patient", id: "LIST" },
        ...(result ?? []).map((p) => ({ type: "Patient" as const, id: p.id })),
      ],
    }),
    getPatient: build.query<Patient | null, string>({
      queryFn: (id) => call(() => client.patients.get(id)),
      providesTags: (_r, _e, id) => [{ type: "Patient", id }],
    }),
    createPatient: build.mutation<Patient, NewPatient>({
      queryFn: (input) => call(() => client.patients.create(input)),
      invalidatesTags: [{ type: "Patient", id: "LIST" }],
    }),

    // --- visits ----------------------------------------------------------
    listVisits: build.query<Visit[], string>({
      queryFn: (patientId) => call(() => client.visits.listForPatient(patientId)),
      providesTags: (_r, _e, patientId) => [{ type: "Visit", id: `LIST-${patientId}` }],
    }),
    getVisit: build.query<Visit | null, string>({
      queryFn: (id) => call(() => client.visits.get(id)),
      providesTags: (_r, _e, id) => [{ type: "Visit", id }],
    }),
    createVisit: build.mutation<Visit, { patientId: string; consentGiven: boolean }>({
      queryFn: (input) => call(() => client.visits.create(input)),
      invalidatesTags: (r) => (r ? [{ type: "Visit", id: `LIST-${r.patientId}` }] : []),
    }),
    draftVisit: build.mutation<Visit, { id: string; transcript: string }>({
      queryFn: ({ id, transcript }) => call(() => client.visits.draft(id, transcript)),
      invalidatesTags: (r, _e, { id }) => [
        { type: "Visit", id },
        ...(r ? [{ type: "Visit" as const, id: `LIST-${r.patientId}` }] : []),
      ],
    }),
    saveNote: build.mutation<Visit, { id: string; note: ClinicalNote }>({
      queryFn: ({ id, note }) => call(() => client.visits.saveNote(id, note)),
      // Autosave fires often: patch the cached visit instead of refetching it.
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        const { data } = await queryFulfilled;
        dispatch(docmemApi.util.upsertQueryData("getVisit", id, data));
      },
    }),
    approveVisit: build.mutation<Visit, { id: string; note: ClinicalNote }>({
      queryFn: ({ id, note }) => call(() => client.visits.approve(id, note)),
      // Approval changes the visit, the patient's visit list and their "last visit".
      invalidatesTags: (r, _e, { id }) =>
        r
          ? [
              { type: "Visit", id },
              { type: "Visit", id: `LIST-${r.patientId}` },
              { type: "Patient", id: r.patientId },
              { type: "Patient", id: "LIST" },
            ]
          : [],
    }),
  }),
});

export const {
  useLoginMutation,
  useLogoutMutation,
  useCompleteOnboardingMutation,
  useListPatientsQuery,
  useGetPatientQuery,
  useCreatePatientMutation,
  useListVisitsQuery,
  useGetVisitQuery,
  useCreateVisitMutation,
  useDraftVisitMutation,
  useApproveVisitMutation,
} = docmemApi;

/** Message for an error thrown by `.unwrap()` or returned by a hook. */
export function errorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === "object" && "message" in err && typeof err.message === "string") return err.message;
  return fallback;
}
