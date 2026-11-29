"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { InstallButton } from "@/components/pwa/install";
import { Logo } from "@/components/ui/primitives";
import { doctorName, initials } from "@/lib/format";
import { homeFor, useSession } from "@/lib/session";

/**
 * Signed-in chrome. The page is always rendered (so Next can validate the
 * segment) but stays hidden until the stored session confirms access.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const { doctor, ready } = useSession();
  const router = useRouter();
  const allowed = ready && !!doctor?.onboardedAt;

  useEffect(() => {
    if (ready && (!doctor || !doctor.onboardedAt)) router.replace(homeFor(doctor));
  }, [ready, doctor, router]);

  return (
    <div className="flex min-h-dvh flex-col">
      {allowed && <TopBar />}
      <div className="flex-1" hidden={!allowed}>
        {children}
      </div>
    </div>
  );
}

function TopBar() {
  const pathname = usePathname();
  const { doctor, logout } = useSession();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!menu.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  // Transient: close the menu when the page is hidden by navigation.
  useLayoutEffect(() => () => setOpen(false), []);

  if (!doctor) return null;

  return (
    <header className="sticky top-0 z-30 border-b border-rule bg-paper/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-8 px-6 sm:px-10">
        <Link href="/patients" aria-label="DocMem home">
          <Logo />
        </Link>
        <nav className="flex gap-1 text-sm font-semibold">
          <Link
            href="/patients"
            aria-current={pathname.startsWith("/patients") ? "page" : undefined}
            className="relative px-3 py-2 text-ink-soft hover:text-ink aria-[current=page]:text-ink aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-3 aria-[current=page]:after:-bottom-[15px] aria-[current=page]:after:h-0.5 aria-[current=page]:after:bg-pen"
          >
            Patients
          </Link>
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <InstallButton />
          <div ref={menu} className="relative">
            <button
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              aria-haspopup="menu"
              className="flex items-center gap-3 rounded-full py-1 pl-1 pr-3 hover:bg-paper-deep"
            >
              <span className="grid size-8 place-items-center rounded-full bg-pen-wash text-xs font-bold text-pen">
                {initials(doctor.name || "D")}
              </span>
              <span className="hidden text-sm font-semibold sm:block">{doctorName(doctor.name)}</span>
            </button>
            {open && (
              <div role="menu" className="absolute right-0 mt-2 w-64 rounded-sheet border border-rule bg-sheet p-2 shadow-lift">
                <div className="px-3 py-2">
                  <p className="text-sm font-semibold">{doctorName(doctor.name)}</p>
                  <p className="truncate text-xs text-ink-faint">{doctor.clinicName || doctor.email}</p>
                </div>
                <div className="my-1 h-px bg-rule" />
                <button
                  role="menuitem"
                  onClick={() => logout().then(() => router.replace("/login"))}
                  className="w-full rounded-field px-3 py-2 text-left text-sm font-semibold hover:bg-paper"
                >
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
