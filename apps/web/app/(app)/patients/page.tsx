"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { NewPatientDialog } from "@/components/new-patient-dialog";
import { Tour, TOUR_KEY, type TourStep } from "@/components/tour/tour";
import { Button, inputClass } from "@/components/ui/primitives";
import { doctorName, relativeDay, sexLabel } from "@/lib/format";
import { useSession } from "@/lib/session";
import { useListPatientsQuery } from "@/store/api";

const TOUR: TourStep[] = [
  {
    target: "search",
    title: "Find a patient",
    body: "Search by name or phone number. Returning patients bring their allergies and past visits with them.",
  },
  {
    target: "new-patient",
    title: "Add someone new",
    body: "Name and phone number are enough. Everything else can be filled in during the visit.",
  },
  {
    target: "sample-patient",
    title: "Try a visit with Rashida",
    body: "She has a penicillin allergy on file. Start a visit with the fever sample and watch DocMem catch it.",
  },
];

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function PatientsPage() {
  const router = useRouter();
  const { doctor } = useSession();
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  // Set by onboarding. Read lazily: the server render has no localStorage.
  const [touring, setTouring] = useState(
    () => typeof window !== "undefined" && localStorage.getItem(TOUR_KEY) === "pending",
  );

  // Cached per search term; a new patient or an approved visit invalidates it.
  const { data, isError, refetch } = useListPatientsQuery(query);
  const patients = data ?? null;

  const finishTour = () => {
    localStorage.setItem(TOUR_KEY, "done");
    setTouring(false);
  };

  return (
    <main className="mx-auto max-w-7xl px-6 py-10 sm:px-10">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <div>
          {/* Client-only: the clock and the doctor are unknown during prerender. */}
          <p className="min-h-[1.65em] text-ink-soft">{doctor ? `${greeting()}, ${doctorName(doctor.name)}` : ""}</p>
          <h1 className="mt-1 text-3xl font-bold tracking-[-0.02em]">Patients</h1>
        </div>
        <div className="ml-auto flex w-full gap-3 sm:w-auto">
          <label data-tour="search" className="relative flex-1 sm:w-80">
            <span className="sr-only">Search patients</span>
            <svg viewBox="0 0 20 20" className="pointer-events-none absolute left-3.5 top-1/2 size-4.5 -translate-y-1/2 text-ink-faint" aria-hidden>
              <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
              <path d="m13 13 4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Name or phone"
              className={`${inputClass} h-11 pl-10`}
            />
          </label>
          <Button data-tour="new-patient" size="lg" onClick={() => setAdding(true)} className="h-11">
            New patient
          </Button>
        </div>
      </div>

      <section className="mt-8 overflow-hidden rounded-sheet bg-sheet shadow-sheet">
        <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1.5fr)_minmax(0,1fr)] gap-6 border-b border-rule-strong px-6 py-3 text-xs text-ink-faint md:grid">
          <span>Patient</span>
          <span>Phone</span>
          <span>On record</span>
          <span className="text-right">Last visit</span>
        </div>

        {isError ? (
          <div className="px-6 py-16 text-center">
            <p className="font-bold">Patients couldn&apos;t be loaded</p>
            <Button variant="secondary" className="mt-4" onClick={() => refetch()}>
              Try again
            </Button>
          </div>
        ) : patients === null ? (
          <div className="px-6 py-16 text-center text-sm text-ink-faint">Loading patients</div>
        ) : patients.length === 0 ? (
          <EmptyState query={query} onAdd={() => setAdding(true)} />
        ) : (
          <ul>
            {patients.map((p) => (
              <li key={p.id} data-tour={p.id === "pt_rashida" ? "sample-patient" : undefined}>
                <Link
                  href={`/patients/${p.id}`}
                  className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 border-b border-rule px-6 py-4 transition-colors last:border-b-0 hover:bg-paper md:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1.5fr)_minmax(0,1fr)] md:items-center"
                >
                  <span>
                    <span className="block font-bold">{p.name}</span>
                    <span className="text-sm text-ink-faint">
                      {[p.age && `${p.age} years`, sexLabel(p.sex)].filter(Boolean).join(", ")}
                    </span>
                  </span>
                  <span className="tabular hidden text-sm text-ink-soft md:block">{p.phone}</span>
                  <span className="col-span-2 flex flex-wrap gap-1.5 text-sm md:col-span-1">
                    {p.allergies.map((a) => (
                      <span key={a} className="rounded-full bg-critical-wash px-2.5 py-0.5 font-semibold text-critical">
                        {a} allergy
                      </span>
                    ))}
                    {p.chronicConditions.map((c) => (
                      <span key={c} className="rounded-full bg-paper-deep px-2.5 py-0.5 text-ink-soft">
                        {c}
                      </span>
                    ))}
                  </span>
                  <span className="row-start-1 col-start-2 text-right text-sm text-ink-soft md:row-auto md:col-auto">
                    {relativeDay(p.lastVisitAt)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <NewPatientDialog
        open={adding}
        initialName={patients?.length === 0 ? query : ""}
        onClose={() => setAdding(false)}
        onCreated={(p) => {
          setAdding(false);
          router.push(`/patients/${p.id}`);
        }}
      />

      {touring && patients && patients.length > 0 && <Tour steps={TOUR} onFinish={finishTour} />}
    </main>
  );
}

function EmptyState({ query, onAdd }: { query: string; onAdd: () => void }) {
  return (
    <div className="px-6 py-16 text-center">
      {query ? (
        <>
          <p className="font-bold">No patient matches &ldquo;{query}&rdquo;</p>
          <p className="mt-1 text-sm text-ink-soft">Check the spelling or phone number, or add them as a new patient.</p>
        </>
      ) : (
        <>
          <p className="font-bold">No patients yet</p>
          <p className="mt-1 text-sm text-ink-soft">Add your first patient to start a visit.</p>
        </>
      )}
      <Button variant="secondary" className="mt-5" onClick={onAdd}>
        Add patient
      </Button>
    </div>
  );
}
