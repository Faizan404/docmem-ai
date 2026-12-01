"use client";

import type { Alert, ClinicalNote, Prescription, PrescriptionField } from "@docmem/shared-types";
import { useRef, useState } from "react";
import { Button, SeverityIcon } from "@/components/ui/primitives";
import { gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";

const SEVERITY_ORDER = { critical: 0, warning: 1, info: 2 } as const;

const SEVERITY_STYLE: Record<Alert["severity"], string> = {
  critical: "border-critical/30 bg-critical-wash",
  warning: "border-warning/25 bg-warning-wash",
  info: "border-pen/15 bg-pen-wash/60",
};

function drugLabel(rx: Prescription | undefined) {
  return rx ? rx.brand ?? rx.generic : "this medicine";
}

// ---------------------------------------------------------------------------
// Alerts
// ---------------------------------------------------------------------------

export function AlertList({
  note,
  readOnly,
  onResolve,
  onRemoveRx,
  onActivateRx,
}: {
  note: ClinicalNote;
  readOnly: boolean;
  onResolve: (alertId: string, resolution: string) => void;
  onRemoveRx: (rxId: string) => void;
  onActivateRx: (rxId: string | null) => void;
}) {
  const open = note.alerts
    .filter((a) => !a.resolved)
    .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
  const resolved = note.alerts.filter((a) => a.resolved);
  const scope = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      // Nothing to animate when the note has no open alerts (the list isn't rendered).
      if (prefersReducedMotion() || !scope.current?.querySelector("[data-alert]")) return;
      gsap.from("[data-alert]", { opacity: 0, y: -8, duration: 0.4, stagger: 0.08, ease: "power2.out", delay: 0.15 });
    },
    { scope },
  );

  if (!note.alerts.length) return null;

  return (
    <section ref={scope} aria-labelledby="alerts-title" className="flex flex-col gap-2.5">
      <h2 id="alerts-title" className="sr-only">
        Alerts
      </h2>
      {open.map((a) => (
        <AlertItem
          key={a.id}
          alert={a}
          rx={note.prescription.find((r) => r.id === a.prescriptionId)}
          readOnly={readOnly}
          onResolve={onResolve}
          onRemoveRx={onRemoveRx}
          onActivateRx={onActivateRx}
        />
      ))}
      {resolved.length > 0 && (
        <details className="group rounded-field px-1 text-sm text-ink-soft">
          <summary className="cursor-pointer list-none py-1 font-semibold hover:text-ink">
            <span className="inline-block transition-transform group-open:rotate-90">›</span> {resolved.length} resolved{" "}
            {resolved.length === 1 ? "alert" : "alerts"}
          </summary>
          <ul className="mt-2 flex flex-col gap-2 pl-4">
            {resolved.map((a) => (
              <li key={a.id}>
                <span className="line-through decoration-ink-faint/60">{a.message}</span>
                {a.resolution && <span className="block text-ink-faint">{a.resolution}</span>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function AlertItem({
  alert,
  rx,
  readOnly,
  onResolve,
  onRemoveRx,
  onActivateRx,
}: {
  alert: Alert;
  rx: Prescription | undefined;
  readOnly: boolean;
  onResolve: (alertId: string, resolution: string) => void;
  onRemoveRx: (rxId: string) => void;
  onActivateRx: (rxId: string | null) => void;
}) {
  const [overriding, setOverriding] = useState(false);
  const [reason, setReason] = useState("");
  const blocking = alert.severity === "critical";

  return (
    <div
      data-alert
      role={blocking ? "alert" : undefined}
      onMouseEnter={() => rx && onActivateRx(rx.id)}
      onMouseLeave={() => rx && onActivateRx(null)}
      className={`rounded-sheet border px-4 py-3.5 ${SEVERITY_STYLE[alert.severity]}`}
    >
      <div className="flex gap-3">
        <SeverityIcon severity={alert.severity} />
        <div className="min-w-0 flex-1">
          <p className="text-sm">
            {blocking && <span className="font-bold text-critical">Must be resolved before approval. </span>}
            {alert.message}
          </p>

          {!readOnly && !overriding && (
            <div className="mt-3 flex flex-wrap gap-2">
              {blocking && rx ? (
                <>
                  <Button variant="danger" onClick={() => onRemoveRx(rx.id)} className="h-9">
                    Remove {drugLabel(rx)}
                  </Button>
                  <Button variant="secondary" onClick={() => setOverriding(true)} className="h-9">
                    Keep with a reason
                  </Button>
                </>
              ) : (
                <Button
                  variant="secondary"
                  onClick={() => onResolve(alert.id, "Checked by doctor")}
                  className="h-9"
                >
                  Mark as checked
                </Button>
              )}
            </div>
          )}

          {overriding && (
            <form
              className="mt-3 flex flex-col gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (reason.trim()) onResolve(alert.id, `Kept by doctor: ${reason.trim()}`);
              }}
            >
              <label className="text-xs font-semibold" htmlFor={`reason-${alert.id}`}>
                Why is it safe to keep {drugLabel(rx)}? This is saved in the audit log.
              </label>
              <textarea
                id={`reason-${alert.id}`}
                autoFocus
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="rounded-field border border-rule-strong bg-sheet px-3 py-2 text-sm focus:border-pen focus:outline-none"
              />
              <div className="flex gap-2">
                <Button type="submit" disabled={!reason.trim()} className="h-9">
                  Keep {drugLabel(rx)}
                </Button>
                <Button type="button" variant="quiet" onClick={() => setOverriding(false)} className="h-9">
                  Cancel
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Note sections
// ---------------------------------------------------------------------------

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-rule px-6 py-5 sm:px-7">
      <h3 className="mb-2 text-sm font-semibold text-ink-faint">{title}</h3>
      {children}
    </section>
  );
}

const proseInput =
  "w-full resize-none rounded-md bg-transparent text-base leading-7 text-ink [field-sizing:content] hover:bg-paper/70 focus:bg-paper focus:outline-none read-only:hover:bg-transparent";

function ProseField({
  value,
  readOnly,
  onChange,
  label,
}: {
  value: string | null;
  readOnly: boolean;
  onChange: (v: string | null) => void;
  label: string;
}) {
  return (
    <textarea
      aria-label={label}
      rows={1}
      readOnly={readOnly}
      value={value ?? ""}
      placeholder="Not mentioned in the consultation"
      onChange={(e) => onChange(e.target.value || null)}
      className={`${proseInput} -mx-1.5 px-1.5 ${readOnly ? "placeholder:text-ink-faint" : "placeholder:text-warning"}`}
    />
  );
}

const RX_FIELDS: { key: PrescriptionField; label: string }[] = [
  { key: "strength", label: "Strength" },
  { key: "dose", label: "Dose" },
  { key: "frequency", label: "How often" },
  { key: "duration", label: "Duration" },
];

export function NotePad({
  note,
  readOnly,
  activeRxId,
  onActivateRx,
  onProseChange,
  onRxChange,
}: {
  note: ClinicalNote;
  readOnly: boolean;
  activeRxId: string | null;
  onActivateRx: (id: string | null) => void;
  onProseChange: (field: "subjective" | "objective" | "plan", value: string | null) => void;
  onRxChange: (rxId: string, field: PrescriptionField, value: string) => void;
}) {
  const set = onProseChange;
  const setRx = onRxChange;

  return (
    <>
      <Section title="Complaint">
        <ProseField label="Complaint" value={note.subjective} readOnly={readOnly} onChange={(v) => set("subjective", v)} />
      </Section>

      <Section title="Findings">
        <ProseField label="Findings" value={note.objective} readOnly={readOnly} onChange={(v) => set("objective", v)} />
      </Section>

      <Section title="Assessment">
        {note.assessment.length ? (
          <ul className="flex flex-col gap-1.5">
            {note.assessment.map((d) => (
              <li key={d.diagnosis} className="flex flex-wrap items-baseline gap-x-3">
                <span className="font-semibold">{d.diagnosis}</span>
                {d.icd10 && (
                  <span className="tabular text-sm text-ink-faint" title="ICD-10 code">
                    ICD-10 {d.icd10}
                  </span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-warning">Not mentioned in the consultation</p>
        )}
      </Section>

      {note.investigations.length > 0 && (
        <Section title="Tests">
          <ul className="flex flex-wrap gap-2">
            {note.investigations.map((t) => (
              <li key={t} className="rounded-full border border-rule-strong px-3 py-0.5 text-sm font-semibold">
                {t}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <section className="border-t border-rule px-6 py-5 sm:px-7">
        <div className="mb-3 flex items-baseline gap-3">
          <span className="text-2xl font-bold leading-none text-pen" aria-hidden>
            ℞
          </span>
          <h3 className="text-sm font-semibold text-ink-faint">Prescription</h3>
          {!readOnly && note.prescription.length > 0 && (
            <span className="ml-auto hidden text-xs text-ink-faint lg:block">
              Point at a medicine to see where it was said
            </span>
          )}
        </div>

        {note.prescription.length === 0 ? (
          <p className="text-ink-soft">No medicines prescribed.</p>
        ) : (
          <ul className="-mx-3 flex flex-col">
            {note.prescription.map((rx) => {
              const active = activeRxId === rx.id;
              return (
                <li
                  key={rx.id}
                  data-rx-id={rx.id}
                  onMouseEnter={() => onActivateRx(rx.id)}
                  onMouseLeave={() => onActivateRx(null)}
                  onFocus={() => onActivateRx(rx.id)}
                  className={`rounded-field px-3 py-3 transition-colors ${active ? "bg-marker-soft" : ""}`}
                >
                  <div className="flex flex-wrap items-baseline gap-x-3">
                    <span className="text-lg font-bold">{rx.generic}</span>
                    {rx.brand && <span className="text-sm text-ink-faint">said as {rx.brand}</span>}
                    {rx.route && <span className="ml-auto text-sm text-ink-faint">{rx.route}</span>}
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
                    {RX_FIELDS.map((f) => {
                      const v = rx[f.key];
                      return (
                        <label key={f.key} className="flex flex-col">
                          <span className="text-xs text-ink-faint">{f.label}</span>
                          {/* Textarea so long values ("2 sprays each nostril") wrap instead of being cut off. */}
                          <textarea
                            rows={1}
                            readOnly={readOnly}
                            value={v ?? ""}
                            placeholder={readOnly ? "Not specified" : "Not said"}
                            onChange={(e) => setRx(rx.id, f.key, e.target.value.replace(/\n/g, " "))}
                            className={`tabular -mx-1.5 min-h-8 resize-none rounded-md bg-transparent px-1.5 py-1 leading-6 font-semibold text-ink [field-sizing:content] placeholder:font-semibold hover:bg-sheet focus:bg-sheet focus:outline-none focus:ring-2 focus:ring-pen/30 read-only:hover:bg-transparent ${
                              readOnly ? "placeholder:text-ink-faint" : "placeholder:text-warning"
                            } ${v || readOnly ? "" : "ring-1 ring-warning/40"}`}
                          />
                        </label>
                      );
                    })}
                  </div>
                  {active && (
                    <p className="mt-2 text-sm text-ink-soft lg:hidden">
                      Said: <span className="marker">{rx.sourceSpan.text}</span>
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <Section title="Plan">
        <ProseField label="Plan" value={note.plan} readOnly={readOnly} onChange={(v) => set("plan", v)} />
      </Section>
    </>
  );
}
