"""Keeps eval runs inside Groq's free-tier limits.

Per model: 30 requests/min, 8,000 tokens/min, 1,000 requests/day, 200,000
tokens/day. We run at about 75% of the per-minute limits and stop before the
daily token cap, with a clear message, instead of failing halfway through a run.
"""

import asyncio
import json
import time
from collections import deque
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path

LEDGER_DIR = Path(__file__).resolve().parent / ".budget"

TOKENS_PER_MIN = 6_000  # limit 8,000
REQUESTS_PER_MIN = 25  # limit 30
DAILY_TOKEN_STOP = 180_000  # limit 200,000


class BudgetExhausted(Exception):
    """Today's token allowance for a model is (nearly) used up."""


@dataclass
class _Window:
    calls: deque = field(default_factory=deque)  # (timestamp, tokens)

    def prune(self, now: float) -> None:
        while self.calls and now - self.calls[0][0] >= 60:
            self.calls.popleft()

    def tokens(self) -> int:
        return sum(t for _, t in self.calls)


class Budget:
    def __init__(self) -> None:
        self._windows: dict[str, _Window] = {}
        self._locks: dict[str, asyncio.Lock] = {}
        LEDGER_DIR.mkdir(exist_ok=True)

    # --- daily ledger (survives restarts) ----------------------------------

    def _ledger_path(self) -> Path:
        return LEDGER_DIR / f"{date.today().isoformat()}.json"

    def _ledger(self) -> dict[str, int]:
        path = self._ledger_path()
        return json.loads(path.read_text()) if path.exists() else {}

    def used_today(self, model: str) -> int:
        return self._ledger().get(model, 0)

    def _add_to_ledger(self, model: str, tokens: int) -> None:
        ledger = self._ledger()
        ledger[model] = ledger.get(model, 0) + tokens
        self._ledger_path().write_text(json.dumps(ledger, indent=2))

    # --- per-minute pacing -------------------------------------------------

    async def acquire(self, model: str, estimate: int) -> None:
        """Wait until a call of about `estimate` tokens fits the per-minute limits."""
        if self.used_today(model) + estimate > DAILY_TOKEN_STOP:
            raise BudgetExhausted(
                f"{model}: {self.used_today(model):,} tokens used today; another call would pass the "
                f"{DAILY_TOKEN_STOP:,} safety stop. Resume tomorrow (the daily limit resets at midnight UTC)."
            )
        lock = self._locks.setdefault(model, asyncio.Lock())
        window = self._windows.setdefault(model, _Window())
        async with lock:
            while True:
                now = time.monotonic()
                window.prune(now)
                fits_tokens = window.tokens() + estimate <= TOKENS_PER_MIN
                fits_requests = len(window.calls) < REQUESTS_PER_MIN
                if (fits_tokens and fits_requests) or not window.calls:
                    # Reserve now; the real count replaces it in record().
                    window.calls.append((now, estimate))
                    return
                wait = 60 - (now - window.calls[0][0]) + 0.1
                await asyncio.sleep(max(wait, 0.5))

    def record(self, model: str, estimate: int, actual: int | None) -> None:
        """Swap the reservation for the real token count and update today's ledger."""
        tokens = actual if actual is not None else estimate
        window = self._windows.get(model)
        if window:
            for i, (ts, t) in enumerate(window.calls):
                if t == estimate:
                    window.calls[i] = (ts, tokens)
                    break
        self._add_to_ledger(model, tokens)

    def summary(self) -> str:
        ledger = self._ledger()
        if not ledger:
            return "No tokens used today."
        return ", ".join(f"{m}: {t:,}/{DAILY_TOKEN_STOP:,}" for m, t in ledger.items())


budget = Budget()
