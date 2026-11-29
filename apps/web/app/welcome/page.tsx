"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Story } from "@/components/onboarding/story";
import { Button, Field, Input, Logo } from "@/components/ui/primitives";
import { TOUR_KEY } from "@/components/tour/tour";
import { gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";
import { homeFor, useSession } from "@/lib/session";
import { useCompleteOnboardingMutation } from "@/store/api";

export default function WelcomePage() {
  const router = useRouter();
  const { doctor, ready, logout } = useSession();
  const [completeOnboarding] = useCompleteOnboardingMutation();
  const [phase, setPhase] = useState<"story" | "profile">("story");

  useEffect(() => {
    if (!ready) return;
    if (!doctor || doctor.onboardedAt) router.replace(homeFor(doctor));
  }, [ready, doctor, router]);

  if (!ready || !doctor || doctor.onboardedAt) return null;

  return (
    <main className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between px-6 py-5 sm:px-10">
        <Logo />
        <button
          onClick={() => logout().then(() => router.replace("/login"))}
          className="text-sm font-semibold text-ink-faint hover:text-ink"
        >
          Sign out
        </button>
      </header>
      {phase === "story" ? (
        <Story onDone={() => setPhase("profile")} onSkip={() => setPhase("profile")} />
      ) : (
        <ProfileStep
          email={doctor.email}
          onSaved={async (profile) => {
            localStorage.setItem(TOUR_KEY, "pending");
            await completeOnboarding(profile).unwrap();
            router.replace("/patients");
          }}
        />
      )}
    </main>
  );
}

function ProfileStep({
  email,
  onSaved,
}: {
  email: string;
  onSaved: (p: { name: string; clinicName: string; pmdcNo: string }) => Promise<void>;
}) {
  const scope = useRef<HTMLDivElement>(null);
  const [name, setName] = useState("");
  const [clinicName, setClinicName] = useState("");
  const [pmdcNo, setPmdcNo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      gsap.from("[data-enter]", { opacity: 0, y: 14, duration: 0.5, stagger: 0.06, ease: "power3.out" });
    },
    { scope },
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Enter your name as it should appear on prescriptions.");
      return;
    }
    setBusy(true);
    await onSaved({ name: name.trim(), clinicName: clinicName.trim(), pmdcNo: pmdcNo.trim() });
  }

  const preview = name.trim() ? (/^dr\.?\s/i.test(name.trim()) ? name.trim() : `Dr. ${name.trim()}`) : "Dr. Your name";

  return (
    <div ref={scope} className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-12 px-6 py-8 sm:px-10 lg:grid-cols-2 lg:gap-16">
      <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
        <div data-enter>
          <h1 className="text-balance text-3xl font-bold tracking-[-0.02em]">How should your prescriptions be signed?</h1>
          <p className="mt-3 max-w-[44ch] text-ink-soft">
            This goes on every printed prescription. You can change it later.
          </p>
        </div>
        <div data-enter>
          <Field label="Your name" error={error}>
            {(p) => (
              <Input
                {...p}
                autoFocus
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError(null);
                }}
                placeholder="Ayesha Khan"
                autoComplete="name"
              />
            )}
          </Field>
        </div>
        <div data-enter>
          <Field label="Clinic or hospital" hint="Optional">
            {(p) => (
              <Input {...p} value={clinicName} onChange={(e) => setClinicName(e.target.value)} placeholder="Services Hospital, Lahore" />
            )}
          </Field>
        </div>
        <div data-enter>
          <Field label="PMDC registration number" hint="Optional. Printed under your signature.">
            {(p) => <Input {...p} value={pmdcNo} onChange={(e) => setPmdcNo(e.target.value)} placeholder="12345-P" />}
          </Field>
        </div>
        <div data-enter className="pt-2">
          <Button type="submit" size="lg" busy={busy} disabled={busy}>
            Open my patients
          </Button>
        </div>
      </form>

      {/* Live preview of the prescription header the doctor is filling in. */}
      <div data-enter aria-hidden className="hidden lg:block">
        <div className="rounded-sheet bg-sheet shadow-sheet">
          <div className="border-b-2 border-pen px-8 pb-5 pt-7">
            <p className="text-2xl font-bold text-pen">{preview}</p>
            <p className="mt-1 text-sm text-ink-soft">{clinicName.trim() || "Clinic or hospital"}</p>
            <p className="tabular mt-0.5 text-sm text-ink-faint">
              {pmdcNo.trim() ? `PMDC ${pmdcNo.trim()}` : email}
            </p>
          </div>
          <div className="ruled h-48 px-8 pt-3">
            <span className="text-3xl font-bold text-pen/25">℞</span>
          </div>
        </div>
      </div>
    </div>
  );
}
