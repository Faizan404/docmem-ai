# DocMem

Ambient clinical scribe for Pakistani doctors. It turns an Urdu / English (code-switched, Roman Urdu) consultation into a grounded SOAP note and prescription that the doctor reviews and approves. The full product plan and 30-day milestones are in `../docmem.md` (written under the earlier name "Shifa Scribe").

**Status:** Milestone 1 is complete. The web app drafts notes through `services/api` (`POST /dev/note`, Groq) when `NEXT_PUBLIC_API_URL` is set; accounts, patients and visits are still in localStorage. The eval harness lives in `evals/`, and the latest results are in the README. Next: Milestone 2 (recording, Whisper, persistence in Postgres, real login, PDF) plus prompt v3 for inferred diagnoses.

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
pnpm api                       # FastAPI on http://localhost:8000 (docs at /docs)
pnpm api:test                  # backend unit tests (no LLM calls)
cd services/api && RUN_LIVE=1 uv run pytest -m live -s               # tests that call Groq
cd services/api && uv run ruff check app tests ../../evals && uv run ruff format app tests ../../evals
uv run --project services/api python -m evals.run_evals --split dev            # eval (from repo root)
uv run --project services/api python -m evals.run_evals --data v2-hard --split test --half --judge
```

Before finishing a change: `pnpm typecheck` and `pnpm lint` must pass, and UI changes should be checked in a browser. For backend changes, `pnpm api:test` and ruff must pass; run the live tests when prompts or drafting logic change.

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
services/api/            FastAPI (Python 3.12, uv). app/: config, db, llm/ (client, strict_schema),
                         drafting/ (prompt, llm_schema, spans, service), safety/allergy, routers/, schemas/
```

evals/                   specs.py (cases = answer keys), generate.py, perturb.py (hard set), metrics.py,
                         judge.py, run_evals.py, budget.py (rate/day limits), reports/ (committed)
data/                    synthetic/v1 and v2-hard (generated cases), drugs/brands.csv (brand -> generic)
```

Planned (not built yet): `services/mcp-tools`.

## Architecture rules

- **All backend access goes through `ApiClient`** (`packages/api-client`). UI code never calls `fetch` or localStorage for app data. Swapping mock → HTTP is one line in `apps/web/lib/api.ts`. The React Native app will reuse this package.
- **State (Redux Toolkit):**
  - Server data → RTK Query endpoints in `store/api.ts` (wrap `ApiClient` via `queryFn`). Use tags for invalidation; approving a visit invalidates the visit, the patient's visit list and the patient.
  - Signed-in doctor → `auth-slice`, filled by matchers on the auth endpoints. Read it with `useSession()`.
  - Note being edited → `review-slice` (pure reducers). Autosave is listener middleware in `store/index.ts` (400 ms debounce).
  - Keep out of Redux: form inputs, dialog open state, the PWA install store (a non-serializable browser event, see `components/pwa/install.tsx`), and animation geometry.
- **Grounding is the core product rule:** every prescription item carries a `sourceSpan` into the transcript. Missing info is `null` plus a `missing_info` alert, never guessed. Critical alerts block approval.

## Backend rules

- **LLM:** Groq through the OpenAI SDK (`app/llm/client.py`); the provider is just a base URL plus a key. `draft_model` = `openai/gpt-oss-120b`, `judge_model` = `openai/gpt-oss-20b`. Langfuse traces every call when its keys are set.
- **Structured output:** always strict JSON schema, built with `strict_schema()` from a Pydantic model.
- **The LLM copies quotes; code computes offsets** (`drafting/spans.py`). Never ask the model for character positions.
- **Safety-critical rules live in code, not the prompt:** missing-field alerts, unsupported-quote alerts, allergy checks.
- API schemas mirror `packages/shared-types` and are camelCase on the wire (`ApiModel` alias generator).
- Bump `PROMPT_VERSION` on every prompt change. The transcript is untrusted data: keep it delimited and keep the injection rule in the prompt.
- **Brand -> generic comes from `data/drugs/brands.csv` in code** (`app/safety/brands.py`), not from the model.
- Default `draft_reasoning_effort` is `low` (same eval accuracy as medium, ~40% faster).
- Postgres is local (`DATABASE_URL`). pgvector isn't installed yet (needed in Week 3: `brew install pgvector`).

## Evals

- **Groq free tier:** 30 RPM, 8k TPM, 1k RPD, 200k tokens/day per model. `evals/budget.py` paces runs and stops at 180k/day. Check `Tokens today` before big runs, and prefer `--half` or `--split dev` when the budget is tight.
- **Answer keys come from `evals/specs.py`,** never from an LLM. The LLM only writes conversations, and `generate.py` checks them in code.
- **Caches:** drafts are cached per dataset/prompt/model/effort in `evals/runs/` (git-ignored); judge results per `JUDGE_VERSION`. Bump `PROMPT_VERSION` or `JUDGE_VERSION` to force fresh results.
- **Check the scorer before trusting a perfect score:** break a note on purpose and confirm the failure is caught.
- **Code metrics are the headline;** the LLM judge is noisy and reported separately.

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
