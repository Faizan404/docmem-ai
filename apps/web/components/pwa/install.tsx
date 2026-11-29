"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Button, LogoMark } from "@/components/ui/primitives";
import { gsap, prefersReducedMotion } from "@/lib/gsap";

/**
 * How DocMem can be installed on this device:
 * - "prompt":    Chrome / Edge / Android expose a native install dialog.
 * - "ios":       Safari on iPhone / iPad — installed via Share → Add to Home Screen.
 * - "mac-safari": Safari on macOS — File → Add to Dock.
 * - "android":   Android browser that hasn't offered a prompt; install from its menu.
 * - "manual":    Desktop browser that hasn't offered the prompt (yet), or can't install at all.
 * - "installed": Already running as an installed app.
 * - "unknown":   Server render, before the browser is inspected.
 */
export type InstallMode = "prompt" | "ios" | "mac-safari" | "android" | "manual" | "installed" | "unknown";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// ---------------------------------------------------------------------------
// Store. The browser fires `beforeinstallprompt` once, often before React
// mounts, so it is captured at module load and kept outside component state.
// ---------------------------------------------------------------------------

let deferred: BeforeInstallPromptEvent | null = null;
let justInstalled = false;
let snapshot: InstallMode = "unknown";
const listeners = new Set<() => void>();

function detect(): InstallMode {
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone || justInstalled) return "installed";
  if (deferred) return "prompt";
  const ua = navigator.userAgent;
  const iPadOS = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  if (/iPhone|iPad|iPod/.test(ua) || iPadOS) return "ios";
  const safari = /Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR|Firefox/.test(ua);
  if (/Macintosh/.test(ua) && safari) return "mac-safari";
  if (/Android/.test(ua)) return "android";
  return "manual";
}

function emit() {
  snapshot = detect();
  listeners.forEach((l) => l());
}

if (typeof window !== "undefined") {
  snapshot = detect();
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // We show our own button instead of the mini-infobar.
    deferred = e as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    justInstalled = true;
    emit();
    window.dispatchEvent(new Event("docmem:installed"));
  });
  window.matchMedia("(display-mode: standalone)").addEventListener("change", emit);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useInstallMode(): InstallMode {
  return useSyncExternalStore(subscribe, () => snapshot, () => "unknown");
}

/** Opens the browser's own install dialog. Returns true if the doctor accepted. */
async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const e = deferred;
  deferred = null; // A prompt event can only be used once.
  await e.prompt();
  const { outcome } = await e.userChoice;
  emit();
  return outcome === "accepted";
}

// ---------------------------------------------------------------------------
// Service worker registration + "installed" confirmation. Mounted once at root.
// ---------------------------------------------------------------------------

export function PwaProvider() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") {
      // A worker left over from a production run would serve stale dev pages.
      navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister()));
      return;
    }
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  }, []);

  return <InstalledToast />;
}

function InstalledToast() {
  const [show, setShow] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onInstalled = () => setShow(true);
    window.addEventListener("docmem:installed", onInstalled);
    return () => window.removeEventListener("docmem:installed", onInstalled);
  }, []);

  useEffect(() => {
    if (!show || !ref.current) return;
    const el = ref.current;
    const reduced = prefersReducedMotion();
    const tl = gsap.timeline({ onComplete: () => setShow(false) });
    tl.fromTo(el, { y: reduced ? 0 : 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, ease: "power3.out" })
      .to(el, { opacity: 0, y: reduced ? 0 : 12, duration: 0.3, ease: "power2.in" }, "+=4");
    return () => {
      tl.kill();
    };
  }, [show]);

  if (!show) return null;
  return (
    <div
      ref={ref}
      role="status"
      className="fixed bottom-6 left-1/2 z-50 flex w-[min(26rem,calc(100%-2rem))] -translate-x-1/2 items-center gap-3 rounded-sheet bg-ink px-4 py-3.5 text-sm text-white shadow-lift"
    >
      <LogoMark className="size-8 shrink-0" />
      <p>
        <span className="font-semibold">DocMem is installed.</span> Open it from your home screen or app list.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Entry points
// ---------------------------------------------------------------------------

/**
 * "Install app" control. Uses the native prompt where the browser offers one;
 * otherwise opens step-by-step instructions for this browser.
 */
export function InstallButton({
  variant = "bar",
  onOpen,
}: {
  variant?: "bar" | "link" | "menu";
  onOpen?: () => void;
}) {
  const mode = useInstallMode();
  const [open, setOpen] = useState(false);

  if (mode === "installed" || mode === "unknown") return null;

  async function handle() {
    onOpen?.();
    if (mode === "prompt") {
      await promptInstall();
      return;
    }
    setOpen(true);
  }

  const label = "Install app";
  const trigger =
    variant === "bar" ? (
      <button
        onClick={handle}
        className="flex h-9 items-center gap-2 rounded-full border border-rule-strong bg-sheet px-3.5 text-sm font-semibold text-ink transition-colors hover:border-pen hover:text-pen"
      >
        <DownloadIcon />
        <span className="hidden sm:inline">{label}</span>
        <span className="sr-only sm:hidden">{label}</span>
      </button>
    ) : variant === "menu" ? (
      <button
        role="menuitem"
        onClick={handle}
        className="flex w-full items-center gap-2.5 rounded-field px-3 py-2 text-left text-sm font-semibold hover:bg-paper"
      >
        <DownloadIcon />
        {label}
      </button>
    ) : (
      <button onClick={handle} className="inline-flex items-center gap-2 text-sm font-semibold text-pen hover:text-pen-deep">
        <DownloadIcon />
        Install DocMem on this device
      </button>
    );

  return (
    <>
      {trigger}
      <InstallDialog open={open} mode={mode} onClose={() => setOpen(false)} />
    </>
  );
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-4.5 shrink-0" aria-hidden>
      <path d="M10 3v9m0 0-3.5-3.5M10 12l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4 13.5V15a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-1.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg viewBox="0 0 20 20" className="inline size-5 align-[-4px] text-pen" aria-label="Share">
      <path d="M10 2.5v10M10 2.5 7 5.5M10 2.5l3 3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6.5 8.5H5.5a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-7a1 1 0 0 0-1-1h-1" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function AddBoxIcon() {
  return (
    <svg viewBox="0 0 20 20" className="inline size-5 align-[-4px] text-pen" aria-label="Add">
      <rect x="3" y="3" width="14" height="14" rx="3" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M10 7v6M7 10h6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

const STEPS: Record<"ios" | "mac-safari" | "android" | "manual", { title: string; steps: React.ReactNode[] }> = {
  android: {
    title: "Install DocMem from the browser menu",
    steps: [
      <>
        In Chrome, tap the <span className="font-semibold">⋮</span> menu at the top right.
      </>,
      <>
        Tap <span className="font-semibold">Install app</span> (on some phones it&apos;s{" "}
        <span className="font-semibold">Add to Home screen</span>), then <span className="font-semibold">Install</span>.
      </>,
      <>
        In Samsung Internet, use <span className="font-semibold">☰ → Add page to → Home screen</span> instead. Firefox
        on Android can&apos;t install apps; open the link in Chrome.
      </>,
    ],
  },
  ios: {
    title: "Add DocMem to your home screen",
    steps: [
      <>
        Tap <ShareIcon /> Share in Safari&apos;s toolbar.
      </>,
      <>
        Scroll down and tap <AddBoxIcon /> <span className="font-semibold">Add to Home Screen</span>.
      </>,
      <>
        Tap <span className="font-semibold">Add</span>. DocMem opens full screen from its icon, like any other app.
      </>,
    ],
  },
  "mac-safari": {
    title: "Add DocMem to your Dock",
    steps: [
      <>
        In the menu bar, open <span className="font-semibold">File</span>.
      </>,
      <>
        Choose <span className="font-semibold">Add to Dock</span>, then click <span className="font-semibold">Add</span>.
      </>,
    ],
  },
  manual: {
    title: "Install DocMem",
    steps: [
      <>
        In Chrome or Edge, open the browser menu and choose{" "}
        <span className="font-semibold">Install DocMem</span> (or <span className="font-semibold">Add to Home screen</span>{" "}
        on Android).
      </>,
      <>
        If you don&apos;t see it, this browser can&apos;t install apps. Open DocMem in Chrome, Edge or Safari instead.
      </>,
    ],
  },
};

/** Why this page can't be installed right now, if something in our setup is the cause. */
function installBlocker(): { title: string; body: React.ReactNode } | null {
  if (!window.isSecureContext) {
    return {
      title: "This address can't install apps",
      body: (
        <>
          You opened DocMem at <span className="font-semibold break-all">{window.location.origin}</span>. Phones only
          install apps from secure <span className="font-semibold">https://</span> addresses. Open the https link (the
          tunnel or the deployed site) and install from there.
        </>
      ),
    };
  }
  if (process.env.NODE_ENV !== "production") {
    return {
      title: "This is the development server",
      body: (
        <>
          Offline support is switched off while developing, so the browser won&apos;t offer to install. Run a production
          build (<span className="font-semibold">pnpm build</span>, then <span className="font-semibold">pnpm start</span>)
          and install from that.
        </>
      ),
    };
  }
  return null;
}

function InstallDialog({ open, mode, onClose }: { open: boolean; mode: InstallMode; onClose: () => void }) {
  const key = mode === "ios" || mode === "mac-safari" || mode === "android" ? mode : "manual";
  const content = STEPS[key];
  const blocker = open ? installBlocker() : null;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={content.title}
      description="Installed, DocMem gets its own icon, opens in its own window, and keeps working when the clinic connection drops."
      width="max-w-md"
    >
      {blocker && (
        <div role="alert" className="mb-5 rounded-field border border-warning/25 bg-warning-wash px-4 py-3 text-sm">
          <p className="font-semibold text-warning">{blocker.title}</p>
          <p className="mt-1 text-ink">{blocker.body}</p>
        </div>
      )}

      {mode === "prompt" ? (
        <p className="text-base">Your browser is ready to install DocMem.</p>
      ) : (
        <ol className="flex flex-col gap-4">
          {content.steps.map((step, i) => (
            <li key={i} className="grid grid-cols-[1.75rem_1fr] items-start gap-3">
              <span className="tabular grid size-7 place-items-center rounded-full bg-pen-wash text-sm font-bold text-pen">
                {i + 1}
              </span>
              <p className="pt-0.5 text-base leading-7">{step}</p>
            </li>
          ))}
        </ol>
      )}

      <div className="mt-7 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          {mode === "prompt" ? "Not now" : "Done"}
        </Button>
        {/* The browser can offer install after the dialog opened; take it here. */}
        {mode === "prompt" && (
          <Button
            onClick={async () => {
              await promptInstall();
              onClose();
            }}
          >
            Install DocMem
          </Button>
        )}
      </div>
    </Dialog>
  );
}
