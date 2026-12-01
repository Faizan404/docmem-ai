"use client";

import { SAMPLE_CONSULTATIONS } from "@docmem/api-client";
import { useRef } from "react";
import { Button } from "@/components/ui/primitives";
import { liveDrafting } from "@/lib/api";
import { gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";

export function DraftInput({
  text,
  onTextChange,
  error,
  onSubmit,
}: {
  /** Kept by the parent so a failed draft doesn't wipe what the doctor pasted. */
  text: string;
  onTextChange: (text: string) => void;
  error: string | null;
  onSubmit: (transcript: string) => void;
}) {
  const setText = onTextChange;
  const scope = useRef<HTMLDivElement>(null);
  const { contextSafe } = useGSAP({ scope });

  const fillSample = contextSafe((t: string) => {
    setText(t);
    if (!prefersReducedMotion()) {
      gsap.fromTo(
        "[data-sheet]",
        { boxShadow: "0 0 0 3px rgba(245,226,124,1)" },
        { boxShadow: "0 0 0 0px rgba(245,226,124,0)", duration: 0.9, ease: "power2.out" },
      );
    }
  });

  return (
    <div ref={scope} className="grid gap-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(text);
        }}
        className="flex flex-col"
      >
        <label htmlFor="transcript" className="font-bold">
          Consultation transcript
        </label>
        <p id="transcript-hint" className="mt-1 max-w-prose text-sm text-ink-soft">
          Recording from the microphone comes next. For now, paste a transcript and start each line with
          &ldquo;Doctor:&rdquo; or &ldquo;Patient:&rdquo;.
        </p>
        <div data-sheet className="mt-4 overflow-hidden rounded-sheet bg-sheet shadow-sheet">
          <textarea
            id="transcript"
            aria-describedby="transcript-hint"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={"Doctor: Batayein, kya masla hai?\nPatient: Doctor sahab, bukhar hai…"}
            className="ruled block min-h-[22rem] w-full resize-y bg-transparent px-6 pt-[0.3rem] pb-6 text-base leading-8 placeholder:text-ink-faint focus:outline-none"
          />
        </div>
        {error && (
          <p role="alert" className="mt-3 rounded-field bg-critical-wash px-3.5 py-2.5 text-sm text-critical">
            {error}
          </p>
        )}
        <div className="mt-5 flex items-center gap-4">
          <Button type="submit" size="lg" disabled={!text.trim()}>
            Draft note
          </Button>
          <span className="tabular text-sm text-ink-faint">
            {text.trim() ? `${text.trim().split("\n").filter(Boolean).length} lines` : ""}
          </span>
        </div>
      </form>

      <aside aria-labelledby="samples-title">
        <h2 id="samples-title" className="font-bold">
          Sample consultations
        </h2>
        <p className="mt-1 text-sm text-ink-soft">
          {liveDrafting
            ? "Role-played visits for trying DocMem out."
            : "The drafting service isn't connected, so only these samples can be drafted."}
        </p>
        <ul className="mt-4 flex flex-col gap-2">
          {SAMPLE_CONSULTATIONS.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => fillSample(s.transcript)}
                className="w-full rounded-field border border-rule-strong bg-sheet px-4 py-3 text-left transition-colors hover:border-pen"
              >
                <span className="block font-semibold">{s.title}</span>
                <span className="mt-0.5 block text-sm text-ink-soft">{s.summary}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}

const STEPS = ["Reading the transcript", "Writing the note and prescription", "Checking allergies and interactions"];

export function Drafting() {
  const scope = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const items = gsap.utils.toArray<HTMLElement>("[data-step]");
      const tl = gsap.timeline();
      items.forEach((el, i) => {
        tl.set(el, { attr: { "data-state": "active" } }, i * 0.55);
        if (i < items.length - 1) tl.set(el, { attr: { "data-state": "done" } }, (i + 1) * 0.55);
      });
      if (!prefersReducedMotion()) {
        gsap.from(scope.current, { opacity: 0, y: 10, duration: 0.35, ease: "power2.out" });
      }
    },
    { scope },
  );

  return (
    <div ref={scope} className="mx-auto max-w-md py-16" role="status" aria-live="polite">
      <h2 className="text-xl font-bold">Drafting the note</h2>
      <ol className="mt-6 flex flex-col gap-4">
        {STEPS.map((s) => (
          <li key={s} data-step data-state="waiting" className="group flex items-center gap-3 text-ink-faint data-[state=active]:text-ink data-[state=done]:text-ink-soft">
            <span className="relative grid size-6 place-items-center rounded-full border-2 border-rule-strong group-data-[state=active]:border-pen group-data-[state=done]:border-approved group-data-[state=done]:bg-approved">
              <span className="size-2 rounded-full bg-pen opacity-0 group-data-[state=active]:animate-pulse group-data-[state=active]:opacity-100" />
              <svg viewBox="0 0 12 12" className="absolute size-3 text-white opacity-0 group-data-[state=done]:opacity-100" aria-hidden>
                <path d="m2.5 6.5 2.2 2L9.5 3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span className="font-semibold">{s}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
