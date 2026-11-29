"use client";

import { useEffect, useRef } from "react";
import { gsap, prefersReducedMotion } from "@/lib/gsap";

/**
 * Native <dialog> (focus trap, Esc, inert background for free) with a short
 * GSAP entrance so the sheet reads as rising off the page.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  width = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  width?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      if (!prefersReducedMotion()) {
        gsap.fromTo(
          el,
          { y: 16, opacity: 0, scale: 0.985 },
          { y: 0, opacity: 1, scale: 1, duration: 0.32, ease: "power3.out" },
        );
      }
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

  // Close the dialog if the page is hidden by a navigation (Activity).
  useEffect(() => () => ref.current?.close(), []);

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-labelledby="dialog-title"
      className={`m-auto w-[calc(100%-2rem)] ${width} rounded-sheet bg-sheet p-0 text-ink shadow-lift backdrop:bg-ink/35 backdrop:backdrop-blur-[2px]`}
    >
      <div className="p-6 sm:p-7">
        <h2 id="dialog-title" className="text-xl font-bold tracking-[-0.01em]">
          {title}
        </h2>
        {description && <p className="mt-1.5 max-w-prose text-sm text-ink-soft">{description}</p>}
        <div className="mt-5">{children}</div>
      </div>
    </dialog>
  );
}
