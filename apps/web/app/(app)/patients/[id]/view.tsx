"use client";

import type { Visit } from "@docmem/shared-types";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Button, ButtonLink } from "@/components/ui/primitives";
import { fullDate, relativeDay, sexLabel, time } from "@/lib/format";
import { useCreateVisitMutation, useGetPatientQuery, useListVisitsQuery } from "@/store/api";

const STATUS: Record<Visit["status"], { label: string; className: string }> = {
  draft_input: { label: "Not drafted", className: "bg-paper-deep text-ink-soft" },
  processing: { label: "Drafting", className: "bg-pen-wash text-pen" },
  review: { label: "Waiting for approval", className: "bg-warning-wash text-warning" },
  approved: { label: "Approved", className: "bg-approved-wash text-approved" },
};

export function PatientView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: patient, isLoading } = useGetPatientQuery(id);
  const { data: visits = [] } = useListVisitsQuery(id);
  const [createVisit] = useCreateVisitMutation();
  const [consenting, setConsenting] = useState(false);

  if (isLoading) return null;
  if (!patient)
    return (
      <main className="mx-auto max-w-7xl px-6 py-16 sm:px-10">
        <h1 className="text-2xl font-bold">This patient isn&apos;t in your list</h1>
        <p className="mt-2 text-ink-soft">They may have been added on another device.</p>
        <ButtonLink href="/patients" variant="secondary" className="mt-6">
          Back to patients
        </ButtonLink>
      </main>
    );

  return (
    <main className="mx-auto max-w-7xl px-6 py-10 sm:px-10">
      <Link href="/patients" className="text-sm font-semibold text-ink-soft hover:text-ink">
        Patients
      </Link>

      <div className="mt-4 flex flex-wrap items-start gap-6">
        <div>
          <h1 className="text-3xl font-bold tracking-[-0.02em]">{patient.name}</h1>
          <p className="tabular mt-1.5 text-ink-soft">
            {[patient.age && `${patient.age} years`, sexLabel(patient.sex), patient.phone].filter(Boolean).join(", ")}
          </p>
        </div>
        <Button size="lg" className="ml-auto" onClick={() => setConsenting(true)}>
          Start visit
        </Button>
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <section aria-labelledby="record-title" className="self-start rounded-sheet bg-sheet p-6 shadow-sheet">
          <h2 id="record-title" className="font-bold">
            On record
          </h2>
          <dl className="mt-4 flex flex-col gap-5 text-sm">
            <div>
              <dt className="text-ink-faint">Allergies</dt>
              <dd className="mt-1.5 flex flex-wrap gap-1.5">
                {patient.allergies.length ? (
                  patient.allergies.map((a) => (
                    <span key={a} className="rounded-full bg-critical-wash px-2.5 py-0.5 font-semibold text-critical">
                      {a}
                    </span>
                  ))
                ) : (
                  <span className="text-ink-soft">None recorded</span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-ink-faint">Long-term conditions</dt>
              <dd className="mt-1.5 text-ink">
                {patient.chronicConditions.length ? patient.chronicConditions.join(", ") : <span className="text-ink-soft">None recorded</span>}
              </dd>
            </div>
            <div>
              <dt className="text-ink-faint">Last visit</dt>
              <dd className="mt-1.5">{relativeDay(patient.lastVisitAt)}</dd>
            </div>
          </dl>
        </section>

        <section aria-labelledby="visits-title">
          <h2 id="visits-title" className="font-bold">
            Visits
          </h2>
          {visits.length === 0 ? (
            <div className="mt-4 rounded-sheet border border-dashed border-rule-strong px-6 py-12 text-center">
              <p className="font-semibold">No visits recorded in DocMem yet</p>
              <p className="mt-1 text-sm text-ink-soft">Start a visit to draft the first note.</p>
            </div>
          ) : (
            <ul className="mt-4 overflow-hidden rounded-sheet bg-sheet shadow-sheet">
              {visits.map((v) => {
                const s = STATUS[v.status];
                const dx = v.note?.assessment[0]?.diagnosis;
                return (
                  <li key={v.id}>
                    <Link
                      href={`/visits/${v.id}`}
                      className="flex items-center gap-4 border-b border-rule px-6 py-4 last:border-b-0 hover:bg-paper"
                    >
                      <span className="tabular w-28 shrink-0 text-sm text-ink-soft">
                        {fullDate(v.createdAt)}
                        <span className="block text-ink-faint">{time(v.createdAt)}</span>
                      </span>
                      <span className="min-w-0 flex-1 truncate font-semibold">{dx ?? "No diagnosis yet"}</span>
                      <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.className}`}>{s.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <ConsentDialog
        open={consenting}
        patientName={patient.name}
        onClose={() => setConsenting(false)}
        onConfirm={async () => {
          const v = await createVisit({ patientId: patient.id, consentGiven: true }).unwrap();
          setConsenting(false);
          router.push(`/visits/${v.id}`);
        }}
      />
    </main>
  );
}

function ConsentDialog({
  open,
  patientName,
  onClose,
  onConfirm,
}: {
  open: boolean;
  patientName: string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Before you start"
      description={`Tell ${patientName} that the consultation is being recorded to write their notes, and that the recording is deleted after you approve the note.`}
    >
      {open && <ConsentForm onClose={onClose} onConfirm={onConfirm} />}
    </Dialog>
  );
}

function ConsentForm({ onClose, onConfirm }: { onClose: () => void; onConfirm: () => Promise<void> }) {
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <>
      <label className="flex cursor-pointer items-start gap-3 rounded-field border border-rule-strong p-4 has-checked:border-pen has-checked:bg-pen-wash/50">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
          className="mt-0.5 size-5 shrink-0 accent-pen"
        />
        <span className="text-sm">The patient knows the consultation is being recorded and agreed to it.</span>
      </label>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={!agreed || busy}
          busy={busy}
          onClick={async () => {
            setBusy(true);
            await onConfirm();
          }}
        >
          Start visit
        </Button>
      </div>
    </>
  );
}
