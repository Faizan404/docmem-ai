"use client";

import Link from "next/link";
import { forwardRef, useId } from "react";

type Variant = "primary" | "secondary" | "quiet" | "danger";
type Size = "md" | "lg";

const variants: Record<Variant, string> = {
  primary:
    "bg-pen text-white hover:bg-pen-deep active:translate-y-px disabled:bg-ink-faint/50 disabled:text-white/90",
  secondary:
    "bg-sheet text-ink border border-rule-strong hover:border-ink-faint hover:bg-paper active:translate-y-px disabled:text-ink-faint",
  quiet: "text-pen hover:bg-pen-wash disabled:text-ink-faint",
  danger: "bg-critical text-white hover:brightness-95 active:translate-y-px",
};

const sizes: Record<Size, string> = {
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-5 text-base",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra = "") {
  return [
    "inline-flex select-none items-center justify-center gap-2 rounded-field font-semibold transition-[background-color,border-color,color,transform] duration-150",
    variants[variant],
    sizes[size],
    extra,
  ].join(" ");
}

export const Button = forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; busy?: boolean }
>(function Button({ variant = "primary", size = "md", busy, className = "", children, ...rest }, ref) {
  return (
    <button
      ref={ref}
      className={buttonClass(variant, size, className)}
      aria-busy={busy || undefined}
      {...rest}
    >
      {busy && <Spinner />}
      {children}
    </button>
  );
});

export function ButtonLink({
  href,
  variant = "primary",
  size = "md",
  className = "",
  children,
}: {
  href: string;
  variant?: Variant;
  size?: Size;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)}>
      {children}
    </Link>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return (
    <svg className={`size-4 animate-spin ${className}`} viewBox="0 0 16 16" aria-hidden>
      <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeOpacity=".3" strokeWidth="2" />
      <path d="M14.5 8A6.5 6.5 0 0 0 8 1.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export const inputClass =
  "w-full rounded-field border border-rule-strong bg-sheet px-3.5 text-base text-ink placeholder:text-ink-faint transition-colors hover:border-ink-faint focus:border-pen focus:outline-none focus:ring-3 focus:ring-pen/15 aria-invalid:border-critical";

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => React.ReactNode;
}) {
  const id = useId();
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        {label}
      </label>
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-critical">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-ink-faint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className = "", ...rest }, ref) {
    return <input ref={ref} className={`${inputClass} h-11 ${className}`} {...rest} />;
  },
);

/** Mark: three lines of a note, the middle one highlighted — a source span. */
export function LogoMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={className} aria-hidden>
      <rect width="28" height="28" rx="7" fill="var(--color-pen)" />
      <rect x="7" y="7.5" width="14" height="2" rx="1" fill="#fff" opacity=".55" />
      <rect x="5.5" y="11.75" width="13" height="4.5" rx="1.2" fill="var(--color-marker)" />
      <rect x="7" y="13" width="10" height="2" rx="1" fill="var(--color-ink)" />
      <rect x="7" y="18.5" width="9" height="2" rx="1" fill="#fff" opacity=".55" />
    </svg>
  );
}

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark />
      <span className="text-lg font-bold tracking-[-0.01em] text-ink">DocMem</span>
    </span>
  );
}

export function SeverityIcon({ severity }: { severity: "critical" | "warning" | "info" }) {
  if (severity === "critical")
    return (
      <svg viewBox="0 0 20 20" className="size-5 shrink-0 text-critical" aria-hidden>
        <path d="M10 2.5 18 17H2L10 2.5Z" fill="currentColor" />
        <path d="M10 8v4" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="10" cy="14.4" r="1" fill="#fff" />
      </svg>
    );
  if (severity === "warning")
    return (
      <svg viewBox="0 0 20 20" className="size-5 shrink-0 text-warning" aria-hidden>
        <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M10 6v5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="10" cy="13.8" r="1" fill="currentColor" />
      </svg>
    );
  return (
    <svg viewBox="0 0 20 20" className="size-5 shrink-0 text-pen" aria-hidden>
      <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M10 9v5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="10" cy="6.2" r="1" fill="currentColor" />
    </svg>
  );
}
