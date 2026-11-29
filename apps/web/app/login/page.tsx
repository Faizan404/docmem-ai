"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { InstallButton } from "@/components/pwa/install";
import { Button, Field, Input, Logo } from "@/components/ui/primitives";
import { gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";
import { homeFor, useSession } from "@/lib/session";
import { errorMessage, useLoginMutation } from "@/store/api";

export default function LoginPage() {
  const router = useRouter();
  const { doctor, ready } = useSession();
  const [login, { isLoading: busy }] = useLoginMutation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (ready && doctor) router.replace(homeFor(doctor));
  }, [ready, doctor, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const d = await login({ email, password }).unwrap();
      router.replace(homeFor(d));
    } catch (err) {
      setError(errorMessage(err, "Sign-in failed. Try again."));
    }
  }

  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <section className="flex flex-col px-6 py-8 sm:px-12 lg:px-16">
        <Logo />
        <div className="my-auto w-full max-w-sm py-12">
          <h1 className="text-3xl font-bold tracking-[-0.02em]">Sign in</h1>
          <p className="mt-3 text-ink-soft">
            DocMem drafts the note and prescription from your consultation. You check it and approve it.
          </p>

          <form onSubmit={submit} className="mt-9 flex flex-col gap-5" noValidate>
            <Field label="Email">
              {(p) => (
                <Input
                  {...p}
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@clinic.pk"
                  required
                />
              )}
            </Field>
            <Field label="Password" hint="Accounts aren't connected yet. Any email and a password of 6 or more characters will work.">
              {(p) => (
                <Input
                  {...p}
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              )}
            </Field>
            {error && (
              <p role="alert" className="rounded-field bg-critical-wash px-3.5 py-2.5 text-sm text-critical">
                {error}
              </p>
            )}
            <Button type="submit" size="lg" busy={busy} disabled={busy}>
              {busy ? "Signing in" : "Sign in"}
            </Button>
          </form>
        </div>
        <div className="flex flex-col gap-4">
          <InstallButton variant="link" />
          <p className="text-xs text-ink-faint">
            A documentation assistant. Every note is reviewed by the doctor before use.
          </p>
        </div>
      </section>

      <ProvenancePanel />
    </main>
  );
}

/**
 * The one moving thing on this page: the spoken words get highlighted and the
 * prescription line they became writes itself underneath.
 */
function ProvenancePanel() {
  const scope = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      const tl = gsap.timeline({ delay: 0.35, defaults: { ease: "power2.out" } });
      tl.from("[data-line]", { opacity: 0, y: 8, duration: 0.5, stagger: 0.12 })
        .fromTo("[data-mark]", { "--mark": "0%" }, { "--mark": "100%", duration: 0.7, ease: "power1.inOut" })
        .fromTo("[data-thread]", { strokeDashoffset: 120 }, { strokeDashoffset: 0, duration: 0.5 }, "-=0.1")
        .from("[data-rx] > *", { opacity: 0, y: 6, duration: 0.4, stagger: 0.08 }, "-=0.15");
    },
    { scope },
  );

  return (
    <section
      ref={scope}
      aria-hidden
      className="relative hidden overflow-hidden bg-paper-deep lg:flex lg:items-center lg:justify-center"
    >
      <div className="w-[min(34rem,85%)] rounded-sheet bg-sheet shadow-sheet">
        <div className="ruled px-8 pt-[0.3rem] pb-8 text-base leading-8">
          <p data-line className="text-ink-faint">
            <span className="font-semibold text-ink-soft">Patient:</span> Teen din se bukhar hai.
          </p>
          <p data-line>
            <span className="font-semibold text-ink-soft">Doctor:</span> CBC karwa lein.{" "}
            <span data-mark className="marker">
              Panadol 500 do goli din mein teen dafa
            </span>
            , khane ke baad.
          </p>
        </div>
        <svg viewBox="0 0 40 36" className="mx-auto -my-1 block h-9 w-10" fill="none">
          <path
            data-thread
            d="M20 0 C20 14, 20 22, 20 36"
            stroke="var(--color-pen)"
            strokeWidth="1.5"
            strokeDasharray="120"
            strokeLinecap="round"
          />
        </svg>
        <div className="border-t border-rule px-8 py-6">
          <div data-rx className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-1">
            <span className="row-span-2 text-2xl font-bold text-pen">℞</span>
            <span className="text-lg font-bold">Paracetamol 500 mg</span>
            <span className="tabular text-ink-soft">2 tablets, three times a day, after meals</span>
          </div>
        </div>
      </div>
    </section>
  );
}
