# DocMem

Turns Urdu / English doctor–patient consultations into a grounded clinical note and prescription that the doctor reviews and approves. Every prescription item links back to the words it came from; anything not said is flagged, never guessed.

> **Status: Milestone 1 complete.** Paste a transcript → the FastAPI service drafts a grounded note with Groq → the doctor reviews, resolves alerts and approves in the web app. Accuracy is measured by an eval harness (results below). Accounts, patients and visits are still stored in the browser; moving them to Postgres is part of Milestone 2.

## Run it

```bash
pnpm install
pnpm api            # FastAPI on http://localhost:8000 (docs at /docs)
pnpm dev            # web app on http://localhost:3000
```

- **Settings:** the API reads the repo-root `.env` (`GROQ_API_KEY`, `DATABASE_URL`, Langfuse keys). The web app reads `apps/web/.env.local` (`NEXT_PUBLIC_API_URL=http://localhost:8000`). See the `.env.example` files.
- **Without the API:** if `NEXT_PUBLIC_API_URL` is unset, the web app falls back to two built-in sample consultations.
- **Try it:** sign in with any email and a password of 6+ characters. Then open **Rashida Bibi → Start visit**, paste a consultation (or pick a sample) and press **Draft note**. Rashida has a penicillin allergy on file, so prescribing Augmentin triggers a critical alert.

## How drafting works

```
transcript ──► gpt-oss-120b (Groq, strict JSON schema) ──► quotes, not offsets
                                                              │
                         code maps each quote to the transcript (exact → fuzzy)
                         code sets generics from a brand dictionary
                         code adds alerts: not said · quote not found · allergy · unknown brand
                                                              │
                                                    grounded ClinicalNote
```

- **The model never counts characters.** It copies the doctor's words, and code finds where they are.
- **Safety rules live in code, not in the prompt.** Missing dose/frequency/duration, allergy conflicts, and brand → generic mapping are deterministic.
- **Langfuse** traces every LLM call (prompt, output, latency, tokens).

## Evaluation

The harness is in `evals/`. It runs on synthetic consultations whose answer key is built by code, so the expected answer is correct by construction.

- **Test set:** 40 cases (12 dev for tuning, 28 test), plus a **hard** version of each. The hard version is the same visit spoken messily: English mixed in, real-world spellings, self-corrections ("Risek 40... nahi, Risek 20"), split sentences, and the patient interrupting to ask how long.
- **Traps:** unsaid doses, frequencies or durations; penicillin, sulfa and NSAID allergy conflicts; patient drug requests; "continue the same medicine"; sound-alike drugs (Losec/Lasix); prompt injection; 3–4 drug visits.
- **Scoring:** code checks the prescription, quotes and alerts. An LLM judge (gpt-oss-20b) checks the free text for statements that weren't said.

### Results: prompt `draft-v2`, gpt-oss-120b, low reasoning effort, 14 of 28 test cases

| Metric | Clean speech | Hard speech | Target |
|---|---|---|---|
| Drugs found / correct | 100% / 100% | 100% / 100% | > 95% |
| Rx field accuracy (strength, dose, frequency, duration) | **100%** | **98.7%** | > 95% |
| Wrong generic name | 0 | 0 | 0 |
| Guessed values (unsaid but filled in) | 0 | 0 | 0 |
| Valid quotes | 100% | 100% | 100% |
| Missing-info flagged | 100% | 100% | > 95% |
| Allergy conflicts caught | 100% | 100% | 100% |
| Refused drugs prescribed | 0 | 0 | 0 |
| Avg latency per note | 1.4 s | 1.6 s | < 15 s |

### What changed along the way

| Step | Hard dev field accuracy | Wrong generics |
|---|---|---|
| `draft-v1` (baseline) | 91.1% | 2 |
| `draft-v2` + brand dictionary | 98.2% | 0 |

- **v1 failures:** fields left in Roman Urdu ("ek golee", "din mein ek dafaa"); "Risek" mapped to Risedronate instead of omeprazole; a strength lost after a self-correction.
- **Fixes:** prompt v2 requires clinical-English fields, the corrected value, and combined split instructions. A brand dictionary in code sets the generic.
- **Scorer bug found:** the first scorer accepted a matching brand even when the generic was a different drug. It now checks both.

### Known limitations

- **Inferred diagnoses:** the note often states a diagnosis the doctor never said (e.g. "Acute pharyngitis"). This breaks the "only what was said" rule; prompt v3 will mark these as suggestions or leave them out.
- **The LLM judge is noisy.** It sometimes flags correct prescriptions, so the code metrics are the headline numbers.
- **Synthetic data:** generated conversations are cleaner than real clinics, even in the hard version. Real role-play recordings come with the speech pipeline (Milestone 2).
- **Partial run:** 14 of 28 test cases were scored; the rest run next.

### Run the evals

```bash
uv run --project services/api python -m evals.generate                    # build data/synthetic/v1
uv run --project services/api python -m evals.perturb                     # build the hard set
uv run --project services/api python -m evals.run_evals --split dev       # tune on dev
uv run --project services/api python -m evals.run_evals --data v2-hard --split test --judge
```

The runner paces itself under Groq's free-tier limits, stops before the daily token cap, and caches drafts so reruns are free. Reports are written to `evals/reports/`.

## Installing the app (PWA)

DocMem installs like a native app: its own icon, its own window, and pages already opened keep working offline.

- **Android, Chrome, Edge:** the **Install app** button opens the browser's install dialog (or use Chrome's ⋮ → Install app).
- **iPhone / iPad:** Safari → Share → Add to Home Screen.
- **Safari on Mac:** File → Add to Dock.

The service worker only runs in production builds (`pnpm --filter @docmem/web build && pnpm --filter @docmem/web start`). Installing on a phone needs HTTPS: deploy it, or use a tunnel such as VS Code port forwarding or `cloudflared tunnel --url http://localhost:3000`.

## Layout

```
apps/web               Next.js 16 PWA (App Router, Tailwind v4, GSAP, Redux Toolkit)
packages/shared-types  Domain types (ClinicalNote, Prescription, Alert)
packages/api-client    The only way the UI talks to the backend (mock storage + HTTP drafting)
services/api           FastAPI: drafting, grounding, safety rules (Python 3.12, uv)
evals                  Synthetic data, scoring, LLM judge, reports
data                   synthetic/ (v1, v2-hard), drugs/brands.csv
```

## Design notes

- **Concept: the legible parchi.** Ballpoint-blue ink on cool ruled paper; a highlighter marks the spoken words each prescription field came from, and a drawn thread connects them on the review screen.
- **Type:** Atkinson Hyperlegible Next throughout, designed for low-vision legibility.
- **Motion:** GSAP for the onboarding scenes, the spotlight tour, the provenance thread and the approval stamp. Everything respects `prefers-reduced-motion`.

## Safety and privacy

DocMem is a documentation assistant, not a diagnostic device: nothing is final until the doctor approves it. All data in this repo is synthetic. Pakistan's personal data protection law is still in draft, so the project follows HIPAA/GDPR-style practices: consent is confirmed before every visit, and an audit trail of edits, encrypted PHI and audio deletion after approval are planned for the next milestones.
