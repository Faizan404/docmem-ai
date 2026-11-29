# DocMem

Ambient clinical scribe for Pakistani doctors. It turns an Urdu / English (code-switched, Roman Urdu) consultation into a grounded SOAP note and prescription that the doctor reviews and approves. The full product plan and 30-day milestones are in `../docmem.md` (written under the earlier name "Shifa Scribe").

**Status:** Milestone 1 UI is done and runs against a mock API (localStorage). The FastAPI backend (Groq LLM, evals) is next.

## Working with the user

- Explain the plan for a new milestone and agree on it **before** writing code.
- Keep answers short, with simple sentences and plain English.
- Commit, push or open PRs only when asked. Work on `feat/*` branches, never directly on `main`.

## Commands

Run from the repo root (pnpm workspaces + Turborepo):

```bash
pnpm install
pnpm dev                       # Next dev server, http://localhost:3000
pnpm typecheck                 # all packages
pnpm lint
pnpm --filter @docmem/web build && pnpm --filter @docmem/web start   # production (needed for PWA / service worker)
pnpm --filter @docmem/web icons                                      # regenerate PWA icons from the logo mark
```

Before finishing a change: `pnpm typecheck` and `pnpm lint` must pass, and UI changes should be checked in a browser.

## Layout

```
apps/web/                Next.js 16 app (App Router, Tailwind v4, GSAP, Redux Toolkit)
  app/(app)/             signed-in routes: patients, patients/[id], visits/[id]
  app/login, app/welcome sign-in and first-login onboarding
  components/            ui/ primitives, visit/ review screen, onboarding/, tour/, pwa/
  store/                 Redux: api.ts (RTK Query), auth-slice, review-slice, index.ts, provider.tsx
  lib/                   api.ts (client instance), session.tsx (useSession), gsap.ts, format.ts
  public/sw.js           hand-written service worker; public/offline.html fallback
packages/shared-types/   domain types (ClinicalNote, Prescription, Alert); later generated from OpenAPI
packages/api-client/     ApiClient interface + createMockClient (localStorage) + sample consultations
```

Planned (not built yet): `services/api` (FastAPI), `services/mcp-tools`, `evals/`, `data/`.

## Architecture rules

- **All backend access goes through `ApiClient`** (`packages/api-client`). UI code never calls `fetch` or localStorage for app data. Swapping mock → HTTP is one line in `apps/web/lib/api.ts`. The React Native app will reuse this package.
- **State (Redux Toolkit):**
  - Server data → RTK Query endpoints in `store/api.ts` (wrap `ApiClient` via `queryFn`). Use tags for invalidation; approving a visit invalidates the visit, the patient's visit list and the patient.
  - Signed-in doctor → `auth-slice`, filled by matchers on the auth endpoints. Read it with `useSession()`.
  - Note being edited → `review-slice` (pure reducers). Autosave is listener middleware in `store/index.ts` (400 ms debounce).
  - Keep out of Redux: form inputs, dialog open state, the PWA install store (a non-serializable browser event, see `components/pwa/install.tsx`), and animation geometry.
- **Grounding is the core product rule:** every prescription item carries a `sourceSpan` into the transcript. Missing info is `null` plus a `missing_info` alert, never guessed. Critical alerts block approval.

## Next.js 16 gotchas (read `apps/web/AGENTS.md`)

This Next version differs from older training data; check `apps/web/node_modules/next/dist/docs/` before using an API.

- `cacheComponents` is on. Visited pages stay mounted but hidden (React `<Activity>`), so clean up GSAP with `useGSAP` and reset transient UI in `useLayoutEffect` cleanups.
- Dynamic routes: the server `page.tsx` wraps a client `view.tsx` in `<Suspense>` because `useParams()` must be inside Suspense.
- No `new Date()` / `Date.now()` during render of prerendered client components. Compute it only after the session is known, or in effects.
- Session-dependent UI must render the same on the server and on the first client render. `useSession()` reports "not ready" until hydration finishes (`lib/use-hydrated.ts`); keep it that way.
- `allowedDevOrigins` in `next.config.ts` lists LAN and tunnel hosts for testing on phones.

## Design language ("the legible parchi")

Don't drift into generic SaaS styling.

- Tokens are in `apps/web/app/globals.css`: paper `#F3F5F1`, ink `#18213A`, pen blue `#2C3E9E`, highlighter `#F5E27C`, critical `#B42318`, approved `#1E6A47`.
- One typeface: Atkinson Hyperlegible Next. Use `.tabular` for doses.
- The signature element is the provenance thread (highlighted transcript words linked to the Rx row). Keep everything else quiet.
- Avoid: identical card grids, all-caps eyebrow labels, monospace data labels, arrows in button text, decorative motion on every element.
- Motion: GSAP for user-triggered moments and one orchestrated sequence per screen. Always respect `prefers-reduced-motion`.
- Copy: plain, active voice, sentence case. Errors say what happened and how to fix it.

## PWA

- Service worker only registers in production builds. Bump `VERSION` in `public/sw.js` whenever caching logic changes.
- Pages and `?_rsc` payloads are network-first with a cached fallback; `/_next/static` is cache-first.
- Installing needs HTTPS (a tunnel or the deployed site). iOS installs via Share → Add to Home Screen only.

## Secrets

`.env` is git-ignored. It holds Langfuse keys and the Groq key (expected name: `GROQ_API_KEY`). Never commit it or print its values. `.env.example` lists the variable names.
