"""LLM client.

Groq speaks the OpenAI API, so the provider is just a base URL + key: switching
to another OpenAI-compatible provider (or a local server) is a config change.
When Langfuse keys are set, the Langfuse drop-in client traces every call
(prompt, output, latency, tokens) with no extra code at call sites.
"""

from functools import lru_cache

from openai import AsyncOpenAI

from app.config import get_settings


@lru_cache
def get_llm() -> AsyncOpenAI:
    settings = get_settings()
    if settings.tracing_enabled:
        from langfuse.openai import AsyncOpenAI as TracedAsyncOpenAI

        return TracedAsyncOpenAI(api_key=settings.groq_api_key, base_url=settings.llm_base_url, max_retries=4)
    # Retries back off and honour Groq's retry-after on 429 (rate limited) responses.
    return AsyncOpenAI(api_key=settings.groq_api_key, base_url=settings.llm_base_url, max_retries=4)
