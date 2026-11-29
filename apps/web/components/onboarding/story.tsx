"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/primitives";
import { gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";

/**
 * Three-scene introduction shown once, on first sign-in.
 * 1. You talk  2. DocMem drafts (and flags what wasn't said)  3. You approve.
 */

const BEATS = [
  {
    title: "Talk to your patient the way you already do",
    body: "Urdu, English or both in one sentence. DocMem listens to the consultation and writes down who said what.",
  },
  {
    title: "DocMem drafts the prescription from your words",
    body: "Brand names become generics, and every field points back to the words it came from. If something wasn't said, it's flagged, not guessed.",
  },
  {
    title: "Nothing is final until you approve it",
    body: "Answer the flag, check the draft, then approve. Try it on this one.",
  },
] as const;

export function Story({ onDone, onSkip }: { onDone: () => void; onSkip: () => void }) {
  const [beat, setBeat] = useState(0);
  const [approved, setApproved] = useState(false);
  const scope = useRef<HTMLDivElement>(null);

  // Copy swaps with a short cross-fade so the scene change reads as one step.
  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      gsap.from("[data-copy] > *", { opacity: 0, y: 10, duration: 0.45, stagger: 0.07, ease: "power2.out" });
    },
    { scope, dependencies: [beat] },
  );

  const last = beat === BEATS.length - 1;

  return (
    <div ref={scope} className="mx-auto grid w-full max-w-7xl flex-1 items-center gap-10 px-6 py-8 sm:px-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16">
      <div className="flex flex-col">
        <ol className="flex gap-1.5" aria-label={`Step ${beat + 1} of ${BEATS.length}`}>
          {BEATS.map((_, i) => (
            <li
              key={i}
              className={`h-1 w-10 rounded-full transition-colors duration-300 ${i <= beat ? "bg-pen" : "bg-rule-strong"}`}
            />
          ))}
        </ol>
        <div data-copy key={beat} className="mt-8" aria-live="polite">
          <h1 className="max-w-[16ch] text-balance text-3xl font-bold tracking-[-0.02em] sm:text-4xl">{BEATS[beat]!.title}</h1>
          <p className="mt-5 max-w-[42ch] text-lg text-ink-soft">{BEATS[beat]!.body}</p>
        </div>
        <div className="mt-10 flex items-center gap-3">
          {beat > 0 && (
            <Button variant="secondary" size="lg" onClick={() => setBeat((b) => b - 1)}>
              Back
            </Button>
          )}
          {last ? (
            <Button size="lg" onClick={onDone} disabled={!approved}>
              Set up my profile
            </Button>
          ) : (
            <Button size="lg" onClick={() => setBeat((b) => b + 1)}>
              Next
            </Button>
          )}
          <button onClick={onSkip} className="ml-auto text-sm font-semibold text-ink-faint hover:text-ink">
            Skip intro
          </button>
        </div>
        {last && !approved && (
          <p className="mt-3 text-xs text-ink-faint">Approve the sample prescription to continue.</p>
        )}
      </div>

      <div className="relative flex min-h-[26rem] flex-col justify-center">
        {beat === 0 && <SceneTalk />}
        {beat === 1 && <SceneDraft />}
        {beat === 2 && <SceneApprove approved={approved} onApprove={() => setApproved(true)} />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

const LINES = [
  { who: "Doctor", text: "Bukhar kitne din se hai?" },
  { who: "Patient", text: "Teen din se, raat ko zyada hota hai." },
  { who: "Doctor", text: "Theek hai. Panadol 500 do goli din mein teen dafa." },
];

function Sheet({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-sheet bg-sheet shadow-sheet ${className}`}>{children}</div>;
}

function SceneTalk() {
  const scope = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      const tl = gsap.timeline({ delay: 0.15 });
      tl.from("[data-sheet]", { y: 18, opacity: 0, duration: 0.5, ease: "power3.out" });
      gsap.utils.toArray<HTMLElement>("[data-line]").forEach((line) => {
        tl.fromTo(
          line,
          { clipPath: "inset(0 100% 0 0)" },
          { clipPath: "inset(0 0% 0 0)", duration: 0.9, ease: "steps(28)" },
          "+=0.25",
        );
      });
      gsap.to("[data-rec]", { opacity: 0.25, duration: 0.7, repeat: -1, yoyo: true, ease: "sine.inOut" });
    },
    { scope },
  );

  return (
    <div ref={scope}>
      <Sheet className="overflow-hidden" >
        <div data-sheet>
          <div className="flex items-center gap-2.5 border-b border-rule px-6 py-3.5 text-sm">
            <span data-rec className="size-2.5 rounded-full bg-critical" />
            <span className="font-semibold">Recording</span>
            <span className="tabular ml-auto text-ink-faint">00:42</span>
          </div>
          <div className="ruled px-6 pt-[0.3rem] pb-6 text-base leading-8">
            {LINES.map((l, i) => (
              <p key={i} data-line>
                <span className="font-semibold text-ink-soft">{l.who}:</span> {l.text}
              </p>
            ))}
          </div>
        </div>
      </Sheet>
    </div>
  );
}

// ---------------------------------------------------------------------------

const PAIRS = [
  { token: "Panadol", field: "Medicine", value: "Paracetamol", note: "Panadol" },
  { token: "500", field: "Strength", value: "500 mg" },
  { token: "do goli", field: "Dose", value: "2 tablets" },
  { token: "din mein teen dafa", field: "How often", value: "Three times a day" },
] as const;

function RxFields({
  values,
  duration,
  durationFlagged,
}: {
  values: (string | null)[];
  duration: React.ReactNode;
  durationFlagged: boolean;
}) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-[1.3fr_1fr_1fr_1.3fr_1fr]">
      {PAIRS.map((p, i) => (
        <div key={p.field} className="flex flex-col gap-1">
          <dt className="text-xs text-ink-faint">{p.field}</dt>
          <dd data-field={i} className="min-h-7 text-base font-bold">
            <span data-value className={values[i] ? "" : "invisible"}>
              {values[i] ?? "–"}
            </span>
            {"note" in p && values[i] && (
              <span data-value className="block text-xs font-normal text-ink-faint">
                said as {p.note}
              </span>
            )}
          </dd>
        </div>
      ))}
      <div className="flex flex-col gap-1">
        <dt className="text-xs text-ink-faint">Duration</dt>
        <dd
          data-duration
          className={`min-h-7 rounded-md text-base font-bold ${durationFlagged ? "text-warning" : ""}`}
        >
          {duration}
        </dd>
      </div>
    </dl>
  );
}

function TokenLine({ highlight }: { highlight: boolean }) {
  return (
    <p className="text-lg leading-8">
      <span className="font-semibold text-ink-soft">Doctor:</span> Theek hai.{" "}
      {PAIRS.map((p, i) => (
        <span key={p.token}>
          <span data-token={i} className="marker" style={{ "--mark": highlight ? "100%" : "0%" } as React.CSSProperties}>
            {p.token}
          </span>
          {i < PAIRS.length - 1 ? " " : "."}
        </span>
      ))}
    </p>
  );
}

function SceneDraft() {
  const scope = useRef<HTMLDivElement>(null);
  const reduced = typeof window !== "undefined" && prefersReducedMotion();

  useGSAP(
    () => {
      const root = scope.current!;
      if (prefersReducedMotion()) return;

      const flyers: HTMLElement[] = [];
      const tl = gsap.timeline({ delay: 0.3 });
      gsap.set("[data-field] [data-value]", { autoAlpha: 0 });
      gsap.set("[data-token]", { "--mark": "0%" });
      gsap.set("[data-flag]", { autoAlpha: 0, y: 8 });
      gsap.set("[data-duration]", { autoAlpha: 0 });

      PAIRS.forEach((_, i) => {
        const token = root.querySelector<HTMLElement>(`[data-token="${i}"]`)!;
        const field = root.querySelector<HTMLElement>(`[data-field="${i}"]`)!;
        tl.to(token, { "--mark": "100%", duration: 0.3, ease: "power1.inOut" });
        tl.add(() => {
          const a = token.getBoundingClientRect();
          const b = field.getBoundingClientRect();
          const base = root.getBoundingClientRect();
          const fly = document.createElement("span");
          fly.textContent = token.textContent;
          fly.className = "pointer-events-none absolute left-0 top-0 z-10 rounded bg-marker px-1 text-base font-semibold text-ink";
          root.appendChild(fly);
          flyers.push(fly);
          gsap.fromTo(
            fly,
            { x: a.left - base.left, y: a.top - base.top },
            {
              x: b.left - base.left,
              y: b.top - base.top,
              duration: 0.55,
              ease: "power2.inOut",
              onComplete: () => {
                gsap.to(fly, { autoAlpha: 0, duration: 0.2, onComplete: () => fly.remove() });
              },
            },
          );
        });
        tl.to(field.querySelectorAll("[data-value]"), { autoAlpha: 1, duration: 0.3 }, "+=0.4");
      });

      tl.to("[data-duration]", { autoAlpha: 1, duration: 0.2 }, "+=0.2")
        .fromTo("[data-duration]", { x: -3 }, { x: 0, duration: 0.4, ease: "elastic.out(1.2, 0.3)" })
        .to("[data-flag]", { autoAlpha: 1, y: 0, duration: 0.4, ease: "power2.out" }, "<");

      return () => flyers.forEach((f) => f.remove());
    },
    { scope },
  );

  return (
    <div ref={scope} className="relative">
      <Sheet>
        <div className="border-b border-rule px-6 py-5">
          <TokenLine highlight={reduced} />
        </div>
        <div className="px-6 py-6">
          <div className="mb-4 flex items-center gap-3">
            <span className="text-2xl font-bold text-pen">℞</span>
            <span className="text-sm text-ink-faint">Draft prescription</span>
          </div>
          <RxFields
            values={PAIRS.map((p) => p.value)}
            duration={<span>Not said</span>}
            durationFlagged
          />
        </div>
      </Sheet>
      <div
        data-flag
        className="mt-4 flex items-start gap-3 rounded-sheet border border-warning/25 bg-warning-wash px-5 py-4 text-sm"
      >
        <svg viewBox="0 0 20 20" className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden>
          <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="M10 6v5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="10" cy="13.8" r="1" fill="currentColor" />
        </svg>
        <p>
          <span className="font-semibold">Duration wasn&apos;t said.</span> DocMem leaves it empty and asks you,
          instead of filling in a guess.
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

const DURATIONS = ["3 days", "5 days", "7 days"];

function SceneApprove({ approved, onApprove }: { approved: boolean; onApprove: () => void }) {
  const scope = useRef<HTMLDivElement>(null);
  const [duration, setDuration] = useState<string | null>(null);

  const { contextSafe } = useGSAP({ scope });

  const pick = contextSafe((d: string) => {
    setDuration(d);
    if (!prefersReducedMotion()) {
      gsap.fromTo("[data-duration]", { backgroundColor: "#f5e27c" }, { backgroundColor: "rgba(245,226,124,0)", duration: 0.9 });
    }
  });

  const approve = contextSafe(() => {
    onApprove();
    if (prefersReducedMotion()) return;
    const tl = gsap.timeline();
    tl.to("[data-sheet]", { scale: 0.985, duration: 0.12, ease: "power2.in" })
      .to("[data-sheet]", { scale: 1, duration: 0.5, ease: "elastic.out(1, 0.5)" })
      .fromTo(
        "[data-stamp]",
        { scale: 1.6, opacity: 0, rotate: -14 },
        { scale: 1, opacity: 1, rotate: -6, duration: 0.45, ease: "back.out(2.2)" },
        "<",
      );
  });

  return (
    <div ref={scope} className="relative">
      <div data-sheet className="relative rounded-sheet bg-sheet shadow-sheet">
        <div className="flex items-center justify-between border-b border-rule px-6 py-4">
          <div>
            <p className="font-bold">Rashida Bibi</p>
            <p className="text-sm text-ink-faint">58, female</p>
          </div>
          {!approved && (
            <span className="rounded-full bg-paper px-3 py-1 text-xs font-semibold text-ink-soft">Draft</span>
          )}
        </div>
        <div className="px-6 py-6">
          <div className="mb-4 flex items-center gap-3">
            <span className="text-2xl font-bold text-pen">℞</span>
          </div>
          <RxFields
            values={PAIRS.map((p) => p.value)}
            duration={<span className="px-1">{duration ?? "Not said"}</span>}
            durationFlagged={!duration}
          />
        </div>

        <div className="border-t border-rule px-6 py-5">
          {!duration ? (
            <fieldset>
              <legend className="text-sm font-semibold">How many days should Panadol be taken?</legend>
              <div className="mt-3 flex flex-wrap gap-2">
                {DURATIONS.map((d) => (
                  <button
                    key={d}
                    onClick={() => pick(d)}
                    className="h-10 rounded-full border border-rule-strong bg-sheet px-4 text-sm font-semibold hover:border-pen hover:text-pen"
                  >
                    {d}
                  </button>
                ))}
              </div>
            </fieldset>
          ) : (
            <div className="flex items-center gap-4">
              <p className="text-sm text-ink-soft">
                {approved ? "Approved. This is what the pharmacist and patient will see." : "All flags answered."}
              </p>
              {!approved && (
                <Button onClick={approve} className="ml-auto">
                  Approve prescription
                </Button>
              )}
            </div>
          )}
        </div>

        <div
          data-stamp
          aria-hidden
          className={`pointer-events-none absolute right-6 top-28 rounded-lg border-[3px] border-approved px-4 py-1.5 text-xl font-bold text-approved ${approved ? "" : "opacity-0"}`}
          style={{ transform: "rotate(-6deg)" }}
        >
          Approved
        </div>
      </div>
    </div>
  );
}
