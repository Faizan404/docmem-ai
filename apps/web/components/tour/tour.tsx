"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/primitives";
import { gsap, prefersReducedMotion } from "@/lib/gsap";

export const TOUR_KEY = "docmem.tour";

export interface TourStep {
  /** Matches an element with data-tour="<target>". */
  target: string;
  title: string;
  body: string;
}

const PAD = 8;

/**
 * Spotlight tour. A single cut-out glides between targets so the eye follows
 * one moving thing instead of a series of pop-ups.
 */
export function Tour({ steps, onFinish }: { steps: TourStep[]; onFinish: () => void }) {
  const [index, setIndex] = useState(0);
  const hole = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  const step = steps[index]!;

  useLayoutEffect(() => {
    const place = (animate: boolean) => {
      const el = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);
      if (!el || !hole.current || !card.current) return;
      const rect = el.getBoundingClientRect();
      const box = {
        x: rect.left - PAD,
        y: rect.top - PAD,
        width: rect.width + PAD * 2,
        height: rect.height + PAD * 2,
      };
      const cardWidth = Math.min(360, window.innerWidth - 32);
      const below = rect.bottom + PAD + 14 + card.current.offsetHeight < window.innerHeight - 16;
      const cardPos = {
        x: Math.min(Math.max(16, rect.left), window.innerWidth - cardWidth - 16),
        y: below ? rect.bottom + PAD + 14 : Math.max(16, rect.top - PAD - 14 - card.current.offsetHeight),
        width: cardWidth,
      };
      if (!animate || prefersReducedMotion()) {
        gsap.set(hole.current, box);
        gsap.set(card.current, cardPos);
      } else {
        gsap.to(hole.current, { ...box, duration: 0.55, ease: "power3.inOut" });
        gsap.to(card.current, { ...cardPos, duration: 0.55, ease: "power3.inOut" });
      }
    };

    document.querySelector(`[data-tour="${step.target}"]`)?.scrollIntoView({ block: "nearest" });
    if (first.current) {
      place(false);
      first.current = false;
      if (!prefersReducedMotion()) {
        gsap.from(hole.current, { opacity: 0, duration: 0.4 });
        gsap.from(card.current, { opacity: 0, yPercent: 8, duration: 0.45, delay: 0.1, ease: "power3.out" });
      }
    } else {
      place(true);
    }
    card.current?.querySelector<HTMLButtonElement>("[data-primary]")?.focus();

    const onMove = () => place(false);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [step.target]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onFinish();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onFinish]);

  const last = index === steps.length - 1;

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      <div
        ref={hole}
        className="pointer-events-none absolute left-0 top-0 rounded-[12px] ring-2 ring-marker"
        style={{ boxShadow: "0 0 0 9999px rgb(24 33 58 / 0.55)" }}
      />
      <div ref={card} className="absolute left-0 top-0 rounded-sheet bg-sheet p-5 text-ink shadow-lift">
        <p className="text-xs text-ink-faint">
          {index + 1} of {steps.length}
        </p>
        <h2 id="tour-title" className="mt-1 text-lg font-bold">
          {step.title}
        </h2>
        <p className="mt-1.5 text-sm text-ink-soft">{step.body}</p>
        <div className="mt-4 flex items-center gap-2">
          <button onClick={onFinish} className="text-sm font-semibold text-ink-faint hover:text-ink">
            Skip tour
          </button>
          <div className="ml-auto flex gap-2">
            {index > 0 && (
              <Button variant="secondary" onClick={() => setIndex((i) => i - 1)}>
                Back
              </Button>
            )}
            <Button data-primary onClick={() => (last ? onFinish() : setIndex((i) => i + 1))}>
              {last ? "Got it" : "Next"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
