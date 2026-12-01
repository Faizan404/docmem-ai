"use client";

import type { Patient, Visit } from "@docmem/shared-types";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/primitives";
import { DraftInput, Drafting } from "@/components/visit/draft-input";
import { AlertList, NotePad } from "@/components/visit/note-pad";
import { TranscriptView } from "@/components/visit/transcript-view";
import { sexLabel, time } from "@/lib/format";
import { gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";
import { useAppDispatch, useAppSelector } from "@/store";
import {
  errorMessage,
  useApproveVisitMutation,
  useDraftVisitMutation,
  useGetPatientQuery,
  useGetVisitQuery,
} from "@/store/api";
import {
  alertResolved,
  proseEdited,
  reviewClosed,
  reviewOpened,
  rxActivated,
  rxFieldEdited,
  rxRemoved,
  selectActiveRxId,
  selectReviewNote,
  selectReviewVisitId,
} from "@/store/review-slice";

export function VisitView() {
  const { id } = useParams<{ id: string }>();
  const { data: visit, isLoading: visitLoading } = useGetVisitQuery(id);
  const { data: patient, isLoading: patientLoading } = useGetPatientQuery(visit?.patientId ?? "", {
    skip: !visit,
  });
  const [draftVisit, { isLoading: drafting }] = useDraftVisitMutation();
  const [error, setError] = useState<string | null>(null);
  const [transcriptText, setTranscriptText] = useState("");

  async function draft(transcript: string) {
    setError(null);
    try {
      await draftVisit({ id, transcript }).unwrap();
    } catch (err) {
      setError(errorMessage(err, "Drafting failed. Try again."));
    }
  }

  if (visitLoading || patientLoading) return null;
  if (!visit || !patient)
    return (
      <main className="mx-auto max-w-7xl px-6 py-16 sm:px-10">
        <h1 className="text-2xl font-bold">This visit couldn&apos;t be found</h1>
        <ButtonLink href="/patients" variant="secondary" className="mt-6">
          Back to patients
        </ButtonLink>
      </main>
    );

  return (
    <main className="mx-auto max-w-7xl px-6 pb-28 pt-8 sm:px-10">
      <PatientStrip patient={patient} visit={visit} />
      <div className="mt-8">
        {drafting ? (
          <Drafting />
        ) : visit.status === "draft_input" || !visit.note ? (
          <DraftInput text={transcriptText} onTextChange={setTranscriptText} error={error} onSubmit={draft} />
        ) : (
          <Review visit={visit} patient={patient} />
        )}
      </div>
    </main>
  );
}

function PatientStrip({ patient, visit }: { patient: Patient; visit: Visit }) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <div>
        <Link href={`/patients/${patient.id}`} className="text-sm font-semibold text-ink-soft hover:text-ink">
          {patient.name}
        </Link>
        <h1 className="text-2xl font-bold tracking-[-0.01em]">
          Visit at {time(visit.createdAt)}
          <span className="ml-3 text-base font-normal text-ink-faint">
            {[patient.age && `${patient.age} years`, sexLabel(patient.sex)].filter(Boolean).join(", ")}
          </span>
        </h1>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {patient.allergies.map((a) => (
          <span key={a} className="rounded-full bg-critical-wash px-2.5 py-0.5 text-sm font-semibold text-critical">
            {a} allergy
          </span>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Review
// ---------------------------------------------------------------------------

/** Loads the drafted note into the review slice for as long as this visit is open. */
function Review({ visit, patient }: { visit: Visit; patient: Patient }) {
  const dispatch = useAppDispatch();
  const loadedFor = useAppSelector(selectReviewVisitId);

  useEffect(() => {
    dispatch(reviewOpened({ visitId: visit.id, note: visit.note! }));
    return () => {
      dispatch(reviewClosed());
    };
    // Re-open only for a different visit; later cache refreshes must not overwrite edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, visit.id]);

  if (loadedFor !== visit.id) return null;
  return <ReviewWorkspace visit={visit} patient={patient} />;
}

function ReviewWorkspace({ visit, patient }: { visit: Visit; patient: Patient }) {
  const dispatch = useAppDispatch();
  const note = useAppSelector(selectReviewNote)!;
  const activeRx = useAppSelector(selectActiveRxId);
  const setActiveRx = (id: string | null) => dispatch(rxActivated(id));
  const [approveVisit, { isLoading: approving }] = useApproveVisitMutation();
  const [error, setError] = useState<string | null>(null);
  const approved = visit.status === "approved";

  const grid = useRef<HTMLDivElement>(null);
  const transcriptBox = useRef<HTMLDivElement>(null);
  const transcriptEl = useRef<HTMLDivElement>(null);
  const pad = useRef<HTMLDivElement>(null);

  const spans = useMemo(
    () => note.prescription.map((r) => ({ id: r.id, start: r.sourceSpan.start, end: r.sourceSpan.end })),
    [note.prescription],
  );

  const openAlerts = note.alerts.filter((a) => !a.resolved);
  const blocking = openAlerts.filter((a) => a.severity === "critical").length;

  // Bring the quoted words into view when a medicine is pointed at.
  useEffect(() => {
    if (!activeRx) return;
    const mark = transcriptEl.current?.querySelector<HTMLElement>(`[data-span-id="${activeRx}"]`);
    const box = transcriptBox.current;
    if (!mark || !box) return;
    const m = mark.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    if (m.top < b.top + 24 || m.bottom > b.bottom - 24) {
      box.scrollTo({ top: box.scrollTop + (m.top - b.top) - b.height / 2, behavior: prefersReducedMotion() ? "auto" : "smooth" });
    }
  }, [activeRx]);

  const resolve = (alertId: string, resolution: string) => dispatch(alertResolved({ alertId, resolution }));
  const removeRx = (rxId: string) => dispatch(rxRemoved(rxId));

  // Stamp lands only when the doctor approves here, not when reopening an approved visit.
  const [justApproved, setJustApproved] = useState(false);
  useGSAP(
    () => {
      if (!justApproved || prefersReducedMotion()) return;
      gsap
        .timeline()
        .fromTo("[data-stamp]", { scale: 1.8, opacity: 0, rotate: -14 }, { scale: 1, opacity: 1, rotate: -4, duration: 0.5, ease: "back.out(2)" })
        .to(pad.current, { y: 2, duration: 0.08, yoyo: true, repeat: 1 }, "-=0.25");
    },
    { scope: pad, dependencies: [justApproved] },
  );

  async function approve() {
    setError(null);
    try {
      await approveVisit({ id: visit.id, note }).unwrap();
      setJustApproved(true);
    } catch (err) {
      setError(errorMessage(err, "Approval failed. Try again."));
    }
  }

  return (
    <>
      <div ref={grid} className="relative grid gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-14">
        <section aria-labelledby="transcript-title" className="lg:sticky lg:top-24 lg:self-start">
          <div className="flex items-baseline justify-between">
            <h2 id="transcript-title" className="font-bold">
              What was said
            </h2>
            <span className="text-xs text-ink-faint">Underlined words became prescription items</span>
          </div>
          <div
            ref={transcriptBox}
            className="mt-3 max-h-[calc(100dvh-14rem)] overflow-y-auto rounded-sheet border border-rule bg-paper px-5 py-5"
          >
            <TranscriptView
              ref={transcriptEl}
              transcript={visit.transcript}
              spans={spans}
              activeId={activeRx}
              onSpanEnter={setActiveRx}
            />
          </div>
        </section>

        <div className="flex flex-col gap-4">
          <AlertList note={note} readOnly={approved} onResolve={resolve} onRemoveRx={removeRx} onActivateRx={setActiveRx} />
          <div ref={pad} className="relative rounded-sheet bg-sheet shadow-sheet">
            <div className="flex min-h-16 items-center justify-between px-6 py-4 sm:px-7">
              <h2 className="font-bold">Clinical note</h2>
              {!approved && (
                <span className="rounded-full bg-paper-deep px-2.5 py-0.5 text-xs font-semibold text-ink-soft">Draft</span>
              )}
              <div
                data-stamp
                className={`pointer-events-none rounded-lg border-[3px] border-approved px-3 py-0.5 text-center font-bold leading-tight text-approved ${
                  approved ? "" : "hidden"
                }`}
                style={{ transform: "rotate(-4deg)" }}
              >
                Approved
                <span className="tabular block text-xs font-semibold">{visit.approvedAt ? time(visit.approvedAt) : ""}</span>
              </div>
            </div>
            <NotePad
              note={note}
              readOnly={approved}
              activeRxId={activeRx}
              onActivateRx={setActiveRx}
              onProseChange={(field, value) => dispatch(proseEdited({ field, value }))}
              onRxChange={(rxId, field, value) => dispatch(rxFieldEdited({ rxId, field, value }))}
            />

          </div>
        </div>

        <Thread container={grid} activeId={activeRx} />
      </div>

      <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-rule bg-sheet/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-6 py-3.5 sm:px-10">
          {approved ? (
            <>
              <p className="text-sm text-ink-soft">
                Approved. The note is saved to {patient.name}&apos;s record.
              </p>
              <ButtonLink href={`/patients/${patient.id}`} variant="secondary" className="ml-auto">
                Back to {patient.name.split(" ")[0]}
              </ButtonLink>
            </>
          ) : (
            <>
              <p className="text-sm" aria-live="polite">
                {error ? (
                  <span className="text-critical">{error}</span>
                ) : blocking ? (
                  <span className="font-semibold text-critical">
                    {blocking} critical {blocking === 1 ? "alert" : "alerts"} to resolve before approval
                  </span>
                ) : openAlerts.length ? (
                  <span className="text-ink-soft">
                    {openAlerts.length} {openAlerts.length === 1 ? "alert" : "alerts"} left to check. You can still approve.
                  </span>
                ) : (
                  <span className="text-ink-soft">All alerts checked. Read the note once more, then approve.</span>
                )}
              </p>
              <Button size="lg" className="ml-auto" disabled={blocking > 0 || approving} busy={approving} onClick={approve}>
                Approve note
              </Button>
            </>
          )}
        </div>
      </footer>
    </>
  );
}

/**
 * The provenance thread: a pen line from the spoken words to the prescription
 * item they became. Desktop only, where the two columns sit side by side.
 * Geometry is written straight to the SVG, so scrolling doesn't re-render React.
 */
function Thread({ container, activeId }: { container: React.RefObject<HTMLDivElement | null>; activeId: string | null }) {
  const svg = useRef<SVGSVGElement>(null);
  const path = useRef<SVGPathElement>(null);
  const dot = useRef<SVGCircleElement>(null);

  useLayoutEffect(() => {
    const root = container.current;
    const el = svg.current;
    if (!root || !el || !path.current || !dot.current) return;
    const p = path.current;
    const c = dot.current;

    const measure = (): boolean => {
      const hide = () => {
        el.style.visibility = "hidden";
        return false;
      };
      if (!activeId || !window.matchMedia("(min-width: 1024px)").matches) return hide();
      const mark = root.querySelector<HTMLElement>(`[data-span-id="${activeId}"]`);
      const row = root.querySelector<HTMLElement>(`[data-rx-id="${activeId}"]`);
      if (!mark || !row) return hide();
      const base = root.getBoundingClientRect();
      // Leave from the end of the last line of the highlighted words.
      const rects = mark.getClientRects();
      const m = rects[rects.length - 1] ?? mark.getBoundingClientRect();
      const box = mark.closest(".overflow-y-auto")?.getBoundingClientRect();
      if (box && (m.top < box.top || m.bottom > box.bottom)) return hide();
      const r = row.getBoundingClientRect();
      const x1 = m.right - base.left + 4;
      const y1 = m.top + m.height / 2 - base.top;
      const x2 = r.left - base.left - 2;
      const y2 = r.top + 22 - base.top;
      const bend = Math.max(40, (x2 - x1) * 0.5);
      p.setAttribute("d", `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`);
      c.setAttribute("cx", String(x1));
      c.setAttribute("cy", String(y1));
      el.style.visibility = "visible";
      return true;
    };

    if (measure() && !prefersReducedMotion()) {
      const len = p.getTotalLength();
      gsap.fromTo(p, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 0.45, ease: "power2.out" });
    }

    const onMove = () => {
      gsap.killTweensOf(p);
      p.style.strokeDasharray = "none";
      measure();
    };
    const scrollers = [window, ...Array.from(root.querySelectorAll(".overflow-y-auto"))];
    scrollers.forEach((s) => s.addEventListener("scroll", onMove, { passive: true }));
    window.addEventListener("resize", onMove);
    return () => {
      scrollers.forEach((s) => s.removeEventListener("scroll", onMove));
      window.removeEventListener("resize", onMove);
    };
  }, [activeId, container]);

  return (
    <svg ref={svg} aria-hidden style={{ visibility: "hidden" }} className="pointer-events-none absolute inset-0 z-10 hidden size-full overflow-visible lg:block">
      <path ref={path} fill="none" stroke="var(--color-pen)" strokeWidth="1.5" strokeLinecap="round" />
      <circle ref={dot} r="3" fill="var(--color-pen)" />
    </svg>
  );
}
