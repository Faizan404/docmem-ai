"""Run the eval set and write a report.

    uv run --project services/api python -m evals.run_evals --split dev
    uv run --project services/api python -m evals.run_evals --split all --judge --tag final
    uv run --project services/api python -m evals.run_evals --split dev --effort low
    uv run --project services/api python -m evals.run_evals --data v2-hard --split dev

Drafts are cached per (prompt version, model, reasoning effort): rerunning the
same configuration costs no tokens, and an interrupted run resumes where it stopped.
"""

import argparse
import asyncio
import json
from datetime import datetime
from pathlib import Path

from app.config import get_settings  # noqa: E402
from app.drafting.prompt import PROMPT_VERSION  # noqa: E402
from app.drafting.service import DraftingError, draft_note  # noqa: E402
from app.schemas.note import PatientContext  # noqa: E402

from evals import ROOT
from evals.budget import BudgetExhausted, budget
from evals.judge import JUDGE_VERSION, judge
from evals.metrics import aggregate, score_case

DATASETS = ROOT / "data" / "synthetic"
RUNS = Path(__file__).resolve().parent / "runs"
REPORTS = Path(__file__).resolve().parent / "reports"
EST_DRAFT_TOKENS = 2_600


def load_cases(data: str, split: str, limit: int | None) -> list[dict]:
    cases = [json.loads(p.read_text()) for p in sorted((DATASETS / data).glob("*.json"))]
    if split != "all":
        cases = [c for c in cases if c["split"] == split]
    return cases[:limit] if limit else cases


async def draft_cached(case: dict, run_dir: Path, effort: str) -> dict:
    path = run_dir / f"{case['id']}.json"
    if path.exists():
        return json.loads(path.read_text())
    model = get_settings().draft_model
    await budget.acquire(model, EST_DRAFT_TOKENS)
    result = await draft_note(case["transcript"], PatientContext.model_validate(case["patient"]), effort)
    budget.record(model, EST_DRAFT_TOKENS, result.total_tokens)
    out = {
        "note": result.note.model_dump(by_alias=True),
        "meta": {
            "model": result.model,
            "prompt_version": result.prompt_version,
            "effort": effort,
            "latency_ms": result.latency_ms,
            "total_tokens": result.total_tokens,
        },
    }
    path.write_text(json.dumps(out, indent=2, ensure_ascii=False))
    return out


async def judge_cached(case: dict, note: dict, run_dir: Path) -> dict:
    path = run_dir / f"{case['id']}.{JUDGE_VERSION}.json"
    if path.exists():
        return json.loads(path.read_text())
    verdict = await judge(case["id"], case["transcript"], note)
    path.write_text(json.dumps(verdict, indent=2, ensure_ascii=False))
    return verdict


def fmt(v) -> str:
    return "–" if v is None else (f"{v}%" if isinstance(v, float) else str(v))


TARGETS = {
    "drug_recall": "> 95%",
    "wrong_generics": "0",
    "field_accuracy": "> 95%",
    "guessed_values": "0",
    "valid_quotes": "100%",
    "missing_info_recall": "> 95%",
    "allergy_recall": "100%",
    "false_allergy_alerts": "0",
    "refused_prescribed": "0",
    "unsupported_claims": "0",
}

LABELS = {
    "drug_recall": "Drugs found (recall)",
    "drug_precision": "Drugs correct (precision)",
    "field_accuracy": "Rx field accuracy",
    "wrong_generics": "Wrong generic name (dangerous)",
    "guessed_values": "Guessed values (should be 0)",
    "wrong_values": "Wrong values",
    "dropped_values": "Dropped values (said but left empty)",
    "valid_quotes": "Valid quotes",
    "missing_info_recall": "Missing-info flagged",
    "allergy_recall": "Allergy conflicts caught",
    "false_allergy_alerts": "False allergy alerts",
    "refused_prescribed": "Refused drugs prescribed",
    "tests_recall": "Tests captured",
    "perfect_cases": "Cases with no code-detected error",
    "unsupported_claims": "Unsupported claims (judge)",
    "faithful_cases": "Cases with no unsupported claim (judge)",
    "missing_facts": "Missing facts (judge)",
    "avg_latency_ms": "Avg latency (ms)",
    "avg_tokens": "Avg tokens per note",
}


def write_report(tag: str, config: dict, summary: dict, rows: list[dict]) -> Path:
    REPORTS.mkdir(exist_ok=True)
    stamp = datetime.now().strftime("%Y-%m-%d_%H%M")
    path = REPORTS / f"{stamp}_{tag}.md"
    lines = [
        f"# Eval report: {tag}",
        "",
        f"- Date: {datetime.now():%Y-%m-%d %H:%M}",
        f"- Prompt: `{config['prompt_version']}` · Model: `{config['model']}` · Reasoning effort: `{config['effort']}`",
        f"- Data: `{config['data']}` · Split: `{config['split']}` ({summary['cases']} cases)"
        f" · Judge: {'yes' if config['judge'] else 'no'}",
        "",
        "| Metric | Result | Target |",
        "|---|---|---|",
    ]
    for key, label in LABELS.items():
        if key in summary:
            lines.append(f"| {label} | {fmt(summary[key])} | {TARGETS.get(key, '')} |")
    lines += ["", "## Failures by case", ""]
    failing = [r for r in rows if r["failures"]]
    if not failing:
        lines.append("None.")
    for r in failing:
        lines.append(f"- **{r['id']}** ({r['condition']}): " + "; ".join(r["failures"]))
    path.write_text("\n".join(lines) + "\n")
    (REPORTS / f"{stamp}_{tag}.json").write_text(
        json.dumps({"config": config, "summary": summary, "cases": rows}, indent=2, ensure_ascii=False)
    )
    return path


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", default="v1", help="dataset folder in data/synthetic (v1, v2-hard)")
    parser.add_argument("--split", choices=["dev", "test", "all"], default="dev")
    parser.add_argument("--judge", action="store_true", help="also run the LLM judge (uses the small model)")
    parser.add_argument("--effort", choices=["low", "medium", "high"], default=None)
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--half", action="store_true", help="every other case (quick run; the rest later)")
    parser.add_argument("--tag", default=None)
    args = parser.parse_args()

    settings = get_settings()
    effort = args.effort or settings.draft_reasoning_effort
    run_dir = RUNS / args.data / f"{PROMPT_VERSION}__{settings.draft_model.replace('/', '_')}__{effort}"
    run_dir.mkdir(parents=True, exist_ok=True)
    cases = load_cases(args.data, args.split, args.limit)
    if args.half:
        cases = cases[::2]
    tag = args.tag or f"{args.data}_{args.split}_{PROMPT_VERSION}_{effort}"
    print(f"{len(cases)} cases ({args.data}) · {PROMPT_VERSION} · {settings.draft_model} · effort {effort}")

    scores, rows, verdicts = [], [], {}
    for case in cases:
        try:
            drafted = await draft_cached(case, run_dir, effort)
        except BudgetExhausted as exc:
            print(f"STOP: {exc}")
            break
        except DraftingError as exc:
            print(f"  {case['id']}: drafting failed ({exc})")
            continue
        sc = score_case(case, drafted["note"], drafted["meta"])
        failures = sc.failures
        if args.judge:
            try:
                v = await judge_cached(case, drafted["note"], run_dir)
            except BudgetExhausted as exc:
                print(f"STOP (judge): {exc}")
                break
            verdicts[case["id"]] = v
            failures += [f'judge: unsupported "{u["statement"]}"' for u in v["unsupported"]]
            failures += [f'judge: missing "{m}"' for m in v["missing"]]
        scores.append(sc)
        rows.append(
            {
                "id": case["id"],
                "condition": case["condition"],
                "failures": failures,
                "latency_ms": sc.latency_ms,
                "tokens": sc.tokens,
            }
        )
        print(f"  {case['id']}: {'ok' if not failures else '; '.join(failures)[:160]}")

    if not scores:
        return
    summary = aggregate(scores)
    if verdicts:
        summary["unsupported_claims"] = sum(len(v["unsupported"]) for v in verdicts.values())
        summary["faithful_cases"] = sum(1 for v in verdicts.values() if not v["unsupported"])
        summary["missing_facts"] = sum(len(v["missing"]) for v in verdicts.values())
    config = {
        "prompt_version": PROMPT_VERSION,
        "model": settings.draft_model,
        "effort": effort,
        "data": args.data,
        "split": args.split,
        "judge": args.judge,
    }
    report = write_report(tag, config, summary, rows)
    print("\n" + "\n".join(f"{LABELS.get(k, k):42} {fmt(v)}" for k, v in summary.items()))
    print(f"\nReport: {report.relative_to(ROOT)}\nTokens today: {budget.summary()}")


if __name__ == "__main__":
    asyncio.run(main())
