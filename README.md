# DocMem

Turns Urdu / English doctor–patient consultations into a grounded clinical note and prescription that the doctor reviews and approves. Every prescription item links back to the words it came from; anything not said is flagged, never guessed.

> Status: Milestone 1, UI. The review workflow runs against a mock API client (localStorage) with sample consultations. The FastAPI drafting service is next.

## Run it

```bash
pnpm install
pnpm dev            # http://localhost:3000
```

Sign in with any email and a password of 6+ characters. First sign-in shows the onboarding; then try **Rashida Bibi → Start visit → Fever, three days** to see the penicillin-allergy check.

## Installing the app (PWA)

DocMem installs like a native app: its own icon, its own window, and pages already opened keep working offline.

- **Android, Chrome, Edge:** the **Install app** button in the top bar (or "Install DocMem on this device" on the sign-in page) opens the browser's install dialog.
- **iPhone / iPad:** the same button shows the Safari steps (Share → Add to Home Screen).
- **Safari on Mac:** File → Add to Dock.

The service worker only runs in production builds. To try installing locally:

```bash
pnpm --filter @docmem/web build && pnpm --filter @docmem/web start
```

To test on a phone, the app must be served over HTTPS (deploy it, or use a tunnel such as `cloudflared tunnel --url http://localhost:3000`). Regenerate icons after changing the mark with `pnpm --filter @docmem/web icons`.

## Layout

```
apps/web               Next.js 16 PWA (App Router, Tailwind v4, GSAP)
packages/shared-types  Domain types (ClinicalNote, Prescription, Alert) — later generated from OpenAPI
packages/api-client    The only way the UI talks to the backend; mock implementation for now
```

## Design notes

- **Concept: the legible parchi.** Ballpoint-blue ink on cool ruled paper; a highlighter marks the spoken words each prescription field came from, and a drawn thread connects them on the review screen.
- **Type:** Atkinson Hyperlegible Next throughout, designed for low-vision legibility.
- **Motion:** GSAP, used for the onboarding scenes, the spotlight tour, the provenance thread and the approval stamp. Everything respects `prefers-reduced-motion`.
