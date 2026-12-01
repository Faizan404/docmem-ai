from fastapi import APIRouter, HTTPException
from openai import APIConnectionError, APIStatusError, RateLimitError

from app.drafting.service import DraftingError, draft_note
from app.schemas.note import ApiModel, ClinicalNote, DraftRequest

router = APIRouter(prefix="/dev", tags=["drafting"])


class DraftMeta(ApiModel):
    model: str
    prompt_version: str
    latency_ms: int
    total_tokens: int | None


class DraftResponse(ApiModel):
    note: ClinicalNote
    meta: DraftMeta


@router.post("/note", response_model=DraftResponse, response_model_by_alias=True)
async def create_note(body: DraftRequest) -> DraftResponse:
    """Draft a grounded note from a pasted transcript (no database yet)."""
    try:
        result = await draft_note(body.transcript, body.patient)
    except RateLimitError as exc:
        raise HTTPException(429, "The AI service is busy. Wait a few seconds and try again.") from exc
    except (APIConnectionError, APIStatusError) as exc:
        raise HTTPException(502, "The AI service couldn't be reached. Try again.") from exc
    except DraftingError as exc:
        raise HTTPException(502, str(exc)) from exc
    return DraftResponse(
        note=result.note,
        meta=DraftMeta(
            model=result.model,
            prompt_version=result.prompt_version,
            latency_ms=result.latency_ms,
            total_tokens=result.total_tokens,
        ),
    )
