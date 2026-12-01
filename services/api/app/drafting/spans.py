"""Find where a quoted phrase sits in the transcript.

The LLM copies the doctor's words; this maps them back to character offsets.
Exact match first, then case-insensitive, then a fuzzy match that tolerates
small copy errors (an extra space, "paanch" vs "panch"). Anything below the
threshold is treated as not found, and the item gets flagged.
"""

from rapidfuzz import fuzz

from app.schemas.note import SourceSpan

FUZZY_THRESHOLD = 85.0


def locate(transcript: str, quote: str) -> tuple[SourceSpan, float] | None:
    """Span and match score (0–100) for `quote`, or None if it isn't in the transcript."""
    q = quote.strip()
    if not q:
        return None

    start = transcript.find(q)
    if start != -1:
        return SourceSpan(start=start, end=start + len(q), text=q), 100.0

    start = transcript.lower().find(q.lower())
    if start != -1:
        return SourceSpan(start=start, end=start + len(q), text=transcript[start : start + len(q)]), 100.0

    match = fuzz.partial_ratio_alignment(q.lower(), transcript.lower())
    if match is None or match.score < FUZZY_THRESHOLD:
        return None
    s, e = snap_to_words(transcript, match.dest_start, match.dest_end)
    return SourceSpan(start=s, end=e, text=transcript[s:e]), round(match.score, 1)


def snap_to_words(text: str, start: int, end: int) -> tuple[int, int]:
    """Widen a fuzzy match so it never starts or ends in the middle of a word."""
    while start > 0 and text[start - 1].isalnum():
        start -= 1
    while end < len(text) and text[end].isalnum():
        end += 1
    while start < end and text[start].isspace():
        start += 1
    while end > start and text[end - 1].isspace():
        end -= 1
    return start, end
