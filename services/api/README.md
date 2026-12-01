# DocMem API

FastAPI service that turns a consultation transcript into a grounded clinical note.

```bash
pnpm api            # from the repo root: http://localhost:8000 (docs at /docs)
pnpm api:test       # unit tests (no LLM calls)
cd services/api && RUN_LIVE=1 uv run pytest -m live -s   # real Groq calls
```

Settings come from the repo-root `.env`: `GROQ_API_KEY` (or `API_KEY`), `DATABASE_URL`, Langfuse keys.

## How drafting works

1. `gpt-oss-120b` on Groq returns an `LLMDraft` under a strict JSON schema. For each medicine it copies the doctor's exact words (`quote`).
2. Code maps each quote to character offsets in the transcript (`drafting/spans.py`): exact, then case-insensitive, then fuzzy (score 85 or higher, snapped to whole words).
3. Code adds the alerts (`drafting/service.py`): fields that weren't said, quotes it can't find, and allergy conflicts (`safety/allergy.py`). These never depend on the model.

Every LLM call is traced in Langfuse when its keys are set. Bump `PROMPT_VERSION` in `drafting/prompt.py` whenever the prompt changes.
