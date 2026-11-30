"""Eval harness. Run from the repo root with the API's environment, e.g.:

    uv run --project services/api python -m evals.generate
    uv run --project services/api python -m evals.run_evals --split dev
"""

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
API_DIR = ROOT / "services" / "api"
if str(API_DIR) not in sys.path:
    sys.path.insert(0, str(API_DIR))  # so `import app...` works
